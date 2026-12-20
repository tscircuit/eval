/**
 * Check if the entrypoint is a TypeScript file
 */
export function isTypeScriptEntrypoint(entrypoint: string | null): boolean {
  if (!entrypoint) return false
  const normalized = entrypoint.trim().toLowerCase()
  if (/\.d\.[cm]?ts$/.test(normalized)) return false
  return /\.(?:[cm]?ts|tsx)$/.test(normalized)
}
