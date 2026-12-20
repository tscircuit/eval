import { stripComments } from "./strip-comments"

export const getImportsFromCode = (code: string): string[] => {
  const strippedCode = stripComments(code)
  // Match basic import patterns including combined default and namespace imports
  // This regex handles both regular multi-line code and minified single-line code
  const importRegex =
    /(?:^|[;\n\r}])\s*import\s*(?:(?:[\w$]+\s*,\s*)?(?:\*\s*as\s+[\w$]+|\{[^}]+\}|[\w$]+)\s*from\s*)?['"]([^'"]+)['"]/gm
  const imports: string[] = []
  let match: RegExpExecArray | null

  // biome-ignore lint/suspicious/noAssignInExpressions: <explanation>
  while ((match = importRegex.exec(strippedCode)) !== null) {
    const fullMatch = match[0]
    if (/\bimport\s+type\b/.test(fullMatch)) {
      continue
    }
    imports.push(match[1])
  }

  // Match re-exports
  const reExportRegex =
    /^\s*export\s+(?:type\s+)?(?:\*\s+as\s+[\w$]+|\*|\{[^}]+\})\s+from\s*['"](.+?)['"]/gm
  let reExportMatch: RegExpExecArray | null
  // biome-ignore lint/suspicious/noAssignInExpressions: <explanation>
  while ((reExportMatch = reExportRegex.exec(strippedCode)) !== null) {
    const fullMatch = reExportMatch[0]
    if (/^\s*export\s+type\b/.test(fullMatch)) {
      continue
    }
    imports.push(reExportMatch[1])
  }

  // Match CommonJS require() calls (excluding member calls like obj.require())
  const requireRegex = /(?:^|[^\w$.])require\s*\(\s*['"]([^'"]+)['"]\s*\)/g
  let requireMatch: RegExpExecArray | null = requireRegex.exec(strippedCode)
  while (requireMatch !== null) {
    imports.push(requireMatch[1])
    requireMatch = requireRegex.exec(strippedCode)
  }

  return imports
}
