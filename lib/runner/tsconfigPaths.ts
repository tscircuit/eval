import { resolveTsconfigCandidate } from "./resolveTsconfigCandidate"
import { stripComments } from "../utils/strip-comments"
import { stripJsonTrailingCommas } from "../utils/strip-json-trailing-commas"

export type TsConfig = {
  compilerOptions?: {
    baseUrl?: string
    paths?: Record<string, string[]>
    [key: string]: unknown
  }
  extends?: string | string[]
  files?: string[]
  references?: Array<Record<string, unknown>>
  include?: string[]
  exclude?: string[]
  [key: string]: unknown
}

export function getTsConfig(
  fsMapOrAllFilePaths: Record<string, string> | string[],
): TsConfig | null {
  if (Array.isArray(fsMapOrAllFilePaths)) return null
  const tsconfigContent = fsMapOrAllFilePaths["tsconfig.json"]
  if (!tsconfigContent) return null
  try {
    const sanitizedContent = stripJsonTrailingCommas(
      stripComments(tsconfigContent),
    )
    const parsed = JSON.parse(sanitizedContent) as TsConfig
    return parsed
  } catch (e: any) {
    throw new Error(`Failed to parse tsconfig.json: ${e.message}`)
  }
}

export function resolveWithTsconfigPaths(opts: {
  importPath: string
  normalizedFilePathMap: Map<string, string>
  extensions: string[]
  tsConfig: TsConfig | null
  tsconfigDir?: string
}): string | null {
  const {
    importPath,
    normalizedFilePathMap,
    extensions,
    tsConfig,
    tsconfigDir,
  } = opts
  const paths = tsConfig?.compilerOptions?.paths
  if (!paths) return null
  const baseUrl = tsConfig?.compilerOptions?.baseUrl || "."

  for (const [alias, targets] of Object.entries(paths)) {
    // Support patterns like "@src/*" or "utils/*" and also exact matches without "*"
    const hasWildcard = alias.includes("*")
    if (hasWildcard) {
      const [prefix, suffix = ""] = alias.split("*")
      if (
        importPath.length < prefix.length + suffix.length ||
        !importPath.startsWith(prefix) ||
        !importPath.endsWith(suffix)
      ) {
        continue
      }
      const starMatch = importPath.slice(
        prefix.length,
        importPath.length - suffix.length,
      )
      for (const target of targets) {
        const replaced = target.replace("*", starMatch)
        const resolved = resolveTsconfigCandidate({
          targetPath: replaced,
          baseUrl,
          tsconfigDir,
          normalizedFilePathMap,
          extensions,
        })
        if (resolved) return resolved
      }
    } else {
      if (importPath !== alias) continue
      for (const target of targets) {
        const resolved = resolveTsconfigCandidate({
          targetPath: target,
          baseUrl,
          tsconfigDir,
          normalizedFilePathMap,
          extensions,
        })
        if (resolved) return resolved
      }
    }
  }

  const resolvedPathFromBaseUrl = resolveWithBaseUrl({
    importPath,
    normalizedFilePathMap,
    extensions,
    tsConfig,
    tsconfigDir,
  })

  if (resolvedPathFromBaseUrl) return resolvedPathFromBaseUrl

  return null
}

export function resolveWithBaseUrl(opts: {
  importPath: string
  normalizedFilePathMap: Map<string, string>
  extensions: string[]
  tsConfig: TsConfig | null
  tsconfigDir?: string
}): string | null {
  const {
    importPath,
    normalizedFilePathMap,
    extensions,
    tsConfig,
    tsconfigDir,
  } = opts
  const baseUrl = tsConfig?.compilerOptions?.baseUrl
  if (!baseUrl) return null

  return resolveTsconfigCandidate({
    targetPath: importPath,
    baseUrl,
    tsconfigDir,
    normalizedFilePathMap,
    extensions,
  })
}

export function matchesTsconfigPathPattern(
  importPath: string,
  tsConfig: TsConfig | null,
): boolean {
  const paths = tsConfig?.compilerOptions?.paths
  if (!paths) return false

  for (const [alias] of Object.entries(paths)) {
    const hasWildcard = alias.includes("*")
    if (hasWildcard) {
      const [prefix, suffix = ""] = alias.split("*")
      if (
        importPath.length >= prefix.length + suffix.length &&
        importPath.startsWith(prefix) &&
        importPath.endsWith(suffix)
      ) {
        return true
      }
    } else {
      if (importPath === alias) return true
    }
  }

  return false
}
