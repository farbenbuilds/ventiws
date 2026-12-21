const std = @import("std");
const napi_zig = @import("napi_zig");
const default_target = @import("targets/default.zig");
const platforms = @import("platforms.zig");
const testing = @import("testing.zig");
const vendor = @import("vendor.zig");

/// Wires the published codec-only addon, the development engine addon, build metadata,
/// and the Zig unit tests.
pub fn inject(b: *std.Build) void {
    const target = b.standardTargetOptions(.{ .default_target = default_target.query(b) });
    const optimize = b.standardOptimizeOption(.{});

    const napi_dep = b.dependency("napi_zig", .{});
    const engine_dep = vendor.engine_dependency(b, target, optimize);
    const tachyon = engine_dep.module("tachyon");

    const version = vendor.engine_version(b, engine_dep);
    const public_options = options_module(b, version, false);
    const engine_options = options_module(b, version, true);

    napi_zig.addLib(b, napi_dep, .{
        .name = "ventiws",
        .root = b.path("src/lib.zig"),
        .target = target,
        .optimize = optimize,
        .imports = &.{
            .{ .name = "tachyon", .module = tachyon },
            .{ .name = "build_options", .module = public_options },
        },
        // The npm config only takes effect under `-Dnpm=true`, which the release build
        // adds. It is what cross-compiles the addon per platform and scaffolds the
        // `@ventiws/binding-*` packages, so the per-platform artifact is a build-graph
        // decision rather than something the loader and a workflow agree on by hand.
        // `dts` stays `.none` because TypeScript owns the published types; the loader
        // the toolchain would generate here is also not the one that ships.
        .npm = .{
            .scope = platforms.scope,
            .description = "A drop-in replacement for ws for Node.js, built on the first-party Tachyon Zig engine via napi-zig.",
            .license = "MIT",
            .repository = "farbenbuilds/ventiws",
            .platforms = platforms.resolve(b),
        },
    });
    // Upstream napi-zig hardcodes ReleaseFast for its npm cross-compiles; re-apply the
    // optimize mode the build was asked for so a release shard stays ReleaseSafe.
    apply_optimize(b, optimize);

    // The engine addon is a development, test, and benchmark artifact. A release builds
    // only the codec addon, so the engine route never enters a shard.
    const with_engine = b.option(
        bool,
        "engine-addon",
        "Build the development `ventiws-engine` addon alongside the codec addon",
    ) orelse true;
    if (with_engine) {
        napi_zig.addLib(b, napi_dep, .{
            .name = "ventiws-engine",
            .root = b.path("src/lib.zig"),
            .target = target,
            .optimize = optimize,
            .imports = &.{
                .{ .name = "tachyon", .module = tachyon },
                .{ .name = "build_options", .module = engine_options },
            },
        });
    }

    testing.inject(b, .{
        .napi = napi_dep,
        .tachyon = tachyon,
        .options = engine_options,
        .target = target,
        .optimize = optimize,
    });
}

/// Upstream napi-zig's npm cross-compile path ignores `options.optimize`, so the
/// generated platform artifacts are corrected to the requested mode here.
fn apply_optimize(b: *std.Build, optimize: std.lang.Optimize) void {
    for (b.getInstallStep().dependencies.items) |step| {
        const install = step.cast(std.Build.Step.InstallArtifact) orelse continue;
        if (!std.mem.eql(u8, install.artifact.name, "ventiws")) continue;
        install.artifact.root_module.optimize = optimize;
        if (optimize == .debug) install.artifact.root_module.strip = false;
    }
}

/// A build-options module per addon: the codec-only addon reports the engine absent, and
/// the engine addon reports it present, so `lib.zig` can gate its engine surface.
fn options_module(b: *std.Build, version: []const u8, engine: bool) *std.Build.Module {
    const options = b.addOptions();
    options.addOption([]const u8, "engine_version", version);
    options.addOption(bool, "engine", engine);
    // Tachyon is an HTTP/1.1 WebSocket engine; HTTP/3 has no implementation there.
    options.addOption(bool, "http3", false);
    return options.createModule();
}
