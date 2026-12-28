import {
  isNodeBuiltinModule,
  stripNodeProtocolPrefix,
} from "./node-builtin-modules"

const hasOwn = (obj: Record<string, any>, key: string) =>
  Object.prototype.hasOwnProperty.call(obj, key)

export const hasPreSuppliedImport = (
  preSuppliedImports: Record<string, any>,
  importName: string,
): boolean => {
  if (hasOwn(preSuppliedImports, importName)) {
    return true
  }
  if (isNodeBuiltinModule(importName)) {
    const bare = stripNodeProtocolPrefix(importName)
    const prefixed = `node:${bare}`
    if (hasOwn(preSuppliedImports, bare)) {
      preSuppliedImports[importName] = preSuppliedImports[bare]
      return true
    }
    if (hasOwn(preSuppliedImports, prefixed)) {
      preSuppliedImports[importName] = preSuppliedImports[prefixed]
      return true
    }
  }
  return false
}
