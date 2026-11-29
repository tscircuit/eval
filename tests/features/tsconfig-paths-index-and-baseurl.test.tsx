import { expect, test } from "bun:test"
import { runTscircuitCode } from "lib/runner"
import { resolveFilePath } from "lib/runner/resolveFilePath"
import { matchesTsconfigPathPattern } from "lib/runner/tsconfigPaths"

test("resolves directory index files through tsconfig paths and baseUrl", async () => {
  const circuitJson = await runTscircuitCode(
    {
      "tsconfig.json": JSON.stringify({
        compilerOptions: {
          baseUrl: "./src",
          paths: {
            "@components/*": ["./components/*"],
            "@shared/*": ["../shared/*"],
          },
        },
      }),
      "shared/values.ts": `
        export const pullupResistance = "4.7k"
      `,
      "src/components/power/index.tsx": `
        import { pullupResistance } from "@shared/values"
        export const PowerPullup = () => (
          <resistor name="Rpower" resistance={pullupResistance} />
        )
      `,
      "src/modules/led/index.tsx": `
        export const StatusLed = () => <led name="LEDstatus" />
      `,
      "index.tsx": `
        import { PowerPullup } from "@components/power"
        import { StatusLed } from "modules/led"
        export default () => (
          <board width="10mm" height="10mm">
            <PowerPullup />
            <StatusLed />
          </board>
        )
      `,
    },
    {
      mainComponentPath: "index.tsx",
    },
  )

  const resistor = circuitJson.find(
    (el) => el.type === "source_component" && el.name === "Rpower",
  )
  expect(resistor).toBeDefined()
  expect(
    resistor && "resistance" in resistor ? resistor.resistance : undefined,
  ).toBe(4700)

  const led = circuitJson.find(
    (el) => el.type === "source_component" && el.name === "LEDstatus",
  )
  expect(led).toBeDefined()
})

test("applies tsconfigDir to paths targets with ./ prefix and rejects overlapping wildcard patterns", () => {
  const tsConfig = {
    compilerOptions: {
      baseUrl: "./src",
      paths: {
        "@sub/*": ["./components/*"],
        "@pkg/*/pkg": ["./pkg/*"],
      },
    },
  }

  const resolved = resolveFilePath(
    "@sub/sensor",
    ["packages/board/src/components/sensor/index.tsx"],
    "packages/board",
    {
      tsConfig,
      tsconfigDir: "packages/board",
    },
  )
  expect(resolved).toBe("packages/board/src/components/sensor/index.tsx")

  expect(matchesTsconfigPathPattern("@pkg/pkg", tsConfig)).toBe(false)
  expect(matchesTsconfigPathPattern("@pkg/core/pkg", tsConfig)).toBe(true)
})
