# ultracite-benchmark

Benchmark `ultracite check` and `ultracite fix` across multiple Ultracite versions and linter backends.

## Structure

```
ultracite-benchmark/
├── benchmark.ts          # Benchmark runner
├── config.ts             # Versions and linters
├── fixtures/             # Shared lint fixtures (intentionally messy)
│   ├── src/              # TypeScript files
│   └── css/              # CSS files (ESLint + Stylelint)
└── versions/
    ├── 7.8.4/
    │   ├── biome/        # bun init + ultracite@7.8.4 (Biome)
    │   ├── eslint/       # bun init + ultracite@7.8.4 (ESLint + Prettier + Stylelint)
    │   └── oxlint/       # bun init + ultracite@7.8.4 (Oxlint + Oxfmt)
    ├── 7.9.0/
    ├── 7.9.1/
    └── 7.9.2/
```

Each `versions/{version}/{linter}` folder is a minimal `bun init` project with Ultracite initialized for that linter backend.

## Setup

```bash
bun install
bun run setup
```

This creates 12 projects (4 versions × 3 linters) and installs the matching Ultracite version in each.

## Run benchmark

```bash
bun run benchmark
```

This runs `ultracite check` and `ultracite fix` against the shared fixtures for every version and linter, reporting median timings across 3 runs (with 1 warmup). All 24 jobs run concurrently — each job has its own isolated work directory for `fix` runs so timings stay accurate. Results are grouped by linter with deltas vs `7.8.4`.
