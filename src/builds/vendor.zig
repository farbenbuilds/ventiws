const std = @import("std");

const EngineManifest = struct {
    version: []const u8,
};

/// Configures the Tachyon dependency for the resolved build target. Tachyon
/// owns its zslay pin and its engine module, so the build graph carries one
/// copy rather than a second direct dependency.
pub fn engine_dependency(
    b: *std.Build,
    target: std.Build.ResolvedTarget,
    optimize: std.lang.Optimize,
) *std.Build.Dependency {
    return b.dependency("tachyon", .{
        .target = target,
        .optimize = optimize,
    });
}

/// Reads the pinned engine version from the dependency manifest.
pub fn engine_version(b: *std.Build, engine_dep: *std.Build.Dependency) []const u8 {
    const manifest_path = engine_dep.builder.root.joinString(b.allocator, "build.zig.zon") catch
        @panic("out of memory");
    const source = std.Io.Dir.cwd().readFileAlloc(
        b.graph.io,
        manifest_path,
        b.allocator,
        .limited(64 * 1024),
    ) catch @panic("cannot read the Tachyon manifest");
    var diagnostics: std.zon.parse.Diagnostics = undefined;
    const source_z = b.allocator.allocSentinel(u8, source.len, 0) catch @panic("out of memory");
    @memcpy(source_z, source);
    source_z[source.len] = 0;
    const manifest = std.zon.parse.fromSlice(
        EngineManifest,
        .{
            .gpa = b.allocator,
            .arena = b.allocator,
            .source = source_z,
            .diagnostics = &diagnostics,
            .ignore_unknown_fields = true,
        },
    ) catch @panic("cannot parse the Tachyon manifest");
    return manifest.version;
}
