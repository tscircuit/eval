import { expect, test } from "bun:test"
import { runTscircuitCode } from "lib/runner"

test("resolves directory index files through tsconfig paths aliases", async () => {
  const circuitJson = await runTscircuitCode(
    {
      "tsconfig.json": JSON.stringify({
        compilerOptions: {
          baseUrl: ".",
          paths: {
            "@/*": ["./src/*"],
          },
        },
      }),
      "src/components/index.tsx": `
        export const BarrelResistor = () => (
          <resistor name="Rbarrel" resistance="4.7k" />
        )
      `,
      "user.tsx": `
        import { BarrelResistor } from "@/components"
        export default () => <BarrelResistor />
      `,
    },
    {
      mainComponentPath: "user",
    },
  )

  const resistor = circuitJson.find(
    (el) => el.type === "source_component" && el.name === "Rbarrel",
  ) as any
  expect(resistor).toBeDefined()
  expect(resistor.resistance).toBe(4700)
})

test("resolves directory index files through tsconfig baseUrl", async () => {
  const circuitJson = await runTscircuitCode(
    {
      "tsconfig.json": JSON.stringify({
        compilerOptions: {
          baseUrl: "src",
        },
      }),
      "src/utils/index.ts": `
        export const resistanceValue = "2.2k"
      `,
      "user.tsx": `
        import { resistanceValue } from "utils"
        export default () => <resistor name="RbaseIndex" resistance={resistanceValue} />
      `,
    },
    {
      mainComponentPath: "user",
    },
  )

  const resistor = circuitJson.find(
    (el) => el.type === "source_component" && el.name === "RbaseIndex",
  ) as any
  expect(resistor).toBeDefined()
  expect(resistor.resistance).toBe(2200)
})
