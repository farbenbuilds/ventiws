//! Lifecycle and accounting helpers for the per-connection outbound queue.

const std = @import("std");
const write_queue = @import("write_queue.zig");

pub fn pending_bytes(queue: *write_queue.Outbox, io: std.Io) usize {
    queue.mutex.lockUncancelable(io);
    defer queue.mutex.unlock(io);
    return queue.buffered_bytes;
}

pub fn stop(queue: *write_queue.Outbox, io: std.Io) void {
    queue.mutex.lockUncancelable(io);
    defer queue.mutex.unlock(io);
    queue.stopping = true;
    queue.condition.broadcast(io);
}

pub fn discard(queue: *write_queue.Outbox, io: std.Io) usize {
    queue.mutex.lockUncancelable(io);
    defer queue.mutex.unlock(io);
    const dropped = queue.count;
    queue.head = 0;
    queue.tail = 0;
    queue.count = 0;
    queue.buffered_bytes = 0;
    queue.generation = 0;
    queue.stopping = false;
    queue.close_requested = false;
    queue.close_reason_len = 0;
    return dropped;
}

pub fn reset(queue: *write_queue.Outbox, io: std.Io) void {
    _ = discard(queue, io);
}
