import colors from '@/constants/colors';

/** Light mode only by product decision; the device appearance is intentionally ignored. */
export function useColors() {
  return { ...colors.light, radius: colors.radius };
}

export type Palette = ReturnType<typeof useColors>;
