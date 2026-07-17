import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  Modal,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { MessageSquare, ChevronRight, X } from 'lucide-react-native';
import Toast from 'react-native-toast-message';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../app/providers/ThemeProvider';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import { DEFAULT_COUNTRIES } from '../../constants/countries';
import { normalizePhoneInput, formatNationalInput } from '../../utils/formatPhone';
import { isValidPhoneDigits } from '../../utils/validators';
import { useRequestOtpMutation } from '../../store/api/authApi';
import { useResponsiveLayout } from '../../utils/responsive';

export default function PhoneEntryScreen({ navigation }) {
  const { colors: theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { pagePadding, titleSize } = useResponsiveLayout();
  const [country, setCountry] = useState(DEFAULT_COUNTRIES[0]);
  const [phone, setPhone] = useState('');
  const [countrySheetOpen, setCountrySheetOpen] = useState(false);
  const [requestOtp, { isLoading }] = useRequestOtpMutation();

  const canContinue = useMemo(() => isValidPhoneDigits(phone), [phone]);

  async function handleContinue() {
    const e164 = normalizePhoneInput(phone, country.dial.replace('+', ''), country.code);
    if (!e164) {
      Toast.show({
        type: 'error',
        text1: 'Invalid number',
        text2: 'Check the phone number and try again.',
      });
      return;
    }

    try {
      const data = await requestOtp({
        phone: e164,
        defaultCountry: country.code,
      }).unwrap();

      navigation.navigate('OtpVerify', {
        phone: data.phone,
        expiresInSeconds: data.expiresInSeconds,
        devOtp: data.devOtp || null,
        displayPhone: `${country.dial} ${phone}`,
        defaultCountry: country.code,
      });
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Could not send code',
        text2: error?.message || 'Please try again in a moment.',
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
        <View className="mb-7 h-16 w-16 items-center justify-center rounded-[20px] bg-nova-green-dark">
          <MessageSquare color="#fff" size={30} strokeWidth={2} />
        </View>

        <Text
          className="mb-2.5 font-extrabold leading-8 tracking-tight text-light-text dark:text-dark-text"
          style={{ fontSize: titleSize }}
        >
          Enter your phone number
        </Text>
        <Text className="mb-9 text-[15px] leading-6 text-light-text-2 dark:text-dark-text-2">
          We'll send a one-time code to verify it's really you.
        </Text>

        <Text className="mb-2 text-[13px] font-medium uppercase tracking-wide text-light-text-3 dark:text-dark-text-3">
          Country
        </Text>
        <Pressable
          onPress={() => setCountrySheetOpen(true)}
          className="flex-row items-center gap-3 rounded-cta border-[1.5px] border-black/10 bg-light-surface px-4 dark:border-white/10 dark:bg-dark-surface"
          style={{ height: 52 }}
        >
          <Text className="text-[22px]">{country.flag}</Text>
          <Text className="flex-1 text-[15px] font-medium text-light-text dark:text-dark-text">
            {country.name}
          </Text>
          <Text className="text-light-text-2 dark:text-dark-text-2">{country.dial}</Text>
          <ChevronRight size={18} color={theme.textTertiary} strokeWidth={2} />
        </Pressable>

        <Input
          label="Phone Number"
          prefix={country.dial}
          value={phone}
          onChangeText={(v) => setPhone(formatNationalInput(v))}
          placeholder="Phone number"
          keyboardType="phone-pad"
          className="mb-8 mt-3"
        />

        <View className="mt-auto">
          <Button
            label="Continue →"
            onPress={handleContinue}
            disabled={!canContinue}
            loading={isLoading}
          />
          <Text className="mt-4 text-center text-xs leading-[19px] text-light-text-3 dark:text-dark-text-3">
            By continuing, you agree to our{' '}
            <Text className="font-medium text-nova-green">Terms of Service</Text> and{' '}
            <Text className="font-medium text-nova-green">Privacy Policy</Text>
          </Text>
        </View>
      </ScrollView>

      <Modal visible={countrySheetOpen} animationType="slide" transparent>
        <View className="flex-1 items-center justify-end bg-black/40">
          <View
            className="max-h-[70%] w-full rounded-t-3xl bg-light-bg pb-6 dark:bg-dark-bg"
            style={{ maxWidth: 440 }}
          >
            <View className="flex-row items-center justify-between px-5 py-4">
              <Text className="text-lg font-bold text-light-text dark:text-dark-text">
                Select country
              </Text>
              <Pressable
                accessibilityLabel="Close"
                onPress={() => setCountrySheetOpen(false)}
                hitSlop={12}
              >
                <X size={22} color={theme.textSecondary} />
              </Pressable>
            </View>
            <FlatList
              data={DEFAULT_COUNTRIES}
              keyExtractor={(item) => item.code + item.dial}
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => {
                    setCountry(item);
                    setCountrySheetOpen(false);
                  }}
                  className="flex-row items-center gap-3 border-b border-black/5 px-5 py-3.5 dark:border-white/5"
                >
                  <Text className="text-[22px]">{item.flag}</Text>
                  <Text className="flex-1 text-[15px] font-medium text-light-text dark:text-dark-text">
                    {item.name}
                  </Text>
                  <Text className="text-light-text-2 dark:text-dark-text-2">{item.dial}</Text>
                </Pressable>
              )}
            />
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}
