import React, { useEffect, useRef, useState } from 'react';
import { View, Animated, AccessibilityInfo } from 'react-native';

function Dot({ delay, color, reduceMotion }) {
  const opacity = useRef(new Animated.Value(reduceMotion ? 0.7 : 0.3)).current;

  useEffect(() => {
    if (reduceMotion) {
      opacity.setValue(0.7);
      return undefined;
    }

    const animation = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 280,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.3,
          duration: 280,
          useNativeDriver: true,
        }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [delay, opacity, reduceMotion]);

  return (
    <Animated.View
      style={{
        width: 6,
        height: 6,
        borderRadius: 3,
        marginHorizontal: 2,
        backgroundColor: color,
        opacity,
      }}
    />
  );
}

export default function TypingDots({ color = '#6B7280', className = '' }) {
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((enabled) => {
        if (mounted) setReduceMotion(Boolean(enabled));
      })
      .catch(() => {});

    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (enabled) => {
      setReduceMotion(Boolean(enabled));
    });

    return () => {
      mounted = false;
      sub?.remove?.();
    };
  }, []);

  return (
    <View
      accessibilityLabel="Typing"
      className={`h-5 flex-row items-center ${className}`}
    >
      <Dot delay={0} color={color} reduceMotion={reduceMotion} />
      <Dot delay={160} color={color} reduceMotion={reduceMotion} />
      <Dot delay={320} color={color} reduceMotion={reduceMotion} />
    </View>
  );
}
