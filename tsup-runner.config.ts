import { mkdir, writeFile } from "node:fs/promises"
import { defineConfig } from "tsup"

export default defineConfig({
  entry: ["./lib/runner/index.ts"], // Assuming index.ts is the entrypoint within the runner directory
  format: ["esm"],
  platform: "browser",
  sourcemap: "inline", // Added for consistency
  outDir: "dist/eval",
  noExternal: ["@tscircuit/parts-engine", "@tscircuit/fabricator-drc"],
  clean: true, // Added for consistency
  dts: true,
  async onSuccess() {
    await mkdir("dist/runner", { recursive: true })
    const reexport = 'export * from "../eval/index.js"\n'
    await Promise.all([
      writeFile("dist/runner/index.js", reexport, "utf8"),
      writeFile("dist/runner/index.d.ts", reexport, "utf8"),
    ])
  },
})
