/**
 * Resolve an importPath relative to a cwd, supporting ../, ./ and absolute paths.
 */
export function resolveRelativePath(importPath: string, cwd: string): string {
  const normalizedImport = importPath.replace(/\\/g, "/")
  const baseSegments = normalizedImport.startsWith("/")
    ? []
    : cwd.replace(/\\/g, "/").split("/").filter(Boolean)

  const resolvedSegments = [...baseSegments]
  for (const segment of normalizedImport.split("/")) {
    if (!segment || segment === ".") continue
    if (segment === "..") {
      resolvedSegments.pop()
      continue
    }
    resolvedSegments.push(segment)
  }

  return resolvedSegments.join("/")
}
