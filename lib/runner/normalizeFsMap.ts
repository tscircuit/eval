export function normalizeFilePath(filePath: string) {
  return filePath
    .replace(/\\/g, "/")
    .trim()
    .replace(/^(?:\.\/|\/)+/, "")
    .replace(/\/+/g, "/")
}

export function normalizeFsMap(fsMap: Record<string, string>) {
  const normalizedFsMap: Record<string, string> = {}
  for (const [fsPath, fileContent] of Object.entries(fsMap)) {
    normalizedFsMap[normalizeFilePath(fsPath)] = fileContent
  }
  return normalizedFsMap
}
