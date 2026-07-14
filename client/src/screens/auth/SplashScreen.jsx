import React, { useEffect, useRef } from 'react';
import { View, Text, Animated, Easing } from 'react-native';
import { MessageSquare } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../app/providers/ThemeProvider';

export default function SplashScreen({ navigation }) {
  const { colors: theme } = useTheme();
  const insets = useSafeAreaInsets();
  const pulse = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.spring(pop, {
      toValue: 1,
      friction: 5,
      tension: 80,
      useNativeDriver: true,
    }).start();

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 700,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 700,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();

    const timer = setTimeout(() => {
      navigation.replace('PhoneEntry');
    }, 1400);

    return () => {
      loop.stop();
      clearTimeout(timer);
    };
  }, [navigation, pop, pulse]);

  const ringOpacity = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.08, 0.28],
  });

  return (
    <View
      className="flex-1 items-center justify-center bg-[#F0FDF4] dark:bg-dark-bg"
      style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}
    >
      {[80, 120, 160].map((size) => (
        <Animated.View
          key={size}
          className="absolute border-[1.5px] border-nova-green"
          style={{
            width: size,
            height: size,
            borderRadius: size / 2,
            opacity: ringOpacity,
          }}
        />
      ))}

      <Animated.View
        className="mb-7 h-22 w-22 items-center justify-center rounded-[28px] bg-nova-green-dark shadow-lg shadow-nova-green/40"
        style={{ width: 88, height: 88, transform: [{ scale: pop }] }}
      >
        <MessageSquare color="#fff" size={42} strokeWidth={2} />
      </Animated.View>

      <Text
        className="mb-2 text-[32px] font-extrabold tracking-tighter"
        style={{ color: theme.text }}
      >
        Nova<Text className="text-nova-green">Chat</Text>
      </Text>
      <Text className="text-sm tracking-wide text-light-text-2 dark:text-dark-text-2">
        Stay connected, beautifully.
      </Text>
    </View>
  );
}
