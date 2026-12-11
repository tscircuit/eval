import { normalizeFilePath } from "./normalizeFsMap"
import { resolveRelativePath } from "lib/utils/resolveRelativePath"
import {
  collapseRelativeSegments,
  resolveWithTsconfigPaths,
  type TsConfig,
  resolveWithBaseUrl,
} from "./tsconfigPaths"

const FILE_EXTENSIONS = [
  "tsx",
  "ts",
  "json",
  "js",
  "jsx",
  "obj",
  "gltf",
  "glb",
  "stl",
  "step",
  "stp",
]

/**
 * Resolves a normalized path against the virtual filesystem, preferring an
 * exact file, then an extension match, and finally a directory index file.
 * Returns the original filesystem path so callers preserve its casing.
 */
const resolveNormalizedFilePath = (
  normalizedPath: string,
  normalizedFilePathMap: Map<string, string>,
  allowRootIndex = false,
) => {
  const candidatePaths = normalizedPath ? [normalizedPath] : []

  if (normalizedPath) {
    for (const ext of FILE_EXTENSIONS) {
      candidatePaths.push(`${normalizedPath}.${ext}`)
    }
  }

  let directoryPath = normalizedPath
  while (directoryPath.endsWith("/")) {
    directoryPath = directoryPath.slice(0, -1)
  }
  if (directoryPath) {
    for (const ext of FILE_EXTENSIONS) {
      candidatePaths.push(`${directoryPath}/index.${ext}`)
    }
  } else if (allowRootIndex) {
    for (const ext of FILE_EXTENSIONS) {
      candidatePaths.push(`index.${ext}`)
    }
  }

  for (const candidatePath of candidatePaths) {
    const resolvedPath = normalizedFilePathMap.get(candidatePath)
    if (resolvedPath) return resolvedPath
  }

  return null
}

export const resolveFilePath = (
  unknownFilePath: string,
  fsMapOrAllFilePaths: Record<string, string> | string[],
  cwd?: string,
  opts: { tsConfig?: TsConfig | null; tsconfigDir?: string } = {},
) => {
  const tsConfig = opts.tsConfig ?? null
  const isRelativeImport =
    unknownFilePath === "." ||
    unknownFilePath === ".." ||
    unknownFilePath.startsWith("./") ||
    unknownFilePath.startsWith("../")
  const hasBaseUrl = !!tsConfig?.compilerOptions?.baseUrl

  // Handle parent directory navigation properly
  const resolvedPath =
    cwd && (isRelativeImport || !hasBaseUrl)
      ? resolveRelativePath(unknownFilePath, cwd)
      : unknownFilePath

  const filePaths = new Set(
    Array.isArray(fsMapOrAllFilePaths)
      ? fsMapOrAllFilePaths
      : Object.keys(fsMapOrAllFilePaths),
  )

  if (filePaths.has(resolvedPath)) {
    return resolvedPath
  }

  const normalizedFilePathMap = new Map<string, string>()
  for (const filePath of filePaths) {
    normalizedFilePathMap.set(normalizeFilePath(filePath), filePath)
  }

  const normalizedResolvedPath = collapseRelativeSegments(resolvedPath)

  // When baseUrl is set, non-relative imports should go through baseUrl resolution
  if (isRelativeImport || !hasBaseUrl) {
    const resolvedFilePath = resolveNormalizedFilePath(
      normalizedResolvedPath,
      normalizedFilePathMap,
      isRelativeImport,
    )
    if (resolvedFilePath) return resolvedFilePath
  }

  // Try resolving using tsconfig "paths" mapping when the import is non-relative
  if (!isRelativeImport) {
    const resolvedPathFromPaths = resolveWithTsconfigPaths({
      importPath: unknownFilePath,
      normalizedFilePathMap,
      extensions: FILE_EXTENSIONS,
      tsConfig,
      tsconfigDir: opts.tsconfigDir,
    })
    if (resolvedPathFromPaths) return resolvedPathFromPaths

    const resolvedPathFromBaseUrl = resolveWithBaseUrl({
      importPath: unknownFilePath,
      normalizedFilePathMap,
      extensions: FILE_EXTENSIONS,
      tsConfig,
      tsconfigDir: opts.tsconfigDir,
    })
    if (resolvedPathFromBaseUrl) return resolvedPathFromBaseUrl
  }

  // Check if it's an absolute import (only if no baseUrl is configured in tsconfig)
  // When baseUrl is set, imports should resolve via baseUrl or fail, not fall back to absolute paths
  if (!isRelativeImport && !hasBaseUrl) {
    const normalizedUnknownFilePath = normalizeFilePath(unknownFilePath)
    return resolveNormalizedFilePath(
      normalizedUnknownFilePath,
      normalizedFilePathMap,
    )
  }

  return null
}

export const resolveFilePathOrThrow = (
  unknownFilePath: string,
  fsMapOrAllFilePaths: Record<string, string> | string[],
  cwd?: string,
  opts: { tsConfig?: TsConfig | null; tsconfigDir?: string } = {},
) => {
  const resolvedFilePath = resolveFilePath(
    unknownFilePath,
    fsMapOrAllFilePaths,
    cwd,
    opts,
  )
  if (!resolvedFilePath) {
    const availablePaths = Array.isArray(fsMapOrAllFilePaths)
      ? fsMapOrAllFilePaths
      : Object.keys(fsMapOrAllFilePaths)
    throw new Error(
      `File not found "${unknownFilePath}", available paths:\n\n${availablePaths.join(", ")}`,
    )
  }
  return resolvedFilePath
}
