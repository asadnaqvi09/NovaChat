import React from 'react';
import { View } from 'react-native';
import { Check, CheckCheck, Clock } from 'lucide-react-native';

export default function DeliveryTicks({ status = 'sent', mine = false }) {
  if (!mine) return null;

  if (status === 'sending' || status === 'pending') {
    return (
      <View className="ml-1">
        <Clock size={14} color="rgba(255,255,255,0.75)" strokeWidth={2.2} />
      </View>
    );
  }

  if (status === 'failed') {
    return (
      <View className="ml-1">
        <Clock size={14} color="#FECACA" strokeWidth={2.2} />
      </View>
    );
  }

  const seen = status === 'seen';
  const color = seen ? '#93C5FD' : 'rgba(255,255,255,0.85)';

  if (status === 'delivered' || seen) {
    return (
      <View className="ml-1">
        <CheckCheck size={15} color={color} strokeWidth={2.3} />
      </View>
    );
  }

  return (
    <View className="ml-1">
      <Check size={14} color={color} strokeWidth={2.3} />
    </View>
  );
}
