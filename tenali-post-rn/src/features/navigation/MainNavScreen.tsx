import React, { useEffect, useRef, useState } from 'react';
import { Animated, BackHandler, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { PushService } from '../../services/pushService';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppColors } from '../../core/theme';
import { DataSync } from '../../core/utils/dataSync';
import { isLiveTestOngoing } from '../../models';
import { useLiveTest } from '../../providers/LiveTestContext';
import { useLmsAdmin } from '../../providers/LmsAdminContext';
import { TenaliTopAppBar } from '../../shared/TenaliTopAppBar';
import { CustomAppDrawer } from '../../shared/CustomAppDrawer';
import { HomeScreen } from '../home/HomeScreen';
import { ExamListScreen } from '../mcq/ExamListScreen';
import { LiveTestsScreen } from '../live_tests/LiveTestsScreen';
import { NotesScreen } from '../notes/NotesScreen';
import { VideosScreen } from '../videos/VideosScreen';
import { AuthService } from '../../services/authService';

type TabKey = 'HomeTab' | 'McqTab' | 'LiveTestsTab' | 'NotesTab' | 'VideosTab';

export const MainNavScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  useEffect(() => {
    let disposed = false;
    let cleanup: (() => void) | undefined;
    void PushService.listen(() => { if (!disposed) navigation.navigate('Notifications'); }).then(fn => { if (disposed) fn(); else cleanup = fn; }).catch(() => {});
    return () => { disposed = true; cleanup?.(); };
  }, []);
  const [activeTab, setActiveTab] = useState<TabKey>('HomeTab');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { liveTests, loadLiveTests } = useLiveTest();
  const { settings, liveTests: lmsLiveTests, loadPublicSettings, loadLiveTestCatalog } = useLmsAdmin();
  const blinkAnim = useRef(new Animated.Value(1)).current;

  // MainNav is a single stack route containing the tabs. On Android there is no
  // stack history while a tab is open, so handle Back before the OS exits the app.
  useFocusEffect(
    React.useCallback(() => {
      const onBackPress = () => {
        if (drawerOpen) {
          setDrawerOpen(false);
          return true;
        }
        if (activeTab !== 'HomeTab') {
          setActiveTab('HomeTab');
          return true;
        }
        return false;
      };
      const subscription = BackHandler.addEventListener('hardwareBackPress', onBackPress);
      return () => subscription.remove();
    }, [activeTab, drawerOpen])
  );

  useEffect(() => {
    loadLiveTests();
    loadPublicSettings();
    loadLiveTestCatalog();
    return DataSync.subscribe((topic) => {
      if (topic === 'all' || topic === 'liveTests' || topic === 'settings') {
        loadLiveTests();
        loadPublicSettings();
        loadLiveTestCatalog();
      }
    });
  }, []);

  const hasActiveLiveTest =
    settings.liveTestEnabled &&
    (liveTests.some((t) => isLiveTestOngoing(t)) ||
      lmsLiveTests.some((t) => t.status === 'live'));

  useEffect(() => {
    if (!hasActiveLiveTest) {
      blinkAnim.setValue(0);
      return;
    }
    blinkAnim.setValue(1);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(blinkAnim, {
          toValue: 0.2,
          duration: 600,
          useNativeDriver: true,
        }),
        Animated.timing(blinkAnim, {
          toValue: 1,
          duration: 600,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [hasActiveLiveTest, blinkAnim]);

  const tabs: { key: TabKey; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
    { key: 'HomeTab', label: 'Home', icon: 'home' },
    ...(settings.mcqEnabled ? [{ key: 'McqTab' as TabKey, label: 'MCQs', icon: 'checkmark-circle' as const }] : []),
    ...(settings.liveTestEnabled ? [{ key: 'LiveTestsTab' as TabKey, label: 'Live Tests', icon: 'timer' as const }] : []),
    ...(settings.notesEnabled ? [{ key: 'NotesTab' as TabKey, label: 'Notes', icon: 'document-text' as const }] : []),
    ...(settings.videosEnabled ? [{ key: 'VideosTab' as TabKey, label: 'Videos', icon: 'play-circle' as const }] : []),
  ];

  const renderBody = () => {
    if (settings.maintenanceMode && !AuthService.isAdmin) {
      return (
        <View style={styles.maintenanceGate}>
          <Ionicons name="construct-outline" size={54} color={AppColors.secondaryMaroon} />
          <Text style={styles.maintenanceTitle}>TENALI POST is temporarily unavailable</Text>
          <Text style={styles.maintenanceText}>We are making improvements. Please check back shortly.</Text>
        </View>
      );
    }
    switch (activeTab) {
      case 'McqTab':
        return settings.mcqEnabled ? <ExamListScreen /> : <View style={{ flex: 1, padding: 24 }}><Text>MCQ practice is temporarily unavailable. Please check again later.</Text></View>;
      case 'LiveTestsTab':
        return settings.liveTestEnabled ? <LiveTestsScreen /> : <View style={{ flex: 1, padding: 24 }}><Text>Live tests are temporarily unavailable. Please check again later.</Text></View>;
      case 'NotesTab':
        return settings.notesEnabled ? <NotesScreen /> : <HomeScreen onSelectTab={(t) => setActiveTab(t as TabKey)} />;
      case 'VideosTab':
        return settings.videosEnabled ? <VideosScreen /> : <HomeScreen onSelectTab={(t) => setActiveTab(t as TabKey)} />;
      case 'HomeTab':
      default:
        return <HomeScreen onSelectTab={(t) => setActiveTab(t as TabKey)} />;
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: AppColors.bgWarm }}>
      <TenaliTopAppBar onMenuPress={() => setDrawerOpen(true)} />
      <View style={{ flex: 1, minHeight: 0, minWidth: 0 }}>{renderBody()}</View>

      <SafeAreaView edges={['bottom']} style={styles.tabBarWrap}>
        <View style={styles.tabBar}>
          {tabs.map((tab) => {
            const selected = activeTab === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                style={styles.tabItem}
                onPress={() => setActiveTab(tab.key)}
              >
                <View style={styles.iconWrap}>
                  <Ionicons
                    name={tab.icon}
                    size={22}
                    color={selected ? AppColors.secondaryMaroon : AppColors.textSecondary}
                  />
                  {tab.key === 'LiveTestsTab' && hasActiveLiveTest && (
                    <Animated.View style={[styles.liveDot, { opacity: blinkAnim }]} />
                  )}
                </View>
                <Text
                  style={[
                    styles.tabLabel,
                    { color: selected ? AppColors.secondaryMaroon : AppColors.textSecondary },
                  ]}
                >
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </SafeAreaView>

      <CustomAppDrawer
        visible={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onSelectTab={(t) => setActiveTab(t as TabKey)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  tabBarWrap: {
    backgroundColor: AppColors.surfaceWhite,
    borderTopWidth: 1,
    borderTopColor: AppColors.borderSubtle,
  },
  tabBar: {
    flexDirection: 'row',
    minHeight: 62,
    paddingVertical: 4,
    alignItems: 'center',
  },
  tabItem: {
    minHeight: 44,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  iconWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveDot: {
    position: 'absolute',
    top: -2,
    right: -6,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#EF4444',
    borderWidth: 1,
    borderColor: '#FFFFFF',
  },
  tabLabel: {
    fontSize: 12,
    fontWeight: '500',
  },
  maintenanceGate: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    gap: 12,
    backgroundColor: AppColors.bgWarm,
  },
  maintenanceTitle: {
    color: AppColors.primaryNavy,
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
  },
  maintenanceText: {
    color: AppColors.textSecondary,
    fontSize: 16,
    lineHeight: 23,
    textAlign: 'center',
  },
});
