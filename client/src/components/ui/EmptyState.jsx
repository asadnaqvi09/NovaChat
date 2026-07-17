import React from 'react';
import { View, Text } from 'react-native';
import { useResponsiveLayout } from '../../utils/responsive';

export default function EmptyState({ title, subtitle, icon }) {
  const { pagePadding, isNarrow } = useResponsiveLayout();

  return (
    <View
      className="flex-1 items-center justify-center"
      style={{ paddingHorizontal: Math.max(pagePadding, 24) }}
    >
      {icon ? (
        <View
          className="mb-4 items-center justify-center rounded-[32px] bg-light-surface dark:bg-dark-surface"
          style={{
            width: isNarrow ? 80 : 96,
            height: isNarrow ? 80 : 96,
          }}
        >
          {icon}
        </View>
      ) : null}
      <Text
        className="mb-2 text-center font-bold tracking-tight text-light-text dark:text-dark-text"
        style={{ fontSize: isNarrow ? 18 : 20 }}
      >
        {title}
      </Text>
      {subtitle ? (
        <Text
          className="text-center text-sm leading-5 text-light-text-2 dark:text-dark-text-2"
          style={{ maxWidth: isNarrow ? 240 : 280 }}
        >
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}
