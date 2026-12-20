/**
 * Extract the base package name from an import name
 * Handles scoped packages and subpaths
 *
 * Examples:
 * - "@scope/package/subpath" -> "@scope/package"
 * - "lodash/get" -> "lodash"
 * - "react" -> "react"
 */
export function extractBasePackageName(importName: string): string {
  const trimmed = importName.trim()
  let basePackageName = trimmed
  if (trimmed.startsWith("@")) {
    // Scoped package: @scope/package or @scope/package/subpath
    const parts = trimmed.split("/")
    basePackageName =
      parts.length >= 2 && parts[1] ? `${parts[0]}/${parts[1]}` : trimmed
  } else {
    // Regular package: package or package/subpath
    basePackageName = trimmed.split("/")[0]
  }
  return basePackageName
}
