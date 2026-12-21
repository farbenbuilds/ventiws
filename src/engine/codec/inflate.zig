//! The receive half of RFC 7692: the state of a message that may be compressed. A compressed
//! message's frames concatenate and are inflated once, at the final fragment, which is what
//! `staged` is for: Tachyon's inflater is one-shot, not streaming. The flag lives here because
//! it is a property of *this* message, latched from the RSV1 bit of its first frame, while
//! whether RSV1 may mean anything is a connection property arriving as `compressible`.

const std = @import("std");
const tachyon = @import("tachyon");
const capacities = @import("capacities.zig");
const deflate = @import("deflate.zig");
const events = @import("events.zig");
const growth = @import("growth.zig");
const rsv1 = @import("rsv1.zig");

/// `CorruptPayload` is a peer's bytes that are not the message they claimed to be and
/// `TooLarge` is a message over `maxPayload`; both become a `Failure` before a caller.
pub const Error = deflate.Error;
pub const Message = struct {
    /// Latched from the RSV1 bit of the message's first frame.
    compressed: bool = false,
    /// Whether the handshake negotiated `permessage-deflate`, so RSV1 may mean something.
    compressible: bool,

    /// The compressed payload, not yet inflated: one stream split across the frames.
    staged: growth.buffer(u8) = .{},
    /// Tachyon's decoder storage, allocated on the first compressed message and reused.
    storage: ?*tachyon.InflaterStorage = null,
    inflater: ?tachyon.Inflater = null,
    /// The window bits negotiated for the peer's compressor, 8..15.
    window_bits: u4 = 15,

    pub fn init(compressible: bool) Message {
        return .{ .compressible = compressible };
    }

    pub fn init_windowed(compressible: bool, window_bits: u4) Message {
        return .{ .compressible = compressible, .window_bits = window_bits };
    }

    pub fn deinit(message: *Message) void {
        if (message.storage) |storage| allocator.destroy(storage);
        message.storage = null;
        message.inflater = null;
        message.staged.deinit();
    }

    pub fn is_compressed(message: *const Message) bool {
        return message.compressed;
    }

    /// Latches a compressed message and clears the bit so `zslay` will parse the header. A
    /// refusal is returned rather than latched: the driver owns the refusal.
    pub fn inspect(message: *Message, first: *u8) ?events.Failure {
        return rsv1.inspect(&message.compressed, first, message.compressible);
    }

    pub fn stage(message: *Message, chunk: []const u8, ceiling: usize) Error!void {
        message.staged.grow(chunk.len, ceiling) catch return error.TooLarge;
        @memcpy(message.staged.tail(chunk.len), chunk);
    }

    /// Forgets the message, delivered or refused. The allocations stay: a peer that
    /// compresses one message will compress the next.
    pub fn clear(message: *Message) void {
        message.compressed = false;
        message.staged.clear();
    }

    /// Inflates the staged stream into `out`, growing into the ceiling rather than starting
    /// at it. Tachyon latches a short-output failure; the no-context-takeover contract lets
    /// this reset the decoder and retry with a larger buffer.
    pub fn inflate(message: *Message, out: *growth.buffer(u8), ceiling: usize) Error![]const u8 {
        if (out.items.len == 0) {
            const floor = @max(@min(capacities.message_floor, ceiling), 1);
            out.reserve(floor, ceiling) catch return error.OutOfMemory;
        }
        const inflater = try message.engine();
        while (true) {
            // `reserve` rounds capacity up, so the slice handed to the decoder is clipped
            // to the ceiling; otherwise a message above `maxPayload` could fit the padding.
            const capacity = @min(out.items.len, ceiling);
            const plain = inflater.decompress(message.staged.written(), out.items[0..capacity]) catch |err| switch (err) {
                error.MessageTooLarge, error.OutputTooShort => {
                    if (capacity >= ceiling) {
                        _ = inflater.reset() catch {};
                        return error.TooLarge;
                    }
                    const doubled = std.math.mul(usize, capacity, 2) catch ceiling;
                    _ = inflater.reset() catch return error.CorruptPayload;
                    out.reserve(@min(doubled, ceiling), ceiling) catch return error.OutOfMemory;
                    continue;
                },
                error.InvalidCompressedData,
                error.CompressionFailed,
                error.UnsupportedWindowBits,
                error.SizeOverflow,
                error.AliasedBuffer,
                => {
                    _ = inflater.reset() catch {};
                    return error.CorruptPayload;
                },
            };
            return plain;
        }
    }

    fn engine(message: *Message) Error!*tachyon.Inflater {
        if (message.inflater) |*inflater| return inflater;
        const storage = allocator.create(tachyon.InflaterStorage) catch return error.OutOfMemory;
        errdefer allocator.destroy(storage);
        message.inflater = tachyon.Inflater.init(storage, .{
            .window_bits = message.window_bits,
            .no_context_takeover = true,
        }) catch |err| switch (err) {
            error.UnsupportedWindowBits => return error.CorruptPayload,
            error.MessageTooLarge, error.OutputTooShort => return error.TooLarge,
            error.SizeOverflow => return error.Overflow,
            else => return error.CorruptPayload,
        };
        message.storage = storage;
        return &message.inflater.?;
    }
};

/// The process allocator: a codec is only touched on the Node main thread.
const allocator = std.heap.smp_allocator;
