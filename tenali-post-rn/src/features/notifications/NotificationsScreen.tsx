import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppColors, AppStyles } from '../../core/theme';
import { TenaliTopAppBar } from '../../shared/TenaliTopAppBar';
import { useNotifications } from '../../providers/NotificationContext';
import { useAuth } from '../../providers/AuthContext';
import { PushService } from '../../services/pushService';

export const NotificationsScreen: React.FC = () => {
  const { user, isAdmin } = useAuth();
  const [notice, setNotice] = useState('');
  const [enabling, setEnabling] = useState(false);
  const {
    announcements,
    errorMessage,
    dismissNotifications,
    isLoading,
    unreadCount,
    loadAnnouncements,
    markAsRead,
    markAllAsRead,
  } = useNotifications();

  useEffect(() => {
    loadAnnouncements(user?.id, isAdmin);
  }, [user?.id, isAdmin]);

  const dismiss = async (ids: string[]) => {
    try { await dismissNotifications(ids); } catch (e: any) { setNotice(e.message); }
  };

  return (
    <View style={AppStyles.screenContainer}>
      <TenaliTopAppBar
        title="Announcements"
        showBack
        rightAction={
          unreadCount > 0 ? (
            <TouchableOpacity
              onPress={() => markAllAsRead(user?.id)}
              style={styles.markAllBtn}
            >
              <Text style={styles.markAllText}>Mark all read</Text>
            </TouchableOpacity>
          ) : null
        }
      />

      {errorMessage && <Text accessibilityRole="alert" style={{ padding: 16, color: AppColors.errorRed }}>{errorMessage}</Text>}
      <TouchableOpacity accessibilityRole="button" disabled={enabling} style={{ minHeight: 44, padding: 14 }} onPress={async () => { setEnabling(true); try { setNotice(await PushService.register(true)); } catch { setNotice('Could not enable device notifications. Please check your connection.'); } finally { setEnabling(false); } }}><Text style={{ color: AppColors.primaryNavy }}>{enabling ? 'Checking notification permission…' : 'Enable device notifications'}</Text></TouchableOpacity>
      {notice && <Text accessibilityRole="alert" style={{ paddingHorizontal: 16, paddingBottom: 12 }}>{notice}</Text>}
      {announcements.length > 0 && <TouchableOpacity accessibilityRole="button" style={{ minHeight: 44, padding: 14, alignSelf: 'flex-end' }} onPress={() => dismiss(announcements.map(a => a.id))}><Text style={{ color: AppColors.primaryNavy }}>Clear my notifications</Text></TouchableOpacity>}
      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={AppColors.primaryNavy} />
        </View>
      ) : (
        <FlatList
          data={announcements}
          refreshing={isLoading}
          onRefresh={() => loadAnnouncements(user?.id, isAdmin)}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <View style={styles.center}>
              <Ionicons name="notifications-off-outline" size={48} color={AppColors.textMuted} />
              <Text style={styles.emptyText}>No announcements yet.</Text>
            </View>
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[
                AppStyles.card,
                styles.card,
                !item.isRead && styles.unreadCard,
              ]}
              onPress={() => markAsRead(item.id, user?.id)}
            >
              <View style={styles.cardHeader}>
                <View style={styles.iconBox}>
                  <Ionicons
                    name={item.isRead ? 'mail-open-outline' : 'megaphone'}
                    size={20}
                    color={item.isRead ? AppColors.textSecondary : AppColors.secondaryMaroon}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.title}>{item.title}</Text>
                  <Text style={styles.date}>
                    {new Date(item.publishedAt).toLocaleDateString()}
                  </Text>
                </View>
                {!item.isRead && <View style={styles.dot} />}
                <TouchableOpacity accessibilityRole="button" accessibilityLabel={'Remove notification: ' + item.title} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }} onPress={() => dismiss([item.id])}><Ionicons name="close" size={22} color={AppColors.textSecondary} /></TouchableOpacity>
              </View>
              <Text style={styles.message}>{item.message}</Text>
            </TouchableOpacity>
          )}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40, gap: 10 },
  list: { padding: 16, gap: 12 },
  card: { padding: 14, gap: 8 },
  unreadCard: { borderColor: AppColors.goldBorder, backgroundColor: '#FFFBEB' },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: AppColors.surfaceCream,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 15, fontWeight: '600', color: AppColors.primaryNavy },
  date: { fontSize: 11, color: AppColors.textMuted },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: AppColors.secondaryMaroon },
  message: { fontSize: 13, color: AppColors.textSecondary, lineHeight: 19 },
  emptyText: { fontSize: 14, color: AppColors.textMuted },
  markAllBtn: {
    backgroundColor: AppColors.surfaceCream,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  markAllText: { fontSize: 11, fontWeight: '500', color: AppColors.primaryNavy },
});
