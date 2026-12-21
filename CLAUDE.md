# Claude Code Guidance

`AGENTS.md` is the canonical repository guide for every coding agent, including
Claude Code. Read it before acting. This file must not restate or shadow those
rules; when the two disagree, `AGENTS.md` wins.

@AGENTS.md

## Claude Code Notes

- Project subagents live in `.claude/agents/`. The roster matches
  `.agents/agents/`, `.opencode/agents/`, and `.codex/agents/`; `architect`,
  `reviewer`, and `refactor-auditor` restrict `tools` to `Read`, `Grep`,
  `Glob`, and `Bash`. Every definition uses `model: inherit` and preloads the
  project `graphify` skill.
- Environment and code checks are defined in `AGENTS.md` and
  `CONTRIBUTE.md`. Use `nix develop -c pnpm ...` when working inside Nix.
- Graphify is wired through `.claude/skills/graphify/` and the PreToolUse
  hooks in `.claude/settings.json`; MCP is configured in
  `.opencode/opencode.json` for OpenCode, `.codex/config.toml` for Codex,
  `.mcp.json` for Claude Code, and the Antigravity workspace
  `.agents/mcp_config.json` (project-scoped, no global writes).
  When `graphify-out/graph.json` exists, start codebase questions with
  `graphify query` before broad source reads, and refresh with
  `graphify update .` after code changes. Refresh or verify all integrations
  with `sh scripts/install_graphify_integrations.sh` and
  `sh scripts/check_graphify_integrations.sh`.
- After any update, update the wiki to stay true and up to date; check and
  synchronize affected wiki pages. No duplicate or empty edits. The reviewer
  checks wiki accuracy, and the integrator owns wiki publishing with explicit
  authorization and verifies the wiki revision afterward. Read-only roles stay
  read-only.
- Follow test-first RED/GREEN evidence before implementation, and the
  architect -> developer -> reviewer -> integrator workflow in
  `AGENT_DIRECTORY.md`.
- Do not commit, push, tag, or open a pull request unless explicitly asked.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:

- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. When the answer is under a Markdown heading, `graphify section "<heading>"` prints that section's text, so the .md need not be opened. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.
