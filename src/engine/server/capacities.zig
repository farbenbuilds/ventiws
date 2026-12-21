//! Compile-time capacities baked into the engine application type, which rejects a runtime configuration that disagrees.

/// Concurrent connections per server. The per-connection footprint is dominated by the message slab and the write queue, so this is the main memory knob and is kept deliberately modest.
pub const connection_capacity: u32 = 128;

/// Largest message the engine accepts or produces, in either direction. 64 KiB is where RFC 6455's suite needs it: group 1 delivers 65535- and 65536-byte payloads and `zslay` closes all six with 1009. This is the engine route's ceiling, not the public surface's, whose codec sizes per connection from `maxPayload`.
pub const message_capacity: u32 = 64 * 1024;

/// Largest single frame, which can never exceed a message and so tracks it.
pub const frame_capacity: u32 = message_capacity;

/// Outbound payload slots staged per server; slot bytes equal the trusted message cap.
pub const payload_slots: usize = 8;

/// Inbound slots, deliberately deeper than the outbound ring: an outbound payload is taken
/// by the `pump` that staged it, while an inbound one waits for the main thread. The depth is
/// the burst budget -- the engine cannot stop reading once a consumer falls behind. At the
/// 64 KiB message cap that is 4 MiB per server; the excess is `serverDroppedMessages`.
pub const inbound_slots: usize = 64;

/// Headroom above the message cap for the write queue, which holds a maximum-size frame *plus* its header: sized equal to `message_capacity` the frame fills the queue before the header lands, `send` fails, and the payload disappears. At 128 connections this is 8 MiB per server, the dominant term after the message slab.
pub const write_queue_headroom: u32 = 64 * 1024;
pub const write_queue_capacity: u32 = message_capacity + write_queue_headroom;

/// Largest request body, on HTTP/1.1 and per HTTP/2 stream alike. A WebSocket upgrade never carries one, so this only sizes the request buffer and the narrowed HTTP/2 stream.
pub const body_capacity: u32 = 4 * 1024;

/// Inactivity timeout the application type is compiled with. Zero leaves the engine's sweeper unstarted, and `ws` has no idle timeout, so there is nothing to match.
pub const idle_timeout_ms: u64 = 0;

/// Fixed storage limits for host and route path; the extra byte holds the NUL sentinel the engine's `[]const u8` listeners expect.
pub const host_capacity = 254;
pub const path_capacity = 256;

/// RFC 6455 section 5.5 caps a control frame at 125 bytes, so a close frame must always fit the frame cap.
pub const min_frame_bytes: u32 = 125;
pub const max_port: u32 = 65_535;
pub const max_backlog: u32 = 65_535;

/// Per-connection transport buffers for one Tachyon stream. Fixed so no connection allocates.
pub const transport_read_capacity: usize = 16 * 1024;
pub const transport_write_capacity: usize = 16 * 1024;
/// Write-half composition storage, disjoint from the stream's writer buffer.
pub const connection_write_capacity: usize = 16 * 1024;
/// Upgrade request head; RFC 6455 requires no larger bound for a WebSocket handshake.
pub const head_capacity: usize = 16 * 1024;
/// Close payload buffer, two code octets plus a 123-byte UTF-8 reason.
pub const close_capacity: usize = 125;
/// Write composition buffer; must exceed the 14-byte maximum frame header.
pub const compose_capacity: usize = 32;
/// RFC 7692 compressed output for one message, sized by Tachyon's loose upper bound.
pub const compressed_capacity: usize = 96 * 1024;
/// Transmit queue nodes for automatic close and pong replies plus application frames.
pub const tx_node_count: usize = 4;
