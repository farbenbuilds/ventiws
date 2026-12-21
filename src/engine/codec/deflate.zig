//! RFC 7692 `permessage-deflate` on the codec route, over Tachyon's native DEFLATE
//! codec. Tachyon writes one non-final stream per message and appends the
//! compatibility octet for a sync flush; context takeover is always declined.

const std = @import("std");
const tachyon = @import("tachyon");
const growth = @import("growth.zig");
const rsv1 = @import("rsv1.zig");

/// The four octets RFC 7692 section 7.2.1 removes: a stored block with `BFINAL = 0` and length zero.
pub const sync_flush_tail = [_]u8{ 0x00, 0x00, 0xff, 0xff };

/// A final stored block of length zero, kept for the callers that describe the stream framing.
pub const final_empty_block = [_]u8{ 0x01, 0x00, 0x00, 0xff, 0xff };

/// The four octets above, plus the five that complete the stream.
pub const restore_len = sync_flush_tail.len + final_empty_block.len;

/// A frame's payload on the wire, and whether it was compressed. `compressed` is the only
/// case where the two fields are different pointers.
pub const Wire = struct {
    /// Borrowed from the compressor, or the caller's own slice when uncompressed.
    bytes: []const u8,
    compressed: bool,
};

/// The whole outbound decision in one call so the formatter has no branch to get wrong;
/// a frame that may not be compressed gets its own payload back, hence a flag on a pair.
pub fn wire(
    compressor: *Compressor,
    payload: []const u8,
    ceiling: usize,
    control: bool,
    fin: bool,
    asked: bool,
) Error!Wire {
    if (!rsv1.may_compress(asked, control, fin)) return .{ .bytes = payload, .compressed = false };
    return .{ .bytes = try compressor.compress(payload, ceiling), .compressed = true };
}

/// Kept as the compatibility level for the default 15-bit path.
pub const level: i32 = 6;
/// All of these become a `Failure` before they reach a caller.
pub const Error = error{ CorruptPayload, TooLarge, OutOfMemory, Overflow };

pub const Compressor = struct {
    output: growth.buffer(u8) = .{},
    storage: ?*tachyon.DeflaterStorage = null,
    deflater: ?tachyon.Deflater = null,
    window_bits: u4 = 15,

    pub fn deinit(compressor: *Compressor) void {
        if (compressor.storage) |storage| allocator.destroy(storage);
        compressor.storage = null;
        compressor.deflater = null;
        compressor.output.deinit();
    }

    /// The slice borrows `compressor.output` and is valid until the next call, like receive payloads.
    pub fn compress(compressor: *Compressor, message: []const u8, ceiling: usize) Error![]const u8 {
        const bound = tachyon.max_compressed_len(message.len) catch return error.Overflow;
        const limit = std.math.add(usize, bound, ceiling) catch std.math.maxInt(usize);
        try compressor.output.reserve(bound, limit);
        const deflater = try compressor.engine();
        return deflater.compress(message, compressor.output.items[0..bound]) catch |err| map_failure(err);
    }

    fn engine(compressor: *Compressor) Error!*tachyon.Deflater {
        if (compressor.deflater) |*deflater| return deflater;
        const storage = allocator.create(tachyon.DeflaterStorage) catch return error.OutOfMemory;
        errdefer allocator.destroy(storage);
        compressor.deflater = tachyon.Deflater.init(storage, .{
            .window_bits = compressor.window_bits,
            .no_context_takeover = true,
        }) catch |err| return map_failure(err);
        compressor.storage = storage;
        return &compressor.deflater.?;
    }

    fn map_failure(err: tachyon.DeflateError) Error {
        return switch (err) {
            error.MessageTooLarge => error.TooLarge,
            error.OutputTooShort => error.OutOfMemory,
            error.SizeOverflow => error.Overflow,
            error.InvalidCompressedData,
            error.CompressionFailed,
            error.UnsupportedWindowBits,
            error.AliasedBuffer,
            => error.CorruptPayload,
        };
    }
};

/// The process allocator: a codec is only touched on the Node main thread.
const allocator = std.heap.smp_allocator;
