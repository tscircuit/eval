import { describe, expect, test } from "bun:test"
import { createExecutionContext, importEvalPath } from "lib/eval"
import { CircuitRunner } from "lib/runner/CircuitRunner"

describe("Node built-in module classification and resolution", () => {
  test("reports node:events as an unavailable Node.js built-in with importing file and remedy instead of undeclared package.json dependency", async () => {
    const runner = new CircuitRunner()
    await runner.setDisableCdnLoading(true)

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
    } finally {
      await runner.kill()
    }

    expect(caughtError).toBeDefined()
    expect(caughtError!.message).not.toContain("not in package.json")
    expect(caughtError!.message).toContain(
      'Node.js built-in module "node:events"',
    )
    expect(caughtError!.message).toContain('imported from "index.tsx"')
    expect(caughtError!.message).toContain(
      "unavailable in this execution environment",
    )
    expect(caughtError!.message).toMatch(
      /event emitter|outside the browser entrypoint/i,
    )
  })

  test("distinguishes unavailable node:events built-in from genuinely undeclared npm packages and identifies nested importing files", async () => {
    const runner = new CircuitRunner()
    await runner.setDisableCdnLoading(true)

    try {
      await expect(
        runner.executeWithFsMap({
          entrypoint: "index.tsx",
          fsMap: {
            "package.json": JSON.stringify({
              name: "nested-builtin-repro",
              version: "1.0.0",
              dependencies: {},
            }),
            "lib/custom-router.ts": `
              import { EventEmitter } from "node:events"
              export const routerEvents = new EventEmitter()
            `,
            "index.tsx": `
              import { routerEvents } from "./lib/custom-router"
              export default () => <board width={10} height={10} />
            `,
          },
        }),
      ).rejects.toThrow(
        /Node\.js built-in module "node:events" \(imported from "lib\/custom-router\.ts"\) is unavailable/,
      )

      await expect(
        runner.executeWithFsMap({
          entrypoint: "index.tsx",
          fsMap: {
            "package.json": JSON.stringify({
              name: "undeclared-npm-repro",
              version: "1.0.0",
              dependencies: {},
            }),
            "index.tsx": `
              import { chunk } from "totally-undeclared-npm-pkg"
              export default () => <board width={10} height={10} />
            `,
          },
        }),
      ).rejects.toThrow(
        /Node module imported but not in package\.json "totally-undeclared-npm-pkg"/,
      )
    } finally {
      await runner.kill()
    }
  })

  test("preserves resolution of pre-supplied built-ins across both node: and bare specifiers", async () => {
    class MockEventEmitter {
      width = 12
    }

    const runnerWithBareBuiltin = new CircuitRunner({
      preSuppliedImports: {
        events: { EventEmitter: MockEventEmitter },
      },
    })
    await runnerWithBareBuiltin.setDisableCdnLoading(true)

    try {
      await runnerWithBareBuiltin.executeWithFsMap({
        mainComponentPath: "index",
        fsMap: {
          "package.json": JSON.stringify({
            name: "presupplied-builtin",
            version: "1.0.0",
            dependencies: {},
          }),
          "index.tsx": `
            import { EventEmitter } from "node:events"
            const emitter = new EventEmitter()
            export default () => <board width={emitter.width} height={10} />
          `,
        },
      })
      await runnerWithBareBuiltin.renderUntilSettled()
      const circuitJson = await runnerWithBareBuiltin.getCircuitJson()
      const board = circuitJson.find((el) => el.type === "pcb_board") as any
      expect(board?.width).toBe(12)
    } finally {
      await runnerWithBareBuiltin.kill()
    }

    const ctx = createExecutionContext({
      snippetsApiBaseUrl: "https://registry-api.tscircuit.com",
      cjsRegistryUrl: "https://cjs.tscircuit.com",
      disableCdnLoading: true,
      preSuppliedImports: {
        "node:events": { EventEmitter: MockEventEmitter },
      },
    })
    ctx.fsMap = {
      "package.json": JSON.stringify({ name: "ctx-test", dependencies: {} }),
      "index.tsx": `
        import { EventEmitter } from "events"
        const emitter = new EventEmitter()
        circuit.add(<board width={emitter.width} height={8} />)
      `,
    }
    ctx.entrypoint = "index.tsx"
    ;(globalThis as any).__tscircuit_circuit = ctx.circuit
    await importEvalPath("./index.tsx", ctx)
    await ctx.circuit.renderUntilSettled()
    const board2 = ctx.circuit
      .getCircuitJson()
      .find((el) => el.type === "pcb_board") as any
    expect(board2?.width).toBe(12)
  })

  test("preserves declared browser-compatible npm polyfills (e.g. events in package.json + node_modules)", async () => {
    const runner = new CircuitRunner()
    await runner.setDisableCdnLoading(true)

    try {
      await runner.executeWithFsMap({
        mainComponentPath: "index",
        fsMap: {
          "package.json": JSON.stringify({
            name: "declared-events-polyfill",
            version: "1.0.0",
            dependencies: {
              events: "^3.3.0",
            },
          }),
          "node_modules/events/index.js": `
            export class EventEmitter {
              getBoardWidth() { return 16 }
            }
          `,
          "index.tsx": `
            import { EventEmitter } from "events"
            const emitter = new EventEmitter()
            export default () => <board width={emitter.getBoardWidth()} height={10} />
          `,
        },
      })
      await runner.renderUntilSettled()
      const circuitJson = await runner.getCircuitJson()
      const board = circuitJson.find((el) => el.type === "pcb_board") as any
      expect(board?.width).toBe(16)
    } finally {
      await runner.kill()
    }
  })
})
