import { expect, test } from "bun:test"
import { runTscircuitCode } from "lib/runner"
import {
  resolveFilePath,
  resolveFilePathOrThrow,
} from "lib/runner/resolveFilePath"
import { matchesTsconfigPathPattern } from "lib/runner/tsconfigPaths"
import { stripComments } from "lib/utils/strip-comments"

test("resolves imports using tsconfig paths aliases", async () => {
  const circuitJson = await runTscircuitCode(
    {
      "tsconfig.json": `{
        "compilerOptions": {
          "target": "ES6",
          // "target": "ES6",
          "module": "ESNext",
          "jsx": "react-jsx",
          "outDir": "dist",
          "strict": true,
          "esModuleInterop": true,
          "moduleResolution": "node",
          "skipLibCheck": true,
          "forceConsistentCasingInFileNames": true,
          "resolveJsonModule": true,
          "sourceMap": true,
          "allowSyntheticDefaultImports": true,
          "experimentalDecorators": true,
          "types": ["tscircuit", "bun"],
          "baseUrl": ".",
          "paths": {
            "@src/*": ["./src/*"],
            "@utils/*": ["./src/utils/*"]
          }
        }
      }`,
      "src/utils/values.ts": `
        export const resistorName = "Rpaths"
        export const resistance = "1k"
      `,
      "src/component.tsx": `
        import { resistorName, resistance } from "@utils/values"
        export default () => (<resistor name={resistorName} resistance={resistance} />)
      `,
      "user.tsx": `
        import Comp from "@src/component"
        export default () => (<Comp />)
      `,
    },
    {
      mainComponentPath: "user",
    },
  )

  const resistor = circuitJson.find(
    (el) => el.type === "source_component" && el.name === "Rpaths",
  ) as any
  expect(resistor).toBeDefined()
  expect(resistor.resistance).toBe(1000)
})

test("resolves imports using tsconfig paths aliases with JSONC trailing commas", async () => {
  const circuitJson = await runTscircuitCode(
    {
      "tsconfig.json": `{
        "compilerOptions": {
          "types": [
            "tscircuit",
          ],
          "baseUrl": ".",
          "paths": {
            "@imports/*": [
              "imports/*",
            ],
          },
        },
      }`,
      "imports/alias-resistor.tsx": `
        export function AliasResistor() {
          return <resistor name="Rjsonc" resistance="3k" />
        }
      `,
      "user.tsx": `
        import { AliasResistor } from "@imports/alias-resistor"
        export default () => (<AliasResistor />)
      `,
    },
    {
      mainComponentPath: "user",
    },
  )

  const resistor = circuitJson.find(
    (el) => el.type === "source_component" && el.name === "Rjsonc",
  ) as any
  expect(resistor).toBeDefined()
  expect(resistor.resistance).toBe(3000)
})

test("throws error when tsconfig path alias cannot be resolved (instead of trying jsdelivr)", async () => {
  expect(
    runTscircuitCode(
      {
        "tsconfig.json": JSON.stringify({
          compilerOptions: {
            baseUrl: ".",
            paths: {
              "@utils/*": ["./src/utils/*"],
            },
          },
        }),
        "user.tsx": `
          import { something } from "@utils/missing"
          export default () => (<resistor name="R1" resistance="1k" />)
        `,
      },
      {
        mainComponentPath: "user",
      },
    ),
  ).rejects.toThrow(
    'Import "@utils/missing" matches a tsconfig path alias but could not be resolved to an existing file',
  )
})

test("resolves imports using tsconfig baseUrl", async () => {
  const circuitJson = await runTscircuitCode(
    {
      "tsconfig.json": JSON.stringify({
        compilerOptions: {
          baseUrl: "src",
        },
      }),
      "src/utils/values.ts": `
        export const resistorName = "RbaseUrl"
        export const resistance = "2k"
      `,
      "src/component.tsx": `
        import { resistorName, resistance } from "utils/values"
        export default () => (<resistor name={resistorName} resistance={resistance} />)
      `,
      "user.tsx": `
        import Comp from "component"
        export default () => (<Comp />)
      `,
    },
    {
      mainComponentPath: "user",
    },
  )

  const resistor = circuitJson.find(
    (el) => el.type === "source_component" && el.name === "RbaseUrl",
  ) as any
  expect(resistor).toBeDefined()
  expect(resistor.resistance).toBe(2000)
})

test("throws error when tsconfig.json is malformed", async () => {
  await expect(
    runTscircuitCode(
      {
        "tsconfig.json": `{ "compilerOptions": { baseUrl": "src" } }`, // Malformed JSON
        "user.tsx": `export default () => (<resistor name="R1" resistance="1k" />)`,
      },
      {
        mainComponentPath: "user",
      },
    ),
  ).rejects.toThrow(/Failed to parse tsconfig.json/)
})

test("resolves ./ paths targets relative to non-root baseUrl (src and ./src)", async () => {
  for (const baseUrl of ["src", "./src"]) {
    const circuitJson = await runTscircuitCode(
      {
        "tsconfig.json": JSON.stringify({
          compilerOptions: {
            baseUrl,
            paths: {
              "@components/*": ["./components/*"],
              "@shared/*": ["../shared/*"],
            },
          },
        }),
        "shared/LedSpec.ts": `
          export const ledName = "LED_REL"
          export const ledColor = "green"
        `,
        "src/components/MyLed.tsx": `
          import { ledColor, ledName } from "@shared/LedSpec"
          export default () => (<led name={ledName} color={ledColor} footprint="0603" />)
        `,
        "user.tsx": `
          import MyLed from "@components/MyLed"
          export default () => (<MyLed />)
        `,
      },
      {
        mainComponentPath: "user",
      },
    )

    const led = circuitJson.find(
      (el) => el.type === "source_component" && el.name === "LED_REL",
    ) as any
    expect(led).toBeDefined()
  }
})

test("resolves directory barrel index files through tsconfig paths and baseUrl", async () => {
  const circuitJson = await runTscircuitCode(
    {
      "tsconfig.json": JSON.stringify({
        compilerOptions: {
          baseUrl: "./src",
          paths: {
            "@ui": ["./ui"],
            "@blocks/*": ["blocks/*"],
          },
        },
      }),
      "src/ui/index.tsx": `
        export const UiResistor = () => <resistor name="Rui" resistance="4.7k" footprint="0402" />
      `,
      "src/blocks/led/index.tsx": `
        export default () => <led name="LEDblock" color="red" footprint="0603" />
      `,
      "src/widgets/index.ts": `
        export const widgetCapName = "Cwidget"
      `,
      "user.tsx": `
        import { UiResistor } from "@ui"
        import BlockLed from "@blocks/led"
        import { widgetCapName } from "widgets"
        export default () => (
          <board width="20mm" height="20mm">
            <UiResistor />
            <BlockLed />
            <capacitor name={widgetCapName} capacitance="100nF" footprint="0402" />
          </board>
        )
      `,
    },
    {
      mainComponentPath: "user",
    },
  )

  expect(
    circuitJson.find(
      (el) => el.type === "source_component" && el.name === "Rui",
    ),
  ).toBeDefined()
  expect(
    circuitJson.find(
      (el) => el.type === "source_component" && el.name === "LEDblock",
    ),
  ).toBeDefined()
  expect(
    circuitJson.find(
      (el) => el.type === "source_component" && el.name === "Cwidget",
    ),
  ).toBeDefined()
})

test("strips comments after strings ending with escaped backslashes in tsconfig JSONC", async () => {
  const sample = `{
    "compilerOptions": {
      "outDir": "dist\\\\", // trailing comment after escaped backslash
      "baseUrl": ".",
      "paths": {
        "@alias/*": ["./src/*"],
      }, /* block comment */
    },
  }`
  expect(() =>
    JSON.parse(stripComments(sample).replace(/,\s*([}\]])/g, "$1")),
  ).not.toThrow()

  const circuitJson = await runTscircuitCode(
    {
      "tsconfig.json": sample,
      "src/item.tsx": `
        export const EscapedResistor = () => <resistor name="Rescaped" resistance="10k" footprint="0402" />
      `,
      "user.tsx": `
        import { EscapedResistor } from "@alias/item"
        export default () => <EscapedResistor />
      `,
    },
    { mainComponentPath: "user" },
  )

  expect(
    circuitJson.find(
      (el) => el.type === "source_component" && el.name === "Rescaped",
    ),
  ).toBeDefined()
})

test("rejects overlapping wildcard prefix/suffix matches cleanly", async () => {
  const tsConfig = {
    compilerOptions: {
      baseUrl: ".",
      paths: {
        "@app/*/index": ["./src/specific/*/index"],
        "@app/*": ["./src/fallback/*"],
      },
    },
  }

  expect(
    matchesTsconfigPathPattern("@app/index", {
      compilerOptions: {
        paths: {
          "@app/*/index": ["./src/specific/*/index"],
        },
      },
    }),
  ).toBe(false)

  const resolved = resolveFilePath(
    "@app/index",
    ["src/fallback/index.tsx"],
    undefined,
    { tsConfig },
  )
  expect(resolved).toBe("src/fallback/index.tsx")
})

test("resolveFilePath honors tsconfigDir, bare . / .. directory imports, and string[] error formatting", () => {
  const subTsConfig = {
    compilerOptions: {
      paths: {
        "@local/*": ["./utils/*"],
      },
    },
  }
  expect(
    resolveFilePath(
      "@local/math",
      ["packages/board/utils/math.ts"],
      "packages/board/src",
      { tsConfig: subTsConfig, tsconfigDir: "packages/board" },
    ),
  ).toBe("packages/board/utils/math.ts")

  expect(
    resolveFilePath(".", ["src/components/index.tsx"], "src/components"),
  ).toBe("src/components/index.tsx")
  expect(
    resolveFilePath(
      "..",
      ["src/index.ts", "src/components/Btn.tsx"],
      "src/components",
    ),
  ).toBe("src/index.ts")
  expect(resolveFilePath(".", ["index.tsx"], "")).toBe("index.tsx")

  expect(() =>
    resolveFilePathOrThrow("./missing", ["src/a.tsx", "src/b.tsx"], "src"),
  ).toThrow("src/a.tsx, src/b.tsx")
})
