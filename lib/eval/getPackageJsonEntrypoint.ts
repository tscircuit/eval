import { extractBasePackageName } from "./extractBasePackageName"

/**
 * Get the entrypoint from package.json (the "main" or "module" field)
 */
export function getPackageJsonEntrypoint(
  packageName: string,
  fsMap: Record<string, string>,
): string | null {
  const basePackageName = extractBasePackageName(packageName)
  const packageJsonPath = `node_modules/${basePackageName}/package.json`

  const packageJsonContent = fsMap[packageJsonPath]
  if (!packageJsonContent) return null

  try {
    const packageJson = JSON.parse(packageJsonContent)
    // Prefer the browser build when provided because eval runs in a browser-like
    // environment and many CommonJS main files require Node built-ins.
    if (packageJson.browser && typeof packageJson.browser === "object") {
      const entrypoint = packageJson.module || packageJson.main || "index.js"
      const normalizedEntrypoint = entrypoint.replace(/^\.\//, "")
      const browserEntrypoint =
        (Object.hasOwn(packageJson.browser, entrypoint)
          ? packageJson.browser[entrypoint]
          : undefined) ??
        (Object.hasOwn(packageJson.browser, `./${normalizedEntrypoint}`)
          ? packageJson.browser[`./${normalizedEntrypoint}`]
          : undefined) ??
        (Object.hasOwn(packageJson.browser, normalizedEntrypoint)
          ? packageJson.browser[normalizedEntrypoint]
          : undefined)

      if (typeof browserEntrypoint === "string") {
        return browserEntrypoint
      }
    }

    return (
      (typeof packageJson.browser === "string" && packageJson.browser) ||
      packageJson.module ||
      packageJson.main ||
      null
    )
  } catch {
    return null
  }
}
