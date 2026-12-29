import { expect, test } from "bun:test"
import { execFileSync } from "node:child_process"
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { cju } from "@tscircuit/circuit-json-util"
import ts from "typescript"

const repoRoot = resolve(import.meta.dir, "../..")

test("build:runner emits dist/runner alongside dist/eval", () => {
  for (const relPath of [
    "dist/eval/index.js",
    "dist/eval/index.d.ts",
    "dist/runner/index.js",
    "dist/runner/index.d.ts",
  ]) {
    expect(existsSync(resolve(repoRoot, relPath))).toBe(true)
  }
})

test("@tscircuit/eval/runner resolves in Bun, Node ESM, and TypeScript", async () => {
  const runnerSpecifier: string = "@tscircuit/eval/runner"
  const evalSpecifier: string = "@tscircuit/eval/eval"
  const runnerMod: typeof import("../../lib/runner") = await import(
    runnerSpecifier
  )
  const evalMod: typeof import("../../lib/runner") = await import(evalSpecifier)

  expect(typeof runnerMod.CircuitRunner).toBe("function")
  expect(typeof runnerMod.runTscircuitCode).toBe("function")
  expect(typeof runnerMod.runTscircuitModule).toBe("function")
  expect(runnerMod.CircuitRunner).toBe(evalMod.CircuitRunner)

  const circuitJson = await runnerMod.runTscircuitCode(`
    export default () => (
      <board width="10mm" height="10mm" routingDisabled>
        <resistor name="R1" resistance="1k" />
      </board>
    )
  `)
  const resistor = cju(circuitJson)
    .source_component.list()
    .find((component) => component.name === "R1")
  expect(resistor).toBeDefined()
  expect(resistor?.ftype).toBe("simple_resistor")

  // Verify external consumer package resolution under Node.js ESM and TypeScript NodeNext
  const consumerDir = mkdtempSync(join(tmpdir(), "eval-runner-export-"))
  try {
    writeFileSync(
      join(consumerDir, "package.json"),
      JSON.stringify({ name: "consumer-repro", type: "module" }),
    )
    mkdirSync(join(consumerDir, "node_modules/@tscircuit"), { recursive: true })
    symlinkSync(repoRoot, join(consumerDir, "node_modules/@tscircuit/eval"))

    // Verify Node.js ESM exports resolution (using import.meta.resolve so Node 18+ works
    // even when transitive dependencies use Node 20+ import attributes)
    const resolvedByNode = execFileSync(
      "node",
      [
        "--input-type=module",
        "-e",
        'console.log(JSON.stringify({ runner: import.meta.resolve("@tscircuit/eval/runner"), eval: import.meta.resolve("@tscircuit/eval/eval") }))',
      ],
      { cwd: consumerDir, encoding: "utf8" },
    )
    const parsedNodePaths = JSON.parse(resolvedByNode.trim()) as {
      runner: string
      eval: string
    }
    expect(parsedNodePaths.runner.endsWith("/dist/runner/index.js")).toBe(true)
    expect(parsedNodePaths.eval.endsWith("/dist/eval/index.js")).toBe(true)

    // Verify full runtime import from an external consumer directory
    const runtimeStdout = execFileSync(
      process.execPath,
      [
        "-e",
        'const r = await import("@tscircuit/eval/runner"); const e = await import("@tscircuit/eval/eval"); console.log(JSON.stringify({ sameRunner: r.CircuitRunner === e.CircuitRunner, hasRunCode: typeof r.runTscircuitCode === "function" }))',
      ],
      { cwd: consumerDir, encoding: "utf8" },
    )
    expect(JSON.parse(runtimeStdout.trim())).toEqual({
      sameRunner: true,
      hasRunCode: true,
    })

    const entryFile = join(consumerDir, "index.ts")
    writeFileSync(
      entryFile,
      'import { CircuitRunner, runTscircuitCode } from "@tscircuit/eval/runner"\nexport const ok: [typeof CircuitRunner, typeof runTscircuitCode] = [CircuitRunner, runTscircuitCode]\n',
    )
    const program = ts.createProgram([entryFile], {
      module: ts.ModuleKind.NodeNext,
      moduleResolution: ts.ModuleResolutionKind.NodeNext,
      strict: true,
      skipLibCheck: true,
      noEmit: true,
    })
    const diagnostics = ts.getPreEmitDiagnostics(
      program,
      program.getSourceFile(entryFile),
    )
    expect(diagnostics).toHaveLength(0)
  } finally {
    rmSync(consumerDir, { recursive: true, force: true })
  }
}, 25_000)
