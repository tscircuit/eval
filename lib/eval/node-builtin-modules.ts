import type { ExecutionContext } from "./execution-context"
import { hasPreSuppliedImport } from "./pre-supplied-imports"

const NODE_BUILTIN_MODULES = new Set([
  "assert",
  "assert/strict",
  "async_hooks",
  "buffer",
  "child_process",
  "cluster",
  "console",
  "constants",
  "crypto",
  "dgram",
  "diagnostics_channel",
  "dns",
  "dns/promises",
  "domain",
  "events",
  "fs",
  "fs/promises",
  "http",
  "http2",
  "https",
  "inspector",
  "inspector/promises",
  "module",
  "net",
  "os",
  "path",
  "path/posix",
  "path/win32",
  "perf_hooks",
  "process",
  "punycode",
  "querystring",
  "readline",
  "readline/promises",
  "repl",
  "sea",
  "sqlite",
  "stream",
  "stream/consumers",
  "stream/promises",
  "stream/web",
  "string_decoder",
  "sys",
  "test",
  "test/reporters",
  "timers",
  "timers/promises",
  "tls",
  "trace_events",
  "tty",
  "url",
  "util",
  "util/types",
  "v8",
  "vm",
  "wasi",
  "worker_threads",
  "zlib",
])

export const isExplicitNodeBuiltinSpecifier = (importName: string): boolean =>
  importName.startsWith("node:")

export const isNodeBuiltinModule = (importName: string): boolean => {
  if (isExplicitNodeBuiltinSpecifier(importName)) {
    return true
  }
  return NODE_BUILTIN_MODULES.has(importName)
}

export const resolvePreSuppliedNodeBuiltin = (
  preSuppliedImports: Record<string, any>,
  importName: string,
): boolean => {
  if (hasPreSuppliedImport(preSuppliedImports, importName)) {
    return true
  }

  if (isExplicitNodeBuiltinSpecifier(importName)) {
    const bareName = importName.slice("node:".length)
    if (hasPreSuppliedImport(preSuppliedImports, bareName)) {
      preSuppliedImports[importName] = preSuppliedImports[bareName]
      return true
    }
    return false
  }

  if (NODE_BUILTIN_MODULES.has(importName)) {
    const prefixedName = `node:${importName}`
    if (hasPreSuppliedImport(preSuppliedImports, prefixedName)) {
      preSuppliedImports[importName] = preSuppliedImports[prefixedName]
      return true
    }
  }

  return false
}

export const createUnavailableNodeBuiltinError = (
  importName: string,
  ctx: ExecutionContext,
): Error => {
  const importingFile = ctx.importStack[ctx.importStack.length - 1]
  const normalizedName = isExplicitNodeBuiltinSpecifier(importName)
    ? importName.slice("node:".length)
    : importName

  const location = importingFile ? ` (imported by "${importingFile}")` : ""
  const remedy =
    normalizedName === "events"
      ? `Use a browser-compatible event emitter declared in package.json (for example "eventemitter3" or "mitt"), or keep Node-only code outside the browser entrypoint.`
      : `Use a browser-compatible alternative declared in package.json, or keep Node-only code outside the browser entrypoint.`

  const logs = ctx.logger.stringifyLogs()
  const details = logs ? `\n\n${logs}` : ""

  return new Error(
    `Node.js built-in module "${importName}"${location} is not available in this execution environment. ${remedy}${details}`,
  )
}
