export const isOnlyInlineTypeSpecifiers = (statement: string): boolean => {
  const bracesMatch = /^\s*(?:import|export)\s*\{([^}]*)\}\s*from\b/.exec(
    statement.replace(/^[;\r\n}]+/, ""),
  )
  const specifiersSource = bracesMatch?.[1]
  if (specifiersSource === undefined) return false
  const specifiers = specifiersSource
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
  return (
    specifiers.length > 0 &&
    specifiers.every((part) => /^type\s+[\w$]/.test(part))
  )
}
