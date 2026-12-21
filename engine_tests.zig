//! Zig unit test entry point. The suites live under the repository root `tests/`
//! tree, aggregated by `tests/root.zig`; `src/builds/testing.zig` compiles this
//! root so module-relative imports reach `src/`.

test {
    _ = @import("tests/root.zig");
}
