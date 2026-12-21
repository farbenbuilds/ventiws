//! Synchronous close sender for the reader thread on protocol failures.

const std = @import("std");
const tachyon = @import("tachyon");
const connection = @import("connection.zig");

pub fn send_now(
    conn: *connection.Connection,
    io: std.Io,
    generation: u32,
    code: u16,
    reason: []const u8,
) void {
    conn.write_mutex.lockUncancelable(io);
    defer conn.write_mutex.unlock(io);
    if (!conn.active or conn.generation != generation) return;
    const writer = if (conn.writer) |*value| value else return;
    if (writer.is_closed()) {
        conn.write_closed.store(true, .release);
        return;
    }
    const frame = tachyon.Frame.close(code, reason, conn.app_close[0..]) catch return;
    writer.write_frame(frame) catch {
        conn.write_failed.store(true, .release);
        return;
    };
    writer.flush() catch {
        conn.write_failed.store(true, .release);
        return;
    };
    conn.write_closed.store(true, .release);
}
