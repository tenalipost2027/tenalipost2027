import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Alert, TouchableOpacity, Switch } from '../../shared/AdminControls';
import { AppColors, AppStyles } from '../../core/theme';
import { TenaliTopAppBar } from '../../shared/TenaliTopAppBar';
import { AdminSectionHeader } from '../../core/widgets/AdminUi';
import { useLmsAdmin } from '../../providers/LmsAdminContext';
import { SupabaseConnectionResult, SupabaseService } from '../../services/supabaseService';

export const AdminSettingsScreen: React.FC = () => {
  const { settings, updateSettings, loadOverview } = useLmsAdmin();

  const [maintenanceMode, setMaintenanceMode] = useState(settings.maintenanceMode);
  const [mcqEnabled, setMcqEnabled] = useState(settings.mcqEnabled);
  const [liveTestEnabled, setLiveTestEnabled] = useState(settings.liveTestEnabled);
  const [notesEnabled, setNotesEnabled] = useState(settings.notesEnabled);
  const [videosEnabled, setVideosEnabled] = useState(settings.videosEnabled);
  const [tickerEnabled, setTickerEnabled] = useState(settings.liveNotificationEnabled);
  const [tickerText, setTickerText] = useState(settings.liveNotificationText);
  const [tickerLink, setTickerLink] = useState(settings.liveNotificationLink);

  const [saving, setSaving] = useState(false);
  const [testingDb, setTestingDb] = useState(false);
  const [dbResult, setDbResult] = useState<SupabaseConnectionResult | null>(null);

  useEffect(() => {
    loadOverview();
  }, []);

  useEffect(() => {
    setMaintenanceMode(settings.maintenanceMode);
    setMcqEnabled(settings.mcqEnabled);
    setLiveTestEnabled(settings.liveTestEnabled);
    setNotesEnabled(settings.notesEnabled);
    setVideosEnabled(settings.videosEnabled);
    setTickerEnabled(settings.liveNotificationEnabled);
    setTickerText(settings.liveNotificationText);
    setTickerLink(settings.liveNotificationLink);
  }, [settings]);

  const handleSave = async () => {
    setSaving(true);
    try {
    await updateSettings({
      maintenanceMode,
      mcqEnabled,
      liveTestEnabled,
      notesEnabled,
      videosEnabled,
      liveNotificationEnabled: tickerEnabled,
      liveNotificationText: tickerText,
      liveNotificationLink: tickerLink,
    });
    Alert.alert('Saved', 'Your changes are now saved to the student app.');
    } finally { setSaving(false); }
  };

  const handleTestDb = async () => {
    setTestingDb(true);
    const res = await SupabaseService.testConnection();
    setDbResult(res);
    setTestingDb(false);
  };

  return (
    <View style={AppStyles.screenContainer}>
      <TenaliTopAppBar title="LMS Settings" showBack />
      <ScrollView contentContainerStyle={styles.scroll}>
        <AdminSectionHeader title="What students can use" />
        <View style={[AppStyles.card, styles.card]}>
          <ToggleRow label="Pause the app for maintenance" value={maintenanceMode} onChange={setMaintenanceMode} />
          <ToggleRow label="MCQ Practice Enabled" value={mcqEnabled} onChange={setMcqEnabled} />
          <ToggleRow label="Live Tests Enabled" value={liveTestEnabled} onChange={setLiveTestEnabled} />
          <ToggleRow label="Study Materials / Notes Enabled" value={notesEnabled} onChange={setNotesEnabled} />
          <ToggleRow label="Videos Enabled" value={videosEnabled} onChange={setVideosEnabled} />
        </View>

        <AdminSectionHeader title="Message at the top of the home screen" />
        <View style={[AppStyles.card, styles.card]}>
          <ToggleRow label="Show this message" value={tickerEnabled} onChange={setTickerEnabled} />
          <TextInput
            style={AppStyles.input}
            placeholder="Ticker announcement text"
            value={tickerText}
            onChangeText={setTickerText}
          />
          <TextInput
            style={AppStyles.input}
            placeholder="Optional link (https://...)"
            value={tickerLink}
            onChangeText={setTickerLink}
            autoCapitalize="none"
          />
        </View>

        <TouchableOpacity style={AppStyles.primaryButton} onPress={handleSave} disabled={saving}>
          <Text style={AppStyles.primaryButtonText}>{saving ? 'Saving…' : 'Save changes'}</Text>
        </TouchableOpacity>

        <AdminSectionHeader title="Check the connection" />
        <View style={[AppStyles.card, styles.card]}>
          <TouchableOpacity style={AppStyles.navyButton} onPress={handleTestDb} disabled={testingDb}>
            {testingDb ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={AppStyles.primaryButtonText}>Check connection</Text>
            )}
          </TouchableOpacity>
          {dbResult && (
            <View style={styles.diagBox}>
              <Text style={styles.diagStatus}>{dbResult.status}</Text>
              <Text style={styles.diagMsg}>{dbResult.message}</Text>
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
};

const ToggleRow: React.FC<{
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}> = ({ label, value, onChange }) => (
  <View style={styles.toggleRow}>
    <Text style={styles.toggleLabel}>{label}</Text>
    <Switch value={value} onValueChange={onChange} trackColor={{ true: AppColors.successGreen }} />
  </View>
);

const styles = StyleSheet.create({
  scroll: { padding: 16, gap: 12, paddingBottom: 40 },
  card: { padding: 14, gap: 12 },
  toggleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  toggleLabel: { fontSize: 14, fontWeight: '500', color: AppColors.primaryNavy },
  diagBox: {
    backgroundColor: AppColors.surfaceCream,
    padding: 12,
    borderRadius: 10,
    gap: 4,
  },
  diagStatus: { fontSize: 13, fontWeight: '600', color: AppColors.primaryNavy },
  diagMsg: { fontSize: 12, color: AppColors.textSecondary },
});
