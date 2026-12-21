//! Unit tests for `src/engine/server/connection.zig` and the limit wiring.

const std = @import("std");
const connection = @import("../../src/engine/server/connection.zig");

test "split read storage bounds one wire frame by max_frame_bytes" {
    var conn: connection.Connection = .{};
    conn.max_frame_bytes = 256;
    try std.testing.expectEqual(@as(usize, 256), conn.split_storage().read.frame_buffer.len);
}
