//! Turning a completed frame into an event, or into nothing. Deciding what a frame *meant*
//! is kept apart from consuming its bytes so each raises the error that actually happened.

const std = @import("std");
const tachyon = @import("tachyon");
const zslay = tachyon.zslay;
const events = @import("events.zig");
const receive = @import("receive.zig");

const Kind = events.Kind;

/// A fragment is not a message, so nothing is reported and the accumulator stays.
pub const Finished = union(enum) {
    /// A complete data message or control frame.
    event: receive.Decoded,
    /// A fragment. The accumulator stays and no event is produced.
    fragment,
};

/// Decides what a completed frame meant and releases the parser.
pub fn finish(comptime State: type, peer: *State) anyerror!Finished {
    const decoded = peer.conn.decoded_header orelse return error.ProtocolError;
    const opcode: zslay.Opcode = @fromBackingInt(@intCast(decoded.header.opcode));

    if (opcode.is_control()) return .{ .event = try finish_control(State, peer, opcode, decoded.payload_len) };
    // A frame with no payload never reached `consume`, so the opcode is recorded here too:
    // an empty text message would otherwise arrive with no opcode at all.
    if (opcode != .continuation) peer.message_opcode = opcode;
    if (!decoded.header.fin) {
        // Bound the fragments before the accumulator is released, so a caller that asked
        // for them can slice what was copied. Past the bound this is a policy failure and not
        // a protocol error: RFC 6455 does not forbid splitting a message further.
        peer.note_fragment() catch return error.TooManyFragments;
        try peer.conn.complete_frame();
        return .fragment;
    }
    // The final frame is a piece too, which `ws` counts; the check above only saw interiors.
    peer.note_final() catch return error.TooManyFragments;

    if (peer.inflate.is_compressed()) try decompress(State, peer);
    const message_opcode = peer.message_opcode orelse return error.ProtocolError;
    const payload = peer.message.written();
    // A message ending mid-sequence is invalid although every byte was in range, which a
    // byte-wise validator cannot see; this is what `skipUTF8Validation` turns off.
    if (message_opcode == .text and peer.validate_utf8 and !valid_text(State, peer, payload)) {
        return error.InvalidUtf8;
    }
    // The inflate state belongs to the message that just ended: kept, the next compressed
    // message inflates this one's staged bytes instead of its own.
    peer.inflate.clear();
    peer.message.clear();
    peer.message_opcode = null;
    peer.utf8_state = .{};
    try peer.conn.complete_frame();
    return .{ .event = .{ .kind = if (message_opcode == .text) .text else .binary, .payload = payload } };
}

/// An uncompressed message was fed to the incremental validator chunk by chunk and only
/// needs its sequence closed; a compressed one was staged, so its inflated bytes are the
/// first the validator sees.
fn valid_text(comptime State: type, peer: *State, payload: []const u8) bool {
    if (peer.inflate.is_compressed()) return tachyon.is_valid_utf8(payload);
    peer.utf8_state.finish() catch return false;
    return true;
}

/// `maxPayload` bounds the *delivered* message, so a peer inflating a small payload to a
/// large one is a 1009 rather than an allocation.
fn decompress(comptime State: type, peer: *State) !void {
    const plain = try peer.inflate.inflate(&peer.message, peer.max_message_bytes);
    peer.message.length = plain.len;
}

/// A control frame is never fragmented and never exceeds 125 bytes, so one buffer serves all three opcodes.
fn finish_control(comptime State: type, peer: *State, opcode: zslay.Opcode, payload_len: u64) !receive.Decoded {
    const payload = peer.control[0..@intCast(payload_len)];
    if (opcode == .close) try validate_close(payload, peer.validate_utf8);
    const kind: Kind = if (opcode == .ping) .ping else if (opcode == .pong) .pong else .close;
    try peer.conn.complete_frame();
    return .{
        .kind = kind,
        // Only a close payload splits into code and reason; a ping or pong carries its bytes whole.
        .code = if (kind == .close) close_code(payload) else 0,
        .payload = if (kind == .close) close_reason(payload) else payload,
    };
}

/// An empty close payload means no status, which `ws` reports as 1005; the event uses 0.
fn close_code(payload: []const u8) u16 {
    if (payload.len < 2) return 0;
    return std.mem.readInt(u16, payload[0..2][0..2], .big);
}

fn close_reason(payload: []const u8) []const u8 {
    if (payload.len < 2) return payload[0..0];
    return payload[2..];
}

/// The three close-payload faults. `zslay` validates all three but reports two of them
/// as one `ProtocolError`, so both the length and the code are checked here first; the
/// order is the one `ws` uses at `node_modules/ws/lib/receiver.js`. `validate_utf8` is
/// `ws`'s `skipUTF8Validation`, which skips only the reason's UTF-8 pass.
fn validate_close(payload: []const u8, validate_utf8: bool) !void {
    if (payload.len == 0) return;
    if (payload.len == 1) return error.InvalidControlPayloadLength;
    if (!tachyon.is_valid_close_code(close_code(payload))) return error.InvalidCloseCode;
    if (!validate_utf8) return;
    tachyon.validate_close_payload(payload) catch |err| {
        return if (err == error.InvalidUtf8) error.InvalidUtf8 else error.ProtocolError;
    };
}
