//! Outbound frame writes for one connection. The writer thread owns application
//! data and close requests from `Outbox`; the reader thread may still send an
//! automatic or protocol close synchronously. `write_mutex` serializes both.

const std = @import("std");
const tachyon = @import("tachyon");
const compression = @import("compression.zig");
const connection = @import("connection.zig");
const write_queue = @import("write_queue.zig");
const payload = @import("../socket/payload.zig");

pub fn enqueue(
    conn: *connection.Connection,
    io: std.Io,
    kind: payload.Kind,
    generation: u32,
    data: []const u8,
) write_queue.EnqueueError!void {
    return conn.outbox.enqueue(io, kind, generation, data);
}

pub fn request_close(
    conn: *connection.Connection,
    io: std.Io,
    generation: u32,
    code: u16,
    reason: []const u8,
) void {
    conn.outbox.request_close(io, generation, code, reason);
}

pub fn start(conn: *connection.Connection, io: std.Io, generation: u32) !void {
    conn.outbox.start(io, generation);
    conn.writer_thread = std.Thread.spawn(.{}, loop, .{ conn, io }) catch |err| {
        conn.outbox.reset(io);
        return err;
    };
}

pub fn stop(conn: *connection.Connection, io: std.Io) void {
    if (conn.writer_thread) |thread| {
        conn.outbox.stop(io);
        thread.join();
        conn.writer_thread = null;
    }
    conn.outbox.reset(io);
}

/// Sends a close from the reader thread before the session tears the stream down.
pub fn send_close_now(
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
    // A read-time protocol error already sent its 1002 reply through the sink.
    if (writer.is_closed()) return;
    const frame = tachyon.Frame.close(code, reason, conn.app_close[0..]) catch return;
    writer.write_frame(frame) catch return;
    writer.flush() catch {};
}

fn loop(conn: *connection.Connection, io: std.Io) void {
    while (true) {
        switch (conn.outbox.wait(io)) {
            .stop => return,
            .item => |item| {
                write_data(conn, io, item.kind, item.generation, item.bytes) catch {};
                conn.outbox.complete_item(io);
            },
            .close => |close| {
                write_close(conn, io, close.generation, close.code, close.reason) catch {};
                conn.outbox.complete_close(io);
            },
        }
    }
}

fn write_data(
    conn: *connection.Connection,
    io: std.Io,
    kind: payload.Kind,
    generation: u32,
    data: []const u8,
) tachyon.WebSocketError!void {
    conn.write_mutex.lockUncancelable(io);
    defer conn.write_mutex.unlock(io);
    if (!conn.active or conn.generation != generation) return error.ConnectionClosed;
    const writer = if (conn.writer) |*value| value else return error.ConnectionClosed;
    var bytes: []const u8 = data;
    var rsv1 = false;
    if (conn.codec) |codec| {
        bytes = codec.compress(data, conn.compressed[0..]) catch |err|
            return compression.close_error(err);
        rsv1 = true;
    }
    const opcode: tachyon.OpCode = if (kind == .text) .text else .binary;
    const frame = tachyon.Frame.init_rsv1(true, opcode, rsv1, null, @constCast(bytes));
    try writer.write_frame(frame);
    try writer.flush();
}

fn write_close(
    conn: *connection.Connection,
    io: std.Io,
    generation: u32,
    code: u16,
    reason: []const u8,
) tachyon.WebSocketError!void {
    conn.write_mutex.lockUncancelable(io);
    defer conn.write_mutex.unlock(io);
    if (!conn.active or conn.generation != generation) return error.ConnectionClosed;
    const writer = if (conn.writer) |*value| value else return error.ConnectionClosed;
    const frame = tachyon.Frame.close(code, reason, conn.app_close[0..]) catch
        return error.InvalidLength;
    try writer.write_frame(frame);
    try writer.flush();
}
