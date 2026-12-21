//! Unit tests for the per-connection outbound queue consumed by the writer thread.

const std = @import("std");
const write_queue = @import("../../src/engine/server/write_queue.zig");

const io = std.testing.io;

test "enqueue and wait preserve order, kind, and generation" {
    var storage: [write_queue.storage_bytes]u8 = undefined;
    var queue: write_queue.Outbox = .{ .bytes = &storage };
    queue.start(io, 7);
    defer queue.reset(io);

    try queue.enqueue(io, .text, 7, "hi");
    try queue.enqueue(io, .binary, 7, &.{ 1, 2 });

    const first = queue.wait(io);
    try std.testing.expect(first == .item);
    try std.testing.expectEqual(.text, first.item.kind);
    try std.testing.expectEqual(@as(u32, 7), first.item.generation);
    try std.testing.expectEqualStrings("hi", first.item.bytes);
    queue.complete_item(io);

    const second = queue.wait(io);
    try std.testing.expect(second == .item);
    try std.testing.expectEqual(.binary, second.item.kind);
    try std.testing.expectEqualSlices(u8, &.{ 1, 2 }, second.item.bytes);
    queue.complete_item(io);
}

test "the queue is bounded and frees a slot only on completion" {
    var storage: [write_queue.storage_bytes]u8 = undefined;
    var queue: write_queue.Outbox = .{ .bytes = &storage };
    queue.start(io, 1);
    defer queue.reset(io);

    for (0..write_queue.slot_count) |index| {
        try queue.enqueue(io, .text, 1, &.{@intCast(index)});
    }
    try std.testing.expectError(error.QueueFull, queue.enqueue(io, .text, 1, "x"));

    const head = queue.wait(io);
    try std.testing.expect(head == .item);
    try std.testing.expectError(error.QueueFull, queue.enqueue(io, .text, 1, "y"));
    queue.complete_item(io);
    try queue.enqueue(io, .text, 1, "y");
}

test "stale generations are refused and stop ends the wait" {
    var storage: [write_queue.storage_bytes]u8 = undefined;
    var queue: write_queue.Outbox = .{ .bytes = &storage };
    queue.start(io, 3);
    defer queue.reset(io);

    try std.testing.expectError(error.Closed, queue.enqueue(io, .text, 2, "stale"));
    queue.request_close(io, 2, 1000, "stale");
    queue.stop(io);
    try std.testing.expect(queue.wait(io) == .stop);
    try std.testing.expectError(error.Closed, queue.enqueue(io, .text, 3, "after stop"));
}

test "a close request drains queued data first" {
    var storage: [write_queue.storage_bytes]u8 = undefined;
    var queue: write_queue.Outbox = .{ .bytes = &storage };
    queue.start(io, 4);
    defer queue.reset(io);

    try queue.enqueue(io, .text, 4, "first");
    queue.request_close(io, 4, 1000, "bye");

    const item = queue.wait(io);
    try std.testing.expect(item == .item);
    queue.complete_item(io);

    const close = queue.wait(io);
    try std.testing.expect(close == .close);
    try std.testing.expectEqual(@as(u16, 1000), close.close.code);
    try std.testing.expectEqualStrings("bye", close.close.reason);
    queue.complete_close(io);
    queue.stop(io);
    try std.testing.expect(queue.wait(io) == .stop);
}
