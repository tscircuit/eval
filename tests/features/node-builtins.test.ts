import { expect, spyOn, test } from "bun:test"
import { createExecutionContext } from "lib/eval/execution-context"
import { importEvalPath } from "lib/eval/import-eval-path"
import { CircuitRunner } from "lib/runner/CircuitRunner"

const config = {
  snippetsApiBaseUrl: "https://example.invalid",
  cjsRegistryUrl: "https://example.invalid",
}

test("reports the offending built-in, its importer and a browser remedy", async () => {
  const runner = new CircuitRunner()
  await runner.setDisableCdnLoading(true)
  try {
    await expect(
      runner.executeWithFsMap({
        entrypoint: "index.tsx",
        fsMap: {
          "package.json": '{"dependencies":{}}',
          "index.tsx": 'import { bus } from "./router"; export default bus',
          "router.ts":
            'import { EventEmitter } from "node:events"; export const bus = new EventEmitter()',
        },
      }),
    ).rejects.toThrow(
      /Node built-in "node:events".*"router.ts".*unavailable.*browser-compatible/,
    )
  } finally {
    await runner.kill()
  }
})

test("an unavailable bare built-in never falls through to the npm CDN without a manifest", async () => {
  const ctx = createExecutionContext(config)
  const fetch = spyOn(globalThis, "fetch").mockRejectedValue(
    new Error("unexpected fetch"),
  )
  try {
    for (const name of ["fs", "fs/promises", "stream/web", "node:sqlite"]) {
      await expect(importEvalPath(name, ctx)).rejects.toThrow(
        `Node built-in "${name}"`,
      )
    }
    expect(fetch).not.toHaveBeenCalled()
  } finally {
    fetch.mockRestore()
  }
})

test("explicitly supplied modules keep their exact identities", async () => {
  const ctx = createExecutionContext(config)
  const supplied = { EventEmitter: class {} }
  ctx.preSuppliedImports["node:events"] = supplied
  ctx.preSuppliedImports.path = { join: () => "ok" }
  await importEvalPath("node:events", ctx)
  await importEvalPath("path", ctx)
  expect(ctx.preSuppliedImports["node:events"]).toBe(supplied)
  expect(ctx.preSuppliedImports.path.join()).toBe("ok")
})

test("a declared browser package does not supply the node: namespace", async () => {
  const ctx = createExecutionContext(config)
  ctx.fsMap = {
    "package.json": '{"dependencies":{"events":"1"}}',
    "node_modules/events/package.json": '{"main":"index.js"}',
    "node_modules/events/index.js": "export const marker = 42",
  }
  await importEvalPath("events", ctx)
  expect(ctx.preSuppliedImports.events.marker).toBe(42)
  await expect(importEvalPath("node:events", ctx)).rejects.toThrow(
    'Node built-in "node:events"',
  )
})

test("a resolver may provide a bare package, without masking nested built-in errors", async () => {
  const ctx = createExecutionContext(config, {
    platform: {
      nodeModulesResolver: async (name: string) => {
        if (name === "events") return "export const marker = 7"
        if (name === "router-lib")
          return 'import { readFile } from "node:fs"; export default readFile'
        throw new Error("unknown package")
      },
    },
  })
  ctx.disableCdnLoading = true
  await importEvalPath("events", ctx)
  expect(ctx.preSuppliedImports.events.marker).toBe(7)
  await expect(importEvalPath("node:events", ctx)).rejects.toThrow(
    'Node built-in "node:events"',
  )
  await expect(importEvalPath("router-lib", ctx)).rejects.toThrow(
    /Node built-in "node:fs".*"node_modules\/router-lib.ts"/,
  )
})

test("keep ordinary package errors for similarly named packages", async () => {
  const ctx = createExecutionContext(config)
  ctx.fsMap = { "package.json": "{}" }
  for (const name of ["events-extra", "fs-extra", "events/custom", "test"]) {
    await expect(importEvalPath(name, ctx)).rejects.toThrow(
      `Node module imported but not in package.json "${name}"`,
    )
  }
})

test("a missing built-in inside CDN code names that package without fetching the built-in", async () => {
  const ctx = createExecutionContext(config)
  const fetch = spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(
      'import { readFile } from "node:fs/promises"; export default readFile',
    ),
  )
  try {
    await expect(importEvalPath("web-router", ctx)).rejects.toThrow(
      /Node built-in "node:fs\/promises".*"web-router"/,
    )
    expect(fetch).toHaveBeenCalledTimes(1)
  } finally {
    fetch.mockRestore()
  }
})

test("a snippet keeps its identity in a transitive built-in diagnostic", async () => {
  const ctx = createExecutionContext(config)
  const fetch = spyOn(globalThis, "fetch").mockResolvedValue(
    new Response('import os from "node:os"; export default os'),
  )
  try {
    await expect(importEvalPath("@tsci/user.router", ctx)).rejects.toThrow(
      /Node built-in "node:os".*"@tsci\/user.router"/,
    )
    expect(fetch).toHaveBeenCalledTimes(1)
  } finally {
    fetch.mockRestore()
  }
})

test("a local browser replacement takes priority over a bare built-in", async () => {
  const ctx = createExecutionContext(config)
  ctx.fsMap = {
    "package.json": "{}",
    "path.ts": 'export const sep = "/"',
  }
  await importEvalPath("path", ctx)
  expect(ctx.preSuppliedImports.path.sep).toBe("/")
})

test("a nested package can declare its own resolver-provided browser shim", async () => {
  const ctx = createExecutionContext(config, {
    platform: {
      nodeModulesResolver: async (name: string) => {
        if (name === "events") return "export const marker = 23"
        throw new Error("unknown package")
      },
    },
  })
  ctx.disableCdnLoading = true
  ctx.fsMap = {
    "package.json": '{"dependencies":{"@demo/router":"1"}}',
    "node_modules/@demo/router/package.json":
      '{"main":"lib/index.js","dependencies":{"events":"1"}}',
    "node_modules/@demo/router/lib/index.js":
      'import { marker } from "events"; export const value = marker',
  }
  await importEvalPath("@demo/router", ctx)
  expect(ctx.preSuppliedImports["@demo/router"].value).toBe(23)
})

test("a malformed manifest does not opt a bare built-in into npm fallback", async () => {
  const ctx = createExecutionContext(config)
  ctx.fsMap = { "package.json": "{" }
  const fetch = spyOn(globalThis, "fetch").mockRejectedValue(
    new Error("unexpected fetch"),
  )
  try {
    await expect(importEvalPath("fs", ctx)).rejects.toThrow(
      'Node built-in "fs"',
    )
    expect(fetch).not.toHaveBeenCalled()
  } finally {
    fetch.mockRestore()
  }
})

test("an unreadable child manifest only blocks implicit built-in shims", async () => {
  const ctx = createExecutionContext(config, {
    platform: {
      nodeModulesResolver: async () => "export const marker = 9",
    },
  })
  ctx.disableCdnLoading = true
  ctx.fsMap = {
    "package.json": "{}",
    "node_modules/router/package.json": "{",
  }
  const opts = { cwd: "node_modules/router/lib" }
  await expect(importEvalPath("fs", ctx, 1, opts)).rejects.toThrow(
    'Node built-in "fs"',
  )
  await importEvalPath("events-extra", ctx, 1, opts)
  expect(ctx.preSuppliedImports["events-extra"].marker).toBe(9)
})
