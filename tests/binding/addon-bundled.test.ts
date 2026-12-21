// Windows x64 ships inside the main package's dist, so its path resolution and
// missing-addon message must not point at a nonexistent optional binding package.

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { missingAddonMessage, unloadableAddonMessage } from "../../src/binding/addon-error";
import { installedAddonPath } from "../../src/binding/load";
import { BUNDLED_TARGETS, isBundledTarget, PUBLISHED_TARGETS } from "../../src/binding/target";

test("Windows x64 is the bundled target and its addon lives under dist", () => {
  expect(BUNDLED_TARGETS).toEqual(["win32-x64"]);
  expect(isBundledTarget("win32-x64")).toBe(true);
  expect(isBundledTarget("linux-x64-gnu")).toBe(false);

  const root = mkdtempSync(join(tmpdir(), "ventiws-bundled-"));

  try {
    expect(installedAddonPath(root, "win32-x64")).toBeUndefined();
    mkdirSync(join(root, "dist"));
    const addon = join(root, "dist", "ventiws-win32-x64.node");
    writeFileSync(addon, "test addon");
    expect(installedAddonPath(root, "win32-x64")).toBe(addon);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a missing bundled addon is described as bundled rather than optional", () => {
  const message = missingAddonMessage(
    "/opt/app/node_modules/ventiws",
    "win32",
    "x64",
    "win32-x64",
    PUBLISHED_TARGETS,
  );

  expect(message).toContain("win32-x64");
  expect(message).toContain("bundled");
  expect(message).toContain("pnpm build:binding");
  expect(message).not.toContain("optional dependency");
});

test("a Linux unloadable addon names libc and the optional binding", () => {
  const message = unloadableAddonMessage(
    "/opt/app/node_modules/@ventiws/binding-linux-x64-gnu/ventiws.node",
    "linux",
    "x64",
    "linux-x64-gnu",
  );

  expect(message).toContain("linux-x64-gnu");
  expect(message).toContain("libc");
  expect(message).toContain("optional binding");
  expect(message).toContain("pnpm build:binding");
});

test("Darwin and Windows unloadable messages omit libc wording", () => {
  const darwin = unloadableAddonMessage(
    "/opt/app/node_modules/@ventiws/binding-darwin-arm64/ventiws.node",
    "darwin",
    "arm64",
    "darwin-arm64",
  );

  const windows = unloadableAddonMessage(
    "/opt/app/node_modules/ventiws/dist/ventiws-win32-x64.node",
    "win32",
    "x64",
    "win32-x64",
  );

  expect(darwin).not.toContain("libc");
  expect(darwin).toContain("optional binding");
  expect(windows).not.toContain("libc");
});

test("a bundled Windows addon says reinstall and rebuild, not optional binding", () => {
  const message = unloadableAddonMessage(
    "/opt/app/node_modules/ventiws/dist/ventiws-win32-x64.node",
    "win32",
    "x64",
    "win32-x64",
  );

  expect(message).toContain("win32-x64");
  expect(message).toContain("bundled");
  expect(message).toContain("reinstall");
  expect(message).toContain("pnpm build:binding");
  expect(message).not.toContain("optional binding");
  expect(message).not.toContain("libc");
});

test("Bun hints follow the target: optional binding on Linux, bundled reinstall on Windows", () => {
  const linux = unloadableAddonMessage(
    "/opt/app/node_modules/@ventiws/binding-linux-x64-gnu/ventiws.node",
    "linux",
    "x64",
    "linux-x64-gnu",
    "bun",
  );

  const windows = unloadableAddonMessage(
    "/opt/app/node_modules/ventiws/dist/ventiws-win32-x64.node",
    "win32",
    "x64",
    "win32-x64",
    "bun",
  );

  expect(linux).toContain("Bun installs the optional binding with bun install.");
  expect(windows).toContain("bun install");
  expect(windows).not.toContain("optional binding");
});

test("an unloadable engine addon is described as a checkout build", () => {
  const message = unloadableAddonMessage(
    "/repo/zig-out/lib/ventiws-engine.node",
    "linux",
    "x64",
    undefined,
    "node",
    "engine",
  );

  expect(message).toContain("engine addon");
  expect(message).toContain("pnpm build:binding");
  expect(message).not.toContain("optional binding");
});
