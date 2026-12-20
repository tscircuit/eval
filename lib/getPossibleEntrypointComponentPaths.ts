import { normalizeFilePath } from "./runner/normalizeFsMap"

export const getPossibleEntrypointComponentPaths = (
  fsMap: Record<string, string>,
): string[] => {
  const normalizedFsMap: Record<string, string> = {}
  for (const [path, content] of Object.entries(fsMap)) {
    normalizedFsMap[normalizeFilePath(path)] = content
  }

  const possible = new Set<string>()

  if ("tscircuit.config.json" in normalizedFsMap) {
    try {
      const config = JSON.parse(normalizedFsMap["tscircuit.config.json"])
      if (typeof config.mainEntrypoint === "string") {
        const normalizedMain = normalizeFilePath(config.mainEntrypoint.trim())
        if (normalizedMain) {
          possible.add(normalizedMain)
        }
      }
    } catch {
      /* ignore */
    }
  }

  if (Object.hasOwn(normalizedFsMap, "index.tsx")) possible.add("index.tsx")
  if (Object.hasOwn(normalizedFsMap, "index.ts")) possible.add("index.ts")

  const projectFiles = Object.keys(normalizedFsMap).filter(
    (k) => !k.startsWith("node_modules/"),
  )

  const circuitFiles = projectFiles.filter((k) => k.endsWith(".circuit.tsx"))
  for (const file of circuitFiles) {
    possible.add(file)
  }

  const tsxFiles = projectFiles.filter((k) => k.endsWith(".tsx"))
  if (tsxFiles.length === 1) {
    possible.add(tsxFiles[0])
  }

  return Array.from(possible)
}
