import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

function collect(dir: string, prefix = ""): string[] {
  const rows: string[] = [];

  for (const entry of readdirSync(join(dir, prefix), { withFileTypes: true })) {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;

    if (entry.isDirectory()) rows.push(...collect(dir, path));
    else if (entry.isFile() && entry.name !== "metadata.json") rows.push(path);
  }

  return rows;
}

export function folderHash(dir: string): string {
  const rows = collect(dir)
    .filter((path) => !/^(\.git|__pycache__|__pypackages__)\//.test(path))
    .map((path) => ({ path, content: readFileSync(join(dir, path)) }))
    .sort((a, b) => Buffer.compare(Buffer.from(a.path), Buffer.from(b.path)));

  const hash = createHash("sha256");

  for (const row of rows) {
    hash.update(row.path);
    hash.update("\0");
    hash.update(String(row.content.length));
    hash.update("\0");
    hash.update(row.content);
  }

  return hash.digest("hex");
}

export function frontmatterName(source: string): string {
  return /^name:\s*["']?([^"'\n]+)["']?\s*$/m.exec(source)?.[1]?.trim() ?? "";
}
