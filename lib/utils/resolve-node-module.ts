import { dirname } from "./dirname"
import { normalizePackageEntrypoint } from "./normalize-package-entrypoint"

type ExportValue =
  | string
  | null
  | Record<string, string | null | Record<string, string | null>>

interface PackageJson {
  main?: string
  module?: string
  browser?: string | Record<string, string | false>
  exports?: string | Record<string, ExportValue>
}

interface NodeResolutionContext {
  fsMap: Record<string, string>
  extensions: string[]
  basePath: string
  modulePath: string
}

function getBrowserMappedEntrypoint(packageJson: PackageJson): string | null {
  if (!packageJson.browser || typeof packageJson.browser === "string") {
    return null
  }

  const entryPoint = packageJson.module || packageJson.main || "index.js"
  const browserEntrypoint = packageJson.browser[entryPoint]
  if (typeof browserEntrypoint === "string") return browserEntrypoint

  const normalizedEntryPoint = normalizePackageEntrypoint(entryPoint)
  const normalizedBrowserEntrypoint =
    packageJson.browser[`./${normalizedEntryPoint}`] ??
    packageJson.browser[normalizedEntryPoint]

  return typeof normalizedBrowserEntrypoint === "string"
    ? normalizedBrowserEntrypoint
    : null
}

function createContext(
  modulePath: string,
  fsMap: Record<string, string>,
  basePath: string,
): NodeResolutionContext {
  return {
    fsMap,
    extensions: [".js", ".jsx", ".ts", ".tsx", ".json"],
    basePath,
    modulePath,
  }
}

function findPackageJson(nodeModulesPath: string, ctx: NodeResolutionContext) {
  const packageJsonPath = `${nodeModulesPath}/package.json`
  if (!ctx.fsMap[packageJsonPath]) return null
  try {
    return JSON.parse(ctx.fsMap[packageJsonPath]) as PackageJson
  } catch {
    return null
  }
}

function tryResolveWithExtensions(
  path: string,
  ctx: NodeResolutionContext,
): string | null {
  if (ctx.fsMap[path]) return path

  for (const ext of ctx.extensions) {
    const pathWithExt = path.replace(/\.js$|\.jsx$/, "") + ext
    if (ctx.fsMap[pathWithExt]) return pathWithExt
  }
  return null
}

function resolveExportPath(
  nodeModulesPath: string,
  exportPath: string,
  ctx: NodeResolutionContext,
): string | null {
  const fullExportPath = `${nodeModulesPath}/${exportPath.replace(/^\.\//, "")}`
  return tryResolveWithExtensions(fullExportPath, ctx)
}

function resolveConditionalExport(exportValue: ExportValue): string | null {
  if (typeof exportValue === "string") {
    return exportValue
  }

  if (!exportValue || typeof exportValue !== "object") {
    return null
  }

  // Handle conditional exports - try common conditions in order of preference
  const conditions = ["import", "default", "require", "node", "browser"]
  for (const condition of conditions) {
    if (exportValue[condition]) {
      const conditionValue = exportValue[condition]
      if (typeof conditionValue === "string") {
        return conditionValue
      }
      // Recursively handle nested conditions
      const resolved = resolveConditionalExport(conditionValue)
      if (resolved) return resolved
    }
  }

  return null
}

function resolvePackageExports(
  nodeModulesPath: string,
  packageJson: PackageJson,
  remainingPath: string,
  ctx: NodeResolutionContext,
): { path: string | null; blocked?: boolean } {
  if (!packageJson.exports) return { path: null }

  if (typeof packageJson.exports === "string") {
    if (remainingPath === "") {
      return {
        path: resolveExportPath(nodeModulesPath, packageJson.exports, ctx),
      }
    }
    return { path: null }
  }

  // Handle default export condition (when no subpath)
  const defaultExport = packageJson.exports["."]
  if (remainingPath === "" && defaultExport !== undefined) {
    if (defaultExport === null) return { path: null, blocked: true }
    const exportPath = resolveConditionalExport(defaultExport)
    if (exportPath) {
      const resolved = resolveExportPath(nodeModulesPath, exportPath, ctx)
      if (resolved) return { path: resolved }
    }
  }

  // Handle subpath exports
  if (remainingPath) {
    const subpathKey = `./${remainingPath}`
    if (Object.prototype.hasOwnProperty.call(packageJson.exports, subpathKey)) {
      const subpathExport = packageJson.exports[subpathKey]
      if (subpathExport === null) return { path: null, blocked: true }
      const exportPath = resolveConditionalExport(subpathExport)
      if (exportPath) {
        const resolved = resolveExportPath(nodeModulesPath, exportPath, ctx)
        if (resolved) return { path: resolved }
      }
    }

    // Handle wildcard subpath pattern exports (most specific prefix/suffix first)
    const patternMatches: Array<{
      prefix: string
      suffix: string
      matched: string
      exportValue: ExportValue
    }> = []

    for (const [pattern, exportValue] of Object.entries(packageJson.exports)) {
      if (!pattern.startsWith("./")) continue
      const starIndex = pattern.indexOf("*")
      if (starIndex === -1 || pattern.indexOf("*", starIndex + 1) !== -1) {
        continue
      }
      const prefix = pattern.slice(0, starIndex)
      const suffix = pattern.slice(starIndex + 1)
      if (
        subpathKey.length >= prefix.length + suffix.length &&
        subpathKey.startsWith(prefix) &&
        subpathKey.endsWith(suffix)
      ) {
        const matched = subpathKey.slice(
          prefix.length,
          subpathKey.length - suffix.length,
        )
        patternMatches.push({ prefix, suffix, matched, exportValue })
      }
    }

    patternMatches.sort(
      (a, b) =>
        b.prefix.length - a.prefix.length || b.suffix.length - a.suffix.length,
    )

    for (const match of patternMatches) {
      if (match.exportValue === null) return { path: null, blocked: true }
      const exportPath = resolveConditionalExport(match.exportValue)
      if (exportPath) {
        const substituted = exportPath.replace(/\*/g, match.matched)
        const resolved = resolveExportPath(nodeModulesPath, substituted, ctx)
        if (resolved) return { path: resolved }
      }
    }
  }

  // Handle top-level conditional exports (legacy format)
  const importExport = packageJson.exports.import
  if (remainingPath === "" && importExport !== undefined) {
    const exportPath = resolveConditionalExport(importExport)
    if (exportPath) {
      const resolved = resolveExportPath(nodeModulesPath, exportPath, ctx)
      if (resolved) return { path: resolved }
    }
  }

  return { path: null }
}

function resolvePackageEntryPoint(
  nodeModulesPath: string,
  packageJson: PackageJson,
  ctx: NodeResolutionContext,
): string | null {
  const entryPoint = normalizePackageEntrypoint(
    (typeof packageJson.browser === "string" && packageJson.browser) ||
      getBrowserMappedEntrypoint(packageJson) ||
      packageJson.module ||
      packageJson.main ||
      "index.js",
  )
  const fullPath = `${nodeModulesPath}/${entryPoint}`
  return tryResolveWithExtensions(fullPath, ctx)
}

function resolveRemainingPath(
  nodeModulesPath: string,
  remainingPath: string,
  ctx: NodeResolutionContext,
): string | null {
  if (!remainingPath) {
    // Try index files in the module root
    for (const ext of ctx.extensions) {
      const indexPath = `${nodeModulesPath}/index${ext}`
      if (ctx.fsMap[indexPath]) return indexPath
    }
    return null
  }

  const fullPath = `${nodeModulesPath}/${remainingPath}`
  const directMatch = tryResolveWithExtensions(fullPath, ctx)
  if (directMatch) return directMatch

  // Try index files
  for (const ext of ctx.extensions) {
    const indexPath = `${fullPath}/index${ext}`
    if (ctx.fsMap[indexPath]) return indexPath
  }
  return null
}

function resolveNodeModuleInPath(
  searchPath: string,
  ctx: NodeResolutionContext,
): string | null {
  const moduleParts = ctx.modulePath.split("/")
  const scope = moduleParts[0].startsWith("@")
    ? moduleParts.slice(0, 2).join("/")
    : moduleParts[0]
  const remainingPath = moduleParts.slice(scope.includes("/") ? 2 : 1).join("/")
  const nodeModulesPath = `${searchPath === "" || searchPath === "." ? "" : `${searchPath}/`}node_modules/${scope}`

  // Try to find package.json
  const packageJson = findPackageJson(nodeModulesPath, ctx)
  if (packageJson) {
    // Try resolving through exports field
    const exportsResolution = resolvePackageExports(
      nodeModulesPath,
      packageJson,
      remainingPath,
      ctx,
    )
    if (exportsResolution.blocked) return null
    if (exportsResolution.path) return exportsResolution.path

    // Only resolve main/module/browser entrypoints for package root imports
    if (!remainingPath) {
      const entryPointResolution = resolvePackageEntryPoint(
        nodeModulesPath,
        packageJson,
        ctx,
      )
      if (entryPointResolution) return entryPointResolution
    }
  }

  // Try resolving remaining path
  const remainingPathResolution = resolveRemainingPath(
    nodeModulesPath,
    remainingPath,
    ctx,
  )
  if (remainingPathResolution) return remainingPathResolution

  // If not found and we have a parent directory, try there
  const parentPath = dirname(searchPath)
  if (parentPath && parentPath !== searchPath) {
    return resolveNodeModuleInPath(parentPath, ctx)
  }

  return null
}

export function resolveNodeModule(
  modulePath: string,
  fsMap: Record<string, string>,
  basePath: string,
): string | null {
  const ctx = createContext(modulePath, fsMap, basePath)
  return resolveNodeModuleInPath(ctx.basePath, ctx)
}
