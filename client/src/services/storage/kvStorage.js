import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

/** expo-secure-store has no real web impl — use AsyncStorage there. */
const useSecureStore = Platform.OS !== 'web';

async function setItem(key, value) {
  if (useSecureStore) {
    return SecureStore.setItemAsync(key, value);
  }
  return AsyncStorage.setItem(key, value);
}

async function getItem(key) {
  if (useSecureStore) {
    return SecureStore.getItemAsync(key);
  }
  return AsyncStorage.getItem(key);
}

async function deleteItem(key) {
  if (useSecureStore) {
    return SecureStore.deleteItemAsync(key);
  }
  return AsyncStorage.removeItem(key);
}

export default {
  setItem,
  getItem,
  deleteItem,
  useSecureStore,
};
