import { getImportsFromCode } from "lib/utils/get-imports-from-code"
import { expect, test } from "bun:test"

test("getImportsFromCode should extract imports correctly", () => {
  const sourceCode = `
    import defaultExport from "./local-module"
    import * as namespace from "./namespace-module"
    import { export1, export2 as alias2 } from "./named-exports"
    import "./side-effect-only"
    import { something } from "@tsci/package"
  `
  expect(getImportsFromCode(sourceCode)).toMatchInlineSnapshot(`
    [
      "./local-module",
      "./namespace-module",
      "./named-exports",
      "./side-effect-only",
      "@tsci/package",
    ]
  `)
})

test("getImportsFromCode should handle combined default and namespace imports", () => {
  const sourceCode = `
    import SomeDefault, * as OtherExports from "./file.tsx"
  `
  expect(getImportsFromCode(sourceCode)).toEqual(["./file.tsx"])
})

test("getImportsFromCode should handle multiline imports", () => {
  const sourceCode = `
    import {
      export1,
      export2,
      export3 as alias3,
    } from "./multiline"
  `
  expect(getImportsFromCode(sourceCode)).toMatchInlineSnapshot(`
    [
      "./multiline",
    ]
  `)
})

test("getImportsFromCode should handle string literals", () => {
  const sourceCode = `
    // Should handle single and double quotes
    import foo from './single-quotes'
    import bar from "./double-quotes"
    
    // These should not be captured:
    const str = "import foo from 'bar'"
    const template = \`import foo from 'bar'\`
  `
  expect(getImportsFromCode(sourceCode)).toMatchInlineSnapshot(`
    [
      "./single-quotes",
      "./double-quotes",
    ]
  `)
})

test("getImportsFromCode should handle dynamic imports", () => {
  const sourceCode = `
    // Dynamic imports should not be captured
    const module = await import('./dynamic-import')
    const otherModule = import('@tsci/package')
    
    // Only static imports should be captured
    import staticImport from './static-import'
  `
  expect(getImportsFromCode(sourceCode)).toMatchInlineSnapshot(`
    [
      "./static-import",
    ]
  `)
})

test("getImportsFromCode should handle minified static imports after declarations", () => {
  const sourceCode = `class PackageExports{}import objectHash from "object-hash";`
  expect(getImportsFromCode(sourceCode)).toEqual(["object-hash"])
})

test("getImportsFromCode should handle minified namespace imports without spaces", () => {
  const sourceCode = `import*as s from"/npm/is-number@6.0.0/+esm";function i(e){return e}`
  expect(getImportsFromCode(sourceCode)).toEqual(["/npm/is-number@6.0.0/+esm"])
})

test("getImportsFromCode should handle comments and commented imports", () => {
  const sourceCode = `
    // import foo from './commented'
    /* import bar from './also-commented' */
    import actual from './real-import'
    // More comments
    import another from './another-import'
  `
  expect(getImportsFromCode(sourceCode)).toMatchInlineSnapshot(`
    [
      "./real-import",
      "./another-import",
    ]
  `)
})

test("getImportsFromCode should handle minified and same-line re-exports", () => {
  expect(
    getImportsFromCode('export * from "./a"; export * from "./b"'),
  ).toEqual(["./a", "./b"])
  expect(
    getImportsFromCode('export{default}from"/npm/foo@1.0.0/+esm"'),
  ).toEqual(["/npm/foo@1.0.0/+esm"])
  expect(
    getImportsFromCode(
      'export*from"/npm/a@1.0.0/+esm";export{default}from"/npm/b@1.0.0/+esm";export*as ns from"./ns"',
    ),
  ).toEqual(["/npm/a@1.0.0/+esm", "/npm/b@1.0.0/+esm", "./ns"])
  expect(
    getImportsFromCode(
      'export type { Foo } from "./types";export{bar}from"./bar"',
    ),
  ).toEqual(["./bar"])
})
