import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const { platforms, bundled = [] } = JSON.parse(
  readFileSync(new URL("../src/builds/platforms.json", import.meta.url), "utf8"),
);

const packaged = platforms.filter((platform) => !bundled.includes(platform));
const packages = [...packaged.map((platform) => `@ventiws/binding-${platform}`), "ventiws"];

const versionPattern =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

const npm = (args) =>
  execFileSync("npm", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/// Trusted publish can return before the registry serves the new version to reads.
/// Propagation took over three minutes for rc.9, so keep polling for ten minutes.
const ATTEMPTS = 60;
const RETRY_DELAY_MS = 10_000;

function matches(value, expected) {
  return (
    value === expected || (Array.isArray(value) && value.length === 1 && value[0] === expected)
  );
}

async function expectRegistryValue(args, expected, run, wait, label) {
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    try {
      const value = JSON.parse(run(args));

      if (matches(value, expected)) return;
    } catch {
      // A newly published version may return 404 during registry propagation.
    }

    if (attempt < ATTEMPTS - 1) await wait(RETRY_DELAY_MS);
  }

  throw new Error(`${label} did not resolve to ${expected} on npm`);
}

async function addDistTag(args, run, wait) {
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    try {
      run(args);

      return;
    } catch {
      // The registry can reject a tag write while the publish is still settling.
    }

    if (attempt < ATTEMPTS - 1) await wait(RETRY_DELAY_MS);
  }

  throw new Error(`could not update ${args[2]} to latest on npm`);
}

export async function promoteLatest(version, run = npm, wait = pause) {
  if (!versionPattern.test(version)) throw new Error(`Invalid release version: ${version}`);

  for (const name of packages) {
    await expectRegistryValue(
      ["view", `${name}@${version}`, "version", "--json", "--prefer-online"],
      version,
      run,
      wait,
      `${name}@${version}`,
    );
  }

  for (const name of packages) {
    await addDistTag(["dist-tag", "add", `${name}@${version}`, "latest"], run, wait);
    await expectRegistryValue(
      ["view", name, "dist-tags.latest", "--json", "--prefer-online"],
      version,
      run,
      wait,
      `${name} latest`,
    );
    console.log(`promote-latest: ${name}@${version} is latest`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  promoteLatest(process.argv[2]).catch((error) => {
    process.stderr.write(`promote-latest: ${error.message}\n`);
    process.exitCode = 1;
  });
}
