import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { SupabaseService } from './supabaseService';

const projectId = 'a4424339-4065-4c24-9839-349ec34cddc2';
let configured = false;
let token: string | null = null;

async function notifications() {
  if (Platform.OS === 'web' || !requireOptionalNativeModule('ExpoPushTokenManager')) return null;
  const api: typeof import('expo-notifications') = require('expo-notifications');
  if (!configured) {
    api.setNotificationHandler({ handleNotification: async () => ({ shouldShowAlert: true, shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: true }) });
    configured = true;
  }
  return api;
}

export const PushService = {
  async register(requestPermission = false): Promise<string> {
    const api = await notifications();
    if (!api) return Platform.OS === 'web' ? 'Announcements appear in your in-app inbox. Android push requires the new APK.' : 'Install the updated APK to enable device notifications.';
    const device: typeof import('expo-device') = require('expo-device');
    if (!device.isDevice) return 'Test device notifications on a physical Android phone.';
    if (Platform.OS === 'android') await api.setNotificationChannelAsync('announcements', { name: 'TENALI POST announcements', importance: api.AndroidImportance.HIGH });
    let permission = await api.getPermissionsAsync();
    if (!permission.granted && requestPermission) permission = await api.requestPermissionsAsync();
    if (!permission.granted) return 'Notifications are off. You can still read announcements in the app.';
    try {
      const client = SupabaseService.client;
      if (!client) throw new Error('Sign in first.');
      token = (await api.getExpoPushTokenAsync({ projectId })).data;
      const { error } = await client.rpc('register_device_push_token', { p_token: token });
      if (error) throw error;
      return 'Device notifications are enabled.';
    } catch { return 'Device notifications are not configured yet. Check Firebase/Expo credentials and your connection.'; }
  },
  async unregister() {
    if (!token || !SupabaseService.client) return;
    await SupabaseService.client.from('device_push_tokens').delete().eq('token', token);
    token = null;
  },
  async listen(onOpen: () => void): Promise<() => void> {
    const api = await notifications();
    if (!api) return () => {};
    const listener = api.addNotificationResponseReceivedListener(() => onOpen());
    const response = await api.getLastNotificationResponseAsync();
    if (response?.notification.request.content.data?.announcementId) {
      onOpen();
      await api.clearLastNotificationResponseAsync();
    }
    return () => listener.remove();
  },
};
