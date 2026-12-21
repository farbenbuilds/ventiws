//! Native server lifecycle: create, listen, close, finalize. Create and finalize run on
//! the Node main thread and own every allocation; the engine event loop runs on its own
//! thread, is started by `listen`, and is stopped by a state change the accept loop polls.
//! The last event an engine thread emits is `server_closed`, and finalize joins that
//! thread and refuses to free anything while events are queued.

const std = @import("std");
const napi = @import("napi-zig");
const cleanup = @import("server_cleanup.zig");
const connections = @import("connections.zig");
const instance = @import("instance.zig");
const options = @import("options.zig");
const ports = @import("ports.zig");

/// Builds the engine server around an already-trusted configuration.
pub fn create(config: options.ServerConfig, dispatch: napi.Callback, env: napi.Env) !u40 {
    const handle = try instance.servers.claim();
    errdefer instance.servers.retire(handle);

    const target = try std.heap.smp_allocator.create(instance.Instance);
    errdefer std.heap.smp_allocator.destroy(target);

    target.* = .{
        .config = config,
        .io = std.Io.Threaded.init(std.heap.smp_allocator, .{}),
        .handle = handle,
        .env = env.handle,
    };
    errdefer target.io.deinit();
    try target.channel.open(env, dispatch);
    errdefer target.channel.close();

    try cleanup.register(env, target);
    errdefer cleanup.remove(target);

    instance.servers.publish(handle, target, env.handle);
    return handle.to_int();
}

/// Binds the listener and starts the engine thread. Binding happens on the main
/// thread so an address conflict is a typed error from `listen`.
pub fn listen(target: *instance.Instance) !void {
    if (target.state.load(.acquire) != .created) return error.InvalidServerState;
    const info = target.config.listen;
    const address = std.Io.net.IpAddress.parse(info.host_slice(), info.port) catch
        return error.InvalidHost;
    var listener = address.listen(target.io.io(), .{
        .kernel_backlog = info.backlog,
        .reuse_address = true,
    }) catch |err| return err;
    target.bound_port = ports.bound_port(listener.socket.handle) orelse info.port;
    target.listener = listener;
    target.state.store(.listening, .release);
    target.runner = std.Thread.spawn(.{}, run_engine, .{target}) catch |err| {
        target.state.store(.created, .release);
        target.listener = null;
        listener.deinit(target.io.io());
        return err;
    };
}

/// Requests shutdown. Completion arrives as a `server_closed` event.
pub fn close(target: *instance.Instance) !void {
    switch (target.state.load(.acquire)) {
        .created => {
            if (target.state.cmpxchgStrong(.created, .closed, .acq_rel, .acquire) != null) {
                return error.InvalidServerState;
            }
            _ = target.emit_shutdown(.{
                .kind = .server_closed,
                .server = target.handle.to_int(),
            });
        },
        .listening => {
            if (target.state.cmpxchgStrong(.listening, .closing, .acq_rel, .acquire) != null) {
                return error.InvalidServerState;
            }
        },
        .closing, .closed => return error.InvalidServerState,
    }
}

/// Joins the engine thread and releases every native resource.
pub fn finalize(target: *instance.Instance) !void {
    if (target.state.load(.acquire) != .closed) return error.ServerNotClosed;
    if (target.runner) |runner| {
        runner.join();
        target.runner = null;
    }
    if (target.channel.pending() != 0) return error.EventsPending;

    cleanup.remove(target);
    cleanup.destroy(target);
}

fn run_engine(target: *instance.Instance) void {
    const acquired = target.channel.acquire();
    _ = target.emit_event(.{
        .kind = .listening,
        .server = target.handle.to_int(),
        .code = target.bound_port,
    });
    connections.run(target);
    target.state.store(.closed, .release);
    _ = target.emit_shutdown(.{
        .kind = .server_closed,
        .server = target.handle.to_int(),
    });
    if (acquired) target.channel.release();
}
