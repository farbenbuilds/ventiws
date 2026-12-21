//! The per-connection limits a codec is built with. **Zero is not a limit, it is the absence
//! of one**: `ws` guards with `_maxPayload > 0` so a zero disables the check, while a codec
//! enforces whatever number it is given, so 0 becomes the ceiling here.

const capacities = @import("capacities.zig");

/// Distinct from `events.Failure`: a peer that did nothing wrong is the one being told.
pub const Error = error{ InvalidCapacity, InvalidMessageCap, InvalidWindowBits };

pub const Limits = struct {
    max_message: usize,
    max_fragments: usize,
    validate_utf8: bool,
    /// Whether RFC 7692 `permessage-deflate` was negotiated: RFC 6455 section 5.2 calls an unset
    /// one malformed, and only an answered handshake may set RSV1.
    permessage_deflate: bool,
    /// RFC 7692 window bits for this side's compressor and decompressor, 8..15.
    deflate_window_bits: u4 = 15,
    inflate_window_bits: u4 = 15,

    /// The largest message a codec can accept: the boundary's number width, since a large
    /// ceiling costs nothing when the buffers grow to what a peer sends.
    pub const message_ceiling = capacities.max_message_bytes;

    pub const fragment_ceiling = capacities.max_fragments;

    /// Validates untrusted values once, so every later call takes a trusted record. A value
    /// above a ceiling is refused rather than clamped, which no caller can discover.
    pub fn trust(
        max_message: usize,
        max_fragments: usize,
        validate_utf8: bool,
        permessage_deflate: bool,
    ) Error!Limits {
        return trust_windowed(max_message, max_fragments, validate_utf8, permessage_deflate, 15, 15);
    }

    /// The codec boundary's form, carrying the negotiated windows rather than the defaults.
    pub fn trust_windowed(
        max_message: usize,
        max_fragments: usize,
        validate_utf8: bool,
        permessage_deflate: bool,
        deflate_window_bits: u32,
        inflate_window_bits: u32,
    ) Error!Limits {
        const message = or_ceiling(max_message, message_ceiling);
        if (message > message_ceiling) return error.InvalidMessageCap;
        const fragments = or_ceiling(max_fragments, fragment_ceiling);
        if (fragments > fragment_ceiling) return error.InvalidCapacity;
        return .{
            .max_message = message,
            .max_fragments = fragments,
            .validate_utf8 = validate_utf8,
            .permessage_deflate = permessage_deflate,
            .deflate_window_bits = try window_bits(deflate_window_bits),
            .inflate_window_bits = try window_bits(inflate_window_bits),
        };
    }
};

fn or_ceiling(requested: usize, ceiling: usize) usize {
    if (requested == 0) return ceiling;
    return requested;
}

fn window_bits(requested: u32) Error!u4 {
    if (requested == 0) return 15;
    if (requested < 8 or requested > 15) return error.InvalidWindowBits;
    return @intCast(requested);
}
