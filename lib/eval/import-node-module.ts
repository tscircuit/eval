import { resolveNodeModule } from "lib/utils/resolve-node-module"
import type { ExecutionContext } from "./execution-context"
import { importLocalFile } from "./import-local-file"
import Debug from "debug"
import { isPackageDeclaredInPackageJson } from "./isPackageDeclaredInPackageJson"
import { getNodeModuleDirectory } from "./getNodeModuleDirectory"
import { getPackageJsonEntrypoint } from "./getPackageJsonEntrypoint"
import { isDistDirEmpty } from "./isDistDirEmpty"
import { resolveEntrypointPath } from "./resolveEntrypointPath"
import { hasPreSuppliedImport } from "./pre-supplied-imports"
import {
  createUnavailableNodeBuiltinError,
  isExplicitNodeProtocolSpecifier,
  isNodeBuiltinModule,
  stripNodeProtocolPrefix,
} from "./node-builtin-modules"

const debug = Debug("tsci:eval:import-node-module")

export const importNodeModule = async (
  importName: string,
  ctx: ExecutionContext,
  depth = 0,
  opts: {
    cwd?: string
  } = {},
) => {
  const { preSuppliedImports, fsMap } = ctx

  if (hasPreSuppliedImport(preSuppliedImports, importName)) {
    return
  }

  // Only run validation if package.json exists (can't validate without it)
  const hasPackageJson = !!fsMap["package.json"]
  const isExplicitBuiltin = isExplicitNodeProtocolSpecifier(importName)
  const isBuiltin = isNodeBuiltinModule(importName)
  const resolvedNodeModulePath = isExplicitBuiltin
    ? null
    : resolveNodeModule(importName, ctx.fsMap, opts.cwd || "")
  const platform = ctx.circuit?.platform

  if (hasPackageJson && !isExplicitBuiltin) {
    // Step 1: Check if the package is declared in package.json
    if (!isPackageDeclaredInPackageJson(importName, fsMap, opts)) {
      if (isBuiltin && !resolvedNodeModulePath) {
        if (!platform?.nodeModulesResolver) {
          throw createUnavailableNodeBuiltinError(importName, ctx, opts)
        }
      } else {
        throw new Error(
          `Node module imported but not in package.json "${importName}"\n\n${ctx.logger.stringifyLogs()}`,
        )
      }
    }
  }

  const nodeModuleDir =
    hasPackageJson && !isExplicitBuiltin
      ? getNodeModuleDirectory(importName, fsMap)
      : null

  // Only run Steps 2-4 if package exists in node_modules (after resolver attempts)
  if (hasPackageJson && resolvedNodeModulePath) {
    // Step 2: Check if node_modules directory exists for the package
    if (!nodeModuleDir) {
      throw new Error(
        `Node module "${importName}" has no files in the node_modules directory\n\n${ctx.logger.stringifyLogs()}`,
      )
    }

    const entrypoint = getPackageJsonEntrypoint(importName, fsMap)

    if (entrypoint?.startsWith("dist/")) {
      if (isDistDirEmpty(importName, fsMap)) {
        throw new Error(
          `"${importName}" has no files in dist, it may not be built\n\n${ctx.logger.stringifyLogs()}`,
        )
      }
    }
  }

  if (!resolvedNodeModulePath) {
    if (hasPackageJson && nodeModuleDir) {
      const entrypoint = getPackageJsonEntrypoint(importName, fsMap)
      if (entrypoint?.startsWith("dist/")) {
        if (isDistDirEmpty(importName, fsMap)) {
          throw new Error(
            `"${importName}" has no files in dist, it may not be built\n\n${ctx.logger.stringifyLogs()}`,
          )
        }
      }
      if (entrypoint && !resolveEntrypointPath(importName, entrypoint, fsMap)) {
        throw new Error(
          `${importName}'s main path (${entrypoint}) was not found, it may not be built\n\n${ctx.logger.stringifyLogs()}`,
        )
      }
    }

    if (platform?.nodeModulesResolver) {
      debug(`Attempting to resolve "${importName}" using nodeModulesResolver`)

      try {
        let fileContent = await platform.nodeModulesResolver(importName)
        if (!fileContent && isExplicitBuiltin) {
          fileContent = await platform.nodeModulesResolver(
            stripNodeProtocolPrefix(importName),
          )
        }

        if (fileContent) {
          debug(`Successfully resolved "${importName}" via nodeModulesResolver`)

          // Add the resolved content to fsMap with a synthetic path
          // Add .ts extension to ensure it's treated as a module file
          const normalizedSpecifier = isExplicitBuiltin
            ? `__node_builtin__/${stripNodeProtocolPrefix(importName)}`
            : importName
          const syntheticPath = `node_modules/${normalizedSpecifier}.ts`
          ctx.fsMap[syntheticPath] = fileContent

          // Import the file using the normal flow
          await importLocalFile(syntheticPath, ctx, depth)

          // Map the import name to the resolved module
          preSuppliedImports[importName] = preSuppliedImports[syntheticPath]

          // Also map without node_modules prefix
          const unprefixedPath = syntheticPath.replace(/^node_modules\//, "")
          preSuppliedImports[unprefixedPath] = preSuppliedImports[syntheticPath]
          if (isBuiltin) {
            const bare = stripNodeProtocolPrefix(importName)
            preSuppliedImports[bare] = preSuppliedImports[syntheticPath]
            preSuppliedImports[`node:${bare}`] =
              preSuppliedImports[syntheticPath]
          }

          return
        }

        debug(`nodeModulesResolver returned null for "${importName}"`)
      } catch (error) {
        debug(`nodeModulesResolver failed for "${importName}":`, error)
      }
    }

    if (isBuiltin) {
      throw createUnavailableNodeBuiltinError(importName, ctx, opts)
    }

    throw new Error(`Node module "${importName}" not found`)
  }

  // Use importLocalFile to handle the node module
  await importLocalFile(resolvedNodeModulePath, ctx, depth)

  // Map the original import name to the resolved module's exports
  preSuppliedImports[importName] = preSuppliedImports[resolvedNodeModulePath]

  // Map without node_modules prefix for direct imports
  const unprefixedPath = resolvedNodeModulePath.replace(/^node_modules\//, "")
  preSuppliedImports[unprefixedPath] =
    preSuppliedImports[resolvedNodeModulePath]

  // Handle index files specially
  if (
    resolvedNodeModulePath.endsWith("/index.tsx") ||
    resolvedNodeModulePath.endsWith("/index.ts") ||
    resolvedNodeModulePath.endsWith("/index.js")
  ) {
    const dirPath = resolvedNodeModulePath.replace(/\/index\.(tsx?|js)$/, "")
    const unprefixedDirPath = dirPath.replace(/^node_modules\//, "")
    preSuppliedImports[unprefixedDirPath] =
      preSuppliedImports[resolvedNodeModulePath]

    // Handle scoped packages
    if (unprefixedDirPath.startsWith("@")) {
      const scopeParts = unprefixedDirPath.split("/")
      if (scopeParts.length >= 2) {
        const scopedName = `${scopeParts[0]}/${scopeParts[1]}`
        preSuppliedImports[scopedName] =
          preSuppliedImports[resolvedNodeModulePath]
      }
    }
  }
}
