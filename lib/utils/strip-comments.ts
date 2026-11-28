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
      if (escaped) {
        escaped = false
        out += ch
        i++
        continue
      }
      if (ch === "\\") {
        escaped = true
        out += ch
        i++
        continue
      }
      if (inSingle && ch === "'") inSingle = false
      else if (inDouble && ch === '"') inDouble = false
      else if (inTemplate && ch === "`") inTemplate = false
      out += ch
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

    // If we're not inside a string/template, remove comments
    if (!inSingle && !inDouble && !inTemplate) {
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
