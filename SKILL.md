# ventiws Skill Map

This file maps work in this repository to the installed skill pack. It carries
nothing else: [AGENTS.md](AGENTS.md) holds the central agent rules and
commands, and [AGENT_DIRECTORY.md](AGENT_DIRECTORY.md) holds the roster,
ownership, and handoff contract.

Load `.agents/skills/using-agent-skills/SKILL.md` first; it routes to the
lifecycle skill. `.agents/skills/**` is pinned by `skills-lock.json` version 2
(folder hashes). Never hand-edit an installed skill; commit the lockfile and
the skill tree together. Graphify copies under platform directories and
`.agents/skills/graphify/` are installed by the graphify CLI and refreshed with
`sh scripts/install_graphify_integrations.sh`; verify them with
`sh scripts/check_graphify_integrations.sh`.

## Where the facts live

| Question                           | Owner                                        |
| ---------------------------------- | -------------------------------------------- |
| Tree layout and boundary contracts | [CODEBASE.md](CODEBASE.md)                   |
| Implemented behavior and evidence  | [COMPATIBILITY.md](COMPATIBILITY.md)         |
| `ws` API mapping                   | [docs/compliance.md](docs/compliance.md)     |
| Enforced style and tooling         | [CODING_CONVENTION.md](CODING_CONVENTION.md) |
| Install, tests, PRs, release       | [CONTRIBUTE.md](CONTRIBUTE.md)               |
| CI jobs and platform gates         | [CI_CD_PIPELINE.md](CI_CD_PIPELINE.md)       |
| Decisions                          | [docs/adr/](docs/adr)                        |
| Role ownership and handoffs        | [AGENT_DIRECTORY.md](AGENT_DIRECTORY.md)     |

Where prose and the tree disagree, `package.json`, `tsconfig.json`,
`flake.nix`, and `src/` are right. `ws` is the compatibility contract: read its
source or tests before choosing a shape. The project wiki is companion
documentation; after any update, update the wiki to stay true and up to date
by checking and synchronizing affected pages with no duplicate or empty edits.
The reviewer checks wiki accuracy; the integrator owns publishing with
authorization and verifies the wiki revision.

## Lifecycle skills

| Work                              | Load                                                                                   |
| --------------------------------- | -------------------------------------------------------------------------------------- |
| Ambiguous ask or vague idea       | `interview-me`, `idea-refine`, `grill-me`, `grilling`                                  |
| New feature or protocol surface   | `spec-driven-development`, `planning-and-task-breakdown`                               |
| Quality bar not written down      | `constraint-driven-development`                                                        |
| Architecture review or deepening  | `improve-codebase-architecture`, `codebase-design`, `domain-modeling`                  |
| Multi-file implementation         | `incremental-implementation`                                                           |
| API or FFI shape decisions        | `api-and-interface-design`                                                             |
| Verify against official sources   | `source-driven-development`, `context-engineering`, `context7`                         |
| Test-first changes                | `test-driven-development`                                                              |
| Divergence or failing case        | `debugging-and-error-recovery`                                                         |
| Non-trivial or irreversible call  | `doubt-driven-development`                                                             |
| Pre-merge review                  | `code-review-and-quality`, `code-simplification`, `thermo-nuclear-code-quality-review` |
| Lint or vendored tooling          | `install-anti-slop`                                                                    |
| Untrusted input and lifetime risk | `security-and-hardening`                                                               |
| Measured performance work         | `performance-optimization`                                                             |
| Logs, metrics, alerts             | `observability-and-instrumentation`                                                    |
| Commits, PRs, releases            | `git-workflow-and-versioning`, `shipping-and-launch`                                   |
| CI workflow changes               | `ci-cd-and-automation`                                                                 |
| Docs and ADRs                     | `documentation-and-adrs`                                                               |
| Retiring an export or option      | `deprecation-and-migration`                                                            |

## Domain skills

| Work                                | Load                                             |
| ----------------------------------- | ------------------------------------------------ |
| Public types, strict API design     | `typescript-expert`, `typescript-advanced-types` |
| Bundle shape, declarations          | `tsdown`                                         |
| Slabs, SoA, SIMD, cache layout      | `dod`                                            |
| Pure functions, explicit state      | `pragmatic-functional-programming`               |
| Deep-module design                  | `codebase-design`                                |
| Glossary and ADR work               | `domain-modeling`                                |
| Strict maintainability review       | `thermo-nuclear-code-quality-review`             |
| Minimal correct solution            | `ponytail`                                       |
| Dense commit and PR text            | `caveman`                                        |
| API lookups                         | `context7`                                       |
| Zig 0.17 guidance                   | `zig-0-17`, `zig-best-practices`                 |
| Zig testing                         | `zig-testing`                                    |
| Zig safety and performance style    | `zig-tiger-style`                                |
| Nix package and flake work          | `nix-best-practices`                             |
| Agent skill discovery               | `using-agent-skills`                             |
| Codebase and architecture questions | `graphify`                                       |

The current flake pins Zig 0.17.1 from zig-overlay on `nixos-unstable`;
`zig-0-17` and `zig-tiger-style` are installed from `zigcc/skills` through the
pinned skills CLI for the Zig 0.17 transition documented by the native PR.

Optional upstream build-system and comptime skills are not installed; route
those references to the installed `zig-0-17` and `zig-best-practices` guidance.

## Graphify rules

When `graphify-out/graph.json` exists, start every codebase or architecture
question with `graphify query "<question>"` before broad searches or source
reads. Use `graphify path`, `graphify explain`, `graphify affected`, and
`graphify god-nodes` for relationships and impact, and `graphify update .`
after code changes. Pass the graph-first rule into every subagent prompt.
`graphify-out/**` is generated and untracked; never edit or commit it by hand.
Platform wiring lives in `.opencode/skills/graphify` with
`.opencode/plugins/graphify.js`, `.codex/skills/graphify` with
`.codex/hooks.json`, `.claude/skills/graphify` with `.claude/settings.json`,
and `.agents/skills/graphify` with `.agents/rules/graphify.md` and
`.agents/workflows/graphify.md`. MCP entries are in
`.opencode/opencode.json`, `.codex/config.toml`, the Claude project `.mcp.json`,
and the Antigravity workspace `.agents/mcp_config.json`; do not write
user-global Antigravity config.

## Adding or removing a skill

1. Install or update pinned skills with
   `nix develop -c pnpm dlx skills@1.12.1 add <owner>/<repo> --skill <name> --agent antigravity --copy --yes`,
   then commit `skills-lock.json` in the same change. Never hand-edit installed
   skills.
2. Keep only skills referenced by the roster or this map. Remove dangling
   references from every prompt.
3. Update [AGENT_DIRECTORY.md](AGENT_DIRECTORY.md) and this file together.
4. Do not list a skill or role that is not present in the repository.
