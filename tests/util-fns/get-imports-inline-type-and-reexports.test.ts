import { expect, test } from "bun:test"
import { getImportsFromCode } from "lib/utils/get-imports-from-code"

test("ignores pure inline type-only imports and re-exports while keeping mixed runtime imports", () => {
  const sourceCode = [
    `import { type ChipProps, type PinLabels as Labels } from "types-only-pkg"`,
    `import { type ChipProps, createChip } from "./mixed-runtime"`,
    `import DefaultComp, { type ChipProps } from "./default-plus-type"`,
    `import { type } from "./named-binding-type"`,
    `export { type Alpha, type Beta as Gamma } from "reexported-types-only"`,
    `export { type Alpha, runtimeHelper } from "./mixed-reexport"`,
  ].join("\n")

  expect(getImportsFromCode(sourceCode)).toEqual([
    "./mixed-runtime",
    "./default-plus-type",
    "./named-binding-type",
    "./mixed-reexport",
  ])
})

test("extracts minified and semicolon-separated re-exports from single-line bundles", () => {
  const sourceCode = `export*from"/npm/pkg-a@1.0.0/+esm";export{default}from"/npm/pkg-b@1.0.0/+esm";export type{OnlyType}from"ignored-pkg"`

  expect(getImportsFromCode(sourceCode)).toEqual([
    "/npm/pkg-a@1.0.0/+esm",
    "/npm/pkg-b@1.0.0/+esm",
  ])
})
