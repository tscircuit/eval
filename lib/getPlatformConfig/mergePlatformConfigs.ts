import type { PlatformConfig } from "@tscircuit/props"

const PLATFORM_CONFIG_MAP_KEYS = [
  "autorouterMap",
  "spiceEngineMap",
  "footprintLibraryMap",
  "footprintFileParserMap",
  "staticFileLoaderMap",
] as const

export const mergePlatformConfigs = (
  ...configs: Array<Partial<PlatformConfig> | null | undefined>
): PlatformConfig => {
  const merged: PlatformConfig = {}

  for (const config of configs) {
    if (!config) continue

    const mergedMaps: Partial<PlatformConfig> = {}
    for (const mapKey of PLATFORM_CONFIG_MAP_KEYS) {
      const previousMap = merged[mapKey]
      const incomingMap = config[mapKey]
      if (previousMap || incomingMap) {
        ;(mergedMaps as Record<string, any>)[mapKey] = {
          ...(previousMap ?? {}),
          ...(incomingMap ?? {}),
        }
      }
    }

    Object.assign(merged, config, mergedMaps)
  }

  return merged
}
