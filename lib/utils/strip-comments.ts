const isEscaped = (code: string, index: number): boolean => {
  let backslashes = 0
  for (let k = index - 1; k >= 0 && code[k] === "\\"; k--) {
    backslashes++
  }
  return backslashes % 2 === 1
}

export const stripComments = (code: string): string => {
  let out = ""
  let i = 0

  let inSingle = false
  let inDouble = false
  let inTemplate = false
  const templateBraceStack: number[] = []

  while (i < code.length) {
    const ch = code[i]
    const next = code[i + 1]

    if (inTemplate) {
      if (ch === "`" && !isEscaped(code, i)) {
        inTemplate = false
        out += ch
        i++
        continue
      }
      if (ch === "$" && next === "{" && !isEscaped(code, i)) {
        inTemplate = false
        templateBraceStack.push(0)
        out += "${"
        i += 2
        continue
      }
      out += ch
      i++
      continue
    }

    // Handle string/template literal states (so we don't treat comment markers inside strings as comments)
    if (!inDouble && ch === "'" && !isEscaped(code, i)) {
      inSingle = !inSingle
      out += ch
      i++
      continue
    }
    if (!inSingle && ch === '"' && !isEscaped(code, i)) {
      inDouble = !inDouble
      out += ch
      i++
      continue
    }
    if (!inSingle && !inDouble && ch === "`" && !isEscaped(code, i)) {
      inTemplate = true
      out += ch
      i++
      continue
    }

    // If we're not inside a string/template, track template ${...} braces and remove comments
    if (!inSingle && !inDouble) {
      if (templateBraceStack.length > 0) {
        if (ch === "{") {
          templateBraceStack[templateBraceStack.length - 1]++
          out += ch
          i++
          continue
        }
        if (ch === "}") {
          if (templateBraceStack[templateBraceStack.length - 1] === 0) {
            templateBraceStack.pop()
            inTemplate = true
            out += ch
            i++
            continue
          }
          templateBraceStack[templateBraceStack.length - 1]--
          out += ch
          i++
          continue
        }
      }

      // Line comment //
      if (ch === "/" && next === "/") {
        // Replace with spaces to keep column alignment; preserve newline
        out += "  "
        i += 2
        while (i < code.length && code[i] !== "\n") {
          out += " "
          i++
        }
        continue
      }

      // Block comment /* ... */
      if (ch === "/" && next === "*") {
        out += "  "
        i += 2
        while (i < code.length) {
          if (code[i] === "\n") out += "\n"
          else out += " "
          if (code[i] === "*" && code[i + 1] === "/") {
            out += " " // for '/'
            i += 2
            break
          }
          i++
        }
        continue
      }
    }

    out += ch
    i++
  }

  return out
}
