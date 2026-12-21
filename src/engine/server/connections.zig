//! Accept loop and connection admission. One engine thread polls the listener,
//! claims a bounded slab slot, and hands the stream to a per-connection thread.

const std = @import("std");
const connection = @import("connection.zig");
const instance = @import("instance.zig");
const session = @import("session.zig");

/// Runs until the server leaves `listening`, then shuts down every connection.
pub fn run(target: *instance.Instance) void {
    const io = target.io.io();
    while (target.state.load(.acquire) == .listening) {
        const listener = if (target.listener) |*value| value else break;
        var fds = [_]std.posix.pollfd{.{
            .fd = listener.socket.handle,
            .events = std.posix.POLL.IN,
            .revents = 0,
        }};
        const ready = std.posix.poll(&fds, 20) catch 0;
        if (ready == 0 or (fds[0].revents & std.posix.POLL.IN) == 0) continue;
        const stream = listener.accept(io) catch |err| switch (err) {
            error.ConnectionAborted, error.WouldBlock => continue,
            else => break,
        };
        accept_one(target, io, stream);
    }
    close_all(target, io);
    if (target.listener) |*listener| {
        listener.deinit(io);
        target.listener = null;
    }
}

fn accept_one(target: *instance.Instance, io: std.Io, stream: std.Io.net.Stream) void {
    if (target.slab.count_active() >= target.config.limits.max_connections) {
        stream.close(io);
        return;
    }
    const handle = target.slab.acquire_free() catch {
        stream.close(io);
        return;
    };
    const conn = target.reserve_connection(handle.index) catch {
        _ = target.slab.release(handle.index);
        stream.close(io);
        return;
    };
    if (conn.thread) |thread| {
        thread.join();
        conn.thread = null;
    }
    // Attach before spawning so shutdown always observes an accepted stream.
    conn.attach_stream(io, stream);
    conn.thread = std.Thread.spawn(
        .{},
        session.serve,
        .{ target, handle.index, handle.generation, stream },
    ) catch {
        _ = conn.take_stream(io);
        _ = target.slab.release(handle.index);
        stream.close(io);
        return;
    };
}

fn close_all(target: *instance.Instance, io: std.Io) void {
    for (&target.connections) |*slot| {
        const conn = slot.load(.acquire) orelse continue;
        conn.shutdown_stream(io);
        if (conn.thread) |thread| {
            thread.join();
            conn.thread = null;
        }
    }
}
