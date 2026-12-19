import { describe, expect, test } from "bun:test"
import { runTscircuitCode } from "lib/runner"

describe("relative import resolution across directories", () => {
  test("resolves identical './values' imports independently per directory", async () => {
    const circuitJson = await runTscircuitCode(
      {
        "src/power/values.ts": `
          export const resistorName = "R_POWER"
          export const resistance = "10k"
        `,
        "src/power/index.tsx": `
          import { resistorName, resistance } from "./values"
          export const Power = () => (
            <resistor name={resistorName} resistance={resistance} footprint="0402" />
          )
        `,
        "src/sensor/values.ts": `
          export const resistorName = "R_SENSOR"
          export const resistance = "2k"
        `,
        "src/sensor/index.tsx": `
          import { resistorName, resistance } from "./values"
          export const Sensor = () => (
            <resistor name={resistorName} resistance={resistance} footprint="0402" />
          )
        `,
        "user.tsx": `
          import { Power } from "./src/power"
          import { Sensor } from "./src/sensor"
          export default () => (
            <board width="20mm" height="10mm">
              <Power />
              <Sensor />
            </board>
          )
        `,
      },
      { mainComponentPath: "user" },
    )

    const rPower = circuitJson.find(
      (el) => el.type === "source_component" && el.name === "R_POWER",
    ) as any
    const rSensor = circuitJson.find(
      (el) => el.type === "source_component" && el.name === "R_SENSOR",
    ) as any

    expect(rPower).toBeDefined()
    expect(rPower.resistance).toBe(10000)
    expect(rSensor).toBeDefined()
    expect(rSensor.resistance).toBe(2000)
  })

  test("resolves identical '../shared' parent imports independently per subtree", async () => {
    const circuitJson = await runTscircuitCode(
      {
        "src/a/shared.ts": `export const label = "R_A"; export const ohms = "1k"`,
        "src/a/sub/comp.tsx": `
          import { label, ohms } from "../shared"
          export const CompA = () => <resistor name={label} resistance={ohms} footprint="0402" />
        `,
        "src/b/shared.ts": `export const label = "R_B"; export const ohms = "4.7k"`,
        "src/b/sub/comp.tsx": `
          import { label, ohms } from "../shared"
          export const CompB = () => <resistor name={label} resistance={ohms} footprint="0402" />
        `,
        "user.tsx": `
          import { CompA } from "./src/a/sub/comp"
          import { CompB } from "./src/b/sub/comp"
          export default () => (
            <board width="20mm" height="10mm">
              <CompA />
              <CompB />
            </board>
          )
        `,
      },
      { mainComponentPath: "user" },
    )

    const rA = circuitJson.find(
      (el) => el.type === "source_component" && el.name === "R_A",
    ) as any
    const rB = circuitJson.find(
      (el) => el.type === "source_component" && el.name === "R_B",
    ) as any

    expect(rA).toBeDefined()
    expect(rA.resistance).toBe(1000)
    expect(rB).toBeDefined()
    expect(rB.resistance).toBe(4700)
  })

  test("root './values.ts' import does not shadow subdirectory './values.ts'", async () => {
    const circuitJson = await runTscircuitCode(
      {
        "values.ts": `export const resistorName = "R_ROOT"; export const resistance = "100"`,
        "src/sub/values.ts": `export const resistorName = "R_SUB"; export const resistance = "330"`,
        "src/sub/comp.tsx": `
          import { resistorName, resistance } from "./values.ts"
          export const SubComp = () => (
            <resistor name={resistorName} resistance={resistance} footprint="0402" />
          )
        `,
        "user.tsx": `
          import { resistorName, resistance } from "./values.ts"
          import { SubComp } from "./src/sub/comp"
          export default () => (
            <board width="20mm" height="10mm">
              <resistor name={resistorName} resistance={resistance} footprint="0402" />
              <SubComp />
            </board>
          )
        `,
      },
      { mainComponentPath: "user" },
    )

    const rRoot = circuitJson.find(
      (el) => el.type === "source_component" && el.name === "R_ROOT",
    ) as any
    const rSub = circuitJson.find(
      (el) => el.type === "source_component" && el.name === "R_SUB",
    ) as any

    expect(rRoot).toBeDefined()
    expect(rRoot.resistance).toBe(100)
    expect(rSub).toBeDefined()
    expect(rSub.resistance).toBe(330)
  })

  test("evaluates a shared relative module only once when imported by siblings", async () => {
    const circuitJson = await runTscircuitCode(
      {
        "src/shared.ts": `
          const g = globalThis as any
          g.__evalCount = (g.__evalCount || 0) + 1
          export const count = g.__evalCount
        `,
        "src/a.tsx": `
          import { count } from "./shared"
          export const A = () => <resistor name={"R_A_" + count} resistance="1k" footprint="0402" />
        `,
        "src/b.tsx": `
          import { count } from "./shared"
          export const B = () => <resistor name={"R_B_" + count} resistance="2k" footprint="0402" />
        `,
        "user.tsx": `
          import { A } from "./src/a"
          import { B } from "./src/b"
          export default () => (
            <board width="20mm" height="10mm">
              <A />
              <B />
            </board>
          )
        `,
      },
      { mainComponentPath: "user" },
    )

    delete (globalThis as any).__evalCount

    expect(
      circuitJson.some(
        (el) => el.type === "source_component" && el.name === "R_A_1",
      ),
    ).toBe(true)
    expect(
      circuitJson.some(
        (el) => el.type === "source_component" && el.name === "R_B_1",
      ),
    ).toBe(true)
  })
})
