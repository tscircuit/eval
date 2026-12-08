import { describe, expect, test } from "bun:test"
import { runTscircuitCode } from "lib/runner"
import { resolveNodeModule } from "lib/utils/resolve-node-module"

describe("node module subpath resolution with package.json", () => {
  test("resolves subpath imports instead of falling back to package.json main", async () => {
    const fsMap = {
      "node_modules/my-lib/package.json": JSON.stringify({
        name: "my-lib",
        main: "dist/index.js",
      }),
      "node_modules/my-lib/dist/index.js": `export const rootVal = "1k"`,
      "node_modules/my-lib/utils/helper.js": `export const helperVal = "2k"`,
      "index.tsx": `
        import { rootVal } from "my-lib"
        import { helperVal } from "my-lib/utils/helper"
        export default () => (
          <board width="10mm" height="10mm">
            <resistor name="R1" resistance={rootVal} />
            <resistor name="R2" resistance={helperVal} />
          </board>
        )
      `,
    }

    expect(resolveNodeModule("my-lib", fsMap, "")).toBe(
      "node_modules/my-lib/dist/index.js",
    )
    expect(resolveNodeModule("my-lib/utils/helper", fsMap, "")).toBe(
      "node_modules/my-lib/utils/helper.js",
    )

    const circuitJson = await runTscircuitCode(fsMap)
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
})
