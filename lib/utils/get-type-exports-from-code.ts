import { stripComments } from "./strip-comments"

export const getTypeExportsFromCode = (code: string): string[] => {
  const strippedCode = stripComments(code)
  const typeExports: string[] = []
  const seen = new Set<string>()
  const addExport = (name: string) => {
    if (name && !seen.has(name)) {
      seen.add(name)
      typeExports.push(name)
    }
  }

  for (const match of strippedCode.matchAll(/export\s+type\s*\{([^}]+)\}/g)) {
    for (const specifier of match[1].split(",")) {
      const cleaned = specifier.trim()
      if (!cleaned) continue
      const aliasMatch = cleaned.match(/^(\w+)(?:\s+as\s+(\w+))?$/)
      if (aliasMatch) {
        addExport(aliasMatch[2] ?? aliasMatch[1])
      }
    }
  }

  for (const match of strippedCode.matchAll(
    /export\s+(?:declare\s+)?type\s+(\w+)\s*(?:=|<)/g,
  )) {
    addExport(match[1])
  }

  for (const match of strippedCode.matchAll(
    /export\s+(?:declare\s+)?interface\s+(\w+)/g,
  )) {
    addExport(match[1])
  }

  return typeExports
}
