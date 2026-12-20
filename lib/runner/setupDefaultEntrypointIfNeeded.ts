import Debug from "debug"
import { resolveFilePathOrThrow } from "./resolveFilePath"

const debug = Debug("tsci:eval:setupDefaultEntrypointIfNeeded")

export const setupDefaultEntrypointIfNeeded = (opts: {
  entrypoint?: string
  fsMap: Record<string, string>
  mainComponentPath?: string
  mainComponentName?: string
  name?: string
  mainComponentProps?: Record<string, any>
}) => {
  if (!opts.entrypoint && !opts.mainComponentPath) {
    if ("index.tsx" in opts.fsMap) {
      opts.mainComponentPath = "index.tsx"
    } else if ("index.ts" in opts.fsMap) {
      opts.mainComponentPath = "index.ts"
    } else {
      if ("tscircuit.config.json" in opts.fsMap) {
        const configContent = opts.fsMap["tscircuit.config.json"]
        try {
          const config = JSON.parse(configContent)
          if (
            typeof config.mainEntrypoint === "string" &&
            config.mainEntrypoint.trim().length > 0
          ) {
            opts.entrypoint = config.mainEntrypoint.trim()
          }
        } catch (e) {
          console.warn("Failed to parse tscircuit.config.json:", e)
        }
      }

      if (!opts.entrypoint) {
        const tsxFiles = Object.keys(opts.fsMap).filter((k) =>
          k.endsWith(".tsx"),
        )
        if (tsxFiles.length === 1) {
          opts.mainComponentPath = tsxFiles[0]
        } else {
          throw new Error(
            "Either entrypoint or mainComponentPath must be provided (no index file, could not infer entrypoint)",
          )
        }
      }
    }
  }

  if (!opts.entrypoint && opts.mainComponentPath) {
    opts.entrypoint = "entrypoint.tsx"
    const mainComponentCode =
      opts.fsMap[resolveFilePathOrThrow(opts.mainComponentPath, opts.fsMap)]
    if (!mainComponentCode) {
      throw new Error(
        `Main component path "${opts.mainComponentPath}" not found in fsMap. Available paths: ${Object.keys(opts.fsMap).join(", ")}`,
      )
    }
    const normalizedMainComponentImportPath = opts.mainComponentPath
      .replaceAll("\\", "/")
      .replace(/^(?:\.\/|\/)+/, "")
    opts.fsMap[opts.entrypoint] = `
     import * as UserComponents from "./${normalizedMainComponentImportPath}";
          
      ${
        opts.mainComponentName
          ? `
        const ComponentToRender = UserComponents["${opts.mainComponentName}"]
        `
          : `const ComponentToRender = UserComponents.default || 
          Object.entries(UserComponents)
          .filter(([name]) => !name.startsWith("use"))
          .map(([_, component]) => component)[0] || (() => null);`
      }

           ${
             debug.enabled
               ? `
     console.log({ UserComponents })
     console.log("ComponentToRender " + ComponentToRender.toString(),  { ComponentToRender })
     `
               : ""
           }

      circuit.add(       
          <ComponentToRender ${opts.mainComponentProps ? `{...${JSON.stringify(opts.mainComponentProps, null, 2)}}` : ""} /> 
      );
`
  }

  if (!opts.name && opts.mainComponentName) {
    opts.name = opts.mainComponentName
  }
}
