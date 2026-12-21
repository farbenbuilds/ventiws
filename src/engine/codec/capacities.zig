/// Live codecs at once, a hard limit rather than a hint: `create` reports the table full, and a slot is a word pair, so the table costs 16 bytes per codec while a message buffer is charged to its connection.
pub const codec_capacity: usize = 1024;

/// Ceiling on `maxPayload`, not a buffer: buffers are runtime-sized, so only the number width bounds this, and it is deliberately not the engine route's startup slab. `engineLimits` reports it as `maxPayloadBytes` and that one as `messageBytes`.
pub const max_message_bytes: usize = 0xffff_ffff;

/// Reassembly allocation before a peer has sent anything: 8 KiB covers a chat message and one 64 KiB read, and being too small only costs logarithmic reallocations while being too large costs the floor on every connection.
pub const message_floor: usize = 8 * 1024;

/// Outbound frame allocation before a frame is written, below the message floor because a frame is written whole and the first `encode` sizes the buffer to it.
pub const outbound_floor: usize = 1024;

/// Control events a codec may hold at once. Eight covers one 64 KiB socket read, Node's default high-water mark, and a peer that overruns it gets backpressure rather than a dropped ping.
pub const control_slots: usize = 8;

/// Ceiling on `maxFragments`, reported as `engineLimits().maxFragments`: the default stays
/// `ws`'s 16384, so a peer above it is still a 1008, while 65537 lets the Autobahn
/// 4 MiB / 64-byte case (65536 frames plus a possible empty final frame) opt in. A ceiling,
/// not a reservation: the boundary list grows from `fragments.initial_boundaries`.
pub const max_fragments: usize = 65_537;
