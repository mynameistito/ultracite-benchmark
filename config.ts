export const VERSIONS = ["7.8.4", "7.9.0", "7.9.1", "7.9.2"] as const
export const LINTERS = ["biome", "eslint", "oxlint"] as const

export type UltraciteVersion = (typeof VERSIONS)[number]
export type UltraciteLinter = (typeof LINTERS)[number]
