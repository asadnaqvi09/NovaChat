import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import IncomingCallScreen from '../../screens/calls/IncomingCallScreen';
import OutgoingCallScreen from '../../screens/calls/OutgoingCallScreen';
import ActiveCallScreen from '../../screens/calls/ActiveCallScreen';
import GroupCallScreen from '../../screens/calls/GroupCallScreen';

const Stack = createNativeStackNavigator();

export default function CallStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="IncomingCall" component={IncomingCallScreen} />
      <Stack.Screen name="OutgoingCall" component={OutgoingCallScreen} />
      <Stack.Screen name="ActiveCall" component={ActiveCallScreen} />
      <Stack.Screen name="GroupCall" component={GroupCallScreen} />
    </Stack.Navigator>
  );
}
