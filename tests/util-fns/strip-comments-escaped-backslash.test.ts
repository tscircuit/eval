import { expect, test } from "bun:test"
import { getTsConfig } from "lib/runner/tsconfigPaths"
import { getImportsFromCode } from "lib/utils/get-imports-from-code"
import { stripComments } from "lib/utils/strip-comments"

test("stripComments closes string literals ending with an escaped backslash", () => {
  const sourceCode = [
    'const sep = "\\\\"',
    '// import ignored from "./commented-after-double"',
    "const singleSep = '\\\\'",
    "/* import ignoredBlock from './commented-after-single' */",
    "const tplSep = `\\\\`",
    '// import ignoredTpl from "./commented-after-template"',
    'import realDep from "./real-dep"',
  ].join("\n")

  expect(stripComments(sourceCode)).not.toContain("commented-after")
  expect(getImportsFromCode(sourceCode)).toEqual(["./real-dep"])
})

test("getTsConfig parses JSONC comments after Windows-style backslash paths", () => {
  const tsConfig = getTsConfig({
    "tsconfig.json": `{
      "compilerOptions": {
        "outDir": "dist\\\\", // trailing comment after escaped backslash
        "baseUrl": "."
      }
    }`,
  })

  expect(tsConfig?.compilerOptions?.outDir).toBe("dist\\")
  expect(tsConfig?.compilerOptions?.baseUrl).toBe(".")
})
