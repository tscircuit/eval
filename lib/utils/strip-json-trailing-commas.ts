const skipWhitespaceAndComments = (
  jsonc: string,
  startIndex: number,
): number => {
  let index = startIndex
  while (index < jsonc.length) {
    const ch = jsonc[index]
    const next = jsonc[index + 1]
    if (/\s/.test(ch ?? "")) {
      index++
      continue
    }
    if (ch === "/" && next === "/") {
      index += 2
      while (index < jsonc.length && jsonc[index] !== "\n") {
        index++
      }
      continue
    }
    if (ch === "/" && next === "*") {
      index += 2
      while (
        index < jsonc.length &&
        !(jsonc[index] === "*" && jsonc[index + 1] === "/")
      ) {
        index++
      }
      if (index < jsonc.length) index += 2
      continue
    }
    break
  }
  return index
}

export const stripJsonTrailingCommas = (jsonc: string): string => {
  let out = ""
  let inString = false
  let escaped = false
  let inLineComment = false
  let inBlockComment = false

  for (let i = 0; i < jsonc.length; i++) {
    const ch = jsonc[i]
    const next = jsonc[i + 1]

    if (inLineComment) {
      out += ch
      if (ch === "\n") {
        inLineComment = false
      }
      continue
    }

    if (inBlockComment) {
      out += ch
      if (ch === "*" && next === "/") {
        out += "/"
        i++
        inBlockComment = false
      }
      continue
    }

    if (inString) {
      out += ch
      if (escaped) {
        escaped = false
      } else if (ch === "\\") {
        escaped = true
      } else if (ch === '"') {
        inString = false
      }
      continue
    }

    if (ch === "/" && next === "/") {
      out += "//"
      i++
      inLineComment = true
      continue
    }

    if (ch === "/" && next === "*") {
      out += "/*"
      i++
      inBlockComment = true
      continue
    }

    if (ch === '"') {
      inString = true
      out += ch
      continue
    }

    if (ch === ",") {
      const nextIndex = skipWhitespaceAndComments(jsonc, i + 1)
      const nextNonWhitespace = jsonc[nextIndex]
      if (nextNonWhitespace === "}" || nextNonWhitespace === "]") {
        continue
      }
    }

    out += ch
  }

  return out
}
