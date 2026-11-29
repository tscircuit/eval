import { normalizeFilePath } from "./normalizeFsMap"

type NormalizedFilePath = string

export function resolveTsconfigCandidate(opts: {
  targetPath: string
  baseUrl?: string
  tsconfigDir?: string
  normalizedFilePathMap: Map<NormalizedFilePath, string>
  extensions: string[]
}): string | null {
  const {
    targetPath,
    baseUrl,
    tsconfigDir,
    normalizedFilePathMap,
    extensions,
  } = opts

  const rawPath = targetPath.startsWith("/")
    ? targetPath
    : [tsconfigDir || ".", baseUrl || ".", targetPath].join("/")

  const resolvedSegments: string[] = []
  for (const segment of rawPath.replace(/\\/g, "/").split("/")) {
    if (!segment || segment === ".") continue
    if (segment === "..") {
      if (resolvedSegments.length === 0) return null
      resolvedSegments.pop()
      continue
    }
    resolvedSegments.push(segment)
  }

  const normalizedCandidate = normalizeFilePath(resolvedSegments.join("/"))
  if (normalizedFilePathMap.has(normalizedCandidate)) {
    return normalizedFilePathMap.get(normalizedCandidate)!
  }

  for (const ext of extensions) {
    const withExt = `${normalizedCandidate}.${ext}`
    if (normalizedFilePathMap.has(withExt)) {
      return normalizedFilePathMap.get(withExt)!
    }
  }

  if (normalizedCandidate) {
    for (const ext of extensions) {
      const indexCandidate = `${normalizedCandidate}/index.${ext}`
      if (normalizedFilePathMap.has(indexCandidate)) {
        return normalizedFilePathMap.get(indexCandidate)!
      }
    }
  }

  return null
}
