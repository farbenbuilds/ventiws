//! Bounded per-connection outbound queue drained by a connection's writer thread.
//! The main thread only copies into fixed slots and signals; it never touches the socket.

const std = @import("std");
const capacities = @import("capacities.zig");
const payload = @import("../socket/payload.zig");

pub const close_reason_capacity = 123;
pub const slot_count = 8;
pub const storage_bytes = slot_count * @as(usize, capacities.message_capacity);

pub const EnqueueError = error{ QueueFull, Closed };

pub const Work = union(enum) {
    stop,
    item: struct { kind: payload.Kind, generation: u32, bytes: []const u8 },
    close: struct { generation: u32, code: u16, reason: []const u8 },
};

/// One writer thread's inbox. The head slot stays owned until `complete_item`,
/// so a producer can only overwrite slots already consumed.
pub const Outbox = struct {
    bytes: []u8 = &.{},
    kinds: [slot_count]payload.Kind = @splat(.text),
    generations: [slot_count]u32 = @splat(0),
    lengths: [slot_count]u32 = @splat(0),
    head: usize = 0,
    tail: usize = 0,
    count: usize = 0,
    generation: u32 = 0,
    stopping: bool = false,
    close_requested: bool = false,
    close_generation: u32 = 0,
    close_code: u16 = 0,
    close_reason: [close_reason_capacity]u8 = undefined,
    close_reason_len: u8 = 0,
    mutex: std.Io.Mutex = std.Io.Mutex.init,
    condition: std.Io.Condition = std.Io.Condition.init,

    pub fn start(queue: *Outbox, io: std.Io, generation: u32) void {
        queue.lock(io);
        // Reset clears every queue owner and starts a fresh generation.
        defer queue.mutex.unlock(io);
        queue.head = 0;
        queue.tail = 0;
        queue.count = 0;
        queue.stopping = false;
        queue.close_requested = false;
        queue.close_reason_len = 0;
        queue.generation = generation;
    }

    pub fn enqueue(
        queue: *Outbox,
        io: std.Io,
        kind: payload.Kind,
        generation: u32,
        data: []const u8,
    ) EnqueueError!void {
        queue.lock(io);
        defer queue.mutex.unlock(io);
        if (queue.stopping or queue.generation != generation) return error.Closed;
        if (queue.count == slot_count) return error.QueueFull;
        const slot_bytes = queue.bytes.len / slot_count;
        if (slot_bytes == 0 or data.len > slot_bytes) return error.QueueFull;
        const slot = queue.tail;
        const offset = slot * slot_bytes;
        @memcpy(queue.bytes[offset..][0..data.len], data);
        queue.kinds[slot] = kind;
        queue.generations[slot] = generation;
        queue.lengths[slot] = @intCast(data.len);
        queue.tail = (slot + 1) % slot_count;
        queue.count += 1;
        queue.condition.signal(io);
    }

    pub fn request_close(queue: *Outbox, io: std.Io, generation: u32, code: u16, reason: []const u8) void {
        queue.lock(io);
        defer queue.mutex.unlock(io);
        if (queue.stopping or queue.generation != generation or queue.close_requested) return;
        const length = @min(reason.len, close_reason_capacity);
        @memcpy(queue.close_reason[0..length], reason[0..length]);
        queue.close_requested = true;
        queue.close_generation = generation;
        queue.close_code = code;
        queue.close_reason_len = @intCast(length);
        queue.condition.signal(io);
    }

    pub fn wait(queue: *Outbox, io: std.Io) Work {
        queue.lock(io);
        while (queue.count == 0 and !queue.close_requested and !queue.stopping) {
            queue.condition.waitUncancelable(io, &queue.mutex);
        }
        if (queue.stopping) {
            queue.mutex.unlock(io);
            return .stop;
        }
        if (queue.count > 0) {
            const slot = queue.head;
            const slot_bytes = queue.bytes.len / slot_count;
            const offset = slot * slot_bytes;
            const work: Work = .{ .item = .{
                .kind = queue.kinds[slot],
                .generation = queue.generations[slot],
                .bytes = queue.bytes[offset..][0..queue.lengths[slot]],
            } };
            queue.mutex.unlock(io);
            return work;
        }
        const work: Work = .{ .close = .{
            .generation = queue.close_generation,
            .code = queue.close_code,
            .reason = queue.close_reason[0..queue.close_reason_len],
        } };
        queue.mutex.unlock(io);
        return work;
    }
    pub fn complete_item(queue: *Outbox, io: std.Io) void {
        queue.lock(io);
        defer queue.mutex.unlock(io);
        queue.head = (queue.head + 1) % slot_count;
        queue.count -= 1;
    }
    pub fn complete_close(queue: *Outbox, io: std.Io) void {
        queue.lock(io);
        defer queue.mutex.unlock(io);
        queue.close_requested = false;
        queue.close_reason_len = 0;
    }
    pub fn stop(queue: *Outbox, io: std.Io) void {
        queue.lock(io);
        defer queue.mutex.unlock(io);
        queue.stopping = true;
        queue.condition.broadcast(io);
    }
    pub fn reset(queue: *Outbox, io: std.Io) void {
        queue.start(io, 0);
    }
    fn lock(queue: *Outbox, io: std.Io) void {
        queue.mutex.lockUncancelable(io);
    }
};
