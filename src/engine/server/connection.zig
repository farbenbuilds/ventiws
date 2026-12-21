//! One Tachyon connection's caller-owned storage and serialized write path.
//! The read thread drives the split read half while the Node main thread pumps
//! outbound frames; the write mutex serializes both against the write half.

const std = @import("std");
const tachyon = @import("tachyon");
const capacities = @import("capacities.zig");
const compression = @import("compression.zig");
const payload = @import("../socket/payload.zig");

/// Fixed per-connection buffers, transport, and halves. Allocated once per slot
/// and reused across generations; the write mutex protects every write transition.
pub const Connection = struct {
    frame_buffer: [capacities.message_capacity]u8 = undefined,
    message_buffer: [capacities.message_capacity]u8 = undefined,
    compressed: [capacities.compressed_capacity]u8 = undefined,
    head: [capacities.head_capacity]u8 = undefined,
    transport_read: [capacities.transport_read_capacity]u8 = undefined,
    transport_write: [capacities.transport_write_capacity]u8 = undefined,
    connection_write: [capacities.connection_write_capacity]u8 = undefined,
    compose: [capacities.compose_capacity]u8 = undefined,
    read_close: [capacities.close_capacity]u8 = undefined,
    write_close: [capacities.close_capacity]u8 = undefined,
    app_close: [capacities.close_capacity]u8 = undefined,
    tx_nodes: [capacities.tx_node_count]tachyon.zslay.FrameNode = undefined,

    transport: ?tachyon.NativeTransport = null,
    collector: ?tachyon.split.FragmentCollectorRead = null,
    writer: ?tachyon.split.WebSocketWrite = null,
    codec: ?*compression.Codec = null,
    stream: ?std.Io.net.Stream = null,
    generation: u32 = 0,
    active: bool = false,
    max_frame_bytes: u32 = capacities.frame_capacity,
    write_mutex: std.Io.Mutex = std.Io.Mutex.init,
    stream_lock: std.Io.Mutex = std.Io.Mutex.init,
    thread: ?std.Thread = null,

    pub const Sink = struct {
        target: *Connection,
        io: std.Io,

        pub fn send_obligation(sink: Sink, frame: tachyon.Frame) tachyon.WebSocketError!void {
            sink.target.write_mutex.lockUncancelable(sink.io);
            defer sink.target.write_mutex.unlock(sink.io);
            const writer = if (sink.target.writer) |*w| w else return error.ConnectionClosed;
            return writer.send_obligation(frame);
        }

        pub fn is_closed(sink: Sink) bool {
            sink.target.write_mutex.lockUncancelable(sink.io);
            defer sink.target.write_mutex.unlock(sink.io);
            const writer = if (sink.target.writer) |*w| w else return true;
            return writer.is_closed() or !sink.target.active;
        }

        pub fn failure(sink: Sink) ?tachyon.WebSocketError {
            sink.target.write_mutex.lockUncancelable(sink.io);
            defer sink.target.write_mutex.unlock(sink.io);
            const writer = if (sink.target.writer) |*w| w else return error.ConnectionClosed;
            return writer.failure();
        }
    };

    pub fn split_storage(self: *Connection) tachyon.split.Storage {
        return .{
            .read = .{
                .frame_buffer = self.frame_buffer[0..self.max_frame_bytes],
                .close_buffer = self.read_close[0..],
                .compose_buffer = self.compose[0..],
            },
            .write = .{
                .tx_nodes = self.tx_nodes[0..],
                .write_buffer = self.connection_write[0..],
                .close_buffer = self.write_close[0..],
                .mask_scratch = &.{},
            },
        };
    }

    pub fn send_data(
        self: *Connection,
        io: std.Io,
        generation: u32,
        kind: payload.Kind,
        data: []const u8,
    ) tachyon.WebSocketError!void {
        self.write_mutex.lockUncancelable(io);
        defer self.write_mutex.unlock(io);
        if (!self.active or self.generation != generation) return error.ConnectionClosed;
        const writer = if (self.writer) |*w| w else return error.ConnectionClosed;
        var bytes: []const u8 = data;
        var rsv1 = false;
        if (self.codec) |codec| {
            bytes = codec.compress(data, self.compressed[0..]) catch |err|
                return compression.close_error(err);
            rsv1 = true;
        }
        const opcode: tachyon.OpCode = if (kind == .text) .text else .binary;
        const frame = tachyon.Frame.init_rsv1(true, opcode, rsv1, null, @constCast(bytes));
        try writer.write_frame(frame);
        try writer.flush();
    }

    pub fn send_close(
        self: *Connection,
        io: std.Io,
        generation: u32,
        code: u16,
        reason: []const u8,
    ) tachyon.WebSocketError!void {
        self.write_mutex.lockUncancelable(io);
        defer self.write_mutex.unlock(io);
        if (!self.active or self.generation != generation) return error.ConnectionClosed;
        const writer = if (self.writer) |*w| w else return error.ConnectionClosed;
        const frame = tachyon.Frame.close(code, reason, self.app_close[0..]) catch
            return error.InvalidLength;
        try writer.write_frame(frame);
        try writer.flush();
    }
    pub fn attach_stream(self: *Connection, io: std.Io, stream: std.Io.net.Stream) void {
        self.stream_lock.lockUncancelable(io);
        defer self.stream_lock.unlock(io);
        self.stream = stream;
    }
    pub fn take_stream(self: *Connection, io: std.Io) ?std.Io.net.Stream {
        self.stream_lock.lockUncancelable(io);
        defer self.stream_lock.unlock(io);
        const stream = self.stream;
        self.stream = null;
        return stream;
    }
    /// Marks the connection inactive; the stream is closed by the session owner.
    pub fn deactivate(self: *Connection, io: std.Io) void {
        self.write_mutex.lockUncancelable(io);
        defer self.write_mutex.unlock(io);
        self.active = false;
        self.generation = 0;
        self.writer = null;
        self.collector = null;
        self.transport = null;
    }

    pub fn shutdown_stream(self: *Connection, io: std.Io) void {
        self.stream_lock.lockUncancelable(io);
        defer self.stream_lock.unlock(io);
        if (self.stream) |stream| stream.shutdown(io, .both) catch {};
    }
};
