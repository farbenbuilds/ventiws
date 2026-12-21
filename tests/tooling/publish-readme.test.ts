import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const stageScript = fileURLToPath(new URL("../../scripts/stage-publish.mjs", import.meta.url));

const { platforms, bundled }: { platforms: string[]; bundled: string[] } = JSON.parse(
  readFileSync(new URL("../../src/builds/platforms.json", import.meta.url), "utf8"),
);

const optional = platforms.filter((platform) => !bundled.includes(platform));

test("every optional binding ships the README and the packed main package bundles Windows", () => {
  const root = mkdtempSync(join(tmpdir(), "ventiws-publish-readme-"));
  const stage = join(root, "npm", "ventiws");
  const readme = "# ventiws release README\n";

  try {
    writeFileSync(
      join(root, "package.json"),
      JSON.stringify({ name: "ventiws", version: "9.9.9", files: ["dist"] }),
    );
    writeFileSync(join(root, "README.md"), readme);
    writeFileSync(join(root, "LICENSE"), "MIT\n");
    mkdirSync(join(root, "dist"));
    mkdirSync(join(stage, "@ventiws"), { recursive: true });
    writeFileSync(join(stage, "package.json"), "{}");

    for (const platform of platforms) {
      const binding = join(stage, "@ventiws", `binding-${platform}`);
      mkdirSync(binding);
      writeFileSync(
        join(binding, "package.json"),
        JSON.stringify({ name: `@ventiws/binding-${platform}`, files: ["ventiws.node"] }),
      );
      writeFileSync(join(binding, "ventiws.node"), "test addon");
    }

    expect(spawnSync(process.execPath, [stageScript], { cwd: root }).status).toBe(0);

    for (const platform of optional)
      expect(
        readFileSync(join(stage, "@ventiws", `binding-${platform}`, "README.md"), "utf8"),
      ).toBe(readme);

    for (const platform of bundled) {
      expect(existsSync(join(stage, "@ventiws", `binding-${platform}`))).toBe(false);
      expect(existsSync(join(stage, "dist", `ventiws-${platform}.node`))).toBe(true);
    }

    const binding = join(stage, "@ventiws", `binding-${optional[0]}`);
    expect(spawnSync("pnpm", ["pack", "--pack-destination", root], { cwd: binding }).status).toBe(
      0,
    );

    const tarball = readdirSync(root).find((file) => file.endsWith(".tgz")) ?? "";

    const packed = spawnSync("tar", ["-xOzf", join(root, tarball), "package/README.md"], {
      encoding: "utf8",
    });

    expect(packed.status).toBe(0);
    expect(packed.stdout).toBe(readme);

    const mainDest = join(root, "main-pack");
    mkdirSync(mainDest);
    expect(spawnSync("pnpm", ["pack", "--pack-destination", mainDest], { cwd: stage }).status).toBe(
      0,
    );

    const mainTarball = join(
      mainDest,
      readdirSync(mainDest).find((file) => file.endsWith(".tgz")) ?? "",
    );

    const listing = spawnSync("tar", ["-tzf", mainTarball], { encoding: "utf8" });

    expect(listing.status).toBe(0);
    const files = listing.stdout.split("\n").filter(Boolean);
    expect(files).toContain("package/dist/ventiws-win32-x64.node");
    expect(files.some((file) => file.includes("@ventiws/binding-win32-x64"))).toBe(false);
    expect(files.some((file) => file.includes("npm/ventiws"))).toBe(false);

    const packedManifest = spawnSync("tar", ["-xOzf", mainTarball, "package/package.json"], {
      encoding: "utf8",
    });

    expect(packedManifest.status).toBe(0);

    const manifest: { optionalDependencies?: Record<string, string> } = JSON.parse(
      packedManifest.stdout,
    );

    expect(Object.keys(manifest.optionalDependencies ?? {}).sort()).toEqual(
      optional.map((platform) => `@ventiws/binding-${platform}`).sort(),
    );
    expect(Object.keys(manifest.optionalDependencies ?? {})).toHaveLength(5);
    expect(manifest.optionalDependencies?.["@ventiws/binding-win32-x64"]).toBeUndefined();
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
