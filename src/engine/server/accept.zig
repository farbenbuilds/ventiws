//! Listener wait and accept for the engine thread: `poll` on POSIX and a
//! cancelable accept-versus-tick race on Windows, which has no `poll`.

const std = @import("std");
const builtin = @import("builtin");

const wait_ms: u32 = 20;

pub const Step = union(enum) {
    accepted: std.Io.net.Stream,
    idle,
    stop,
};

pub fn next(io: std.Io, listener: *std.Io.net.Server) Step {
    return switch (builtin.os.tag) {
        .windows => accept_windows(io, listener),
        else => accept_posix(io, listener),
    };
}

fn accept_posix(io: std.Io, listener: *std.Io.net.Server) Step {
    var fds = [_]std.posix.pollfd{.{
        .fd = listener.socket.handle,
        .events = std.posix.POLL.IN,
        .revents = 0,
    }};
    const ready = std.posix.poll(&fds, wait_ms) catch 0;
    if (ready == 0 or (fds[0].revents & std.posix.POLL.IN) == 0) return .idle;
    const stream = listener.accept(io) catch |err| switch (err) {
        error.ConnectionAborted, error.WouldBlock => return .idle,
        else => return .stop,
    };
    return .{ .accepted = stream };
}

const WindowsOutcome = union(enum) {
    accept: std.Io.net.Server.AcceptError!std.Io.net.Stream,
    tick: std.Io.Cancelable!void,
};

const Discard = struct {
    stream: ?std.Io.net.Stream = null,
    fatal: bool = false,
};

fn transient(err: std.Io.net.Server.AcceptError) bool {
    return switch (err) {
        error.Canceled, error.ConnectionAborted, error.WouldBlock => true,
        else => false,
    };
}

/// Races accept against the wait tick and cancels the loser so shutdown cannot
/// stall behind a blocking accept.
fn accept_windows(io: std.Io, listener: *std.Io.net.Server) Step {
    var storage: [2]WindowsOutcome = undefined;
    var select = std.Io.Select(WindowsOutcome).init(io, &storage);
    select.concurrent(.accept, std.Io.net.Server.accept, .{ listener, io }) catch return .stop;
    select.concurrent(.tick, tick_task, .{io}) catch {
        const discarded = discard(io, &select);
        if (discarded.stream) |stream| stream.close(io);
        return .stop;
    };
    const first = select.await() catch {
        const discarded = discard(io, &select);
        if (discarded.stream) |stream| stream.close(io);
        return .stop;
    };
    var accepted: ?std.Io.net.Stream = null;
    var fatal = false;
    switch (first) {
        .accept => |result| {
            if (result) |stream| {
                accepted = stream;
            } else |err| {
                if (!transient(err)) fatal = true;
            }
        },
        .tick => {},
    }
    const discarded = discard(io, &select);
    if (discarded.stream) |stream| {
        if (accepted) |existing| existing.close(io);
        accepted = stream;
    }
    if (fatal or discarded.fatal) {
        if (accepted) |stream| stream.close(io);
        return .stop;
    }
    return if (accepted) |stream| .{ .accepted = stream } else .idle;
}

fn tick_task(io: std.Io) std.Io.Cancelable!void {
    return std.Io.sleep(io, std.Io.Duration.fromMilliseconds(wait_ms), .awake);
}

/// Cancels both tasks and returns an accepted stream if accept finished before cancel.
fn discard(io: std.Io, select: *std.Io.Select(WindowsOutcome)) Discard {
    var discarded: Discard = .{};
    while (select.cancel()) |outcome| switch (outcome) {
        .accept => |result| {
            if (result) |stream| {
                if (discarded.stream) |existing| existing.close(io);
                discarded.stream = stream;
            } else |err| {
                if (!transient(err)) discarded.fatal = true;
            }
        },
        .tick => {},
    };
    return discarded;
}
