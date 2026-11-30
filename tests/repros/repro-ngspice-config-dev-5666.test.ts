import { expect, test } from "bun:test"
import { CircuitRunner } from "lib/runner/CircuitRunner"

test("loads @tscircuit/ngspice-spice-engine from tscircuit.config.ts with top-level await when only tscircuit is in package.json", async () => {
  const runner = new CircuitRunner()
  try {
    await runner.executeWithFsMap({
      mainComponentPath: "index.circuit.tsx",
      fsMap: {
        "package.json": JSON.stringify({
          dependencies: {
            tscircuit: "^0.0.3295",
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
        "index.circuit.tsx": `
export default () => (
  <board width="20mm" height="15mm" routingDisabled>
    <voltagesource name="V1" voltage="5V" />
    <resistor name="R1" resistance="1k" connections={{ pin1: ".V1 > .pin1" }} />
    <capacitor name="C1" capacitance="10uF" connections={{ pin1: ".R1 > .pin2", pin2: ".V1 > .pin2" }} />
    <voltageprobe name="VCAP" connectsTo=".C1 > .pin1" />
    <analogsimulation duration="2ms" timePerStep="0.5ms" spiceEngine="ngspice" />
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
  } finally {
    await runner.kill()
  }
}, 30000)

test("supports runtime dynamic import(blobUrl) inside evaluated node_modules spice engine", async () => {
  const runner = new CircuitRunner()
  try {
    await runner.executeWithFsMap({
      mainComponentPath: "index.circuit.tsx",
      fsMap: {
        "package.json": JSON.stringify({
          devDependencies: {
            "@tscircuit/ngspice-spice-engine": "^0.0.30",
          },
        }),
        "node_modules/@tscircuit/ngspice-spice-engine/package.json":
          JSON.stringify({
            name: "@tscircuit/ngspice-spice-engine",
            main: "./dist/index.js",
          }),
        "node_modules/@tscircuit/ngspice-spice-engine/dist/index.js": `
export const createNgspiceSpiceEngine = async () => ({
  simulate: async (_spice) => {
    const url = URL.createObjectURL(
      new Blob(
        [
          'export const makeResult = () => [{ type: "simulation_transient_voltage_graph", simulation_transient_voltage_graph_id: "g1", simulation_experiment_id: "exp1", timestamps_ms: [0, 2], voltage_levels: [1.25, 3.75], time_per_step: 2, start_time_ms: 0, end_time_ms: 2 }]',
        ],
        { type: "text/javascript" },
      ),
    )
    try {
      const mod = await import(url)
      return { simulationResultCircuitJson: mod.makeResult() }
    } finally {
      URL.revokeObjectURL(url)
    }
  },
})
export default createNgspiceSpiceEngine
`,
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
        "index.circuit.tsx": `
export default () => (
  <board width="20mm" height="15mm" routingDisabled>
    <voltagesource name="V1" voltage="5V" />
    <resistor name="R1" resistance="1k" connections={{ pin1: ".V1 > .pin1" }} />
    <capacitor name="C1" capacitance="10uF" connections={{ pin1: ".R1 > .pin2", pin2: ".V1 > .pin2" }} />
    <voltageprobe name="VCAP" connectsTo=".C1 > .pin1" />
    <analogsimulation duration="2ms" timePerStep="0.5ms" spiceEngine="ngspice" />
  </board>
)
`,
      },
    })
    await runner.renderUntilSettled()
    const circuitJson = await runner.getCircuitJson()
    const graph = circuitJson.find(
      (el) => el.type === "simulation_transient_voltage_graph",
    )
    expect(graph).toBeDefined()
    expect((graph as { voltage_levels?: number[] }).voltage_levels).toEqual([
      1.25, 3.75,
    ])
  } finally {
    await runner.kill()
  }
})

test("still rejects undeclared non-bundled packages when package.json is present", async () => {
  const runner = new CircuitRunner()
  try {
    await expect(
      runner.executeWithFsMap({
        entrypoint: "index.tsx",
        fsMap: {
          "package.json": JSON.stringify({
            dependencies: {
              tscircuit: "^0.0.3295",
            },
          }),
          "index.tsx": `
import something from "totally-undeclared-pkg"
export default () => <resistor name="R1" resistance={something} />
`,
        },
      }),
    ).rejects.toThrow(
      /Node module imported but not in package\.json "totally-undeclared-pkg"/,
    )
  } finally {
    await runner.kill()
  }
})
