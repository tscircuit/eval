import { describe, expect, test } from "bun:test"
import { resolveEntrypointPath } from "lib/eval/resolveEntrypointPath"
import { normalizeFilePath } from "lib/runner/normalizeFsMap"
import { resolveRelativePath } from "lib/utils/resolveRelativePath"
import { stripJsonTrailingCommas } from "lib/utils/strip-json-trailing-commas"

describe("stripJsonTrailingCommas JSONC comment handling", () => {
  test("strips trailing commas before comments and ignores quotes inside comments", () => {
    const withCommentAfterComma = `{
  "a": 1, // trailing comment
}`
    const stripped1 = stripJsonTrailingCommas(withCommentAfterComma)
    expect(stripped1).not.toContain("1,")

    const withQuoteInComment = `{
  // don't break on unmatched " quote
  "a": 1,
}`
    const stripped2 = stripJsonTrailingCommas(withQuoteInComment)
    expect(stripped2).not.toContain("1,")

    const withBlockComment = `{
  "arr": [1, 2, /* end "quote" */ ],
}`
    const stripped3 = stripJsonTrailingCommas(withBlockComment)
    expect(stripped3).not.toContain("2,")
    expect(stripped3).not.toContain("],")
  })
})

describe("resolveRelativePath root and segment normalization", () => {
  test("avoids leading slashes from empty/root cwd and resolves internal dot segments", () => {
    expect(resolveRelativePath("./utils.ts", "")).toBe("utils.ts")
    expect(resolveRelativePath("./utils.ts", "/")).toBe("utils.ts")
    expect(resolveRelativePath("../utils.ts", "src")).toBe("utils.ts")
    expect(resolveRelativePath("a/./b/../c.ts", "src")).toBe("src/a/c.ts")
    expect(resolveRelativePath("./sub/file.ts", "src/")).toBe("src/sub/file.ts")
  })
})

describe("resolveEntrypointPath empty file and directory index support", () => {
  test("resolves empty entrypoint files and directory index entrypoints", () => {
    expect(
      resolveEntrypointPath("my-pkg", "./index.js", {
        "node_modules/my-pkg/index.js": "",
      }),
    ).toBe("node_modules/my-pkg/index.js")

    expect(
      resolveEntrypointPath("my-pkg", "./dist", {
        "node_modules/my-pkg/dist/index.js": "export const x = 1",
      }),
    ).toBe("node_modules/my-pkg/dist/index.js")
  })
})

describe("normalizeFilePath repeated prefix and slash normalization", () => {
  test("strips repeated leading ./ or / prefixes and collapses duplicate slashes", () => {
    expect(normalizeFilePath("././index.tsx")).toBe("index.tsx")
    expect(normalizeFilePath("///index.tsx")).toBe("index.tsx")
    expect(normalizeFilePath("src//components\\board.tsx")).toBe(
      "src/components/board.tsx",
    )
  })
})
