import { expect, test } from "bun:test"
import { getImportsFromCode } from "lib/utils/get-imports-from-code"
import { stripComments } from "lib/utils/strip-comments"

test("stripComments closes string literals ending with an escaped backslash", () => {
  const code = [
    `const winSep = "\\\\"; // import fakeLine from "fake-line"`,
    `const singleSep = '\\\\'; /* import fakeBlock from "fake-block" */`,
    `const tpl = \`prefix \${"inner" /* strip me */} suffix\`;`,
    `import realMod from "./real-mod"`,
  ].join("\n")

  const stripped = stripComments(code)
  expect(stripped).not.toContain("fake-line")
  expect(stripped).not.toContain("fake-block")
  expect(stripped).not.toContain("strip me")
  expect(getImportsFromCode(code)).toEqual(["./real-mod"])
})

test("getImportsFromCode ignores multiline template/string import, export, and require lookalikes", () => {
  const code = `
    import realA from "./real-a"
    const usageDoc = \`
      import fakeTpl from "fake-template-import"
      export { x } from "fake-template-reexport"
      const cjs = require("fake-template-require")
      \${require("./real-expr-require")}
    \`
    const inlineMsg = "; import fakeStr from 'fake-str'; require('fake-cjs')"
    const realCjs = require("./real-cjs")
  `
  expect(getImportsFromCode(code)).toEqual([
    "./real-a",
    "./real-expr-require",
    "./real-cjs",
  ])
})

test("getImportsFromCode skips inline type-only imports/re-exports while preserving mixed runtime imports", () => {
  const code = `
    import type DefaultType from "./type-default"
    import type * as TypeNs from "./type-ns"
    import type { A, B } from "./type-named"
    import { type OnlyTypeA, type OnlyTypeB as AliasB } from "./inline-type-only"
    import { type MixedType, runtimeValue } from "./mixed-value-and-type"
    import DefaultVal, { type HelperType } from "./default-plus-inline-type"
    import type from "./default-identifier-named-type"
    import { type as aliasedRuntimeType } from "./named-identifier-type"
    export type { T1 } from "./reexport-type"
    export { type T2, type T3 as T4 } from "./inline-reexport-type-only"
    export { type T5, runtimeExport } from "./mixed-reexport"
  `
  expect(getImportsFromCode(code)).toEqual([
    "./mixed-value-and-type",
    "./default-plus-inline-type",
    "./default-identifier-named-type",
    "./named-identifier-type",
    "./mixed-reexport",
  ])
})

test("getImportsFromCode extracts multiple and minified single-line re-exports", () => {
  const code = `export{a}from"./a";export*from"./b";export*as ns from"./c";`
  expect(getImportsFromCode(code)).toEqual(["./a", "./b", "./c"])
})
