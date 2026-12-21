import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export type Manifest = { readonly version: string; readonly scripts: Record<string, string> };

const ROOT = new URL("../../", import.meta.url);
const read = (path: string): string => readFileSync(new URL(path, ROOT), "utf8");

export const MANIFEST: Manifest = JSON.parse(read("package.json"));
export const ZON = read("build.zig.zon");
export const README = read("README.md");
export const CHANGELOG = read("CHANGELOG.md");
export const BUMP_SCRIPT = read("scripts/bump-version.mjs");
export const BUMP_WORKFLOW = read(".github/workflows/bump.yml");
export const TAG_SCRIPT = read("scripts/tag-release.mjs");

/// The five forms GitHub recognises, shared with `check-commit-msg.mjs`. A check that knew
/// four works right up until the fifth is used, which is why this is a list.
export const MARKERS = ["skip ci", "ci skip", "no ci", "skip actions", "actions skip"];

const NOTES_SCRIPT = fileURLToPath(new URL("../../scripts/release-notes.mjs", import.meta.url));
const PREAMBLE = "# Changelog\n\nAll notable changes.\n\n";
const HEADING = /^## \[([^\]]+)\]/gm;

/// A hook in a linked worktree exports GIT_* pointing at the parent repo, so fixtures must
/// strip it from every git and node subprocess they spawn.
export function isolatedGitEnv(): NodeJS.ProcessEnv {
  return Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")));
}

function gitAt(cwd: string, ...args: string[]): string {
  return execFileSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", ...args], {
    cwd,
    stdio: "pipe",
    encoding: "utf8",
    env: isolatedGitEnv(),
  });
}

/// A repository with one commit per merge, tagged for the first `tagged` of them: the
/// shape the bump and tag scripts produce together, where newer merges stay untagged.
export function repo(versions: readonly string[], tagged: number): string {
  const root = mkdtempSync(join(tmpdir(), "ventiws-notes-"));

  writeFileSync(join(root, "package.json"), JSON.stringify({ name: "ventiws", version: "x" }));
  writeFileSync(join(root, "CHANGELOG.md"), PREAMBLE);
  gitAt(root, "init", "-q");

  for (const [index, version] of versions.entries()) {
    writeFileSync(join(root, "package.json"), JSON.stringify({ name: "ventiws", version }));
    const existing = readFileSync(join(root, "CHANGELOG.md"), "utf8");
    const section = `## [${version}] - 2026-09-29\n\n### Added\n\n- work ${index + 1}\n\n`;
    writeFileSync(join(root, "CHANGELOG.md"), PREAMBLE + section + existing.slice(PREAMBLE.length));
    gitAt(root, "add", "-A");
    gitAt(root, "commit", "-q", "-m", `chore(release): v${version}`);

    if (index < tagged) gitAt(root, "tag", `v${version}`);
  }

  return root;
}

export type Notes = { readonly text: string; readonly versions: string[] };

export function notes(root: string): Notes {
  const out = join(root, "notes.md");
  execFileSync(process.execPath, [NOTES_SCRIPT, out], {
    cwd: root,
    stdio: "pipe",
    env: isolatedGitEnv(),
  });
  const text = readFileSync(out, "utf8");

  return { text, versions: [...text.matchAll(HEADING)].map((match) => match[1] ?? "") };
}

export type CanaryRepo = {
  readonly head: string;
  readonly env: Record<string, string>;
  readonly git: (...args: string[]) => string;
};

export function canaryRepo(): CanaryRepo {
  const root = mkdtempSync(join(tmpdir(), "ventiws-canary-"));

  writeFileSync(join(root, "marker.txt"), "canary\n");
  gitAt(root, "init", "-q");
  gitAt(root, "add", "-A");
  gitAt(root, "commit", "-q", "-m", "canary");
  gitAt(root, "tag", "v0.0.1");
  const head = gitAt(root, "rev-parse", "HEAD");
  const gitDir = gitAt(root, "rev-parse", "--absolute-git-dir").trim();

  return {
    head,
    env: {
      GIT_DIR: gitDir,
      GIT_COMMON_DIR: gitDir,
      GIT_INDEX_FILE: join(gitDir, "index"),
      GIT_WORK_TREE: root,
      GIT_OBJECT_DIRECTORY: join(gitDir, "objects"),
    },
    git: (...args: string[]): string => gitAt(root, ...args),
  };
}

export function withEnv(env: Record<string, string>, run: () => void): void {
  const previous = Object.entries(env).map(
    ([key, value]) => [key, process.env[key], value] as const,
  );

  Object.assign(process.env, env);

  try {
    run();
  } finally {
    for (const [key, old] of previous) {
      if (old === undefined) delete process.env[key];
      else process.env[key] = old;
    }
  }
}
