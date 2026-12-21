//! The inbound message path for one server slot: stage the parsed payload, or count
//! why it was not staged. Connection threads serialize on `events_lock`, which keeps
//! the event ring single-producer and the inbound ring in FIFO order.

const payload = @import("../socket/payload.zig");
const queues = @import("../socket/queues.zig");
const instance = @import("instance.zig");

/// **A paused connection drops here, a real divergence from `ws`.** `ws.pause()` pauses the
/// socket so the bytes stay in the kernel receive buffer, and Tachyon has no per-connection
/// read pause; withholding the wakeup would leave the payload in a ring shared by every
/// connection, starving them for one paused peer. Every drop is counted.
pub fn on_message(
    target: *instance.Instance,
    index: u32,
    generation: u32,
    bytes: []const u8,
    kind: payload.Kind,
) void {
    const io = target.io.io();
    target.events_lock.lockUncancelable(io);
    defer target.events_lock.unlock(io);
    if (target.sockets.is_paused(index)) {
        queues.count_dropped(&target.sockets);
        return;
    }
    if (!target.channel.can_emit()) {
        queues.count_dropped(&target.sockets);
        return;
    }
    const live = target.slab.generation_at(index) orelse return;
    if (live != generation) return;
    const sequence = queues.stage_inbound(&target.sockets, index, generation, kind, bytes) orelse
        return;
    if (!target.channel.emit(.{
        .kind = .connection_message,
        .server = target.handle.to_int(),
        .index = index,
        .generation = generation,
        .code = @intCast(bytes.len),
        .sequence = @truncate(sequence),
    })) {
        // Cannot be released out of FIFO order; the close purge owns it.
        queues.count_dropped(&target.sockets);
    }
}
