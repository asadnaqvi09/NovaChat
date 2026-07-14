import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { MessageSquare, CircleDot, Phone } from 'lucide-react-native';
import ChatsTabScreen from '../../screens/home/ChatsTabScreen';
import StatusTabScreen from '../../screens/home/StatusTabScreen';
import CallsTabScreen from '../../screens/home/CallsTabScreen';

const Tab = createBottomTabNavigator();

export default function HomeTabs() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: '#22C55E',
        tabBarInactiveTintColor: '#9CA3AF',
        tabBarIcon: ({ color, size }) => {
          if (route.name === 'Chats') return <MessageSquare color={color} size={size} />;
          if (route.name === 'Status') return <CircleDot color={color} size={size} />;
          return <Phone color={color} size={size} />;
        },
      })}
    >
      <Tab.Screen name="Chats" component={ChatsTabScreen} />
      <Tab.Screen name="Status" component={StatusTabScreen} />
      <Tab.Screen name="Calls" component={CallsTabScreen} />
    </Tab.Navigator>
  );
}
