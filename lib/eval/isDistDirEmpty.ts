import { extractBasePackageName } from "./extractBasePackageName"

const normalizeFsMapKey = (filePath: string) =>
  filePath
    .replace(/\\/g, "/")
    .replace(/^(?:\.\/|\/)+/, "")
    .replace(/\/{2,}/g, "/")

/**
 * Check if dist directory exists and has files
 */
export function isDistDirEmpty(
  packageName: string,
  fsMap: Record<string, string>,
): boolean {
  const basePackageName = extractBasePackageName(packageName)
  const distPath = `node_modules/${basePackageName}/dist`

  // Check if any files exist under dist/
  const hasFiles = Object.keys(fsMap).some((rawPath) =>
    normalizeFsMapKey(rawPath).startsWith(`${distPath}/`),
  )

  return !hasFiles
}
