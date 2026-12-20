import { expect, test } from "bun:test"
import { resolveFilePathOrThrow } from "lib/runner/resolveFilePath"
import {
  getTsConfig,
  matchesTsconfigPathPattern,
  resolveWithBaseUrl,
  resolveWithTsconfigPaths,
} from "lib/runner/tsconfigPaths"
import { getValueAtPath, setValueAtPath } from "lib/shared/obj-path"
import { getImportsFromCode } from "lib/utils/get-imports-from-code"
import { stripComments } from "lib/utils/strip-comments"

test("stripComments closes strings ending with escaped backslashes and preserves CRLF", () => {
  const code = 'const sep = "\\\\"\n// import fake from "fake"\nconst x = 1'
  const stripped = stripComments(code)
  expect(stripped).not.toContain("fake")
  expect(stripped).toContain('const sep = "\\\\"')
  expect(stripped).toContain("const x = 1")

  const tsconfig = getTsConfig({
    "tsconfig.json":
      '{\n  "compilerOptions": {\n    "baseUrl": "." // comment\n  },\n  "note": "\\\\"\n  // trailing comment\n}',
  })
  expect(tsconfig?.compilerOptions?.baseUrl).toBe(".")

  const crlf = "const a = 1 // comment\r\nconst b = 2"
  expect(stripComments(crlf)).toContain("\r\n")
})

test("getImportsFromCode ignores commented imports after escaped-backslash strings and member .require calls", () => {
  const code = [
    'const sep = "\\\\"',
    '// import { ghost } from "ghost-pkg"',
    'const val = loader.require("not-a-module")',
    'const real = require("real-pkg")',
    'import { board } from "./board"',
  ].join("\n")

  const imports = getImportsFromCode(code)
  expect(imports).toEqual(["./board", "real-pkg"])
})

test("tsconfigPaths resolves directory index files and rejects overlapping wildcard matches", () => {
  const normalizedMap = new Map<string, string>([
    ["src/components/Button/index.tsx", "src/components/Button/index.tsx"],
  ])
  const tsConfig = {
    compilerOptions: {
      baseUrl: "src",
      paths: {
        "@/*": ["*"],
        "src/*src": ["src/*"],
      },
    },
  }

  expect(
    resolveWithTsconfigPaths({
      importPath: "@/components/Button",
      normalizedFilePathMap: normalizedMap,
      extensions: ["tsx", "ts"],
      tsConfig,
    }),
  ).toBe("src/components/Button/index.tsx")

  expect(
    resolveWithBaseUrl({
      importPath: "components/Button",
      normalizedFilePathMap: normalizedMap,
      extensions: ["tsx", "ts"],
      tsConfig,
    }),
  ).toBe("src/components/Button/index.tsx")

  expect(matchesTsconfigPathPattern("src", tsConfig)).toBe(false)
})

test("resolveFilePathOrThrow lists actual paths instead of indices when given a string array", () => {
  expect(() =>
    resolveFilePathOrThrow("missing.tsx", ["index.tsx", "src/board.tsx"]),
  ).toThrow("index.tsx, src/board.tsx")
})

test("getValueAtPath safely returns undefined on missing intermediates", () => {
  expect(getValueAtPath({ a: {} }, "a.b.c")).toBeUndefined()
  expect(getValueAtPath({ a: null }, "a.b")).toBeUndefined()
})

test("setValueAtPath blocks prototype-polluting path segments", () => {
  const target: Record<string, unknown> = {}
  setValueAtPath(target, "__proto__.pollutedTestKey", true)
  expect(Object.getPrototypeOf(target)).toBe(Object.prototype)
  expect(
    (Object.prototype as Record<string, unknown>).pollutedTestKey,
  ).toBeUndefined()
})
