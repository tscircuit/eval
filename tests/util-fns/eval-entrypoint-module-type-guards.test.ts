import { describe, expect, test } from "bun:test"
import { getNodeModuleDirectory } from "lib/eval/getNodeModuleDirectory"
import { isDistDirEmpty } from "lib/eval/isDistDirEmpty"
import { isTypeScriptEntrypoint } from "lib/eval/isTypeScriptEntrypoint"
import { getPossibleEntrypointComponentPaths } from "lib/getPossibleEntrypointComponentPaths"
import { getTypeExportsFromCode } from "lib/utils/get-type-exports-from-code"
import { normalizePackageEntrypoint } from "lib/utils/normalize-package-entrypoint"

describe("isTypeScriptEntrypoint", () => {
  test("excludes declaration files (.d.ts) and supports .mts/.cts and uppercase extensions", () => {
    expect(isTypeScriptEntrypoint("dist/index.d.ts")).toBe(false)
    expect(isTypeScriptEntrypoint("dist/index.d.mts")).toBe(false)
    expect(isTypeScriptEntrypoint("dist/index.d.cts")).toBe(false)
    expect(isTypeScriptEntrypoint("src/index.mts")).toBe(true)
    expect(isTypeScriptEntrypoint("src/index.cts")).toBe(true)
    expect(isTypeScriptEntrypoint("src/App.TSX")).toBe(true)
    expect(isTypeScriptEntrypoint("src/index.ts")).toBe(true)
  })
})

describe("getNodeModuleDirectory and isDistDirEmpty", () => {
  test("recognizes node_modules and dist files with leading ./, /, or backslashes", () => {
    const fsMap = {
      "./node_modules/@scope/pkg/dist/index.js": "export {}",
      "/node_modules/plain/package.json": "{}",
      "node_modules\\winpkg\\dist\\bundle.js": "export {}",
    }

    expect(getNodeModuleDirectory("@scope/pkg", fsMap)).toBe(
      "node_modules/@scope/pkg",
    )
    expect(getNodeModuleDirectory("plain", fsMap)).toBe("node_modules/plain")
    expect(isDistDirEmpty("@scope/pkg", fsMap)).toBe(false)
    expect(isDistDirEmpty("winpkg", fsMap)).toBe(false)
    expect(isDistDirEmpty("plain", fsMap)).toBe(true)
  })
})

describe("normalizePackageEntrypoint", () => {
  test("strips repeated leading ./, /, duplicate slashes, backslashes, and whitespace", () => {
    expect(normalizePackageEntrypoint("  ././dist//index.js  ")).toBe(
      "dist/index.js",
    )
    expect(normalizePackageEntrypoint("/dist/index.js")).toBe("dist/index.js")
    expect(normalizePackageEntrypoint(".\\dist\\index.js")).toBe(
      "dist/index.js",
    )
  })
})

describe("getTypeExportsFromCode", () => {
  test("extracts named export type lists, declare type/interface, and deduplicates names", () => {
    const code = `
      export type { Alpha, Beta as Gamma }
      export declare type Delta = string
      export declare interface Epsilon {}
      export interface Epsilon { extra: number }
    `
    expect(getTypeExportsFromCode(code)).toEqual([
      "Alpha",
      "Gamma",
      "Delta",
      "Epsilon",
    ])
  })
})

describe("getPossibleEntrypointComponentPaths", () => {
  test("skips blank mainEntrypoint and ignores tsx files inside node_modules", () => {
    const paths = getPossibleEntrypointComponentPaths({
      "tscircuit.config.json": '{"mainEntrypoint": "   "}',
      "node_modules/some-dep/index.tsx": "export default () => null",
    })
    expect(paths).toEqual([])
  })
})
