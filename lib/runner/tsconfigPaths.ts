import { normalizeFilePath } from "./normalizeFsMap"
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

export function collapseRelativeSegments(filePath: string): string {
  const trimmed = filePath.replace(/\\/g, "/").trim()
  const parts = trimmed.split("/")
  const collapsed: string[] = []
  for (const part of parts) {
    if (!part || part === ".") continue
    if (part === "..") {
      if (collapsed.length > 0 && collapsed.at(-1) !== "..") {
        collapsed.pop()
      } else if (collapsed.length === 0 && !trimmed.startsWith("/")) {
        collapsed.push("..")
      }
      continue
    }
    collapsed.push(part)
  }
  return normalizeFilePath(collapsed.join("/"))
}

function tryResolveTsconfigCandidate(
  candidate: string,
  normalizedFilePathMap: Map<string, string>,
  extensions: string[],
): string | null {
  const normalizedCandidate = collapseRelativeSegments(candidate)
  if (!normalizedCandidate) return null
  if (normalizedFilePathMap.has(normalizedCandidate)) {
    return normalizedFilePathMap.get(normalizedCandidate)!
  }
  for (const ext of extensions) {
    const withExt = `${normalizedCandidate}.${ext}`
    if (normalizedFilePathMap.has(withExt)) {
      return normalizedFilePathMap.get(withExt)!
    }
  }
  for (const ext of extensions) {
    const indexWithExt = `${normalizedCandidate}/index.${ext}`
    if (normalizedFilePathMap.has(indexWithExt)) {
      return normalizedFilePathMap.get(indexWithExt)!
    }
  }
  return null
}

function wildcardMatchesImport(
  importPath: string,
  prefix: string,
  suffix: string,
): boolean {
  return (
    importPath.length >= prefix.length + suffix.length &&
    importPath.startsWith(prefix) &&
    importPath.endsWith(suffix)
  )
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

  const rawBaseUrl = tsConfig?.compilerOptions?.baseUrl
  const baseDir = tsconfigDir || "."
  const effectiveBase = rawBaseUrl ? `${baseDir}/${rawBaseUrl}` : baseDir
  const toCandidatePath = (targetPath: string) =>
    targetPath.startsWith("/") ? targetPath : `${effectiveBase}/${targetPath}`

  for (const [alias, targets] of Object.entries(paths)) {
    // Support patterns like "@src/*" or "utils/*" and also exact matches without "*"
    const hasWildcard = alias.includes("*")
    if (hasWildcard) {
      const [prefix, rawSuffix] = alias.split("*")
      const suffix = rawSuffix || ""
      if (!wildcardMatchesImport(importPath, prefix, suffix)) {
        continue
      }
      const starMatch = importPath.slice(
        prefix.length,
        importPath.length - suffix.length,
      )
      for (const target of targets) {
        const replaced = target.replace("*", starMatch)
        const resolved = tryResolveTsconfigCandidate(
          toCandidatePath(replaced),
          normalizedFilePathMap,
          extensions,
        )
        if (resolved) return resolved
      }
    } else {
      if (importPath !== alias) continue
      for (const target of targets) {
        const resolved = tryResolveTsconfigCandidate(
          toCandidatePath(target),
          normalizedFilePathMap,
          extensions,
        )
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

  const baseDir = tsconfigDir || "."
  return tryResolveTsconfigCandidate(
    `${baseDir}/${baseUrl}/${importPath}`,
    normalizedFilePathMap,
    extensions,
  )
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
      const [prefix, rawSuffix] = alias.split("*")
      if (wildcardMatchesImport(importPath, prefix, rawSuffix || "")) {
        return true
      }
    } else {
      if (importPath === alias) return true
    }
  }

  return false
}
