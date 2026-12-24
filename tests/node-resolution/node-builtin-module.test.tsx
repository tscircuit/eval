import { describe, expect, test } from "bun:test"
import {
  createExecutionContext,
  importEvalPath,
  importNodeModule,
} from "lib/eval"
import { CircuitRunner } from "lib/runner/CircuitRunner"

describe("node built-in module resolution", () => {
  test("reports unavailable node:events built-in instead of undeclared package.json dependency", async () => {
    const runner = new CircuitRunner()
    await runner.setDisableCdnLoading(true)

    try {
      let caughtError: Error | undefined
      try {
        await runner.executeWithFsMap({
          entrypoint: "index.tsx",
          fsMap: {
            "package.json": JSON.stringify({
              name: "builtin-import-repro",
              version: "1.0.0",
              dependencies: {},
            }),
            "index.tsx": `
              import { EventEmitter } from "node:events"
              const emitter = new EventEmitter()
              export default () => <board width={10} height={10} />
            `,
          },
        })
      } catch (err) {
        caughtError = err as Error
      }

      expect(caughtError).toBeDefined()
      expect(caughtError!.message).not.toContain(
        "Node module imported but not in package.json",
      )
      expect(caughtError!.message).toContain(
        'Node.js built-in module "node:events"',
      )
      expect(caughtError!.message).toContain('imported by "index.tsx"')
      expect(caughtError!.message).toContain("not available")
      expect(caughtError!.message).toContain("browser-compatible event emitter")
    } finally {
      await runner.kill()
    }
  })

  test("identifies nested importing file for unavailable Node built-in", async () => {
    const runner = new CircuitRunner()
    await runner.setDisableCdnLoading(true)

    try {
      await expect(
        runner.executeWithFsMap({
          entrypoint: "index.tsx",
          fsMap: {
            "package.json": JSON.stringify({
              name: "builtin-nested-repro",
              version: "1.0.0",
              dependencies: {},
            }),
            "src/helper.ts": `
              import fs from "node:fs"
              export const read = () => fs
            `,
            "index.tsx": `
              import { read } from "./src/helper"
              export default () => <board width={10} height={10} />
            `,
          },
        }),
      ).rejects.toThrow(
        /Node\.js built-in module "node:fs" \(imported by "src\/helper\.ts"\) is not available/,
      )
    } finally {
      await runner.kill()
    }
  })

  test("reports bare Node built-in specifier when not declared in package.json", async () => {
    const runner = new CircuitRunner()
    await runner.setDisableCdnLoading(true)

    try {
      await expect(
        runner.executeWithFsMap({
          entrypoint: "index.tsx",
          fsMap: {
            "package.json": JSON.stringify({
              name: "bare-builtin-repro",
              version: "1.0.0",
              dependencies: {},
            }),
            "index.tsx": `
              import { EventEmitter } from "events"
              export default () => <board width={10} height={10} />
            `,
          },
        }),
      ).rejects.toThrow(
        /Node\.js built-in module "events" \(imported by "index\.tsx"\) is not available/,
      )
    } finally {
      await runner.kill()
    }
  })

  test("allows bare npm polyfill declared in package.json and installed in node_modules", async () => {
    const runner = new CircuitRunner()
    await runner.setDisableCdnLoading(true)

    try {
      await runner.executeWithFsMap({
        mainComponentPath: "index.tsx",
        fsMap: {
          "package.json": JSON.stringify({
            name: "polyfill-repro",
            version: "1.0.0",
            dependencies: {
              events: "^3.3.0",
            },
          }),
          "node_modules/events/package.json": JSON.stringify({
            name: "events",
            main: "index.js",
          }),
          "node_modules/events/index.js": `
            export class EventEmitter {
              label() {
                return "R1"
              }
            }
          `,
          "index.tsx": `
            import { EventEmitter } from "events"
            const name = new EventEmitter().label()
            export default () => (
              <board width={10} height={10}>
                <resistor name={name} resistance="1k" />
              </board>
            )
          `,
        },
      })
      await runner.renderUntilSettled()
      const circuitJson = await runner.getCircuitJson()
      const resistor = circuitJson.find(
        (el) => el.type === "source_component" && el.name === "R1",
      )
      expect(resistor).toBeDefined()
    } finally {
      await runner.kill()
    }
  })

  test("resolves pre-supplied Node built-ins across bare and node: specifiers", async () => {
    const ctx = createExecutionContext({
      snippetsApiBaseUrl: "https://registry-api.tscircuit.com",
      cjsRegistryUrl: "https://cjs.tscircuit.com",
      disableCdnLoading: true,
    })

    class FakeEmitter {
      name() {
        return "R1"
      }
    }

    ctx.preSuppliedImports.events = { EventEmitter: FakeEmitter }
    ctx.preSuppliedImports["node:path"] = {
      join: (...parts: string[]) => parts.join("/"),
    }
    ctx.fsMap = {
      "package.json": JSON.stringify({
        name: "presupplied-builtin-test",
        version: "1.0.0",
        dependencies: {},
      }),
      "index.tsx": `
        import { EventEmitter } from "node:events"
        import { join } from "path"
        export const label = join("board", new EventEmitter().name())
      `,
    }

    await importEvalPath("./index.tsx", ctx)
    expect(ctx.preSuppliedImports["index.tsx"].label).toBe("board/R1")
  })

  test("importNodeModule reports unavailable Node built-in instead of undeclared package.json dependency", async () => {
    const ctx = createExecutionContext({
      snippetsApiBaseUrl: "https://registry-api.tscircuit.com",
      cjsRegistryUrl: "https://cjs.tscircuit.com",
      disableCdnLoading: true,
    })
    ctx.fsMap = {
      "package.json": JSON.stringify({
        name: "direct-import-node-module-test",
        version: "1.0.0",
        dependencies: {},
      }),
    }
    ctx.importStack.push("router.ts")

    await expect(importNodeModule("node:events", ctx)).rejects.toThrow(
      /Node\.js built-in module "node:events" \(imported by "router\.ts"\) is not available/,
    )
    await expect(importNodeModule("events", ctx)).rejects.toThrow(
      /Node\.js built-in module "events" \(imported by "router\.ts"\) is not available/,
    )
  })
})
