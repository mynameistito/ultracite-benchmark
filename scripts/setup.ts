import { existsSync, mkdirSync } from "node:fs"
import { join } from "node:path"
import { spawnSync } from "node:child_process"
import { LINTERS, VERSIONS, type UltraciteLinter } from "../config"

const ROOT = join(import.meta.dir, "..")
const MAX_RETRIES = 3

const LINTER_CONFIG: Record<UltraciteLinter, string> = {
  biome: "biome.jsonc",
  eslint: "eslint.config.mjs",
  oxlint: "oxlint.config.ts",
}

function run(cwd: string, command: string, args: string[]): boolean {
  const result = spawnSync(command, args, {
    cwd,
    encoding: "utf8",
    shell: true,
    stdio: "inherit",
  })
  return result.status === 0
}

function runWithRetry(
  cwd: string,
  command: string,
  args: string[],
  label: string,
): void {
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    if (run(cwd, command, args)) {
      return
    }
    if (attempt < MAX_RETRIES) {
      console.log(`Retrying ${label} (${attempt + 1}/${MAX_RETRIES})...`)
    }
  }
  console.error(`Failed: ${label}`)
  process.exit(1)
}

function isProjectReady(dir: string, linter: UltraciteLinter): boolean {
  return (
    existsSync(join(dir, "package.json")) &&
    existsSync(join(dir, "node_modules", "ultracite")) &&
    existsSync(join(dir, LINTER_CONFIG[linter]))
  )
}

for (const version of VERSIONS) {
  for (const linter of LINTERS) {
    const dir = join(ROOT, "versions", version, linter)
    mkdirSync(dir, { recursive: true })

    if (isProjectReady(dir, linter)) {
      console.log(`Skipping ultracite@${version} (${linter}) — already set up`)
      continue
    }

    if (!existsSync(join(dir, "package.json"))) {
      runWithRetry(dir, "bun", ["init", "-y"], `bun init in ${dir}`)
    }

    runWithRetry(
      dir,
      "bun",
      ["add", "-d", `ultracite@${version}`],
      `install ultracite@${version} in ${dir}`,
    )
    runWithRetry(
      dir,
      "bunx",
      [
        "ultracite",
        "init",
        "--pm",
        "bun",
        "--linter",
        linter,
        "--quiet",
      ],
      `ultracite init (${linter}) in ${dir}`,
    )

    console.log(`Setup complete: ultracite@${version} (${linter})`)
  }
}

console.log("\nAll versions ready. Run: bun run benchmark")
