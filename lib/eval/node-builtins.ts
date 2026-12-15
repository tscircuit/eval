import type { ExecutionContext } from "./execution-context"

// Public bare specifiers from Node 24's module.builtinModules. This evaluator
// also runs inside browser workers, where node:module itself is unavailable.
// Prefix-only modules (e.g. node:test) must not reserve the bare npm name.
const bareBuiltins = new Set(
  `assert assert/strict async_hooks buffer child_process cluster console constants
   crypto dgram diagnostics_channel dns dns/promises domain events fs fs/promises
   http http2 https inspector inspector/promises module net os path path/posix
   path/win32 perf_hooks process punycode querystring readline readline/promises
   repl stream stream/consumers stream/promises stream/web string_decoder sys
   timers timers/promises tls trace_events tty url util util/types v8 vm wasi
   worker_threads zlib`.split(/\s+/),
)

export const isBareNodeBuiltin = (name: string) => bareBuiltins.has(name)

// Preserve this diagnostic through resolver and CDN fallback boundaries.
export class UnavailableNodeBuiltin extends Error {
  constructor(name: string, ctx: ExecutionContext, importer?: string) {
    const source =
      importer ?? ctx.importStack[ctx.importStack.length - 1] ?? ctx.entrypoint
    const location = source ? ` imported by "${source}"` : ""
    super(
      `Node built-in "${name}"${location} is unavailable in this execution environment. Use a browser-compatible replacement or move the Node-dependent code outside the browser entrypoint.\n\n${ctx.logger.stringifyLogs()}`,
    )
  }
}
