const RUNTIME_PROVIDED_LAZY_PACKAGES = new Set([
  "@tscircuit/ngspice-spice-engine",
])

export const hasPreSuppliedImport = (
  preSuppliedImports: Record<string, any>,
  importName: string,
) => Object.prototype.hasOwnProperty.call(preSuppliedImports, importName)

export const isRuntimeProvidedLazyPackage = (importName: string) =>
  RUNTIME_PROVIDED_LAZY_PACKAGES.has(importName)
