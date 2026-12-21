//! Server-side HTTP upgrade over Tachyon's strict handshake and split halves.
//! The request is validated and the 101 is written only after storage checks.

const std = @import("std");
const tachyon = @import("tachyon");
const compression = @import("compression.zig");
const connection = @import("connection.zig");
const instance = @import("instance.zig");

/// Validates the request, negotiates permessage-deflate, and installs the split
/// halves on the connection. The transport must already be bound at its final address.
pub fn perform(target: *instance.Instance, conn: *connection.Connection) !void {
    conn.max_frame_bytes = target.config.limits.max_frame_bytes;
    const transport = if (conn.transport) |*value| value else return error.InvalidState;
    const reader = transport.reader();
    const writer = transport.writer();
    const incoming = tachyon.upgrade.incoming(reader, conn.head[0..]) catch
        return error.InvalidHandshake;
    if (!path_matches(incoming.request.head, target.config.path_slice())) return error.InvalidPath;

    var extensions = tachyon.handshake.Extensions{};
    if (target.config.limits.permessage_deflate) {
        extensions = tachyon.handshake.select_permessage_deflate_offers(incoming.request.offers, .{}) catch .{};
    }

    const config = tachyon.split.Config{
        .role = .server,
        .options = .{
            .auto_apply_mask = true,
            .auto_close = true,
            .auto_pong = true,
            .writev = true,
            .writev_threshold = 1024,
            .max_message_size = target.config.limits.max_message_bytes,
            .backpressure = null,
            .allow_rsv1 = extensions.permessage_deflate != null,
        },
    };
    const upgraded = incoming.upgrade_with_extensions(reader, writer, conn.split_storage(), config, extensions) catch
        return error.InvalidHandshake;

    if (extensions.permessage_deflate) |offer| {
        conn.codec = try compression.Codec.create(std.heap.smp_allocator, offer);
    }
    conn.collector = tachyon.split.FragmentCollectorRead.init(upgraded.websocket.read, conn.message_buffer[0..]) catch
        return error.InvalidHandshake;
    conn.writer = upgraded.websocket.write;
}

/// Matches the request target against the configured route path.
fn path_matches(head: []const u8, expected: [:0]const u8) bool {
    const parsed = std.http.Server.Request.Head.parse(head) catch return false;
    return std.mem.eql(u8, parsed.target, expected);
}
