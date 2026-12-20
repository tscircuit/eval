export const normalizePackageEntrypoint = (entrypoint: string) =>
  entrypoint
    .trim()
    .replace(/\\/g, "/")
    .replace(/^(?:\.\/|\/)+/, "")
    .replace(/\/{2,}/g, "/")
