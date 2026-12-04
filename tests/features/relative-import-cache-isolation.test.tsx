import { expect, test } from "bun:test"
import { runTscircuitCode } from "lib/runner"

test("resolves identical relative import specifiers independently per directory", async () => {
  const circuitJson = await runTscircuitCode(
    {
      "constants.ts": `
        export const label = "R_ROOT"
        export const resistance = "1k"
      `,
      "a/constants.ts": `
        export const label = "R_A"
        export const resistance = "2k"
      `,
      "b/constants.ts": `
        export const label = "R_B"
        export const resistance = "3k"
      `,
      "a/index.tsx": `
        import { label, resistance } from "./constants"
        export const CompA = () => <resistor name={label} resistance={resistance} />
      `,
      "b/index.tsx": `
        import { label, resistance } from "./constants"
        export const CompB = () => <resistor name={label} resistance={resistance} />
      `,
      "sub/constants.ts": `
        export const label = "R_SUB"
        export const resistance = "4k"
      `,
      "sub/index.tsx": `
        import { label, resistance } from "./constants.ts"
        export const CompSub = () => <resistor name={label} resistance={resistance} />
      `,
      "a/nested/leaf.tsx": `
        import { resistance } from "../constants"
        export const LeafA = () => <resistor name="R_LEAF_A" resistance={resistance} />
      `,
      "b/nested/leaf.tsx": `
        import { resistance } from "../constants"
        export const LeafB = () => <resistor name="R_LEAF_B" resistance={resistance} />
      `,
      "user.tsx": `
        import { label as rootLabel, resistance as rootR } from "./constants.ts"
        import { CompA } from "./a"
        import { CompB } from "./b"
        import { CompSub } from "./sub"
        import { LeafA } from "./a/nested/leaf"
        import { LeafB } from "./b/nested/leaf"
        export default () => (
          <board width="40mm" height="40mm">
            <resistor name={rootLabel} resistance={rootR} />
            <CompA />
            <CompB />
            <CompSub />
            <LeafA />
            <LeafB />
          </board>
        )
      `,
    },
    { mainComponentPath: "user" },
  )

  const resistanceByName = new Map(
    circuitJson
      .filter((el) => el.type === "source_component")
      .map((el: any) => [el.name, el.resistance]),
  )

  expect(resistanceByName.get("R_ROOT")).toBe(1000)
  expect(resistanceByName.get("R_A")).toBe(2000)
  expect(resistanceByName.get("R_B")).toBe(3000)
  expect(resistanceByName.get("R_SUB")).toBe(4000)
  expect(resistanceByName.get("R_LEAF_A")).toBe(2000)
  expect(resistanceByName.get("R_LEAF_B")).toBe(3000)
})

test("caches canonical relative module across ./ and ../ imports without re-evaluating", async () => {
  delete (globalThis as any).__eval_test_shared_counter__
  const circuitJson = await runTscircuitCode(
    {
      "shared/counter.ts": `
        const key = "__eval_test_shared_counter__"
        const count = ((globalThis as any)[key] ?? 0) + 1
        ;(globalThis as any)[key] = count
        export const evalCount = count
      `,
      "shared/first.tsx": `
        import { evalCount } from "./counter"
        export const First = () => (
          <resistor name="R_FIRST" resistance={\`\${evalCount}k\`} />
        )
      `,
      "shared/nested/second.tsx": `
        import { evalCount } from "../counter"
        export const Second = () => (
          <resistor name="R_SECOND" resistance={\`\${evalCount}k\`} />
        )
      `,
      "user.tsx": `
        import { First } from "./shared/first"
        import { Second } from "./shared/nested/second"
        export default () => (
          <board width="20mm" height="20mm">
            <First />
            <Second />
          </board>
        )
      `,
    },
    { mainComponentPath: "user" },
  )

  const resistanceByName = new Map(
    circuitJson
      .filter((el) => el.type === "source_component")
      .map((el: any) => [el.name, el.resistance]),
  )

  expect(resistanceByName.get("R_FIRST")).toBe(1000)
  expect(resistanceByName.get("R_SECOND")).toBe(1000)
})
