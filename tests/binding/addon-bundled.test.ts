// Windows x64 ships inside the main package's dist, so its path resolution and
// missing-addon message must not point at a nonexistent optional binding package.

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { missingAddonMessage } from "../../src/binding/addon-error";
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
