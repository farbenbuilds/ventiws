//! Unit tests for `src/engine/server/accept.zig` and the resolved bound port.

const std = @import("std");
const accept = @import("../../src/engine/server/accept.zig");

const io = std.testing.io;

test "a listener bound to port zero reports its resolved port" {
    var address = try std.Io.net.IpAddress.parse("127.0.0.1", 0);
    var listener = try address.listen(io, .{ .reuse_address = true });
    defer listener.deinit(io);

    try std.testing.expect(listener.socket.address.getPort() != 0);
}

test "accept.next reports idle when no client is waiting" {
    var address = try std.Io.net.IpAddress.parse("127.0.0.1", 0);
    var listener = try address.listen(io, .{ .reuse_address = true });
    defer listener.deinit(io);

    try std.testing.expect(accept.next(io, &listener) == .idle);
}

test "accept.next accepts a loopback connection" {
    var address = try std.Io.net.IpAddress.parse("127.0.0.1", 0);
    var listener = try address.listen(io, .{ .reuse_address = true });
    defer listener.deinit(io);

    var target = listener.socket.address;
    const client = try target.connect(io, .{ .mode = .stream });
    defer client.close(io);

    switch (accept.next(io, &listener)) {
        .accepted => |stream| {
            defer stream.close(io);
            var write_buffer: [16]u8 = undefined;
            var writer = client.writer(io, &write_buffer);
            try writer.interface.writeAll("ping");
            try writer.interface.flush();

            var read_buffer: [16]u8 = undefined;
            var reader = stream.reader(io, &read_buffer);
            var received: [4]u8 = undefined;
            try reader.interface.readSliceAll(&received);
            try std.testing.expectEqualStrings("ping", &received);
        },
        else => return error.TestExpectedAccepted,
    }
}
