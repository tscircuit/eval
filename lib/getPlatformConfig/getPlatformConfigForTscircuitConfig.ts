import type { PlatformConfig } from "@tscircuit/props"
import type { WebWorkerConfiguration } from "lib/shared/types"
import { getPlatformConfig } from "./getPlatformConfig"
import { mergePlatformConfigs } from "./mergePlatformConfigs"

interface TscircuitConfigWithPlatformConfig {
  platformConfig?: Partial<PlatformConfig>
  partsEngine?: PlatformConfig["partsEngine"]
}

export const getPlatformConfigForTscircuitConfig = (
  webWorkerConfiguration: WebWorkerConfiguration,
  config: TscircuitConfigWithPlatformConfig | null,
): PlatformConfig | undefined => {
  const configPlatform = config?.platformConfig
    ? config.platformConfig
    : config?.partsEngine
      ? { partsEngine: config.partsEngine }
      : undefined

  if (!configPlatform) return undefined

  const mergedConfigPlatform = mergePlatformConfigs(
    webWorkerConfiguration.projectConfig,
    configPlatform,
  )

  if (webWorkerConfiguration.platform) {
    const mergedPlatform = mergePlatformConfigs(
      webWorkerConfiguration.platform,
      mergedConfigPlatform,
    )

    if (mergedPlatform.partsEngineDisabled) {
      mergedPlatform.partsEngine = undefined
    }

    return mergedPlatform
  }

  const platform = mergePlatformConfigs(
    getPlatformConfig(mergedConfigPlatform, {
      easyEdaProxyConfig: webWorkerConfiguration.easyEdaProxyConfig,
      partsEngineOptions: webWorkerConfiguration.partsEngineOptions,
    }),
    mergedConfigPlatform,
  )

  if (platform.partsEngineDisabled) {
    platform.partsEngine = undefined
  }

  return platform
}
