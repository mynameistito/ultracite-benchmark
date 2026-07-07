import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  statSync,
} from "node:fs"
import { join, resolve } from "node:path"
import { spawn, spawnSync } from "node:child_process"
import {
  LINTERS,
  VERSIONS,
  type UltraciteLinter,
  type UltraciteVersion,
} from "./config"

const ROOT = import.meta.dir
const VERSIONS_DIR = join(ROOT, "versions")
const FIXTURES_DIR = join(ROOT, "fixtures")
const WORK_DIR = join(ROOT, ".benchmark-work")
const WARMUP_RUNS = 1
const BENCHMARK_RUNS = 3
const BASELINE_VERSION: UltraciteVersion = "7.8.4"

type Command = "check" | "fix"

interface BenchmarkJob {
  version: UltraciteVersion
  linter: UltraciteLinter
  command: Command
}

interface RunResult {
  version: UltraciteVersion
  linter: UltraciteLinter
  command: Command
  runs: number[]
  medianMs: number
  exitCode: number
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 0
    ? (sorted[mid - 1]! + sorted[mid]!) / 2
    : sorted[mid]!
}

function workDirFor(
  version: UltraciteVersion,
  linter: UltraciteLinter,
): string {
  return join(WORK_DIR, `${version}-${linter}`)
}

function resetWorkDir(workDir: string): void {
  if (existsSync(workDir)) {
    rmSync(workDir, { recursive: true, force: true })
  }
  mkdirSync(workDir, { recursive: true })
  cpSync(FIXTURES_DIR, workDir, { recursive: true })
}

function projectDir(version: UltraciteVersion, linter: UltraciteLinter): string {
  return join(VERSIONS_DIR, version, linter)
}

function runUltracite(
  cwd: string,
  command: Command,
  targetDir: string,
): Promise<{ durationMs: number; exitCode: number }> {
  return new Promise((resolvePromise, rejectPromise) => {
    const start = performance.now()
    const child = spawn("bunx", ["ultracite", command, targetDir], {
      cwd,
      shell: true,
      stdio: ["ignore", "pipe", "pipe"],
    })

    child.on("error", rejectPromise)
    child.on("close", (code) => {
      resolvePromise({
        durationMs: performance.now() - start,
        exitCode: code ?? 1,
      })
    })
  })
}

async function benchmarkCommand({
  version,
  linter,
  command,
}: BenchmarkJob): Promise<RunResult> {
  const cwd = projectDir(version, linter)
  const workDir = workDirFor(version, linter)
  const runs: number[] = []
  let exitCode = 0

  for (let i = 0; i < WARMUP_RUNS + BENCHMARK_RUNS; i++) {
    if (command === "fix") {
      resetWorkDir(workDir)
    }

    const targetDir = command === "fix" ? workDir : FIXTURES_DIR
    const result = await runUltracite(cwd, command, targetDir)

    if (i >= WARMUP_RUNS) {
      runs.push(result.durationMs)
      exitCode = result.exitCode
    }
  }

  return {
    version,
    linter,
    command,
    runs,
    medianMs: median(runs),
    exitCode,
  }
}

function allJobs(): BenchmarkJob[] {
  const jobs: BenchmarkJob[] = []
  for (const linter of LINTERS) {
    for (const version of VERSIONS) {
      jobs.push({ version, linter, command: "check" })
      jobs.push({ version, linter, command: "fix" })
    }
  }
  return jobs
}

function countFixtureFiles(): number {
  const files: string[] = []
  function walk(dir: string): void {
    for (const entry of readdirSync(dir)) {
      const fullPath = join(dir, entry)
      if (statSync(fullPath).isDirectory()) {
        walk(fullPath)
      } else {
        files.push(fullPath)
      }
    }
  }
  walk(FIXTURES_DIR)
  return files.length
}

function formatMs(ms: number): string {
  return `${ms.toFixed(1)}ms`
}

function formatMultiplier(baselineMs: number, currentMs: number): string {
  const ratio = currentMs / baselineMs
  const formatted = ratio.toFixed(3)
  return ratio >= 1 ? `+${formatted}x` : `${formatted}x`
}

function printLinterTable(linter: UltraciteLinter, results: RunResult[]): void {
  console.log("")
  console.log(`${linter} (check & fix)`)
  console.log("=".repeat(72))
  console.log(
    "Version".padEnd(12) +
      "Check (median)".padEnd(18) +
      "Fix (median)".padEnd(18) +
      `Check vs ${BASELINE_VERSION}`.padEnd(18) +
      `Fix vs ${BASELINE_VERSION}`,
  )
  console.log("-".repeat(72))

  const baselineCheck = results.find(
    (r) =>
      r.linter === linter &&
      r.version === BASELINE_VERSION &&
      r.command === "check",
  )!.medianMs
  const baselineFix = results.find(
    (r) =>
      r.linter === linter &&
      r.version === BASELINE_VERSION &&
      r.command === "fix",
  )!.medianMs

  for (const version of VERSIONS) {
    const check = results.find(
      (r) => r.linter === linter && r.version === version && r.command === "check",
    )!
    const fix = results.find(
      (r) => r.linter === linter && r.version === version && r.command === "fix",
    )!

    const checkDelta =
      version === BASELINE_VERSION
        ? "baseline"
        : formatMultiplier(baselineCheck, check.medianMs)
    const fixDelta =
      version === BASELINE_VERSION
        ? "baseline"
        : formatMultiplier(baselineFix, fix.medianMs)

    console.log(
      version.padEnd(12) +
        formatMs(check.medianMs).padEnd(18) +
        formatMs(fix.medianMs).padEnd(18) +
        checkDelta.padEnd(18) +
        fixDelta,
    )
  }
}

function printPerRunTimings(linter: UltraciteLinter, results: RunResult[]): void {
  console.log("")
  console.log(`Per-run timings (${linter}):`)
  for (const version of VERSIONS) {
    const check = results.find(
      (r) => r.linter === linter && r.version === version && r.command === "check",
    )!
    const fix = results.find(
      (r) => r.linter === linter && r.version === version && r.command === "fix",
    )!
    console.log(
      `  ${version} check: ${check.runs.map(formatMs).join(", ")}`,
    )
    console.log(`  ${version} fix:   ${fix.runs.map(formatMs).join(", ")}`)
  }
}

function printSummary(results: RunResult[], wallMs: number): void {
  const fileCount = countFixtureFiles()
  const jobCount = allJobs().length
  console.log("")
  console.log("Ultracite benchmark")
  console.log("=".repeat(72))
  console.log(`Fixtures: ${fileCount} files in fixtures/`)
  console.log(`Versions: ${VERSIONS.join(", ")}`)
  console.log(`Linters: ${LINTERS.join(", ")}`)
  console.log(`Runs per command: ${BENCHMARK_RUNS} (after ${WARMUP_RUNS} warmup)`)
  console.log(`Concurrency: ${jobCount} jobs in parallel`)
  console.log(`Total wall time: ${formatMs(wallMs)}`)
  console.log(`Baseline: ${BASELINE_VERSION}`)

  for (const linter of LINTERS) {
    printLinterTable(linter, results)
    printPerRunTimings(linter, results)
  }

  printSystemInfo()
}

function printSystemInfo(): void {
  console.log("")
  console.log("System environment")
  console.log("=".repeat(72))

  const result = spawnSync(
    "bunx",
    [
      "envinfo",
      "--system",
      "--title",
      "Ultracite Benchmark Environment",
    ],
    {
      cwd: ROOT,
      encoding: "utf8",
      shell: true,
      stdio: ["ignore", "pipe", "pipe"],
    },
  )

  if (result.status !== 0) {
    console.log("Failed to collect system info via envinfo.")
    if (result.stderr?.trim()) {
      console.log(result.stderr.trim())
    }
    return
  }

  console.log(result.stdout.trim())
  console.log("")
}

function ensureProjectsExist(): void {
  for (const version of VERSIONS) {
    for (const linter of LINTERS) {
      const dir = projectDir(version, linter)
      if (!existsSync(dir)) {
        throw new Error(`Missing project: ${dir}. Run: bun run setup`)
      }
      if (!existsSync(join(dir, "node_modules", "ultracite"))) {
        throw new Error(
          `ultracite not installed in ${dir}. Run: bun run setup`,
        )
      }
    }
  }
}

async function main(): Promise<void> {
  ensureProjectsExist()

  const jobs = allJobs()
  console.log("Benchmarking ultracite versions (concurrent)...")
  console.log(`Root: ${resolve(ROOT)}`)
  console.log(`Jobs: ${jobs.length} (${jobs.length / 2} version/linter pairs × check + fix)`)

  mkdirSync(WORK_DIR, { recursive: true })

  const wallStart = performance.now()
  const results = await Promise.all(
    jobs.map(async (job) => {
      const label = `${job.version} / ${job.linter} ${job.command}`
      console.log(`> ${label} started`)
      const result = await benchmarkCommand(job)
      console.log(`> ${label} done (median ${formatMs(result.medianMs)})`)
      return result
    }),
  )
  const wallMs = performance.now() - wallStart

  if (existsSync(WORK_DIR)) {
    rmSync(WORK_DIR, { recursive: true, force: true })
  }

  printSummary(results, wallMs)
}

await main()
