//! One accepted connection: upgrade, announce, read assembled frames, and emit close.

const std = @import("std");
const tachyon = @import("tachyon");
const compression = @import("compression.zig");
const connection = @import("connection.zig");
const handshake = @import("handshake.zig");
const inbound = @import("inbound.zig");
const instance = @import("instance.zig");
const payload = @import("../socket/payload.zig");

/// Runs one accepted TCP stream on its own thread until the peer closes or fails.
pub fn serve(target: *instance.Instance, index: u32, generation: u32, stream: std.Io.net.Stream) void {
    const io = target.io.io();
    const conn = target.reserve_connection(index) catch {
        _ = target.slab.release(index);
        stream.close(io);
        return;
    };
    conn.attach_stream(io, stream);

    open(target, conn, io, stream) catch {
        finish(target, index, generation, conn, io, stream, false);
        return;
    };

    conn.write_mutex.lockUncancelable(io);
    conn.generation = generation;
    conn.active = true;
    conn.write_mutex.unlock(io);
    target.sockets.open(index, generation);
    _ = target.emit_event(.{
        .kind = .connection_open,
        .server = target.handle.to_int(),
        .index = index,
        .generation = generation,
    });

    const sink = connection.Connection.Sink{ .target = conn, .io = io };
    while (true) {
        const collector = if (conn.collector) |*value| value else break;
        const frame = collector.read_frame(sink) catch |err| {
            if (err == error.BufferTooShort or err == error.FrameTooLarge) {
                fail_close(io, conn, generation, 1009);
            }
            break;
        };
        if (frame.opcode == .close) break;
        if ((frame.opcode == .text or frame.opcode == .binary) and
            !deliver(target, conn, io, index, generation, frame)) break;
    }
    finish(target, index, generation, conn, io, stream, true);
}
fn open(
    target: *instance.Instance,
    conn: *connection.Connection,
    io: std.Io,
    stream: std.Io.net.Stream,
) !void {
    conn.transport = try tachyon.NativeTransport.init(io, stream, .{
        .read_buffer = conn.transport_read[0..],
        .write_buffer = conn.transport_write[0..],
    });
    try handshake.perform(target, conn);
}
fn deliver(
    target: *instance.Instance,
    conn: *connection.Connection,
    io: std.Io,
    index: u32,
    generation: u32,
    frame: tachyon.Frame,
) bool {
    var bytes: []const u8 = frame.payload;
    if (frame.rsv1) {
        const codec = conn.codec orelse {
            fail_close(io, conn, generation, 1002);
            return false;
        };
        const output = if (within(frame.payload, conn.message_buffer[0..]))
            conn.frame_buffer[0..]
        else
            conn.message_buffer[0..];
        const plain = codec.decompress(frame.payload, output) catch |err| {
            fail_close(io, conn, generation, close_code(compression.close_error(err)));
            return false;
        };
        if (frame.opcode == .text) {
            tachyon.validate_utf8(plain) catch {
                fail_close(io, conn, generation, 1007);
                return false;
            };
        }
        bytes = plain;
    }
    if (bytes.len > target.config.limits.max_message_bytes) {
        fail_close(io, conn, generation, 1009);
        return false;
    }
    const kind: payload.Kind = if (frame.opcode == .text) .text else .binary;
    inbound.on_message(target, index, generation, bytes, kind);
    return true;
}
fn finish(
    target: *instance.Instance,
    index: u32,
    generation: u32,
    conn: *connection.Connection,
    io: std.Io,
    stream: std.Io.net.Stream,
    opened: bool,
) void {
    conn.deactivate(io);
    _ = conn.take_stream(io);
    if (conn.codec) |value| {
        value.destroy(std.heap.smp_allocator);
        conn.codec = null;
    }
    stream.close(io);
    if (!opened) {
        _ = target.slab.release(index);
        return;
    }
    if (!target.sockets.finish(index)) return;
    _ = target.slab.release(index);
    _ = target.emit_terminal(.{
        .kind = .connection_close,
        .server = target.handle.to_int(),
        .index = index,
        .generation = generation,
    });
}
fn fail_close(io: std.Io, conn: *connection.Connection, generation: u32, code: u16) void {
    conn.send_close(io, generation, code, "") catch {};
}

fn close_code(err: tachyon.WebSocketError) u16 {
    return switch (err) {
        error.FrameTooLarge => 1009,
        error.InvalidUTF8 => 1007,
        else => 1002,
    };
}

fn within(slice: []const u8, region: []const u8) bool {
    if (region.len == 0) return false;
    const start = @intFromPtr(region.ptr);
    const offset = @intFromPtr(slice.ptr);
    return offset >= start and offset - start < region.len;
}
