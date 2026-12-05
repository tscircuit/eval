import { stripComments } from "./strip-comments"

type LiteralSpan = [start: number, end: number]

const isEscaped = (code: string, index: number): boolean => {
  let backslashes = 0
  for (let k = index - 1; k >= 0 && code[k] === "\\"; k--) {
    backslashes++
  }
  return backslashes % 2 === 1
}

const getStringAndTemplateSpans = (code: string): LiteralSpan[] => {
  const spans: LiteralSpan[] = []
  let i = 0
  let mode: "code" | "single" | "double" | "template" = "code"
  let spanStart = -1
  const templateBraceStack: number[] = []

  while (i < code.length) {
    const ch = code[i]
    const next = code[i + 1]

    if (mode === "single") {
      if (ch === "'" && !isEscaped(code, i)) {
        spans.push([spanStart, i + 1])
        mode = "code"
      }
      i++
      continue
    }

    if (mode === "double") {
      if (ch === '"' && !isEscaped(code, i)) {
        spans.push([spanStart, i + 1])
        mode = "code"
      }
      i++
      continue
    }

    if (mode === "template") {
      if (ch === "`" && !isEscaped(code, i)) {
        spans.push([spanStart, i + 1])
        mode = "code"
        i++
        continue
      }
      if (ch === "$" && next === "{" && !isEscaped(code, i)) {
        spans.push([spanStart, i + 2])
        templateBraceStack.push(0)
        mode = "code"
        i += 2
        continue
      }
      i++
      continue
    }

    if (ch === "'" && !isEscaped(code, i)) {
      spanStart = i
      mode = "single"
      i++
      continue
    }
    if (ch === '"' && !isEscaped(code, i)) {
      spanStart = i
      mode = "double"
      i++
      continue
    }
    if (ch === "`" && !isEscaped(code, i)) {
      spanStart = i
      mode = "template"
      i++
      continue
    }

    if (templateBraceStack.length > 0) {
      if (ch === "{") {
        templateBraceStack[templateBraceStack.length - 1]++
      } else if (ch === "}") {
        if (templateBraceStack[templateBraceStack.length - 1] === 0) {
          templateBraceStack.pop()
          spanStart = i
          mode = "template"
        } else {
          templateBraceStack[templateBraceStack.length - 1]--
        }
      }
    }
    i++
  }

  if (mode !== "code" && spanStart >= 0) {
    spans.push([spanStart, code.length])
  }

  return spans
}

const isIndexInsideLiteral = (index: number, spans: LiteralSpan[]): boolean => {
  let lo = 0
  let hi = spans.length - 1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    const [start, end] = spans[mid]
    if (index < start) {
      hi = mid - 1
    } else if (index >= end) {
      lo = mid + 1
    } else {
      return true
    }
  }
  return false
}

const isTypeOnlySpecifier = (specifier: string): boolean => {
  const trimmed = specifier.trim()
  const typePrefixMatch = /^type\s+(.+)$/.exec(trimmed)
  if (!typePrefixMatch) return false
  const rest = typePrefixMatch[1].trim()
  // `import { type as myAlias }` imports a runtime value named `type`
  if (/^as\s+[\w$]+$/.test(rest)) return false
  return true
}

const isAllTypeSpecifiersBraceBlock = (braceContent: string): boolean => {
  const parts = braceContent
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
  return parts.length > 0 && parts.every(isTypeOnlySpecifier)
}

export const getImportsFromCode = (code: string): string[] => {
  const strippedCode = stripComments(code)
  const literalSpans = getStringAndTemplateSpans(strippedCode)

  // Match static ESM import statements (including minified and multiline forms)
  const importRegex =
    /(?:^|[;\n\r}])\s*(import\s*(?:type\s*(?:\*\s*as\s+[\w$]+|\{[^}]*\}|[\w$]+)\s*from\s*|(?:[\w$]+\s*,\s*)?(?:\*\s*as\s+[\w$]+|\{[^}]*\}|[\w$]+)\s*from\s*)?['"]([^'"]+)['"])/gm
  const imports: string[] = []
  let match: RegExpExecArray | null

  // biome-ignore lint/suspicious/noAssignInExpressions: <explanation>
  while ((match = importRegex.exec(strippedCode)) !== null) {
    const statement = match[1]
    const keywordIndex = match.index + match[0].indexOf(statement)
    if (isIndexInsideLiteral(keywordIndex, literalSpans)) {
      continue
    }
    // Skip `import type Foo from ...`, `import type * as NS from ...`, `import type { ... } from ...`
    // while keeping `import type from "./runtime-value-named-type"`
    if (/^import\s+type(?:\s*[*{}]|\s+[\w$]+\s+from\b)/.test(statement)) {
      continue
    }
    // Skip `import { type A, type B as C } from ...` when there is no default value import
    // and every named specifier is `type`-only
    const namedOnlyMatch = /^import\s*\{([^}]*)\}\s*from\b/.exec(statement)
    if (namedOnlyMatch && isAllTypeSpecifiersBraceBlock(namedOnlyMatch[1])) {
      continue
    }
    imports.push(match[2])
  }

  // Match re-exports (including multiple per line and minified forms)
  const reExportRegex =
    /(?:^|[;\n\r}])\s*(export(?:\s+type\b)?\s*(?:\*\s*as\s+[\w$]+\s*from\b|\*\s*from\b|\{[^}]*\}\s*from)\s*['"]([^'"]+)['"])/gm
  let reExportMatch: RegExpExecArray | null
  // biome-ignore lint/suspicious/noAssignInExpressions: <explanation>
  while ((reExportMatch = reExportRegex.exec(strippedCode)) !== null) {
    const statement = reExportMatch[1]
    const keywordIndex =
      reExportMatch.index + reExportMatch[0].indexOf(statement)
    if (isIndexInsideLiteral(keywordIndex, literalSpans)) {
      continue
    }
    if (/^export\s+type\b/.test(statement)) {
      continue
    }
    const namedReExportMatch = /^export\s*\{([^}]*)\}\s*from\b/.exec(statement)
    if (
      namedReExportMatch &&
      isAllTypeSpecifiersBraceBlock(namedReExportMatch[1])
    ) {
      continue
    }
    imports.push(reExportMatch[2])
  }

  // Match CommonJS require() calls outside string/template literals
  const requireRegex = /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g
  let requireMatch: RegExpExecArray | null = requireRegex.exec(strippedCode)
  while (requireMatch !== null) {
    if (!isIndexInsideLiteral(requireMatch.index, literalSpans)) {
      imports.push(requireMatch[1])
    }
    requireMatch = requireRegex.exec(strippedCode)
  }

  return imports
}
