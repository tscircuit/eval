import { expect, test } from "bun:test"
import fs from "node:fs"
import { CircuitRunner } from "lib/runner/CircuitRunner"

test("supports dynamic blob URL import inside evaluated node_modules packages", async () => {
  const blobCode = `
    export const engineTag = "blob-spice-ok"
    export default function createBlobEngine() {
      return {
        simulate: async () => ({
          simulationResultCircuitJson: [
            {
              type: "simulation_transient_voltage_graph",
              simulation_transient_voltage_graph_id: "graph_blob_0",
              simulation_experiment_id: "exp_blob_0",
              timestamps_ms: [0, 1],
              voltage_levels: [0, 5],
              time_per_step: 1,
              start_time_ms: 0,
              end_time_ms: 1,
              name: "blob_graph",
            },
          ],
        }),
      }
    }
  `

  const runner = new CircuitRunner()
  try {
    await runner.executeWithFsMap({
      mainComponentPath: "index.tsx",
      fsMap: {
        "package.json": JSON.stringify({
          name: "blob-import-test",
          dependencies: {
            "fake-blob-engine": "1.0.0",
          },
        }),
        "node_modules/fake-blob-engine/package.json": JSON.stringify({
          name: "fake-blob-engine",
          main: "dist/index.js",
        }),
        "node_modules/fake-blob-engine/dist/index.js": `
          export default async function createEngine() {
            const url = URL.createObjectURL(
              new Blob([${JSON.stringify(blobCode)}], { type: "text/javascript" }),
            )
            try {
              const mod = await import(url)
              return { tag: mod.engineTag, ...mod.default() }
            } finally {
              URL.revokeObjectURL(url)
            }
          }
        `,
        "helper.ts": `
          export const helperValue = "10k"
        `,
        "tscircuit.config.ts": `
          import createEngine from "fake-blob-engine"
          const engine = await createEngine()
          export default {
            platformConfig: {
              spiceEngineMap: {
                customBlob: engine,
              },
            },
          }
        `,
        "index.tsx": `
          import { helperValue } from "./helper"
          const dynamicHelper = await import("./helper")
          export default () => (
            <board width="10mm" height="10mm" routingDisabled>
              <resistor
                name="R1"
                resistance={dynamicHelper.helperValue === helperValue ? "1k" : "9k"}
                footprint="0402"
              />
            </board>
          )
        `,
      },
    })

    await runner.renderUntilSettled()
    const circuit = (globalThis as any).__tscircuit_circuit
    expect(circuit.platform?.spiceEngineMap?.customBlob?.tag).toBe(
      "blob-spice-ok",
    )

    const circuitJson = await runner.getCircuitJson()
    const resistor = circuitJson.find(
      (el) => el.type === "source_component" && el.name === "R1",
    ) as any
    expect(resistor).toBeDefined()
    expect(resistor.resistance).toBe(1000)
  } finally {
    await runner.kill()
  }
})

test("supports top-level await in tscircuit.config.js", async () => {
  const runner = new CircuitRunner()
  try {
    await runner.executeWithFsMap({
      mainComponentPath: "index.tsx",
      fsMap: {
        "tscircuit.config.js": `
          const resolvedEngine = await Promise.resolve({
            simulate: async () => ({ simulationResultCircuitJson: [] }),
          })
          export default {
            platformConfig: {
              spiceEngineMap: {
                asyncJsEngine: resolvedEngine,
              },
            },
          }
        `,
        "index.tsx": `
          export default () => (
            <board width="10mm" height="10mm" routingDisabled>
              <resistor name="R1" resistance="1k" footprint="0402" />
            </board>
          )
        `,
      },
    })

    await runner.renderUntilSettled()
    const circuit = (globalThis as any).__tscircuit_circuit
    expect(
      typeof circuit.platform?.spiceEngineMap?.asyncJsEngine?.simulate,
    ).toBe("function")
  } finally {
    await runner.kill()
  }
})

test("allows @tscircuit/ngspice-spice-engine without package.json entry while still rejecting undeclared packages", async () => {
  const runner = new CircuitRunner()
  try {
    await runner.executeWithFsMap({
      mainComponentPath: "index.tsx",
      fsMap: {
        "package.json": JSON.stringify({
          name: "ngspice-runtime-dep-test",
          devDependencies: {
            tscircuit: "^0.0.3308",
          },
        }),
        "tscircuit.config.ts": `
          import createNgspiceSpiceEngine, {
            parseTranParams,
          } from "@tscircuit/ngspice-spice-engine"
          const parsed = parseTranParams(".tran 1ms 10ms")
          export default {
            platformConfig: {
              spiceEngineMap: {
                ngspiceFromRuntime: {
                  simulate: async () => ({
                    simulationResultCircuitJson: [],
                  }),
                  _hasFactory: typeof createNgspiceSpiceEngine === "function",
                  _parsedTstop: parsed?.tstop,
                },
              },
            },
          }
        `,
        "index.tsx": `
          export default () => (
            <board width="10mm" height="10mm" routingDisabled>
              <resistor name="R1" resistance="1k" footprint="0402" />
            </board>
          )
        `,
      },
    })

    await runner.renderUntilSettled()
    const circuit = (globalThis as any).__tscircuit_circuit
    const engine = circuit.platform?.spiceEngineMap?.ngspiceFromRuntime as any
    expect(engine?._hasFactory).toBe(true)
    expect(engine?._parsedTstop).toBeCloseTo(0.01)
  } finally {
    await runner.kill()
  }

  const strictRunner = new CircuitRunner()
  try {
    await expect(
      strictRunner.executeWithFsMap({
        mainComponentPath: "index.tsx",
        fsMap: {
          "package.json": JSON.stringify({
            name: "strict-dep-test",
            devDependencies: {
              tscircuit: "^0.0.3308",
            },
          }),
          "tscircuit.config.ts": `
            import something from "undeclared-third-party-pkg"
            export default { something }
          `,
          "index.tsx": `
            export default () => <board width="10mm" height="10mm" />
          `,
        },
      }),
    ).rejects.toThrow(
      /Node module imported but not in package\.json "undeclared-third-party-pkg"/,
    )
  } finally {
    await strictRunner.kill()
  }
})

test(
  "loads ngspice from fsMap node_modules with top-level await and blob import in tscircuit.config.ts",
  async () => {
    const ngspicePkg = fs.readFileSync(
      new URL(
        "../../node_modules/@tscircuit/ngspice-spice-engine/package.json",
        import.meta.url,
      ),
      "utf8",
    )
    const ngspiceDist = fs.readFileSync(
      new URL(
        "../../node_modules/@tscircuit/ngspice-spice-engine/dist/index.js",
        import.meta.url,
      ),
      "utf8",
    )
    const spicetsPkg = fs.readFileSync(
      new URL("../../node_modules/spicets/package.json", import.meta.url),
      "utf8",
    )
    const spicetsDist = fs.readFileSync(
      new URL("../../node_modules/spicets/dist/index.js", import.meta.url),
      "utf8",
    )

    const runner = new CircuitRunner()
    try {
      await runner.executeWithFsMap({
        mainComponentPath: "index.circuit.tsx",
        fsMap: {
          "package.json": JSON.stringify({
            name: "ngspice-dev-repro",
            devDependencies: {
              tscircuit: "^0.0.3308",
            },
          }),
          "tscircuit.config.ts": `
            import createNgspiceSpiceEngine from "@tscircuit/ngspice-spice-engine"
            export default {
              platformConfig: {
                spiceEngineMap: {
                  ngspice: await createNgspiceSpiceEngine(),
                },
              },
            }
          `,
          "node_modules/@tscircuit/ngspice-spice-engine/package.json":
            ngspicePkg,
          "node_modules/@tscircuit/ngspice-spice-engine/dist/index.js":
            ngspiceDist,
          "node_modules/spicets/package.json": spicetsPkg,
          "node_modules/spicets/dist/index.js": spicetsDist,
          "index.circuit.tsx": `
            export default () => (
              <board width="20mm" height="15mm" routingDisabled>
                <voltagesource name="V1" voltage="5V" />
                <resistor
                  name="R1"
                  resistance="1k"
                  footprint="0402"
                  connections={{ pin1: ".V1 > .pin1" }}
                />
                <capacitor
                  name="C1"
                  capacitance="10uF"
                  footprint="0402"
                  connections={{ pin1: ".R1 > .pin2", pin2: ".V1 > .pin2" }}
                />
                <voltageprobe name="VCAP" connectsTo=".C1 > .pin1" />
                <analogsimulation
                  duration="5ms"
                  timePerStep="0.5ms"
                  spiceEngine="ngspice"
                />
              </board>
            )
          `,
        },
      })

      await runner.renderUntilSettled()
      const circuitJson = await runner.getCircuitJson()

      expect(
        circuitJson.some(
          (el) => el.type === "simulation_transient_voltage_graph",
        ),
      ).toBe(true)
      expect(
        circuitJson.some(
          (el) => el.type === "simulation_unknown_experiment_error",
        ),
      ).toBe(false)
    } finally {
      await runner.kill()
    }
  },
  { timeout: 20000 },
)
