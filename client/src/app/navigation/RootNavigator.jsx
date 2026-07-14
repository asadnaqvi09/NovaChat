import React, { useEffect } from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { setAuthStatus, setCredentials, clearAuth } from '../../store/slices/authSlice';
import secureStorage from '../../services/storage/secureStorage';
import AuthStack from './AuthStack';
import MainStack from './MainStack';
import ProfileSetupScreen from '../../screens/auth/ProfileSetupScreen';
import { linking } from './linking';
import { useCallBindings } from '../../hooks/useCallBindings';
import { navigationRef } from './navigationRef';

const OnboardingStack = createNativeStackNavigator();

function ProfileOnboardingStack() {
  return (
    <OnboardingStack.Navigator screenOptions={{ headerShown: false }}>
      <OnboardingStack.Screen name="ProfileSetup" component={ProfileSetupScreen} />
    </OnboardingStack.Navigator>
  );
}

function AuthenticatedApp() {
  useCallBindings({ enabled: true });
  return <MainStack />;
}

export default function RootNavigator() {
  const dispatch = useAppDispatch();
  const status = useAppSelector((state) => state.auth.status);
  const needsProfileSetup = useAppSelector((state) => state.auth.needsProfileSetup);

  useEffect(() => {
    let cancelled = false;

    async function restoreSession() {
      try {
        const session = await secureStorage.loadSession();
        if (cancelled) return;

        if (session?.accessToken && session?.refreshToken) {
          const needsSetup =
            !session.user?.onboardingCompletedAt || !session.user?.displayName;
          dispatch(
            setCredentials({
              user: session.user,
              accessToken: session.accessToken,
              refreshToken: session.refreshToken,
              deviceId: session.deviceId,
              needsProfileSetup: needsSetup,
            }),
          );
        } else {
          dispatch(clearAuth());
        }
      } catch {
        if (!cancelled) dispatch(setAuthStatus('unauthenticated'));
      }
    }

    restoreSession();
    return () => {
      cancelled = true;
    };
  }, [dispatch]);

  if (status === 'loading') {
    return (
      <View className="flex-1 items-center justify-center bg-light-bg dark:bg-dark-bg">
        <ActivityIndicator size="large" color="#22C55E" />
        <Text className="mt-3 text-lg font-extrabold text-light-text dark:text-dark-text">
          Nova<Text className="text-nova-green">Chat</Text>
        </Text>
      </View>
    );
  }

  return (
    <NavigationContainer ref={navigationRef} linking={linking}>
      {status === 'authenticated' ? (
        needsProfileSetup ? (
          <ProfileOnboardingStack />
        ) : (
          <AuthenticatedApp />
        )
      ) : (
        <AuthStack />
      )}
    </NavigationContainer>
  );
}
