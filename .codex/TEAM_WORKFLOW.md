# Codex Agent Team

Codex custom agents in `.codex/agents/` mirror the ten role definitions in
`.opencode/agents/`, `.claude/agents/`, and `.agents/agents/`. Root project
rules live in `AGENTS.md`; the ownership map lives in `AGENT_DIRECTORY.md`;
the skill map lives in `SKILL.md`.

## Procedure

1. `architect` reads the request, relevant instructions, and ownership
   boundaries. It returns assumptions, acceptance criteria including required
   failing tests and RED/GREEN evidence, affected files and wiki pages,
   dependencies, and verification commands. It does not edit files.
2. `developer` implements the assigned slice. Write or update the failing
   regression test first and confirm it fails for the intended reason (RED),
   implement minimally to GREEN, run the full checks, and report files,
   evidence, checks, wiki pages, and risks. Check and synchronize affected wiki
   pages after the update; no duplicate or empty edits.
3. Domain specialists (`compat-conformance-engineer`,
   `dod-performance-engineer`, `napi-bridge-engineer`, `ts-api-architect`,
   `zig-protocol-engineer`) serve as the developer for their owned areas.
   `refactor-auditor` is read-only.
4. `reviewer` is read-only and independent. It checks the diff against the
   brief, repository rules, edge cases, and tests; rejects behavior changes
   without a failing regression test and RED/GREEN evidence; and checks wiki
   accuracy, including duplicate or empty edits. Findings include severity and
   file/line locations. Findings return to the developer; changed work gets
   another review.
5. `integrator` takes the architect brief, developer report, and reviewer
   findings, checks ownership boundaries, scope, required commands, wiki
   synchronization, and the final diff, and prepares the delivery summary.
   The integrator owns wiki publishing with explicit authorization and
   verifies the wiki revision after publishing.

The root agent owns orchestration and the final response. No phase is complete
until its output is returned. Follow the
architect -> developer -> reviewer -> integrator order. Report commands and
their actual outcomes; never claim checks that were not run. Read-only roles
(`architect`, `reviewer`, `refactor-auditor`) stay read-only at the Codex
sandbox level.

## Test-first evidence

Every behavior change needs a failing regression test before implementation.
Record the RED failure and why it is the intended failure, then implement to
GREEN and run the full suite. Documentation and pure config changes without
behavioral impact may use focused checks, but still require verification.

## Wiki upkeep

After any update, update the wiki to stay true and up to date; check and
synchronize affected wiki pages. No duplicate or empty edits. The reviewer
checks wiki accuracy, and the integrator owns wiki publishing with explicit
authorization and verifies the wiki revision afterward. Read-only roles stay
read-only.

## Graphify

When `graphify-out/graph.json` exists, every phase starts codebase questions
with `graphify query "<question>"` before broad grep or source reads. Use
`graphify path` and `graphify explain` for relationships and concepts,
`graphify affected` and `graphify god-nodes` for impact and hubs; pass this
rule into every worker prompt. After code changes run `graphify update .`.
`graphify-out/**`, including generated wiki output, is generated and never
hand-edited. The project wiki rule is separate from generated
`graphify-out/wiki/**`.

MCP is project-scoped in `.opencode/opencode.json`, `.codex/config.toml`,
`.mcp.json`, and `.agents/mcp_config.json`; never write user-global Antigravity
config.

Relevant architecture and review skills include `codebase-design`,
`improve-codebase-architecture`, `domain-modeling`, `grilling`,
`grill-me`, `thermo-nuclear-code-quality-review`, and
`install-anti-slop`; route through `.agents/skills/using-agent-skills/SKILL.md`.
Project overrides in `AGENTS.md` win over vendored defaults, including the
no-emoji rule and the 150-line module budget.
