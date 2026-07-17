import { useMemo } from 'react';
import { Platform, useWindowDimensions } from 'react-native';

/** Phone column width on tablet / wide web */
export const APP_MAX_WIDTH = 440;

/** Match common handset breakpoints used in Chrome device toolbar */
export const BREAKPOINTS = {
  xs: 360,
  sm: 390,
  md: 430,
  lg: 500,
};

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/**
 * Shared layout metrics for fluid UI across 320–440 phone CSS px and tablets.
 */
export function useResponsiveLayout() {
  const { width, height } = useWindowDimensions();

  return useMemo(() => {
    const isNarrow = width < BREAKPOINTS.xs;
    const isCompact = width < BREAKPOINTS.sm;
    const isTabletOrWide = width >= BREAKPOINTS.lg;
    const shouldConstrain = isTabletOrWide || (Platform.OS === 'web' && width > APP_MAX_WIDTH);

    const contentWidth = shouldConstrain ? Math.min(width, APP_MAX_WIDTH) : width;
    const pagePadding = contentWidth < BREAKPOINTS.xs ? 16 : contentWidth < BREAKPOINTS.md ? 20 : 24;
    const titleSize = contentWidth < BREAKPOINTS.xs ? 24 : 28;
    const iconBtn = contentWidth < BREAKPOINTS.xs ? 40 : 44;

    /** Six OTP boxes: fill available row without overflowing */
    const otpGap = contentWidth < BREAKPOINTS.xs ? 6 : 10;
    const otpAvailable = contentWidth - pagePadding * 2 - otpGap * 5;
    const otpBox = clamp(Math.floor(otpAvailable / 6), 36, 52);

    const mediaBubble = clamp(Math.floor(contentWidth * 0.62), 160, 220);

    return {
      width,
      height,
      contentWidth,
      pagePadding,
      titleSize,
      iconBtn,
      otpGap,
      otpBox,
      mediaBubble,
      isNarrow,
      isCompact,
      isTabletOrWide,
      shouldConstrain,
      isWeb: Platform.OS === 'web',
    };
  }, [width, height]);
}
