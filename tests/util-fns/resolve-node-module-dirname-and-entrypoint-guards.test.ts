import { describe, expect, test } from "bun:test"
import { getPackageJsonEntrypoint } from "lib/eval/getPackageJsonEntrypoint"
import { dirname } from "lib/utils/dirname"
import { getJscdnPackageUrl, parseNpmSpecifier } from "lib/utils/npm-cdn-urls"
import { resolveNodeModule } from "lib/utils/resolve-node-module"

describe("resolveNodeModule", () => {
  test("resolves package subpath instead of package main entrypoint", () => {
    const fsMap = {
      "node_modules/my-pkg/package.json": JSON.stringify({
        name: "my-pkg",
        main: "index.js",
      }),
      "node_modules/my-pkg/index.js": "export const root = true",
      "node_modules/my-pkg/utils.js": "export const util = true",
    }

    expect(resolveNodeModule("my-pkg/utils", fsMap, ".")).toBe(
      "node_modules/my-pkg/utils.js",
    )
    expect(resolveNodeModule("my-pkg", fsMap, ".")).toBe(
      "node_modules/my-pkg/index.js",
    )
  })

  test("resolves string and top-level default exports shorthand", () => {
    const stringExportsFsMap = {
      "node_modules/str-pkg/package.json": JSON.stringify({
        name: "str-pkg",
        exports: "./dist/entry.js",
      }),
      "node_modules/str-pkg/dist/entry.js": "export default 1",
    }
    expect(resolveNodeModule("str-pkg", stringExportsFsMap, ".")).toBe(
      "node_modules/str-pkg/dist/entry.js",
    )

    const defaultCondFsMap = {
      "node_modules/cond-pkg/package.json": JSON.stringify({
        name: "cond-pkg",
        exports: { default: "./dist/browser.js" },
      }),
      "node_modules/cond-pkg/dist/browser.js": "export default 2",
    }
    expect(resolveNodeModule("cond-pkg", defaultCondFsMap, ".")).toBe(
      "node_modules/cond-pkg/dist/browser.js",
    )
  })
})

describe("dirname", () => {
  test("returns / for root paths matching path.dirname", () => {
    expect(dirname("/")).toBe("/")
    expect(dirname("///")).toBe("/")
    expect(dirname("\\")).toBe("/")
  })
})

describe("getPackageJsonEntrypoint", () => {
  test("falls back to index.js when browser object map is provided without main/module", () => {
    const fsMap = {
      "node_modules/browser-only/package.json": JSON.stringify({
        name: "browser-only",
        browser: {
          "./index.js": "./dist/browser.js",
        },
      }),
    }

    expect(getPackageJsonEntrypoint("browser-only", fsMap)).toBe(
      "./dist/browser.js",
    )
  })
})

describe("parseNpmSpecifier & getJscdnPackageUrl", () => {
  test("defaults empty trailing @ version to latest", () => {
    expect(parseNpmSpecifier("react@")).toEqual({
      packageName: "react",
      version: "latest",
      filePath: undefined,
    })
    expect(getJscdnPackageUrl("@scope/pkg@/dist/index.js")).toBe(
      "https://jscdn.tscircuit.com/@scope/pkg/latest/dist/index.js",
    )
  })
})
