//! Every entry point resolves the server through the instance table and the connection
//! through the generation-checked slab first, so a closed connection is a typed status
//! rather than a stale dereference. JavaScript memory is never retained.

const napi = @import("napi-zig");
const connection_write = @import("../server/connection_write.zig");
const instance = @import("../server/instance.zig");
const payload = @import("../socket/payload.zig");
const status = @import("../socket/status.zig");

/// Ordinal into `NATIVE_SOCKET_STATUSES` in `src/binding/native.ts`, to keep the
/// per-message path free of JavaScript string allocation.
pub const Status = u8;

/// Stages one outbound text or binary message. Payloads above the trusted frame cap
/// are rejected before staging.
pub fn send_socket(
    env: napi.Env,
    server: u40,
    connection: u64,
    data: []const u8,
    binary: bool,
) !Status {
    const target = instance.lookup(env, server) orelse return error.UnknownServer;
    const handle = instance.resolve_connection(target, connection) orelse {
        return @backingInt(status.Status.invalid_handle);
    };
    if (data.len > target.config.limits.max_frame_bytes) {
        return @backingInt(status.Status.payload_too_large);
    }
    const kind: payload.Kind = if (binary) .binary else .text;
    return @backingInt(target.sockets.send(handle.index, handle.generation, kind, data));
}

/// Validates a close code and reason, stages the close frame, and enters `closing`.
pub fn close_socket(
    env: napi.Env,
    server: u40,
    connection: u64,
    code: u16,
    reason: []const u8,
) !Status {
    const target = instance.lookup(env, server) orelse return error.UnknownServer;
    const handle = instance.resolve_connection(target, connection) orelse {
        return @backingInt(status.Status.invalid_handle);
    };
    const result = target.sockets.close(handle.index, handle.generation, code, reason);
    if (result == .ok) {
        const conn = target.connection_at(handle.index) orelse {
            return @backingInt(status.Status.closed);
        };
        if (!connection_write.request_close(conn, target.io.io(), handle.generation, code, reason)) {
            return @backingInt(status.Status.closed);
        }
    }
    return @backingInt(result);
}

pub fn pause_socket(env: napi.Env, server: u40, connection: u64) !Status {
    const target = instance.lookup(env, server) orelse return error.UnknownServer;
    const handle = instance.resolve_connection(target, connection) orelse {
        return @backingInt(status.Status.invalid_handle);
    };
    return @backingInt(target.sockets.pause_dispatch(handle.index, handle.generation));
}

pub fn resume_socket(env: napi.Env, server: u40, connection: u64) !Status {
    const target = instance.lookup(env, server) orelse return error.UnknownServer;
    const handle = instance.resolve_connection(target, connection) orelse {
        return @backingInt(status.Status.invalid_handle);
    };
    return @backingInt(target.sockets.resume_dispatch(handle.index, handle.generation));
}

/// Bytes staged and not yet drained. A stale handle reads zero, matching `ws`, where
/// a closed socket reports no buffered amount.
pub fn socket_buffered_amount(env: napi.Env, server: u40, connection: u64) !u32 {
    const target = instance.lookup(env, server) orelse return error.UnknownServer;
    const handle = instance.resolve_connection(target, connection) orelse return 0;
    const ring = target.sockets.buffered(handle.index, handle.generation);
    const extra: u32 = if (target.connection_at(handle.index)) |conn|
        @intCast(connection_write.pending_bytes(conn, target.io.io()))
    else
        0;
    return ring + extra;
}
