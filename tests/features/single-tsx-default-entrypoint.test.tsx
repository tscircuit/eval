import { describe, expect, test } from "bun:test"
import { runTscircuitCode } from "lib/runner"

describe("default entrypoint inference", () => {
  test("selects the single .tsx file even when non-.tsx files appear first in fsMap", async () => {
    const circuitJson = await runTscircuitCode({
      "package.json": JSON.stringify({ name: "my-board" }),
      "constants.ts": `export const RESISTANCE = "2.2k"`,
      "Board.tsx": `
        import { RESISTANCE } from "./constants"
        export default () => (
          <board width="10mm" height="10mm">
            <resistor name="R1" resistance={RESISTANCE} />
          </board>
        )
      `,
    })

    const resistancesByName = Object.fromEntries(
      circuitJson.flatMap((element) =>
        element.type === "source_component" &&
        element.ftype === "simple_resistor"
          ? [[element.name, element.resistance]]
          : [],
      ),
    )
    expect(resistancesByName).toEqual({ R1: 2200 })
  })
})
