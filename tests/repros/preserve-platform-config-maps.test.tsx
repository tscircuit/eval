import { expect, test } from "bun:test"
import { getPlatformConfigForTscircuitConfig } from "lib/getPlatformConfig/getPlatformConfigForTscircuitConfig"
import { CircuitRunner } from "lib/runner/CircuitRunner"

test("projectConfig custom map entries preserve built-in default platform maps", async () => {
  const customFootprintLoader = async () => ({ footprintCircuitJson: [] })
  const customSpiceEngine = {
    simulate: async () => ({ simulationResultCircuitJson: [] }),
  }
  const customStaticLoader = async () => ({
    __esModule: true as const,
    default: "custom",
  })
  const customAutorouter = {
    createAutorouter: () => ({}) as any,
  }
  const customParser = {
    loadFromUrl: async () => ({ footprintCircuitJson: [] }),
  }

  const runner = new CircuitRunner({
    projectConfig: {
      footprintLibraryMap: { customLib: customFootprintLoader },
      spiceEngineMap: { customSpice: customSpiceEngine },
      staticFileLoaderMap: { customExt: customStaticLoader },
      autorouterMap: { customRouter: customAutorouter },
      footprintFileParserMap: { customMod: customParser },
    },
  })

  try {
    await runner.execute(`circuit.add(<board width="10mm" height="10mm" />)`)
    await runner.renderUntilSettled()

    const platform = (globalThis as any).__tscircuit_circuit.platform
    expect(platform.footprintLibraryMap?.customLib).toBe(customFootprintLoader)
    expect(typeof platform.footprintLibraryMap?.kicad).toBe("function")
    expect(typeof platform.footprintLibraryMap?.jlcpcb).toBe("function")

    expect(platform.spiceEngineMap?.customSpice).toBe(customSpiceEngine)
    expect(typeof platform.spiceEngineMap?.ngspice?.simulate).toBe("function")

    expect(platform.staticFileLoaderMap?.customExt).toBe(customStaticLoader)
    expect(typeof platform.staticFileLoaderMap?.kicad_pcb).toBe("function")
    expect(typeof platform.staticFileLoaderMap?.kicad_sym).toBe("function")

    expect(platform.autorouterMap?.customRouter).toBe(customAutorouter)
    expect(typeof platform.autorouterMap?.krt?.createAutorouter).toBe(
      "function",
    )

    expect(platform.footprintFileParserMap?.customMod).toBe(customParser)
    expect(typeof platform.footprintFileParserMap?.kicad_mod?.loadFromUrl).toBe(
      "function",
    )
  } finally {
    await runner.kill()
  }
})

test("tscircuit.config.ts merges platform maps with host platform and projectConfig without dropping entries", async () => {
  const hostFootprintLoader = async () => ({ footprintCircuitJson: [] })
  const projectFootprintLoader = async () => ({ footprintCircuitJson: [] })
  const hostSpiceEngine = {
    simulate: async () => ({ simulationResultCircuitJson: [] }),
  }
  const overriddenHostLoader = async () => ({ footprintCircuitJson: [] })

  const runner = new CircuitRunner({
    platform: {
      footprintLibraryMap: {
        hostLib: hostFootprintLoader,
        sharedLib: overriddenHostLoader,
      },
      spiceEngineMap: {
        hostSpice: hostSpiceEngine,
      },
    },
    projectConfig: {
      footprintLibraryMap: {
        projectLib: projectFootprintLoader,
      },
    },
  })

  try {
    await runner.executeWithFsMap({
      mainComponentPath: "index.tsx",
      fsMap: {
        "tscircuit.config.ts": `
          export default {
            platformConfig: {
              footprintLibraryMap: {
                configLib: async () => ({ footprintCircuitJson: [] }),
                sharedLib: async () => ({ footprintCircuitJson: [{ type: "pcb_smtpad" }] }),
              },
              spiceEngineMap: {
                configSpice: {
                  simulate: async () => ({ simulationResultCircuitJson: [] }),
                },
              },
            },
          }
        `,
        "index.tsx": `
          export default () => (
            <board width="10mm" height="10mm" routingDisabled>
              <resistor name="R1" resistance="1k" footprint="0402" />
            </board>
          )
        `,
      },
    })

    await runner.renderUntilSettled()
    const platform = (globalThis as any).__tscircuit_circuit.platform

    expect(platform.footprintLibraryMap?.hostLib).toBe(hostFootprintLoader)
    expect(platform.footprintLibraryMap?.projectLib).toBe(
      projectFootprintLoader,
    )
    expect(typeof platform.footprintLibraryMap?.configLib).toBe("function")
    expect(typeof platform.footprintLibraryMap?.kicad).toBe("function")
    expect(typeof platform.footprintLibraryMap?.jlcpcb).toBe("function")
    // tscircuit.config.ts overrides conflicting keys from host platform
    expect(platform.footprintLibraryMap?.sharedLib).not.toBe(
      overriddenHostLoader,
    )

    expect(platform.spiceEngineMap?.hostSpice).toBe(hostSpiceEngine)
    expect(typeof platform.spiceEngineMap?.configSpice?.simulate).toBe(
      "function",
    )
    expect(typeof platform.spiceEngineMap?.ngspice?.simulate).toBe("function")
  } finally {
    await runner.kill()
  }
})

test("getPlatformConfigForTscircuitConfig preserves default maps directly", () => {
  const customLoader = async () => ({ footprintCircuitJson: [] })
  const resolved = getPlatformConfigForTscircuitConfig(
    {
      snippetsApiBaseUrl: "https://registry-api.tscircuit.com",
      cjsRegistryUrl: "https://cjs.tscircuit.com",
    },
    {
      platformConfig: {
        footprintLibraryMap: {
          customLib: customLoader,
        },
        spiceEngineMap: {
          customSpice: {
            simulate: async () => ({ simulationResultCircuitJson: [] }),
          },
        },
      },
    },
  )

  expect(resolved?.footprintLibraryMap?.customLib).toBe(customLoader)
  expect(typeof resolved?.footprintLibraryMap?.kicad).toBe("function")
  expect(typeof resolved?.footprintLibraryMap?.jlcpcb).toBe("function")
  expect(typeof resolved?.spiceEngineMap?.customSpice?.simulate).toBe(
    "function",
  )
  expect(typeof resolved?.spiceEngineMap?.ngspice?.simulate).toBe("function")
})
