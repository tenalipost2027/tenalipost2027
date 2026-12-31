import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { AppColors, AppStyles } from '../../core/theme';
import { DataSync } from '../../core/utils/dataSync';
import { invalidateCache } from '../../core/utils/readCache';
import { useAuth } from '../../providers/AuthContext';
import { useLiveTest } from '../../providers/LiveTestContext';
import { useLmsAdmin } from '../../providers/LmsAdminContext';
import { LmsAdminService } from '../../services/lmsAdminService';
import {
  isLiveTestEnded,
  isLiveTestOngoing,
  isLiveTestUpcoming,
  LiveTest,
  LiveTestSubmission,
} from '../../models';
import { LiveTestFolder } from '../../models/lms';

export const LiveTestsScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const { user } = useAuth();
  const { liveTests, isLoading, errorMessage, loadLiveTests, startLiveTest } = useLiveTest();
  const { liveTestFolders, liveTests: lmsLiveTests, loadLiveTestCatalog } = useLmsAdmin();
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [userSubsByTest, setUserSubsByTest] = useState<Record<string, LiveTestSubmission>>({});

  const refreshAll = useCallback(async () => {
    // The admin panel and the installed APK are separate clients. Clear the short-lived
    // catalog cache whenever this screen is opened so newly published tests appear
    // without requiring an app restart.
    invalidateCache(['data:live_tests', 'lms:live_tests', 'lms:live_test_folders']);
    const [, , mySubs] = await Promise.all([
      loadLiveTests(),
      loadLiveTestCatalog(),
      user?.id
        ? LmsAdminService.getUserLiveTestSubmissions(user.id).catch(() => [])
        : Promise.resolve([]),
    ]);
    const map: Record<string, LiveTestSubmission> = {};
    for (const mine of mySubs) {
      map[mine.testId] = {
        id: mine.id,
        testId: mine.testId,
        studentName: mine.studentName,
        phoneNumber: mine.phoneNumber,
        marksObtained: mine.marksObtained,
        totalMarks: mine.totalQuestions,
        correctCount: mine.correctCount,
        wrongCount: mine.wrongCount,
        skippedCount: Math.max(0, mine.totalQuestions - mine.attemptedCount),
        percentage: mine.percentage,
        rank: mine.rank,
        answers: mine.answers,
        submittedAt: mine.submittedAt,
      };
    }
    setUserSubsByTest(map);
  }, [user?.id]);

  useEffect(() => {
    refreshAll();
    return DataSync.subscribe((topic) => {
      if (topic === 'all' || topic === 'liveTests') {
        refreshAll();
      }
    });
  }, [refreshAll]);

  useFocusEffect(
    useCallback(() => {
      refreshAll();
    }, [refreshAll])
  );

  useFocusEffect(
    useCallback(() => {
      if (!currentFolderId) return undefined;
      const onBackPress = () => {
        setCurrentFolderId(liveTestFolders.find((folder) => folder.id === currentFolderId)?.parentId ?? null);
        return true;
      };
      const subscription = BackHandler.addEventListener('hardwareBackPress', onBackPress);
      return () => subscription.remove();
    }, [currentFolderId, liveTestFolders])
  );

  const folderMap = useMemo(() => {
    const map = new Map<string, LiveTestFolder>();
    for (const f of liveTestFolders) map.set(f.id, f);
    return map;
  }, [liveTestFolders]);

  const folderIdByTestId = useMemo(() => {
    const map = new Map<string, string | null>();
    for (const t of lmsLiveTests) {
      map.set(t.id, t.folderId ?? null);
    }
    return map;
  }, [lmsLiveTests]);

  const currentFolder = currentFolderId ? folderMap.get(currentFolderId) ?? null : null;

  const breadcrumbTrail = useMemo(() => {
    const trail: LiveTestFolder[] = [];
    const seen = new Set<string>();
    let cursor = currentFolder;
    while (cursor && !seen.has(cursor.id)) {
      seen.add(cursor.id);
      trail.unshift(cursor);
      cursor = cursor.parentId ? folderMap.get(cursor.parentId) ?? null : null;
    }
    return trail;
  }, [currentFolder, folderMap]);

  const childFolders = useMemo(
    () =>
      liveTestFolders.filter((f) => {
        const parent = f.parentId || null;
        if (currentFolderId === null) {
          return parent === null || !folderMap.has(parent);
        }
        return parent === currentFolderId;
      }),
    [liveTestFolders, currentFolderId, folderMap]
  );

  const visibleTests = useMemo(
    () =>
      liveTests.filter((t) => {
        const fId = folderIdByTestId.get(t.id) ?? null;
        if (currentFolderId === null) {
          return fId === null || !folderMap.has(fId);
        }
        return fId === currentFolderId;
      }),
    [liveTests, folderIdByTestId, currentFolderId, folderMap]
  );

  const handleStart = async (test: LiveTest) => {
    const ok = await startLiveTest(test);
    if (ok) {
      navigation.navigate('LiveTestRunner', { test });
    }
  };

  if (isLoading && liveTests.length === 0 && liveTestFolders.length === 0) {
    return (
      <View style={[AppStyles.screenContainer, styles.center]}>
        <ActivityIndicator size="large" color={AppColors.primaryNavy} />
      </View>
    );
  }

  return (
    <View style={AppStyles.screenContainer}>
      {errorMessage && <Text accessibilityRole="alert" style={{ color: AppColors.errorRed, padding: 14 }}>{errorMessage}</Text>}
      {currentFolderId && (
        <View style={styles.breadcrumbBar}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => setCurrentFolderId(currentFolder?.parentId ?? null)}
          >
            <Ionicons name="arrow-back" size={16} color={AppColors.primaryNavy} />
            <Text style={styles.backText}>Back</Text>
          </TouchableOpacity>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ alignItems: 'center', gap: 6 }}>
            <TouchableOpacity onPress={() => setCurrentFolderId(null)}>
              <Text style={styles.backText}>Live Tests</Text>
            </TouchableOpacity>
            {breadcrumbTrail.map((crumb, idx) => (
              <React.Fragment key={crumb.id}>
                <Ionicons name="chevron-forward" size={14} color={AppColors.textMuted} />
                <TouchableOpacity
                  disabled={idx === breadcrumbTrail.length - 1}
                  onPress={() => setCurrentFolderId(crumb.id)}
                >
                  <Text
                    style={
                      idx === breadcrumbTrail.length - 1
                        ? styles.breadcrumbActive
                        : styles.backText
                    }
                  >
                    {crumb.name}
                  </Text>
                </TouchableOpacity>
              </React.Fragment>
            ))}
          </ScrollView>
        </View>
      )}

      <ScrollView contentContainerStyle={styles.list}>
        {childFolders.map((f) => {
          const subCount = liveTestFolders.filter((sf) => sf.parentId === f.id).length;
          const testCount = liveTests.filter((t) => folderIdByTestId.get(t.id) === f.id).length;
          return (
            <TouchableOpacity
              key={f.id}
              style={[AppStyles.card, styles.folderCard]}
              onPress={() => setCurrentFolderId(f.id)}
            >
              <View style={styles.folderIcon}>
                <Ionicons name="folder" size={24} color={AppColors.goldGradientEnd} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{f.name}</Text>
                <Text style={styles.metaText}>
                  {subCount > 0 ? `${subCount} Subfolders • ` : ''}
                  {testCount} Live Test{testCount === 1 ? '' : 's'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={AppColors.primaryNavy} />
            </TouchableOpacity>
          );
        })}

        {visibleTests.map((item) => {
          const ongoing = isLiveTestOngoing(item);
          const upcoming = isLiveTestUpcoming(item);
          const ended = isLiveTestEnded(item);

          return (
            <View key={item.id} style={[AppStyles.card, styles.card]}>
              <View style={styles.topRow}>
                <View
                  style={[
                    styles.statusPill,
                    ongoing
                      ? { backgroundColor: AppColors.successGreenBg }
                      : upcoming
                        ? { backgroundColor: '#FEF3C7' }
                        : { backgroundColor: AppColors.surfaceCream },
                  ]}
                >
                  <Text
                    style={[
                      styles.statusText,
                      ongoing
                        ? { color: AppColors.successGreen }
                        : upcoming
                          ? { color: '#B45309' }
                          : { color: AppColors.textSecondary },
                    ]}
                  >
                    {ongoing ? 'LIVE NOW' : upcoming ? 'UPCOMING' : 'ENDED'}
                  </Text>
                </View>
                <Text style={styles.metaText}>{item.durationMinutes} Mins</Text>
              </View>

              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.desc}>{item.description}</Text>

              <View style={styles.statsRow}>
                <Text style={styles.statChip}>{item.totalQuestions} Questions</Text>
                <Text style={styles.statChip}>{item.totalMarks} Marks</Text>
              </View>

              {userSubsByTest[item.id] ? (
                item.isResultsPublished ? (
                  <TouchableOpacity
                    style={[AppStyles.navyButton, { backgroundColor: AppColors.successGreen }]}
                    onPress={() =>
                      navigation.navigate('LiveTestResult', {
                        submission: userSubsByTest[item.id],
                        test: item,
                        resultsReleased: true,
                      })
                    }
                  >
                    <Text style={AppStyles.primaryButtonText}>View Released Results →</Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    style={AppStyles.outlinedButton}
                    onPress={() =>
                      navigation.navigate('LiveTestResult', {
                        submission: userSubsByTest[item.id],
                        test: item,
                        resultsReleased: false,
                      })
                    }
                  >
                    <Text style={AppStyles.outlinedButtonText}>
                      Submitted • Results Pending Admin Reveal
                    </Text>
                  </TouchableOpacity>
                )
              ) : ended ? (
                <View style={[AppStyles.outlinedButton, { opacity: 0.6 }]}>
                  <Text style={AppStyles.outlinedButtonText}>Test Closed</Text>
                </View>
              ) : (
                <TouchableOpacity
                  style={AppStyles.primaryButton}
                  onPress={() => handleStart(item)}
                >
                  <Text style={AppStyles.primaryButtonText}>
                    {ongoing ? 'Start Live Test' : 'Attempt Mock Test'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          );
        })}

        {childFolders.length === 0 && visibleTests.length === 0 && (
          <View style={styles.center}>
            <Ionicons name="timer-outline" size={54} color={AppColors.textMuted} />
            <Text style={styles.emptyTitle}>No Live Tests Scheduled</Text>
            <Text style={styles.emptySub}>
              Upcoming All-India Postal Mock Tests will appear here once published by Admin.
            </Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 36, gap: 10 },
  emptyTitle: { fontSize: 17, fontWeight: '600', color: AppColors.primaryNavy },
  emptySub: { fontSize: 13, color: AppColors.textSecondary, textAlign: 'center' },
  breadcrumbBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: AppColors.surfaceWhite,
    borderBottomWidth: 1,
    borderBottomColor: AppColors.borderSubtle,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: AppColors.surfaceCream,
  },
  backText: { fontSize: 12, fontWeight: '600', color: AppColors.primaryNavy },
  breadcrumbActive: { fontSize: 13, fontWeight: '600', color: AppColors.secondaryMaroon },
  list: { padding: 16, gap: 14 },
  folderCard: { padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  folderIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: AppColors.primaryNavy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: { padding: 16, gap: 10 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  statusText: { fontSize: 11, fontWeight: '600' },
  metaText: { fontSize: 12, fontWeight: '500', color: AppColors.textSecondary },
  title: { fontSize: 16, fontWeight: '600', color: AppColors.primaryNavy },
  desc: { fontSize: 13, color: AppColors.textSecondary },
  statsRow: { flexDirection: 'row', gap: 10 },
  statChip: {
    fontSize: 12,
    fontWeight: '500',
    color: AppColors.primaryNavy,
    backgroundColor: AppColors.surfaceCream,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
});
