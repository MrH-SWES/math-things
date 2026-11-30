export type TierName = 'low' | 'medium' | 'high';
export interface RenderTier { name: TierName; dpr: number; shadow: number; reflection: number; reflectionInterval: number; }
export function deviceTier(): RenderTier {
  const forced = new URLSearchParams(location.search).get('tier');
  const memory = (navigator as Navigator & {deviceMemory?: number}).deviceMemory ?? 4;
  const name: TierName = forced === 'low' || forced === 'medium' || forced === 'high' ? forced : memory <= 4 || navigator.hardwareConcurrency <= 4 ? 'low' : matchMedia('(pointer: coarse)').matches ? 'medium' : 'high';
  return name === 'low' ? { name, dpr: 1.25, shadow: 1024, reflection: 384, reflectionInterval: 2 } : name === 'medium' ? { name, dpr: 1.5, shadow: 1024, reflection: 512, reflectionInterval: 1 } : { name, dpr: 1.75, shadow: 2048, reflection: 768, reflectionInterval: 1 };
}
