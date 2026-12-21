//! One live engine server and the bounded table of live instances. `Instance` is allocated
//! once, never moved, and owns everything the connection threads and the Node main thread share.

const std = @import("std");
const napi = @import("napi-zig");
const callbacks = @import("../channel/callbacks.zig");
const events = @import("../channel/events.zig");
const capacities = @import("capacities.zig");
const connection = @import("connection.zig");
const handles = @import("../socket/handles.zig");
const options = @import("options.zig");
const write_queue = @import("write_queue.zig");
const payload = @import("../socket/payload.zig");
const registry = @import("registry.zig");
const socket = @import("../socket/socket.zig");

const c = napi.c;

/// Concurrent server instances, one comptime trampoline set each.
pub const server_capacity: usize = 16;

pub const State = enum(u8) { created, listening, closing, closed };

/// Engine configuration the connection layer is built from.
pub const Slab = handles.connection_slab(options.connection_capacity);
pub const Table = registry.slot_table(server_capacity, Instance);
pub const Handle = registry.Handle;

pub const PayloadRing = payload.payload_ring(capacities.payload_slots, @as(usize, options.message_capacity));
pub const InboundRing = payload.payload_ring(capacities.inbound_slots, @as(usize, options.message_capacity));
pub const Sockets = socket.socket_slab(options.connection_capacity, PayloadRing, InboundRing);

/// The one module-level variable in the addon: the engine callback ABI carries no user
/// context, so the bounded table is how a callback finds its server.
pub var servers: Table = .{};

/// One live engine server. Fields are ordered largest first.
pub const Instance = struct {
    sockets: Sockets = .{},
    channel: callbacks.Channel = .{},
    slab: Slab = .{},
    config: options.ServerConfig,
    io: std.Io.Threaded = undefined,
    connections: [options.connection_capacity]std.atomic.Value(?*connection.Connection) =
        @splat(std.atomic.Value(?*connection.Connection).init(null)),
    listener: ?std.Io.net.Server = null,
    events_lock: std.Io.Mutex = std.Io.Mutex.init,
    /// Staged payloads the pump refused after taking them out of the ring.
    undelivered: std.atomic.Value(u64) align(std.atomic.cache_line) = .init(0),
    runner: ?std.Thread = null,
    state: std.atomic.Value(State) = .init(.created),
    handle: Handle,
    env: c.napi_env,
    bound_port: u16 = 0,

    pub fn connection_at(target: *const Instance, index: u32) ?*connection.Connection {
        if (index >= options.connection_capacity) return null;
        return target.connections[index].load(.acquire);
    }

    /// Reserves the slot's connection record, allocating it once per server slot.
    pub fn reserve_connection(target: *Instance, index: u32) !*connection.Connection {
        if (index >= options.connection_capacity) return error.SlotOutOfRange;
        if (target.connections[index].load(.acquire)) |existing| return existing;
        const conn = try std.heap.smp_allocator.create(connection.Connection);
        errdefer std.heap.smp_allocator.destroy(conn);
        const storage = try std.heap.smp_allocator.alloc(u8, write_queue.storage_bytes);
        errdefer std.heap.smp_allocator.free(storage);
        conn.* = .{};
        conn.outbox.bytes = storage;
        target.connections[index].store(conn, .release);
        return conn;
    }

    pub fn free_connections(target: *Instance) void {
        for (&target.connections) |*slot| {
            const conn = slot.load(.acquire) orelse continue;
            if (conn.thread) |thread| {
                thread.join();
                conn.thread = null;
            }
            if (conn.codec) |codec| codec.destroy(std.heap.smp_allocator);
            conn.codec = null;
            if (conn.outbox.bytes.len > 0) std.heap.smp_allocator.free(conn.outbox.bytes);
            std.heap.smp_allocator.destroy(conn);
            slot.store(null, .release);
        }
    }

    pub fn emit_event(target: *Instance, event: events.Event) bool {
        const io = target.io.io();
        target.events_lock.lockUncancelable(io);
        defer target.events_lock.unlock(io);
        return target.channel.emit(event);
    }

    pub fn emit_terminal(target: *Instance, event: events.Event) bool {
        const io = target.io.io();
        target.events_lock.lockUncancelable(io);
        defer target.events_lock.unlock(io);
        return target.channel.emit_terminal(event);
    }

    pub fn emit_shutdown(target: *Instance, event: events.Event) bool {
        const io = target.io.io();
        target.events_lock.lockUncancelable(io);
        defer target.events_lock.unlock(io);
        return target.channel.emit_shutdown(event);
    }
};

/// Rejects handles owned by another Node.js environment, so one isolate cannot drive another's
/// server. Checked in the table before the pointer is loaded, so a teardown cannot race it.
pub fn lookup(env: napi.Env, raw: u40) ?*Instance {
    return servers.lookup(Handle.from_int(raw), env.handle);
}

/// Engine-thread lookup for a comptime trampoline slot.
pub fn lookup_slot(slot: u32) ?*Instance {
    return servers.lookup_slot(slot);
}

/// Resolves a packed connection handle only when the slab still holds that generation, so a
/// call against a closed connection returns a typed status instead of a stale slot.
pub fn resolve_connection(target: *Instance, raw: u64) ?handles.Handle {
    const handle = handles.Handle.from_int(raw);
    _ = target.slab.resolve(handle) orelse return null;
    return handle;
}
