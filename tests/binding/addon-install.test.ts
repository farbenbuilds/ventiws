// The loader cannot ask the build graph, so install-time targets and error text are pinned here.

import { expect, test, vi } from "vitest";
import { missingAddonMessage } from "../../src/binding/addon-error";
import type { HostLibc } from "../../src/binding/host-libc";
import { openAddon } from "../../src/binding/open";
import { runtimeName } from "../../src/binding/runtime";
import {
  addonTarget,
  bindingPackageName,
  BUNDLED_TARGETS,
  isBundledTarget,
  PUBLISHED_TARGETS,
  type AddonTarget,
} from "../../src/binding/target";

type TargetCase = readonly [string, string, HostLibc, AddonTarget | undefined];

const TARGET_CASES: readonly TargetCase[] = [
  ["linux", "x64", "gnu", "linux-x64-gnu"],
  ["linux", "x64", "musl", "linux-x64-musl"],
  ["linux", "arm64", "gnu", "linux-arm64-gnu"],
  ["linux", "arm64", "musl", undefined],
  ["darwin", "x64", "gnu", "darwin-x64"],
  ["darwin", "x64", "musl", "darwin-x64"],
  ["darwin", "arm64", "gnu", "darwin-arm64"],
  ["darwin", "arm64", "musl", "darwin-arm64"],
  ["win32", "x64", "gnu", "win32-x64"],
  ["win32", "x64", "musl", "win32-x64"],
  ["win32", "arm64", "gnu", undefined],
  ["freebsd", "x64", "gnu", undefined],
  ["aix", "ppc64", "gnu", undefined],
];

test.each(TARGET_CASES)("%s-%s-%s resolves to %s", (platform, arch, libc, expected) => {
  expect(addonTarget(platform, arch, libc)).toBe(expected);
});

test("the published target list names one suffix each and marks Windows as bundled", () => {
  expect(PUBLISHED_TARGETS).toEqual([
    "linux-x64-gnu",
    "linux-arm64-gnu",
    "linux-x64-musl",
    "darwin-x64",
    "darwin-arm64",
    "win32-x64",
  ]);
  expect(BUNDLED_TARGETS).toEqual(["win32-x64"]);
  expect(PUBLISHED_TARGETS.filter((target) => isBundledTarget(target))).toEqual(BUNDLED_TARGETS);

  for (const target of PUBLISHED_TARGETS) {
    expect(bindingPackageName(target)).toBe(`@ventiws/binding-${target}`);
  }
});

type MissingCase = readonly [
  name: string,
  root: string | undefined,
  platform: string,
  arch: string,
  target: AddonTarget | undefined,
  must: readonly string[],
  mustNot?: readonly string[],
];

const MISSING_CASES: readonly MissingCase[] = [
  [
    "an installed target that npm skipped",
    "/opt/app/node_modules/ventiws",
    "linux",
    "x64",
    "linux-x64-gnu",
    ["linux-x64-gnu", "/opt/app/node_modules/ventiws", "optional dependency", "pnpm build:binding"],
  ],
  [
    "a broken package layout",
    undefined,
    "linux",
    "x64",
    "linux-x64-gnu",
    ["Reinstalling"],
    ["pnpm build:binding"],
  ],
  [
    "an unpublished platform",
    "/opt/app/node_modules/ventiws",
    "freebsd",
    "x64",
    undefined,
    ["freebsd-x64", "win32-x64", "pnpm build:binding"],
  ],
];

for (const [name, root, platform, arch, target, must, mustNot] of MISSING_CASES) {
  test(`the missing-addon message explains ${name}`, () => {
    const message = missingAddonMessage(root, platform, arch, target, PUBLISHED_TARGETS);

    for (const text of must) expect(message).toContain(text);

    for (const text of mustNot ?? []) expect(message).not.toContain(text);
  });
}

test("a Bun host is pointed at bun install", () => {
  const message = missingAddonMessage(
    "/app/node_modules/ventiws",
    "linux",
    "x64",
    "linux-x64-gnu",
    PUBLISHED_TARGETS,
    "bun",
  );

  expect(message).toContain("bun install");
});

test("the opener goes through require, not dlopen", () => {
  const dlopen = vi.spyOn(process, "dlopen");

  try {
    expect(() => openAddon("/nonexistent/ventiws-test.node")).toThrow(
      expect.objectContaining({ code: "MODULE_NOT_FOUND" }),
    );
    expect(dlopen).not.toHaveBeenCalled();
  } finally {
    dlopen.mockRestore();
  }
});

test("runtime detection reads both Bun signals", () => {
  expect(runtimeName()).toBe("node");

  vi.stubGlobal("Bun", { version: "1.2.0" });

  try {
    expect(runtimeName()).toBe("bun");
  } finally {
    vi.unstubAllGlobals();
  }

  process.versions.bun = "1.2.0";

  try {
    expect(runtimeName()).toBe("bun");
  } finally {
    delete process.versions.bun;
  }
});
