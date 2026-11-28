import { expect, test } from "bun:test"
import { resolveNodeModule } from "lib/utils/resolve-node-module"

test("resolves subpath imports instead of returning package.json main entrypoint", () => {
  const fsMap = {
    "node_modules/lodash/package.json": JSON.stringify({
      name: "lodash",
      main: "index.js",
    }),
    "node_modules/lodash/index.js": "export const root = true",
    "node_modules/lodash/get.js": "export default function get() {}",
  }

  expect(resolveNodeModule("lodash", fsMap, ".")).toBe(
    "node_modules/lodash/index.js",
  )
  expect(resolveNodeModule("lodash/get", fsMap, ".")).toBe(
    "node_modules/lodash/get.js",
  )
})

test("resolves scoped package subpath directory index when package.json defines module and main", () => {
  const fsMap = {
    "node_modules/@scope/kit/package.json": JSON.stringify({
      name: "@scope/kit",
      module: "dist/index.js",
      main: "dist/index.cjs",
    }),
    "node_modules/@scope/kit/dist/index.js": "export const root = 1",
    "node_modules/@scope/kit/helpers/index.ts": "export const helper = 2",
  }

  expect(resolveNodeModule("@scope/kit/helpers", fsMap, ".")).toBe(
    "node_modules/@scope/kit/helpers/index.ts",
  )
})
