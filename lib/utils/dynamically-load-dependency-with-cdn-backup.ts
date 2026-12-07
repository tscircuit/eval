import { getJscdnPackageUrl } from "./npm-cdn-urls"

/**
 * Transforms relative /npm/ imports from jsdelivr CDN code to absolute URLs.
 */
export const transformJsDelivrImports = (code: string): string => {
  // Match both static imports: from "/npm/..." and dynamic imports: import("/npm/...")
  // Pattern handles both single and double quotes
  return code
    .replace(/from\s*["']\/npm\//g, 'from "https://cdn.jsdelivr.net/npm/')
    .replace(
      /import\s*\(\s*["']\/npm\//g,
      'import("https://cdn.jsdelivr.net/npm/',
    )
}

export const dynamicallyLoadModuleWithCdnBackup = async (
  packageName: string,
  opts: { disableCdnLoading?: boolean } = {},
): Promise<any> => {
  try {
    // First, try to import using Node.js resolution
    return await import(packageName)
  } catch (e) {
    if (opts.disableCdnLoading) {
      throw e
    }
    console.log(`Failed to load ${packageName} locally, trying CDN fallback...`)
    const cdnUrls = [
      `${getJscdnPackageUrl(packageName)}/+esm`,
      `https://cdn.jsdelivr.net/npm/${packageName}/+esm`,
    ]
    let lastCdnError: unknown

    for (const cdnUrl of cdnUrls) {
      try {
        const res = await fetch(cdnUrl)
        if (!res.ok) {
          throw new Error(
            `Failed to fetch ${packageName} from CDN: ${res.statusText}`,
          )
        }
        let code = await res.text()

        // Transform relative /npm/ imports to absolute jsdelivr URLs.
        // This is needed because blob URLs resolve relative imports against the page origin.
        code = transformJsDelivrImports(code)

        const blob = new Blob([code], { type: "application/javascript" })
        const url = URL.createObjectURL(blob)
        try {
          return await import(url)
        } finally {
          URL.revokeObjectURL(url)
        }
      } catch (cdnError) {
        lastCdnError = cdnError
      }
    }

    if (lastCdnError) {
      console.error(
        `CDN fallback for ${packageName} also failed:`,
        lastCdnError,
      )
      throw lastCdnError
    }

    throw new Error(`CDN fallback for ${packageName} failed`)
  }
}

export const dynamicallyLoadDependencyWithCdnBackup = async (
  packageName: string,
): Promise<any> => {
  const module = await dynamicallyLoadModuleWithCdnBackup(packageName)
  return module.default
}
