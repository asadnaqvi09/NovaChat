import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { Phone, PhoneOff } from 'lucide-react-native';

export default function IncomingCallActions({ onAccept, onDecline }) {
  return (
    <View className="w-full flex-row items-center justify-evenly px-8 pb-12">
      <Pressable onPress={onDecline} className="items-center" accessibilityLabel="Decline call">
        <View className="h-16 w-16 items-center justify-center rounded-full bg-nova-red">
          <PhoneOff color="#FFFFFF" size={28} />
        </View>
        <Text className="mt-3 text-sm text-white/80">Decline</Text>
      </Pressable>
      <Pressable onPress={onAccept} className="items-center" accessibilityLabel="Accept call">
        <View className="h-16 w-16 items-center justify-center rounded-full bg-nova-green">
          <Phone color="#FFFFFF" size={28} />
        </View>
        <Text className="mt-3 text-sm text-white/80">Accept</Text>
      </Pressable>
    </View>
  );
}
