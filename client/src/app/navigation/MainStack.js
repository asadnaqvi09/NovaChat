import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import HomeTabs from './HomeTabs';
import ChatScreen from '../../screens/chat/ChatScreen';
import MediaViewerScreen from '../../screens/chat/MediaViewerScreen';
import ContactPickerScreen from '../../screens/chat/ContactPickerScreen';
import ArchivedChatsScreen from '../../screens/chat/ArchivedChatsScreen';
import StarredMessagesScreen from '../../screens/chat/StarredMessagesScreen';
import GroupCreateScreen from '../../screens/group/GroupCreateScreen';
import GroupInfoScreen from '../../screens/group/GroupInfoScreen';
import StatusViewerScreen from '../../screens/status/StatusViewerScreen';
import StatusCreateScreen from '../../screens/status/StatusCreateScreen';
import SearchScreen from '../../screens/search/SearchScreen';
import SettingsScreen from '../../screens/settings/SettingsScreen';
import EditProfileScreen from '../../screens/settings/EditProfileScreen';
import PrivacySettingsScreen from '../../screens/settings/PrivacySettingsScreen';
import SessionsScreen from '../../screens/settings/SessionsScreen';
import NotificationsSettingsScreen from '../../screens/settings/NotificationsSettingsScreen';
import StorageSettingsScreen from '../../screens/settings/StorageSettingsScreen';
import CallStack from './CallStack';

const Stack = createNativeStackNavigator();

export default function MainStack() {
  return (
    <Stack.Navigator>
      <Stack.Screen
        name="HomeTabs"
        component={HomeTabs}
        options={{ headerShown: false }}
      />
      <Stack.Screen name="Chat" component={ChatScreen} options={{ headerShown: false }} />
      <Stack.Screen name="MediaViewer" component={MediaViewerScreen} options={{ headerShown: false, presentation: 'modal' }} />
      <Stack.Screen
        name="ContactPicker"
        component={ContactPickerScreen}
        options={{ headerShown: false, presentation: 'modal' }}
      />
      <Stack.Screen
        name="GroupCreate"
        component={GroupCreateScreen}
        options={{ headerShown: false, presentation: 'modal' }}
      />
      <Stack.Screen
        name="GroupInfo"
        component={GroupInfoScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="StatusViewer"
        component={StatusViewerScreen}
        options={{ headerShown: false, presentation: 'fullScreenModal' }}
      />
      <Stack.Screen
        name="StatusCreate"
        component={StatusCreateScreen}
        options={{ headerShown: false, presentation: 'modal' }}
      />
      <Stack.Screen name="Search" component={SearchScreen} options={{ headerShown: false, presentation: 'modal' }} />
      <Stack.Screen name="Settings" component={SettingsScreen} options={{ title: 'Settings' }} />
      <Stack.Screen
        name="EditProfile"
        component={EditProfileScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="PrivacySettings"
        component={PrivacySettingsScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="Sessions"
        component={SessionsScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen name="NotificationsSettings" component={NotificationsSettingsScreen} />
      <Stack.Screen name="StorageSettings" component={StorageSettingsScreen} />
      <Stack.Screen
        name="ArchivedChats"
        component={ArchivedChatsScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="StarredMessages"
        component={StarredMessagesScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen name="CallStack" component={CallStack} options={{ headerShown: false, presentation: 'fullScreenModal' }} />
    </Stack.Navigator>
  );
}
