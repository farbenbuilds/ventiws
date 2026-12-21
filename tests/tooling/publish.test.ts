// `stage-publish.mjs` gates a release against the platform set a runner actually built.
// Windows x64 is audited like the others but bundled into the main package, not published
// as a new separate package.

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const STAGE_SCRIPT = fileURLToPath(new URL("../../scripts/stage-publish.mjs", import.meta.url));
const SCOPE = "@ventiws";
const VERSION = "9.9.9";
const BINDING = "binding-";

type PlatformsManifest = {
  readonly platforms: readonly string[];
  readonly bundled: readonly string[];
};

type StagedManifest = {
  readonly files?: readonly string[];
  readonly version?: string;
  readonly scripts?: Readonly<Record<string, string>>;
  readonly optionalDependencies?: Readonly<Record<string, string>>;
};

const platforms: PlatformsManifest = JSON.parse(
  readFileSync(new URL("../../src/builds/platforms.json", import.meta.url), "utf8"),
);

const TARGETS = platforms.platforms;
const PACKAGED = TARGETS.filter((target) => !platforms.bundled.includes(target)).sort();

/// A tree shaped like the publish job assembles it: the scaffolded manifest, one directory
/// per built platform, and the bundle `tsdown` produced. `built` is how a failed shard looks.
function scaffold(built: readonly string[] = TARGETS): string {
  const root = mkdtempSync(join(tmpdir(), "ventiws-stage-"));
  const stage = join(root, "npm", "ventiws");
  writeFileSync(
    join(root, "package.json"),
    JSON.stringify({ name: "ventiws", version: VERSION, files: ["dist"], scripts: { build: "x" } }),
  );
  mkdirSync(join(root, "dist"), { recursive: true });
  writeFileSync(join(root, "dist", "index.mjs"), "export {};\n");
  // npm force-includes these from the packed directory, so the stage copies them.
  writeFileSync(join(root, "README.md"), "# ventiws\n");
  writeFileSync(join(root, "LICENSE"), "MIT\n");
  mkdirSync(join(stage, SCOPE), { recursive: true });
  // A shard's scaffold names only its own platform; the gate must not learn the set here.
  writeFileSync(join(stage, "package.json"), JSON.stringify({ name: "ventiws" }));

  for (const target of built) {
    const dir = join(stage, SCOPE, `${BINDING}${target}`);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "package.json"), "{}");
    writeFileSync(join(dir, "ventiws.node"), "not a real addon");
  }

  return root;
}

function runStage(root: string) {
  const result = spawnSync(process.execPath, [STAGE_SCRIPT], { cwd: root, stdio: "pipe" });

  return { code: result.status ?? 1, out: `${result.stdout}${result.stderr}` };
}

function stagedManifest(root: string): StagedManifest {
  const manifest: StagedManifest = JSON.parse(
    readFileSync(join(root, "npm", "ventiws", "package.json"), "utf8"),
  );

  return manifest;
}

test("a complete tree bundles Windows and stages only the five optional bindings", () => {
  const root = scaffold();
  expect(runStage(root).code).toBe(0);
  const manifest = stagedManifest(root);
  const staged = join(root, "npm", "ventiws");
  expect(manifest.version).toBe(VERSION);
  expect(manifest.files).toEqual(["dist"]);
  expect(manifest.scripts).toBeUndefined();
  expect(Object.keys(manifest.optionalDependencies ?? {}).sort()).toEqual(
    PACKAGED.map((target) => `${SCOPE}/${BINDING}${target}`),
  );
  expect(PACKAGED).toHaveLength(5);
  expect(Object.keys(manifest.optionalDependencies ?? {})).toHaveLength(5);
  expect(manifest.optionalDependencies?.[`${SCOPE}/${BINDING}win32-x64`]).toBeUndefined();

  for (const target of PACKAGED)
    expect(manifest.optionalDependencies?.[`${SCOPE}/${BINDING}${target}`]).toBe(VERSION);

  expect(readFileSync(join(staged, "dist", "ventiws-win32-x64.node"), "utf8")).toBe(
    "not a real addon",
  );
  expect(existsSync(join(staged, SCOPE, `${BINDING}win32-x64`))).toBe(false);

  for (const file of ["binding.js", "index.js"]) expect(existsSync(join(staged, file))).toBe(false);

  for (const file of ["dist/index.mjs", "README.md", "LICENSE"])
    expect(existsSync(join(staged, file))).toBe(true);
});

const FAILURES: ReadonlyArray<readonly [string, readonly string[], readonly string[]]> = [
  [
    "a failed shard stops the release",
    TARGETS.slice(0, -1),
    [`binding-${TARGETS.at(-1)}`, "declared but not built"],
  ],
  ["a platform nobody declared is refused", [...TARGETS, "freebsd-x64"], ["freebsd-x64"]],
];

test.each(FAILURES)("%s", (_name, built, needles) => {
  const result = runStage(scaffold(built));
  expect(result.code).not.toBe(0);

  for (const needle of needles) expect(result.out).toContain(needle);
});

test("a directory whose compile produced no addon is refused", () => {
  const root = scaffold();
  rmSync(join(root, "npm", "ventiws", SCOPE, `${BINDING}${TARGETS[0]}`, "ventiws.node"));
  const result = runStage(root);
  expect(result.code).not.toBe(0);
  expect(result.out).toContain("ventiws.node");
});

test("a missing Windows addon is refused before it can be bundled", () => {
  const root = scaffold();
  rmSync(join(root, "npm", "ventiws", SCOPE, `${BINDING}win32-x64`, "ventiws.node"));
  const result = runStage(root);
  expect(result.code).not.toBe(0);
  expect(result.out).toContain("binding-win32-x64");
  expect(result.out).toContain("ventiws.node");
});
