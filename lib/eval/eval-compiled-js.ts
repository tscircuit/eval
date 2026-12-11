import { resolveFilePath } from "lib/runner/resolveFilePath"
import { resolveNodeModule } from "lib/utils/resolve-node-module"
import { hasPreSuppliedImport } from "./pre-supplied-imports"

const RUNTIME_IMPORT_URL_RE = /^(?:blob|data|https?):/i
const SUCRASE_DYNAMIC_IMPORT_RE =
  /Promise\.resolve\(\)\.then\(\(\) => (_interopRequireWildcard\d*)\(require\(/g

const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor as new (
  ...args: string[]
) => (...args: any[]) => Promise<any>

function prepareCompiledCode(compiledCode: string): string {
  return compiledCode.replace(
    SUCRASE_DYNAMIC_IMPORT_RE,
    "Promise.resolve().then(() => __tscircuit_dynamic_import_interop($1, __tscircuit_dynamic_import(",
  )
}

function createEvalRuntime(
  preSuppliedImports: Record<string, any>,
  cwd?: string,
) {
  const localRequire = (name: string) => {
    let resolvedFilePath = resolveFilePath(name, preSuppliedImports, cwd)

    if (!resolvedFilePath && !name.startsWith(".") && !name.startsWith("/")) {
      resolvedFilePath = resolveNodeModule(name, preSuppliedImports, cwd || "")
    }

    const hasResolvedFilePath =
      resolvedFilePath &&
      hasPreSuppliedImport(preSuppliedImports, resolvedFilePath)

    if (
      !hasPreSuppliedImport(preSuppliedImports, name) &&
      !hasResolvedFilePath
    ) {
      throw new Error(`Import "${name}" not found ${cwd ? `in "${cwd}"` : ""}`)
    }

    const mod = hasPreSuppliedImport(preSuppliedImports, name)
      ? preSuppliedImports[name]
      : preSuppliedImports[resolvedFilePath!]

    // If the module is a simple ES module with only default export (like static assets),
    // return the default value directly for CommonJS interop
    // e.g., require('./assets/file.glb') should return the URL string, not a module object
    if (mod.__esModule && mod.default !== undefined) {
      const modKeys = Object.keys(mod)
      const isSimpleDefaultExport =
        modKeys.length === 2 &&
        modKeys.includes("__esModule") &&
        modKeys.includes("default")

      if (isSimpleDefaultExport) {
        return mod.default
      }
    }

    // If the module has a default export that's a function, return a callable
    // proxy that allows both `mod()` and `mod.namedExport` patterns
    // This handles CommonJS interop where `var mm = require('pkg'); mm(val)` is used
    if (mod.default && typeof mod.default === "function") {
      // Create a function wrapper that calls the default export
      const callableWrapper = (...args: any[]) => {
        return mod.default(...args)
      }
      // Copy all properties from the module to the wrapper
      Object.assign(callableWrapper, mod)
      // Ensure __esModule is set
      ;(callableWrapper as any).__esModule = true
      return callableWrapper
    }

    return new Proxy(mod, {
      get(target, prop) {
        if (!(prop in target)) {
          if (prop === "default") {
            if (target.default !== undefined) {
              return target.default
            }

            if (target.__esModule) {
              return undefined
            }

            if (typeof target === "function" || typeof target === "object") {
              return target
            }

            return undefined
          }

          if (prop === "__esModule") {
            return true
          }

          if (prop === "then" || typeof prop === "symbol") {
            return undefined
          }

          if (prop === "__typeOnlyExports__") {
            return target.__typeOnlyExports__ || []
          }

          const typeExports: string[] = target.__typeOnlyExports__ || []
          const propName = String(prop)
          if (typeExports.includes(propName)) {
            throw new Error(
              `"${propName}" is a type exported by "${name}" and cannot be imported as a value.\nUse "export type { ${propName} }" instead of "export { ${propName} }"`,
            )
          }

          throw new Error(
            `"${propName}" is not exported by "${name}".\nIf "${propName}" is a type, use "export type { ${propName} }" instead of "export { ${propName} }"`,
          )
        }

        return target[prop as keyof typeof target]
      },
    })
  }

  const dynamicImport = (specifier: unknown) => {
    const resolvedSpecifier =
      typeof specifier === "string" ? specifier : String(specifier)

    if (
      !hasPreSuppliedImport(preSuppliedImports, resolvedSpecifier) &&
      RUNTIME_IMPORT_URL_RE.test(resolvedSpecifier)
    ) {
      return import(resolvedSpecifier)
    }

    return localRequire(resolvedSpecifier)
  }

  const dynamicImportInterop = (
    interop: (obj: any) => any,
    modOrPromise: any,
  ) => {
    if (
      modOrPromise != null &&
      (typeof modOrPromise === "object" ||
        typeof modOrPromise === "function") &&
      typeof modOrPromise.then === "function"
    ) {
      return modOrPromise
    }

    return interop(modOrPromise)
  }
  ;(globalThis as any).__tscircuit_require = localRequire

  return {
    localRequire,
    dynamicImport,
    dynamicImportInterop,
  }
}

function createEvalFunctionBody(preparedCode: string): string {
  return `
  var exports = {};
  var require = __tscircuit_require;
  var module = { exports };
  var circuit = __tscircuit_circuit;
  ${preparedCode};
  return module;`.trim()
}

export function evalCompiledJs(
  compiledCode: string,
  preSuppliedImports: Record<string, any>,
  cwd?: string,
) {
  const { localRequire, dynamicImport, dynamicImportInterop } =
    createEvalRuntime(preSuppliedImports, cwd)
  const preparedCode = prepareCompiledCode(compiledCode)
  const functionBody = createEvalFunctionBody(preparedCode)

  return Function(
    "__tscircuit_require",
    "__tscircuit_dynamic_import",
    "__tscircuit_dynamic_import_interop",
    "__tscircuit_circuit",
    functionBody,
  ).call(
    globalThis,
    localRequire,
    dynamicImport,
    dynamicImportInterop,
    (globalThis as any).__tscircuit_circuit,
  )
}

export async function evalCompiledJsAsync(
  compiledCode: string,
  preSuppliedImports: Record<string, any>,
  cwd?: string,
) {
  const { localRequire, dynamicImport, dynamicImportInterop } =
    createEvalRuntime(preSuppliedImports, cwd)
  const preparedCode = prepareCompiledCode(compiledCode)
  const functionBody = createEvalFunctionBody(preparedCode)
  const args = [
    localRequire,
    dynamicImport,
    dynamicImportInterop,
    (globalThis as any).__tscircuit_circuit,
  ]

  let syncFn: ((...fnArgs: any[]) => any) | null = null
  try {
    syncFn = Function(
      "__tscircuit_require",
      "__tscircuit_dynamic_import",
      "__tscircuit_dynamic_import_interop",
      "__tscircuit_circuit",
      functionBody,
    ) as (...fnArgs: any[]) => any
  } catch (error) {
    if (error instanceof SyntaxError && /\bawait\b/.test(preparedCode)) {
      const asyncFn = new AsyncFunction(
        "__tscircuit_require",
        "__tscircuit_dynamic_import",
        "__tscircuit_dynamic_import_interop",
        "__tscircuit_circuit",
        functionBody,
      )
      return await asyncFn.call(globalThis, ...args)
    }
    throw error
  }

  return syncFn.call(globalThis, ...args)
}
