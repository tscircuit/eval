import { describe, expect, test } from "bun:test"
import { runTscircuitCode } from "lib/runner"
import { resolveNodeModule } from "lib/utils/resolve-node-module"

describe("node module subpath resolution", () => {
  test("resolves direct file subpath when package.json defines main", async () => {
    const circuitJson = await runTscircuitCode(
      {
        "node_modules/test-package/package.json": JSON.stringify({
          name: "test-package",
          main: "index.js",
        }),
        "node_modules/test-package/index.js": `
          export const resistorName = "WRONG_ROOT"
          export const resistanceValue = "99k"
        `,
        "node_modules/test-package/utils.js": `
          export const resistorName = "R_SUBPATH"
          export const resistanceValue = "2.2k"
        `,
        "user-code.tsx": `
          import { resistorName, resistanceValue } from "test-package/utils"
          export default () => (<resistor name={resistorName} resistance={resistanceValue} />)
        `,
      },
      {
        mainComponentPath: "user-code",
      },
    )

    const resistor = circuitJson.find(
      (element) =>
        element.type === "source_component" && element.name === "R_SUBPATH",
    ) as any
    expect(resistor).toBeDefined()
    expect(resistor.resistance).toBe(2200)
  })

  test("resolves directory index subpath when package.json defines main", async () => {
    const circuitJson = await runTscircuitCode(
      {
        "node_modules/test-package/package.json": JSON.stringify({
          name: "test-package",
          main: "dist/index.js",
        }),
        "node_modules/test-package/dist/index.js": `
          export const resistorName = "WRONG_ROOT"
        `,
        "node_modules/test-package/lib/index.js": `
          export const resistorName = "R_DIR_SUBPATH"
          export const resistanceValue = "4.7k"
        `,
        "user-code.tsx": `
          import { resistorName, resistanceValue } from "test-package/lib"
          export default () => (<resistor name={resistorName} resistance={resistanceValue} />)
        `,
      },
      {
        mainComponentPath: "user-code",
      },
    )

    const resistor = circuitJson.find(
      (element) =>
        element.type === "source_component" && element.name === "R_DIR_SUBPATH",
    ) as any
    expect(resistor).toBeDefined()
    expect(resistor.resistance).toBe(4700)
  })

  test("does not fall back to package main when a requested subpath does not exist", () => {
    const fsMap = {
      "node_modules/test-package/package.json": JSON.stringify({
        name: "test-package",
        main: "index.js",
      }),
      "node_modules/test-package/index.js": "export const root = true",
    }

    expect(resolveNodeModule("test-package/missing", fsMap, "")).toBeNull()
    expect(resolveNodeModule("test-package", fsMap, "")).toBe(
      "node_modules/test-package/index.js",
    )
  })

  test("resolves wildcard and string exports in package.json without crashing on null exports", async () => {
    const fsMap = {
      "node_modules/export-pkg/package.json": JSON.stringify({
        name: "export-pkg",
        main: "index.js",
        exports: {
          ".": "./dist/index.js",
          "./internal/*": null,
          "./components/*": {
            import: "./dist/components/*.js",
          },
          "./*": "./dist/*.js",
        },
      }),
      "node_modules/export-pkg/index.js": `export const name = "WRONG"`,
      "node_modules/export-pkg/dist/index.js": `export const name = "ROOT"`,
      "node_modules/export-pkg/dist/helper.js": `export const helperVal = "3.3k"`,
      "node_modules/export-pkg/dist/components/res.js": `export const compName = "R_WILD"`,
      "node_modules/export-pkg/dist/internal/secret.js":
        "export const secret = 1",
      "node_modules/string-export-pkg/package.json": JSON.stringify({
        name: "string-export-pkg",
        main: "index.js",
        exports: "./dist/entry.js",
      }),
      "node_modules/string-export-pkg/index.js": "export const ok = false",
      "node_modules/string-export-pkg/dist/entry.js": "export const ok = true",
      "user-code.tsx": `
        import { compName } from "export-pkg/components/res"
        import { helperVal } from "export-pkg/helper"
        export default () => (<resistor name={compName} resistance={helperVal} />)
      `,
    }

    expect(resolveNodeModule("string-export-pkg", fsMap, "")).toBe(
      "node_modules/string-export-pkg/dist/entry.js",
    )
    expect(
      resolveNodeModule("export-pkg/internal/secret", fsMap, ""),
    ).toBeNull()

    const circuitJson = await runTscircuitCode(fsMap, {
      mainComponentPath: "user-code",
    })
    const resistor = circuitJson.find(
      (element) =>
        element.type === "source_component" && element.name === "R_WILD",
    ) as any
    expect(resistor).toBeDefined()
    expect(resistor.resistance).toBe(3300)
  })

  test("scoped subpath index import does not overwrite root scoped package cache", async () => {
    const circuitJson = await runTscircuitCode(
      {
        "node_modules/@scope/pkg/package.json": JSON.stringify({
          name: "@scope/pkg",
          main: "index.js",
        }),
        "node_modules/@scope/pkg/index.js": `
          export const resistorName = "R_SCOPED_ROOT"
        `,
        "node_modules/@scope/pkg/utils/index.js": `
          export const resistanceValue = "6.8k"
        `,
        "user-code.tsx": `
          import { resistanceValue } from "@scope/pkg/utils"
          import { resistorName } from "@scope/pkg"
          export default () => (<resistor name={resistorName} resistance={resistanceValue} />)
        `,
      },
      {
        mainComponentPath: "user-code",
      },
    )

    const resistor = circuitJson.find(
      (element) =>
        element.type === "source_component" && element.name === "R_SCOPED_ROOT",
    ) as any
    expect(resistor).toBeDefined()
    expect(resistor.resistance).toBe(6800)
  })

  test("resolves existing subpath outside dist even when package main points to unbuilt dist", async () => {
    const circuitJson = await runTscircuitCode(
      {
        "package.json": JSON.stringify({
          name: "test-project",
          dependencies: {
            "partial-pkg": "1.0.0",
          },
        }),
        "node_modules/partial-pkg/package.json": JSON.stringify({
          name: "partial-pkg",
          main: "dist/index.js",
        }),
        "node_modules/partial-pkg/utils.js": `
          export const resistorName = "R_OUTSIDE_DIST"
          export const resistanceValue = "1.5k"
        `,
        "user-code.tsx": `
          import { resistorName, resistanceValue } from "partial-pkg/utils"
          export default () => (<resistor name={resistorName} resistance={resistanceValue} />)
        `,
      },
      {
        mainComponentPath: "user-code",
      },
    )

    const resistor = circuitJson.find(
      (element) =>
        element.type === "source_component" &&
        element.name === "R_OUTSIDE_DIST",
    ) as any
    expect(resistor).toBeDefined()
    expect(resistor.resistance).toBe(1500)
  })
})
