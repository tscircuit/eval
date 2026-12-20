import { describe, expect, test } from "bun:test"
import { extractBasePackageName } from "lib/eval/extractBasePackageName"
import { setupDefaultEntrypointIfNeeded } from "lib/runner/setupDefaultEntrypointIfNeeded"
import { isStaticAssetPath } from "lib/shared/static-asset-extensions"
import { enhanceRootCircuitHasNoChildrenError } from "lib/utils/enhance-root-circuit-error"

describe("setupDefaultEntrypointIfNeeded", () => {
  test("selects the single .tsx file rather than the first arbitrary fsMap key, and falls back when tscircuit.config.json omits mainEntrypoint", () => {
    const opts1: {
      entrypoint?: string
      mainComponentPath?: string
      fsMap: Record<string, string>
    } = {
      fsMap: {
        "package.json": '{"name":"demo"}',
        "my-board.tsx": "export default () => <board />",
      },
    }
    setupDefaultEntrypointIfNeeded(opts1)
    expect(opts1.mainComponentPath).toBe("my-board.tsx")
    expect(opts1.fsMap["entrypoint.tsx"]).toContain('from "./my-board.tsx"')

    const opts2: {
      entrypoint?: string
      mainComponentPath?: string
      fsMap: Record<string, string>
    } = {
      fsMap: {
        "tscircuit.config.json": '{"snapshotsDir":"snaps"}',
        "board.tsx": "export default () => <board />",
      },
    }
    setupDefaultEntrypointIfNeeded(opts2)
    expect(opts2.mainComponentPath).toBe("board.tsx")
    expect(opts2.entrypoint).toBe("entrypoint.tsx")
  })
})

describe("isStaticAssetPath", () => {
  test("matches uppercase extensions and query/hash suffixes while rejecting bare extension dotfiles", () => {
    expect(isStaticAssetPath("models/chip.STEP")).toBe(true)
    expect(isStaticAssetPath("https://cdn.example/part.glb?v=2#mesh")).toBe(
      true,
    )
    expect(isStaticAssetPath(".glb")).toBe(false)
    expect(isStaticAssetPath("assets/.step")).toBe(false)
  })
})

describe("extractBasePackageName", () => {
  test("trims surrounding whitespace before parsing scoped and unscoped package names", () => {
    expect(extractBasePackageName("  @scope/pkg/subpath  ")).toBe("@scope/pkg")
    expect(extractBasePackageName("  lodash/get  ")).toBe("lodash")
  })
})

describe("enhanceRootCircuitHasNoChildrenError", () => {
  test("ignores blank entrypoints and strips repeated leading path prefixes", () => {
    const blankErr = new Error("RootCircuit has no children")
    enhanceRootCircuitHasNoChildrenError(blankErr, "   ")
    expect(blankErr.message).toBe("RootCircuit has no children")

    const nestedErr = new Error("RootCircuit has no children")
    enhanceRootCircuitHasNoChildrenError(nestedErr, "././src\\index.tsx")
    expect(nestedErr.message).toContain('"entrypoint": "src/index.tsx"')
  })
})
