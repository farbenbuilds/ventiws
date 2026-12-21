//! One Tachyon connection's caller-owned storage and serialized write path.
//! The read thread drives the split read half while the Node main thread pumps
//! outbound frames; the write mutex serializes both against the write half.

const std = @import("std");
const tachyon = @import("tachyon");
const capacities = @import("capacities.zig");
const compression = @import("compression.zig");
const write_queue = @import("write_queue.zig");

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
    outbox: write_queue.Outbox = .{},

    transport: ?tachyon.NativeTransport = null,
    collector: ?tachyon.split.FragmentCollectorRead = null,
    writer: ?tachyon.split.WebSocketWrite = null,
    codec: ?*compression.Codec = null,
    stream: ?std.Io.net.Stream = null,
    generation: u32 = 0,
    active: bool = false,
    serving: std.atomic.Value(bool) = .init(false),
    write_closed: std.atomic.Value(bool) = .init(false),
    write_failed: std.atomic.Value(bool) = .init(false),
    undelivered: ?*std.atomic.Value(u64) = null,
    max_frame_bytes: u32 = capacities.frame_capacity,
    write_mutex: std.Io.Mutex = std.Io.Mutex.init,
    stream_lock: std.Io.Mutex = std.Io.Mutex.init,
    thread: ?std.Thread = null,
    writer_thread: ?std.Thread = null,

    pub const Sink = struct {
        target: *Connection,
        io: std.Io,

        pub fn send_obligation(sink: Sink, frame: tachyon.Frame) tachyon.WebSocketError!void {
            sink.target.write_mutex.lockUncancelable(sink.io);
            defer sink.target.write_mutex.unlock(sink.io);
            const writer = if (sink.target.writer) |*w| w else return error.ConnectionClosed;
            writer.send_obligation(frame) catch |err| {
                sink.target.write_failed.store(true, .release);
                return err;
            };
            if (frame.opcode == .close) sink.target.write_closed.store(true, .release);
        }

        pub fn is_closed(sink: Sink) bool {
            return sink.target.write_closed.load(.acquire) or !sink.target.serving.load(.acquire);
        }

        pub fn failure(sink: Sink) ?tachyon.WebSocketError {
            if (!sink.target.write_failed.load(.acquire)) return null;
            return error.SendError;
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
        self.serving.store(false, .release);
        self.write_closed.store(false, .release);
        self.write_failed.store(false, .release);
        self.undelivered = null;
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
