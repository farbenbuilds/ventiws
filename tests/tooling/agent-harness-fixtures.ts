import { existsSync, readFileSync } from "node:fs";

export const ROLES = [
  "architect",
  "developer",
  "reviewer",
  "integrator",
  "compat-conformance-engineer",
  "dod-performance-engineer",
  "napi-bridge-engineer",
  "refactor-auditor",
  "ts-api-architect",
  "zig-protocol-engineer",
];

export const READ_ONLY = new Set(["architect", "reviewer", "refactor-auditor"]);
export const SPECIALISTS = ROLES.slice(4);

export const REMOVED_SKILLS = [
  "zig-0.16",
  "zig-build-system",
  "zig-cinterop",
  "zig-compiler",
  "zig-comptime",
  "zig-cross",
  "zig-debugging",
  "find-skills",
  "clean-code",
  "separation-of-concerns",
  "functional-programming-fundamentals",
  "documentation-writer",
];

export const REFERENCES = [
  "add-watch",
  "exports",
  "extraction-spec",
  "github-and-merge",
  "hooks",
  "query",
  "transcribe",
  "update",
];

export const GRAPH_FILES = [
  ".opencode/skills/graphify/SKILL.md",
  ".opencode/plugins/graphify.js",
  ".codex/skills/graphify/SKILL.md",
  ".codex/hooks.json",
  ".claude/skills/graphify/SKILL.md",
  ".claude/settings.json",
  ".agents/skills/graphify/SKILL.md",
  ".agents/rules/graphify.md",
  ".agents/workflows/graphify.md",
];

export const WIKI_RULE =
  "After any update, update the wiki to stay true and up to date; check and synchronize affected wiki pages.";

export const read = (path: string): string => readFileSync(path, "utf8");
export const has = (path: string): boolean => existsSync(path);

export const pathsForRole = (role: string): string[] => [
  `.opencode/agents/${role}.md`,
  `.codex/agents/${role}.toml`,
  `.claude/agents/${role}.md`,
  `.agents/agents/${role}.md`,
];

export const rosterPaths = (): string[] => ROLES.flatMap(pathsForRole);
