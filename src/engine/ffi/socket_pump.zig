//! Staging copies bytes into a bounded ring; nothing reaches the socket until
//! `pump_socket` writes each record to its connection's Tachyon split write half.
//! The inbound half is `socket_inbound.zig`.

const napi = @import("napi-zig");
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

/// Writes every staged payload, oldest first. A refused or undelivered record is
/// counted and released so a later pump cannot retry bytes the connection will
/// never accept.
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
        const delivered = if (live != null and live.? == view.generation and conn != null) blk: {
            conn.?.send_data(io, view.generation, view.kind, view.bytes) catch break :blk false;
            break :blk true;
        } else false;
        queues.release_outbound(&target.sockets, view);
        if (!delivered) _ = target.undelivered.fetchAdd(1, .monotonic);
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
