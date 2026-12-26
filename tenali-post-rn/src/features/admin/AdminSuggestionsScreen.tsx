import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Alert, TouchableOpacity } from '../../shared/AdminControls';
import { Ionicons } from '@expo/vector-icons';
import { AppColors, AppStyles } from '../../core/theme';
import { TenaliTopAppBar } from '../../shared/TenaliTopAppBar';
import { AdminSectionHeader, StatusBadge } from '../../core/widgets/AdminUi';
import { SuggestionService, UserSuggestion } from '../../services/suggestionService';

function confirmDelete(title: string, message: string, onConfirm: () => void) {
  if (
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    typeof window.confirm === 'function'
  ) {
    if (window.confirm(`${title}\n\n${message}`)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: onConfirm },
  ]);
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export const AdminSuggestionsScreen: React.FC = () => {
  const [items, setItems] = useState<UserSuggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const latest = useRef(0);
  const load = useCallback(async (silent = false) => {
    const request = ++latest.current;
    if (!silent) setLoading(true);
    try {
      const list = await SuggestionService.fetchSuggestions();
      if (request !== latest.current) return;
      setItems(list);
      setError(null);
    } catch (e: any) {
      if (request === latest.current) setError(e?.message || 'Suggestions could not be loaded.');
    } finally {
      if (request === latest.current) setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void load();
    const refresh = () => {
      if (typeof document === 'undefined' || !document.hidden) void load(true);
    };
    const timer = setInterval(refresh, 15000);
    if (Platform.OS === 'web') window.addEventListener('focus', refresh);
    return () => {
      latest.current++;
      clearInterval(timer);
      if (Platform.OS === 'web') window.removeEventListener('focus', refresh);
    };
  }, [load]));

  const handleDelete = (item: UserSuggestion) => {
    confirmDelete(
      'Delete Suggestion',
      `Remove suggestion from ${item.userName}?`,
      async () => {
        try {
          await SuggestionService.deleteSuggestion(item.id);
          setItems(prev => prev.filter(s => s.id !== item.id));
          void load(true);
        } catch {
          Alert.alert('Unable to delete', 'Refresh the inbox and try again.');
        }
      }
    );
  };

  return (
    <View style={AppStyles.screenContainer}>
      <TenaliTopAppBar
        title="User Suggestions"
        showBack
        rightAction={
          <TouchableOpacity onPress={() => void load()} accessibilityLabel="Refresh suggestions" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="refresh" size={20} color={AppColors.primaryNavy} />
          </TouchableOpacity>
        }
      />
      <ScrollView contentContainerStyle={styles.scroll}>
        <AdminSectionHeader
          title={`Aspirant Suggestions (${items.length})`}
          subtitle="Feedback & suggestions submitted by users with profile details"
        />

        {error ? (
          <Text accessibilityRole="alert" style={{ color: AppColors.errorRed, padding: 16 }}>{error}</Text>
        ) : loading ? (
          <ActivityIndicator size="small" color={AppColors.primaryNavy} style={{ marginTop: 20 }} />
        ) : items.length === 0 ? (
          <View style={[AppStyles.card, styles.emptyCard]}>
            <Ionicons name="chatbox-ellipses-outline" size={38} color={AppColors.textMuted} />
            <Text style={styles.emptyTitle}>No Suggestions Yet</Text>
            <Text style={styles.emptySub}>
              Suggestions submitted from the app footer will appear here.
            </Text>
          </View>
        ) : (
          <View style={{ gap: 12 }}>
            {items.map((item) => (
              <View key={item.id} style={[AppStyles.card, styles.card]}>
                <View style={styles.userRow}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>
                      {(item.userName || 'A').charAt(0).toUpperCase()}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={styles.nameRow}>
                      <Text style={styles.userName} numberOfLines={1}>
                        {item.userName}
                      </Text>
                      <StatusBadge
                        label={item.userRole === 'admin' ? 'ADMIN' : 'ASPIRANT'}
                        variant={item.userRole === 'admin' ? 'warning' : 'info'}
                      />
                    </View>
                    {item.userEmail ? (
                      <Text style={styles.profileLine} numberOfLines={1}>
                        {item.userEmail}
                      </Text>
                    ) : null}
                    {(item.userPhone || item.userLocation) ? (
                      <Text style={styles.profileLine} numberOfLines={1}>
                        {[item.userPhone, item.userLocation].filter(Boolean).join(' • ')}
                      </Text>
                    ) : null}
                  </View>
                  <TouchableOpacity onPress={() => handleDelete(item)} hitSlop={8}>
                    <Ionicons name="trash-outline" size={18} color={AppColors.errorRed} />
                  </TouchableOpacity>
                </View>

                <View style={styles.messageBox}>
                  <Text style={styles.messageText}>{item.message}</Text>
                </View>

                <Text style={styles.timeText}>{formatDate(item.createdAt)}</Text>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 40, gap: 10 },
  emptyCard: { padding: 28, alignItems: 'center', gap: 8 },
  emptyTitle: { fontSize: 15, fontWeight: '600', color: AppColors.primaryNavy },
  emptySub: { fontSize: 12.5, color: AppColors.textSecondary, textAlign: 'center' },
  card: { padding: 14, gap: 10 },
  userRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: AppColors.primaryNavy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  userName: { fontSize: 14.5, fontWeight: '700', color: AppColors.primaryNavy },
  profileLine: { fontSize: 11.5, color: AppColors.textSecondary, marginTop: 1 },
  messageBox: {
    backgroundColor: AppColors.surfaceCream,
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: AppColors.borderSubtle,
  },
  messageText: { fontSize: 13.5, lineHeight: 19, color: AppColors.textPrimary },
  timeText: { fontSize: 10.5, color: AppColors.textMuted, textAlign: 'right' },
});
