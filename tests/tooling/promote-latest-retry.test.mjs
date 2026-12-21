import { expect, test, vi } from "vitest";
import { promoteLatest } from "../../scripts/promote-latest.mjs";

const fixtureVersion = "9.8.7-rc.2";
const staleVersion = "0.0.0-alpha.1";

const names = [
  "@ventiws/binding-linux-x64-gnu",
  "@ventiws/binding-linux-arm64-gnu",
  "@ventiws/binding-linux-x64-musl",
  "@ventiws/binding-darwin-x64",
  "@ventiws/binding-darwin-arm64",
  "@ventiws/binding-win32-x64",
  "ventiws",
];

function registry(handlers = {}) {
  const calls = [];
  const tags = new Map();

  return {
    calls,
    tags,
    run(args) {
      calls.push(args);

      if (args[0] === "dist-tag") {
        if (handlers.distTag?.(args) === false) throw new Error("EAI_AGAIN");
        tags.set(args[2].split(`@${fixtureVersion}`)[0], fixtureVersion);

        return "";
      }

      if (args[2] === "dist-tags.latest") return JSON.stringify(tags.get(args[1]) ?? staleVersion);

      if (handlers.version?.(args) === false) return JSON.stringify(staleVersion);

      return JSON.stringify(fixtureVersion);
    },
  };
}

test("waits through a registry propagation window longer than three minutes", async () => {
  let stale = 25;

  const { calls, run } = registry({
    version: () => {
      if (stale === 0) return true;
      stale -= 1;

      return false;
    },
  });

  const log = vi.spyOn(console, "log").mockImplementation(() => {});

  try {
    await promoteLatest(fixtureVersion, run, async () => {});
  } finally {
    log.mockRestore();
  }

  expect(stale).toBe(0);
  expect(calls.filter(([command]) => command === "dist-tag")).toHaveLength(names.length);
});

test("retries a transient dist-tag write failure", async () => {
  let failures = 1;

  const { calls, run } = registry({
    distTag: () => {
      if (failures === 0) return true;
      failures -= 1;

      return false;
    },
  });

  const log = vi.spyOn(console, "log").mockImplementation(() => {});

  try {
    await promoteLatest(fixtureVersion, run, async () => {});
  } finally {
    log.mockRestore();
  }

  expect(calls.filter(([command]) => command === "dist-tag")).toHaveLength(names.length + 1);
});

test("fails after the propagation window instead of hanging", async () => {
  const { run } = registry({ version: () => false });

  await expect(promoteLatest(fixtureVersion, run, async () => {})).rejects.toThrow(
    "@ventiws/binding-linux-x64-gnu",
  );
});
