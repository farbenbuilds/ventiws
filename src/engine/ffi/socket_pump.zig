//! Staging copies bytes into a bounded ring; nothing reaches the socket until
//! `pump_socket` writes each record to its connection's Tachyon split write half.
//! The inbound half is `socket_inbound.zig`.

const napi = @import("napi-zig");
const connection_write = @import("../server/connection_write.zig");
const instance = @import("../server/instance.zig");
const payload = @import("../socket/payload.zig");
const queues = @import("../socket/queues.zig");
const status = @import("../socket/status.zig");

/// Ordinal into `NATIVE_SOCKET_STATUSES` in `src/binding/native.ts`.
pub const Status = u8;

/// The connection argument is still resolved, so a stale handle is rejected with
/// `invalid_handle` before any payload moves.
pub fn pump_socket(env: napi.Env, server: u40, connection: u64) !Status {
    const target = instance.lookup(env, server) orelse return error.UnknownServer;
    _ = instance.resolve_connection(target, connection) orelse {
        return @backingInt(status.Status.invalid_handle);
    };
    return @backingInt(flush(target));
}

/// Staged payloads the pump refused or could not deliver, counted at the boundary.
pub fn server_undelivered_messages(env: napi.Env, server: u40) !u64 {
    const target = instance.lookup(env, server) orelse return error.UnknownServer;
    return target.undelivered.load(.acquire);
}

/// Moves staged payloads, oldest first, into each connection's bounded outbox.
/// The writer thread owns the socket; a full outbox leaves the record in place
/// and reports backpressure so a retry can move it without losing bytes.
fn flush(target: *instance.Instance) status.Status {
    const io = target.io.io();
    while (queues.take_outbound(&target.sockets)) |view| {
        if (!can_publish(view.kind)) {
            queues.release_outbound(&target.sockets, view);
            _ = target.undelivered.fetchAdd(1, .monotonic);
            return .policy_violation;
        }
        const live = target.slab.generation_at(view.index);
        const conn = target.connection_at(view.index);
        if (live == null or conn == null or live.? != view.generation) {
            queues.release_outbound(&target.sockets, view);
            _ = target.undelivered.fetchAdd(1, .monotonic);
            continue;
        }
        connection_write.enqueue(conn.?, io, view.kind, view.generation, view.bytes) catch |err| switch (err) {
            error.QueueFull => return .backpressure,
            error.Closed => {
                queues.release_outbound(&target.sockets, view);
                _ = target.undelivered.fetchAdd(1, .monotonic);
                continue;
            },
        };
        queues.release_outbound(&target.sockets, view);
    }
    return .ok;
}

/// Whether a staged record can reach a split write half: only data frames do.
fn can_publish(kind: payload.Kind) bool {
    return switch (kind) {
        .text, .binary => true,
        .ping, .pong, .close => false,
    };
}
