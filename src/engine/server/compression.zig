//! RFC 7692 state for one connection that negotiated permessage-deflate. The
//! Tachyon codec is zero-allocation over caller storage, so the storage lives
//! beside the codec in one bounded allocation owned by the connection.

const std = @import("std");
const tachyon = @import("tachyon");

pub const Error = tachyon.DeflateError;

/// Maps a deflate failure to the connection close code policy.
pub fn close_error(err: Error) tachyon.WebSocketError {
    return switch (err) {
        error.MessageTooLarge, error.OutputTooShort => error.FrameTooLarge,
        error.InvalidCompressedData,
        error.CompressionFailed,
        error.AliasedBuffer,
        error.UnsupportedWindowBits,
        error.SizeOverflow,
        => error.ProtocolError,
    };
}

/// Close code for an inbound compressed payload failure.
pub fn close_code(err: Error) u16 {
    return switch (err) {
        error.MessageTooLarge, error.OutputTooShort => 1009,
        error.InvalidCompressedData, error.CompressionFailed => 1007,
        error.AliasedBuffer, error.UnsupportedWindowBits, error.SizeOverflow => 1002,
    };
}

/// Caller-owned deflater and inflater paired with the one connection.
pub const Codec = struct {
    deflater_storage: tachyon.DeflaterStorage = undefined,
    inflater_storage: tachyon.InflaterStorage = undefined,
    deflater: tachyon.Deflater,
    inflater: tachyon.Inflater,

    pub fn create(
        allocator: std.mem.Allocator,
        offer: tachyon.PerMessageDeflate,
    ) !*Codec {
        const codec = try allocator.create(Codec);
        errdefer allocator.destroy(codec);
        codec.deflater = try tachyon.Deflater.init(&codec.deflater_storage, .{
            .window_bits = offer.effective_server_window_bits(),
            .no_context_takeover = offer.server_no_context_takeover,
        });
        codec.inflater = try tachyon.Inflater.init(&codec.inflater_storage, .{
            .window_bits = offer.effective_client_window_bits(),
            .no_context_takeover = offer.client_no_context_takeover,
        });
        return codec;
    }

    pub fn destroy(codec: *Codec, allocator: std.mem.Allocator) void {
        allocator.destroy(codec);
    }

    pub fn compress(codec: *Codec, input: []const u8, output: []u8) Error![]const u8 {
        return codec.deflater.compress(input, output);
    }

    pub fn decompress(codec: *Codec, input: []const u8, output: []u8) Error![]const u8 {
        return codec.inflater.decompress(input, output);
    }
};
