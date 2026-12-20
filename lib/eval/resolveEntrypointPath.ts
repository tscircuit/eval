import { normalizePackageEntrypoint } from "lib/utils/normalize-package-entrypoint"
import { extractBasePackageName } from "./extractBasePackageName"

const moduleExtensions = [".js", ".jsx", ".ts", ".tsx", ".json"]

export const resolveEntrypointPath = (
  packageName: string,
  entrypoint: string,
  fsMap: Record<string, string>,
): string | null => {
  const basePackageName = extractBasePackageName(packageName)
  const normalizedEntrypoint = normalizePackageEntrypoint(entrypoint)
  const entrypointPath = `node_modules/${basePackageName}/${normalizedEntrypoint}`

  if (Object.hasOwn(fsMap, entrypointPath)) {
    return entrypointPath
  }

  const basePath = entrypointPath.replace(/\.js$|\.jsx$/, "")
  for (const ext of moduleExtensions) {
    const pathWithExt = basePath + ext
    if (Object.hasOwn(fsMap, pathWithExt)) return pathWithExt
  }

  const normalizedDir = entrypointPath.replace(/\/+$/, "")
  for (const ext of moduleExtensions) {
    const indexPath = `${normalizedDir}/index${ext}`
    if (Object.hasOwn(fsMap, indexPath)) return indexPath
  }

  return null
}
