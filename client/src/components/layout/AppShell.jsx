import React from 'react';
import { View, Platform, StyleSheet } from 'react-native';
import { useTheme } from '../../app/providers/ThemeProvider';
import { APP_MAX_WIDTH, useResponsiveLayout } from '../../utils/responsive';

/**
 * Centers a phone-width column on tablet / wide web so layouts don't stretch.
 * On real phones (and DevTools device mode ≤440) it is full-bleed.
 */
export default function AppShell({ children }) {
  const { colors, isDark } = useTheme();
  const { shouldConstrain } = useResponsiveLayout();

  return (
    <View
      style={[
        styles.outer,
        {
          backgroundColor: shouldConstrain
            ? isDark
              ? '#050607'
              : '#D1D5DB'
            : colors.bg,
          ...(Platform.OS === 'web' ? { height: '100%', minHeight: '100%' } : null),
        },
      ]}
    >
      <View
        style={[
          styles.inner,
          {
            backgroundColor: colors.bg,
            maxWidth: APP_MAX_WIDTH,
            ...(Platform.OS === 'web' && shouldConstrain
              ? {
                  borderLeftWidth: StyleSheet.hairlineWidth,
                  borderRightWidth: StyleSheet.hairlineWidth,
                  borderColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)',
                }
              : null),
          },
        ]}
      >
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
  },
  inner: {
    flex: 1,
    width: '100%',
    alignSelf: 'center',
  },
});
