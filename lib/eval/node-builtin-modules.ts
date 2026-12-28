import type { ExecutionContext } from "./execution-context"

const NODE_BUILTIN_MODULE_SET = new Set([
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

export const isExplicitNodeProtocolSpecifier = (importName: string): boolean =>
  importName.startsWith("node:")

export const stripNodeProtocolPrefix = (importName: string): string =>
  isExplicitNodeProtocolSpecifier(importName)
    ? importName.slice("node:".length)
    : importName

export const isNodeBuiltinModule = (importName: string): boolean => {
  if (isExplicitNodeProtocolSpecifier(importName)) {
    return importName.length > "node:".length
  }
  if (
    !importName ||
    importName.startsWith(".") ||
    importName.startsWith("/") ||
    importName.startsWith("@")
  ) {
    return false
  }
  if (NODE_BUILTIN_MODULE_SET.has(importName)) {
    return true
  }
  const rootName = importName.split("/")[0]
  return Boolean(rootName && NODE_BUILTIN_MODULE_SET.has(rootName))
}

export class UnavailableNodeBuiltinError extends Error {
  readonly isUnavailableNodeBuiltinError = true

  constructor(message: string) {
    super(message)
    this.name = "UnavailableNodeBuiltinError"
  }
}

export const isUnavailableNodeBuiltinError = (
  error: unknown,
): error is UnavailableNodeBuiltinError =>
  Boolean(
    error &&
      typeof error === "object" &&
      (error as { isUnavailableNodeBuiltinError?: boolean })
        .isUnavailableNodeBuiltinError,
  )

const getNodeBuiltinRemedy = (bareModuleName: string): string => {
  const rootName = bareModuleName.split("/")[0] ?? bareModuleName
  if (rootName === "events") {
    return 'Declare a browser-compatible event emitter package (such as "events" or "mitt") in package.json, or keep Node-dependent code outside the browser entrypoint.'
  }
  if (
    rootName === "fs" ||
    rootName === "child_process" ||
    rootName === "os" ||
    rootName === "net" ||
    rootName === "http" ||
    rootName === "https" ||
    rootName === "http2" ||
    rootName === "tls" ||
    rootName === "dgram" ||
    rootName === "cluster" ||
    rootName === "worker_threads" ||
    rootName === "process"
  ) {
    return "Keep Node-dependent filesystem, process, or networking code outside the browser entrypoint, or pass precomputed data via fsMap or preSuppliedImports."
  }
  return "Declare a browser-compatible alternative in package.json, or keep Node-dependent code outside the browser entrypoint."
}

export const createUnavailableNodeBuiltinError = (
  importName: string,
  ctx: ExecutionContext,
  opts: { cwd?: string } = {},
): UnavailableNodeBuiltinError => {
  const importingFile =
    ctx.importStack[ctx.importStack.length - 1] ??
    (ctx.entrypoint || opts.cwd || undefined)
  const bareName = stripNodeProtocolPrefix(importName)
  const locationClause = importingFile
    ? ` (imported from "${importingFile}")`
    : ""
  const remedy = getNodeBuiltinRemedy(bareName)
  const logs = ctx.logger.stringifyLogs()
  const logsSuffix = logs ? `\n\n${logs}` : ""
  return new UnavailableNodeBuiltinError(
    `Node.js built-in module "${importName}"${locationClause} is unavailable in this execution environment. ${remedy}${logsSuffix}`,
  )
}
