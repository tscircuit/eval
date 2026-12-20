export const enhanceRootCircuitHasNoChildrenError = (
  error: unknown,
  entrypoint?: string,
) => {
  const entrypointMessage = entrypoint
    ?.trim()
    .replaceAll("\\", "/")
    .replace(/^(?:\.\/|\/)+/, "")

  if (
    error instanceof Error &&
    entrypointMessage &&
    (error.message.includes("RootCircuit has no children") ||
      error.message.includes("IsolatedCircuit has no children")) &&
    !error.message.includes('"entrypoint":')
  ) {
    error.message = `${error.message}. "entrypoint": "${entrypointMessage}" is set in the runner configuration, entrypoints must contain "circuit.add(...)", you might be looking to use mainComponentPath instead if your file exports a component.`
  }

  return error
}
