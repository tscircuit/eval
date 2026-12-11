import { describe, expect, test } from "bun:test"
import { runTscircuitCode } from "lib/runner"

describe("relative imports across directories", () => {
  test("resolves identically named relative helpers independently per directory", async () => {
    const circuitJson = await runTscircuitCode({
      "index.tsx": `
        import { A } from "./a/comp"
        import { B } from "./b/comp"
        export default () => (
          <board width="10mm" height="10mm">
            <A />
            <B />
          </board>
        )
      `,
      "a/comp.tsx": `
        import { value } from "./helper"
        export const A = () => <resistor name="R1" resistance={value} />
      `,
      "a/helper.ts": `export const value = "1k"`,
      "b/comp.tsx": `
        import { value, extraName } from "./helper"
        export const B = () => <resistor name={extraName} resistance={value} />
      `,
      "b/helper.ts": `export const value = "2k"; export const extraName = "R2"`,
    })

    const resistancesByName = Object.fromEntries(
      circuitJson.flatMap((element) =>
        element.type === "source_component" &&
        element.ftype === "simple_resistor"
          ? [[element.name, element.resistance]]
          : [],
      ),
    )
    expect(resistancesByName).toEqual({ R1: 1000, R2: 2000 })
  })

  test("resolves nested relative helper even when a root file shares the same basename", async () => {
    const circuitJson = await runTscircuitCode({
      "index.tsx": `
        import { rootVal } from "./helper"
        import { Nested } from "./sub/comp"
        export default () => (
          <board width="10mm" height="10mm">
            <resistor name="R1" resistance={rootVal} />
            <Nested />
          </board>
        )
      `,
      "helper.ts": `export const rootVal = "1k"`,
      "sub/comp.tsx": `
        import { nestedVal } from "./helper"
        export const Nested = () => <resistor name="R2" resistance={nestedVal} />
      `,
      "sub/helper.ts": `export const nestedVal = "4.7k"`,
    })

    const resistancesByName = Object.fromEntries(
      circuitJson.flatMap((element) =>
        element.type === "source_component" &&
        element.ftype === "simple_resistor"
          ? [[element.name, element.resistance]]
          : [],
      ),
    )
    expect(resistancesByName).toEqual({ R1: 1000, R2: 4700 })
  })
})
