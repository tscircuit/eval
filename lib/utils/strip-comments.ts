export const stripComments = (code: string): string => {
  let out = ""
  let i = 0

  let inSingle = false
  let inDouble = false
  let inTemplate = false
  let escaped = false

  while (i < code.length) {
    const ch = code[i]
    const next = code[i + 1]

    if (inSingle || inDouble || inTemplate) {
      out += ch
      if (escaped) {
        escaped = false
      } else if (ch === "\\") {
        escaped = true
      } else if (inSingle && ch === "'") {
        inSingle = false
      } else if (inDouble && ch === '"') {
        inDouble = false
      } else if (inTemplate && ch === "`") {
        inTemplate = false
      }
      i++
      continue
    }

    if (ch === "'") {
      inSingle = true
      out += ch
      i++
      continue
    }
    if (ch === '"') {
      inDouble = true
      out += ch
      i++
      continue
    }
    if (ch === "`") {
      inTemplate = true
      out += ch
      i++
      continue
    }

    // Line comment //
    if (ch === "/" && next === "/") {
      // Replace with spaces to keep column alignment; preserve line endings
      out += "  "
      i += 2
      while (i < code.length && code[i] !== "\n" && code[i] !== "\r") {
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
        if (code[i] === "\n" || code[i] === "\r") out += code[i]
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

    out += ch
    i++
  }

  return out
}
