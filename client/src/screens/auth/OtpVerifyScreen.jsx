import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { Shield } from 'lucide-react-native';
import Toast from 'react-native-toast-message';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Button from '../../components/ui/Button';
import { useRequestOtpMutation, useVerifyOtpMutation } from '../../store/api/authApi';
import { useAppDispatch } from '../../store/hooks';
import { setCredentials } from '../../store/slices/authSlice';
import secureStorage from '../../services/storage/secureStorage';
import { buildDevicePayload } from '../../utils/deviceInfo';
import { isValidOtp } from '../../utils/validators';
import { formatPhoneDisplay } from '../../utils/formatPhone';
import { useResponsiveLayout } from '../../utils/responsive';

const RESEND_SECONDS = 60;

export default function OtpVerifyScreen({ navigation, route }) {
  const { phone, displayPhone, defaultCountry, devOtp = null } = route.params || {};
  const insets = useSafeAreaInsets();
  const { pagePadding, titleSize, otpBox, otpGap } = useResponsiveLayout();
  const dispatch = useAppDispatch();
  const hiddenInputRef = useRef(null);

  const [otp, setOtp] = useState(devOtp || '');
  const [countdown, setCountdown] = useState(RESEND_SECONDS);
  const [verifyOtp, { isLoading }] = useVerifyOtpMutation();
  const [requestOtp, { isLoading: isResending }] = useRequestOtpMutation();

  useEffect(() => {
    const timer = setInterval(() => {
      setCountdown((c) => Math.max(0, c - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (devOtp) {
      Toast.show({
        type: 'info',
        text1: 'Dev OTP',
        text2: `Use code ${devOtp} (SMS not configured)`,
      });
    }
  }, [devOtp]);

  const digits = useMemo(() => {
    const chars = otp.padEnd(6, ' ').slice(0, 6).split('');
    return chars.map((c) => (c === ' ' ? '' : c));
  }, [otp]);

  const canVerify = isValidOtp(otp);

  async function handleVerify() {
    if (!canVerify) return;

    try {
      const data = await verifyOtp({
        phone,
        otp,
        defaultCountry,
        device: buildDevicePayload(),
      }).unwrap();

      await secureStorage.saveSession({
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
        deviceId: data.deviceId,
        user: data.user,
      });

      dispatch(
        setCredentials({
          user: data.user,
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
          deviceId: data.deviceId,
          needsProfileSetup: data.needsProfileSetup,
        }),
      );
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Verification failed',
        text2: error?.message || 'Incorrect or expired code.',
      });
    }
  }

  async function handleResend() {
    if (countdown > 0 || isResending) return;
    try {
      const data = await requestOtp({ phone, defaultCountry }).unwrap();
      setCountdown(RESEND_SECONDS);
      if (data.devOtp) {
        setOtp(data.devOtp);
        Toast.show({
          type: 'info',
          text1: 'Code resent',
          text2: `Dev OTP: ${data.devOtp}`,
        });
      } else {
        Toast.show({ type: 'success', text1: 'Code resent' });
      }
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Could not resend',
        text2: error?.message || 'Try again shortly.',
      });
    }
  }

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-light-bg dark:bg-dark-bg"
      style={{ paddingTop: insets.top }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          paddingHorizontal: pagePadding,
          paddingTop: 24,
          paddingBottom: insets.bottom + 24,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <Pressable className="flex-1" onPress={() => hiddenInputRef.current?.focus()}>
          <View className="mb-6 h-16 w-16 items-center justify-center rounded-[20px] bg-nova-green/20">
            <Shield size={30} color="#22C55E" strokeWidth={2} />
          </View>

          <Text
            className="mb-2.5 font-extrabold tracking-tight text-light-text dark:text-dark-text"
            style={{ fontSize: titleSize }}
          >
            Verify your number
          </Text>
          <Text className="mb-9 text-[15px] leading-6 text-light-text-2 dark:text-dark-text-2">
            We sent a 6-digit code to{' '}
            <Text className="font-semibold text-light-text dark:text-dark-text">
              {displayPhone || formatPhoneDisplay(phone)}
            </Text>
            . It expires in 5 minutes.
          </Text>

          <View
            className="mb-7 flex-row justify-center"
            style={{ gap: otpGap }}
          >
            {digits.map((digit, i) => {
              const isFilled = digit !== '';
              const isActive = otp.length === i;
              return (
                <View
                  key={i}
                  className={`items-center justify-center rounded-[14px] border-2 ${
                    isFilled || isActive
                      ? 'border-nova-green bg-nova-green/15'
                      : 'border-black/10 bg-light-surface dark:border-white/10 dark:bg-dark-surface'
                  }`}
                  style={{ width: otpBox, height: Math.round(otpBox * 1.2) }}
                >
                  <Text
                    className={`font-bold ${
                      isFilled ? 'text-nova-green' : 'text-light-text-3 dark:text-dark-text-3'
                    }`}
                    style={{ fontSize: Math.round(otpBox * 0.42) }}
                  >
                    {digit || (isActive ? '|' : '')}
                  </Text>
                </View>
              );
            })}
          </View>

          <TextInput
            ref={hiddenInputRef}
            value={otp}
            onChangeText={(v) => setOtp(v.replace(/\D/g, '').slice(0, 6))}
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoFocus
            className="absolute h-px w-px opacity-0"
            caretHidden
          />

          <View className="mb-8 items-center">
            {countdown > 0 ? (
              <Text className="text-sm text-light-text-2 dark:text-dark-text-2">
                Resend code in{' '}
                <Text className="font-semibold text-nova-green">
                  0:{String(countdown).padStart(2, '0')}
                </Text>
              </Text>
            ) : (
              <Pressable onPress={handleResend} disabled={isResending}>
                <Text className="text-sm font-semibold text-nova-green">
                  {isResending ? 'Sending…' : 'Resend Code'}
                </Text>
              </Pressable>
            )}
          </View>

          <View className="mt-auto">
            <Button
              label="Verify"
              onPress={handleVerify}
              disabled={!canVerify}
              loading={isLoading}
            />
            <Button
              label="Wrong number?"
              variant="outline"
              onPress={() => navigation.goBack()}
              className="mt-3"
            />
          </View>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
