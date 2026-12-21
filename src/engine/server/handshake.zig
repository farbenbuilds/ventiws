//! Server-side HTTP upgrade over Tachyon's strict handshake and split halves.
//! Validation, split construction, codec allocation, and collector setup all finish
//! before the 101 is written; invalid upgrades receive an HTTP error response.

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
    const incoming = tachyon.upgrade.incoming(reader, conn.head[0..]) catch |err| {
        reject_request(writer, err);
        return error.InvalidHandshake;
    };
    if (!path_matches(incoming.request.head, target.config.path_slice())) {
        reject(writer, 404, "Not Found", "");
        return error.InvalidPath;
    }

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
            // Tachyon's limit is exclusive; the session enforces the inclusive cap.
            .max_message_size = @as(usize, target.config.limits.max_message_bytes) + 1,
            .backpressure = null,
            .allow_rsv1 = extensions.permessage_deflate != null,
        },
    };
    var split = tachyon.after_handshake_split(reader, writer, conn.split_storage(), config) catch
        return error.InvalidHandshake;
    if (extensions.permessage_deflate != null) {
        const compressed = tachyon.max_compressed_len(target.config.limits.max_message_bytes) catch
            target.config.limits.max_message_bytes;
        if (compressed > target.config.limits.max_message_bytes) {
            split.write.set_max_message_size(compressed + 1);
        }
    }

    var codec: ?*compression.Codec = null;
    if (extensions.permessage_deflate) |offer| {
        codec = try compression.Codec.create(std.heap.smp_allocator, offer);
    }
    errdefer if (codec) |value| value.destroy(std.heap.smp_allocator);
    const collector = tachyon.split.FragmentCollectorRead.init(split.read, conn.message_buffer[0..]) catch
        return error.InvalidHandshake;

    tachyon.write_response_with_extensions(writer, incoming.request.key, extensions) catch
        return error.InvalidHandshake;
    writer.flush() catch return error.InvalidHandshake;
    conn.codec = codec;
    conn.collector = collector;
    conn.writer = split.write;
}

fn reject_request(writer: *std.Io.Writer, err: tachyon.WebSocketError) void {
    switch (err) {
        error.InvalidSecWebsocketVersion => reject(writer, 426, "Upgrade Required", "Sec-WebSocket-Version: 13\r\n"),
        error.BufferTooShort => reject(writer, 431, "Request Header Fields Too Large", ""),
        else => reject(writer, 400, "Bad Request", ""),
    }
}

fn reject(writer: *std.Io.Writer, status: u16, text: []const u8, extra: []const u8) void {
    writer.print(
        "HTTP/1.1 {d} {s}\r\n{s}Connection: close\r\nContent-Length: {d}\r\nContent-Type: text/plain\r\n\r\n{s}",
        .{ status, text, extra, text.len, text },
    ) catch return;
    writer.flush() catch {};
}

/// Matches the request target against the configured route path.
fn path_matches(head: []const u8, expected: [:0]const u8) bool {
    const parsed = std.http.Server.Request.Head.parse(head) catch return false;
    return std.mem.eql(u8, parsed.target, expected);
}
