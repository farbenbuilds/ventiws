#!/usr/bin/env node
// Assembles the publishable main package under `npm/ventiws`.
//
// The toolchain's scaffolded main manifest names the addon `ventiws`, lists the
// `@ventiws/binding-*` packages in `optionalDependencies`, and points `main` at a
// generated loader for a surface this project does not ship -- TypeScript owns the
// public API, and the Zig root module's exports are the addon internals behind it.
// So the manifest is written from the repository's own, listing the non-bundled platform
// packages in `optionalDependencies`: that list comes from `src/builds/platforms.json`
// with `bundled` removed, and a hand-maintained copy in `package.json` would drift from
// what the build actually produces. Bundled targets are copied into `dist` and their
// scaffolded binding directories are removed.
//
// The version is the repository's, applied to every manifest under `npm/`. The
// scaffold writes `0.0.0` as a placeholder for `napi-zig bump` to fill, and this project
// versions on merge instead, so the placeholder is replaced rather than left to become
// the published version of a binding.

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import {
  ADDON,
  BINDING_PREFIX,
  SCOPE_DIR,
  STAGE,
  readJson,
  stageFiles,
  writeManifests,
} from "./stage-manifest.mjs";

/// The platforms a release must contain and the subset bundled into the main package,
/// from the same file the build graph reads.
///
/// Deliberately not the scaffolded manifest. `napi_zig` generates that manifest from
/// `.npm.platforms`, which a shard narrows to the one target its runner owns, so each
/// shard's manifest declares exactly one platform and the merged tree declares one in
/// total. A gate that trusted it rejected a release that had built all of them.
function declaredManifest() {
  const manifest = JSON.parse(
    readFileSync(new URL("../src/builds/platforms.json", import.meta.url), "utf8"),
  );

  return {
    targets: [...manifest.platforms].sort(),
    bundled: [...(manifest.bundled ?? [])].sort(),
  };
}

/// Both sides of the comparison are targets, not directory names. The toolchain lays a
/// package out as a `binding-darwin-arm64` directory, so comparing a directory name
/// against a target never matches. A directory without the prefix is left whole, so it
/// surfaces as undeclared rather than matching a target it was never built for.
function builtTargets() {
  const scope = join(STAGE, SCOPE_DIR);

  if (!existsSync(scope)) return [];

  return readdirSync(scope)
    .map((name) => (name.startsWith(BINDING_PREFIX) ? name.slice(BINDING_PREFIX.length) : name))
    .sort();
}

/// The gate: every platform the build graph declares has a compiled addon here. A shard
/// that failed to upload leaves a declared target with no directory, and publishing the
/// main package without it would ship a version that no Linux arm64 user can install.
function verifyCompleteness(declared, built) {
  const missing = declared.filter((target) => !built.includes(target));
  const extra = built.filter((target) => !declared.includes(target));

  if (missing.length === 0 && extra.length === 0) return;

  for (const target of missing) {
    process.stderr.write(
      `stage-publish: ${SCOPE_DIR}/${BINDING_PREFIX}${target} is declared but not built\n`,
    );
  }

  for (const target of extra) {
    process.stderr.write(
      `stage-publish: ${SCOPE_DIR}/${BINDING_PREFIX}${target} is built but not declared\n`,
    );
  }

  throw new Error(
    `stage-publish: ${missing.length} missing and ${extra.length} undeclared platform packages`,
  );
}

function verifyAddons(targets) {
  for (const target of targets) {
    const addon = join(STAGE, SCOPE_DIR, `${BINDING_PREFIX}${target}`, `${ADDON}.node`);

    if (!existsSync(addon))
      throw new Error(
        `stage-publish: ${SCOPE_DIR}/${BINDING_PREFIX}${target} has no ${ADDON}.node`,
      );
  }
}

function main() {
  const repo = readJson("package.json");
  const scaffoldPath = join(STAGE, "package.json");

  if (!existsSync(scaffoldPath)) {
    throw new Error(
      `stage-publish: ${scaffoldPath} is missing; run scripts/build-bindings.mjs first`,
    );
  }

  const { targets: declared, bundled } = declaredManifest();
  const built = builtTargets();
  verifyCompleteness(declared, built);
  verifyAddons(declared);

  stageFiles(declared, bundled);
  writeManifests(repo, declared, bundled);

  console.log(
    `stage-publish: ventiws@${repo.version} with ${declared.length - bundled.length} platform packages and ${bundled.length} bundled addon`,
  );

  for (const target of declared)
    console.log(
      `stage-publish:   ${SCOPE_DIR}/${BINDING_PREFIX}${target}${bundled.includes(target) ? " (bundled)" : ""}`,
    );
}

main();
