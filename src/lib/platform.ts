export type PlatformSource = { platform?: string; userAgentData?: { platform?: string } }

/**
 * Whether the browser runs on a Mac, so that mod means the Command key.
 * DESIGN 7.3, the Mac row: userAgentData.platform first, else navigator.platform; Safari and Firefox report MacIntel.
 */
export function isMac(source: PlatformSource | undefined = globalThis.navigator as PlatformSource | undefined): boolean {
  const platform = source?.userAgentData?.platform || source?.platform || ''
  return /^mac/i.test(platform)
}
