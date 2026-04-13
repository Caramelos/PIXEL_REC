import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

const repoRoot = process.cwd();
const sourceRoots = ["apps", "packages"];
const sourceExtensions = new Set([".ts", ".tsx"]);
const failures = [];

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true });

  for (const entry of entries) {
    if (entry.name === "dist" || entry.name === "node_modules" || entry.name.startsWith(".")) {
      continue;
    }

    const fullPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      await walk(fullPath);
      continue;
    }

    if (!sourceExtensions.has(path.extname(entry.name))) {
      continue;
    }

    const contents = await readFile(fullPath, "utf8");

    if (/getElementById\([^)]*\)!/u.test(contents)) {
      failures.push(`${path.relative(repoRoot, fullPath)}: avoid non-null assertions on DOM lookups`);
    }
  }
}

async function checkGitignore() {
  const gitignorePath = path.join(repoRoot, ".gitignore");
  const contents = await readFile(gitignorePath, "utf8");

  if (/^pnpm-lock\.yaml$/mu.test(contents)) {
    failures.push(".gitignore: do not ignore pnpm-lock.yaml");
  }
}

async function main() {
  await checkGitignore();

  for (const sourceRoot of sourceRoots) {
    await walk(path.join(repoRoot, sourceRoot));
  }

  if (failures.length > 0) {
    console.error("Lint failed:");

    for (const failure of failures) {
      console.error(`- ${failure}`);
    }

    process.exit(1);
  }

  console.log("Lint passed.");
}

await main();
