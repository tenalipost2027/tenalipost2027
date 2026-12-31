import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { AppColors, AppStyles } from '../../core/theme';
import { DataSync } from '../../core/utils/dataSync';
import { invalidateCache } from '../../core/utils/readCache';
import { TenaliTopAppBar } from '../../shared/TenaliTopAppBar';
import { useAuth } from '../../providers/AuthContext';
import { useLiveTest } from '../../providers/LiveTestContext';
import { LmsAdminService } from '../../services/lmsAdminService';
import { LiveTest, LiveTestSubmission } from '../../models';
import { LmsLiveTestQuestion } from '../../models/lms';

export const LiveTestResultScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { user } = useAuth();
  const paramSubmission: LiveTestSubmission | undefined = route.params?.submission;
  const paramTest: LiveTest | undefined = route.params?.test;
  const { liveTests, loadLiveTests } = useLiveTest();

  const targetId = paramSubmission?.testId || paramTest?.id;

  const [submission, setSubmission] = useState<LiveTestSubmission | undefined>(paramSubmission);
  const [released, setReleased] = useState<boolean>(
    Boolean(route.params?.resultsReleased ?? paramTest?.isResultsPublished)
  );
  const [answerQuestions, setAnswerQuestions] = useState<LmsLiveTestQuestion[]>([]);

  const checkReleaseStatus = useCallback(async () => {
    invalidateCache(['lms:live_tests', 'lms:live_test_subs', 'lms:live_test_q', 'data:live_tests']);
    const lmsTests = await LmsAdminService.getLiveTests();
    const lmsMatch = lmsTests.find((t) => t.id === targetId);
    const isNowReleased = Boolean(
      lmsMatch?.answersReleased ??
        route.params?.resultsReleased ??
        paramTest?.isResultsPublished
    );
    setReleased(isNowReleased);

    if (targetId) {
      const latestMine = await LmsAdminService.hasUserSubmittedLiveTest(targetId, user);
      if (latestMine) {
        setSubmission({
          id: latestMine.id,
          testId: latestMine.testId,
          studentName: latestMine.studentName,
          phoneNumber: latestMine.phoneNumber,
          marksObtained: latestMine.marksObtained,
          totalMarks: latestMine.totalQuestions,
          correctCount: latestMine.correctCount,
          wrongCount: latestMine.wrongCount,
          skippedCount: Math.max(0, latestMine.totalQuestions - latestMine.attemptedCount),
          percentage: latestMine.percentage,
          rank: latestMine.rank ?? 1,
          answers: latestMine.answers,
          submittedAt: latestMine.submittedAt,
        });
      }
      if (isNowReleased) {
        const qs = await LmsAdminService.getLiveTestQuestions(targetId);
        setAnswerQuestions(qs);
      }
    }
    await loadLiveTests();
  }, [targetId, user?.id, user?.email, user?.phoneNumber]);

  useEffect(() => {
    const matched = liveTests.find((t) => t.id === targetId);
    if (matched) {
      const isNowReleased = Boolean(matched.isResultsPublished);
      setReleased(isNowReleased);
      if (isNowReleased && targetId && answerQuestions.length === 0) {
        LmsAdminService.getLiveTestQuestions(targetId).then(setAnswerQuestions);
      }
    }
  }, [liveTests, targetId]);

  useEffect(() => {
    checkReleaseStatus();
    return DataSync.subscribe((topic) => {
      if (topic === 'all' || topic === 'liveTests') {
        checkReleaseStatus();
      }
    });
  }, [checkReleaseStatus]);

  const attemptedCount =
    (submission?.correctCount ?? 0) + (submission?.wrongCount ?? 0);

  return (
    <View style={AppStyles.screenContainer}>
      <TenaliTopAppBar title="Test Scorecard" showBack />
      <ScrollView contentContainerStyle={styles.scroll}>
        {released ? (
          <>
            <View style={[AppStyles.card, styles.hero]}>
              <Ionicons name="trophy" size={54} color={AppColors.goldBorder} />
              <Text style={styles.title}>Live Test Results</Text>
              <Text style={styles.score}>
                {submission?.marksObtained ?? 0} / {submission?.totalMarks ?? 0}
              </Text>
              <Text style={styles.percent}>
                {(submission?.percentage ?? 0).toFixed(1)}% Accuracy
              </Text>
            </View>

            <View style={styles.grid}>
              <StatBox
                label="Correct"
                value={submission?.correctCount ?? 0}
                color={AppColors.successGreen}
              />
              <StatBox
                label="Wrong"
                value={submission?.wrongCount ?? 0}
                color={AppColors.errorRed}
              />
              <StatBox
                label="Skipped"
                value={submission?.skippedCount ?? 0}
                color={AppColors.textSecondary}
              />
              <StatBox
                label="Rank"
                value={`#${submission?.rank ?? 1}`}
                color={AppColors.primaryNavy}
              />
            </View>

            {answerQuestions.length > 0 && (
              <View style={styles.answerSection}>
                <Text style={styles.sectionTitle}>Answer Key & Solutions</Text>
                {answerQuestions.map((q, idx) => {
                  const chosen = submission?.answers?.[q.id]?.toUpperCase() || null;
                  const correct = q.correctOption?.toUpperCase() || null;
                  const isCorrect = Boolean(chosen && correct && chosen === correct);
                  const isSkipped = !chosen;
                  const options: Array<{ key: 'A' | 'B' | 'C' | 'D'; text: string }> = [
                    { key: 'A', text: q.optionA },
                    { key: 'B', text: q.optionB },
                    { key: 'C', text: q.optionC },
                    { key: 'D', text: q.optionD },
                  ];

                  return (
                    <View key={q.id} style={[AppStyles.card, styles.qCard]}>
                      <View style={styles.qHeader}>
                        <Text style={styles.qNum}>Q{idx + 1}</Text>
                        <View
                          style={[
                            styles.qBadge,
                            {
                              backgroundColor: isSkipped
                                ? AppColors.surfaceCream
                                : isCorrect
                                  ? AppColors.successGreenBg
                                  : '#FEE2E2',
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.qBadgeText,
                              {
                                color: isSkipped
                                  ? AppColors.textSecondary
                                  : isCorrect
                                    ? AppColors.successGreen
                                    : AppColors.errorRed,
                              },
                            ]}
                          >
                            {isSkipped ? 'Skipped' : isCorrect ? 'Correct' : 'Wrong'}
                          </Text>
                        </View>
                      </View>

                      <Text style={styles.qText}>{q.questionText}</Text>

                      <View style={styles.optsWrap}>
                        {options.map((opt) => {
                          const isOptCorrect = correct === opt.key;
                          const isOptChosen = chosen === opt.key;
                          const isOptWrong = isOptChosen && !isOptCorrect;

                          return (
                            <View
                              key={opt.key}
                              style={[
                                styles.optRow,
                                isOptCorrect && styles.optCorrect,
                                isOptWrong && styles.optWrong,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.optKey,
                                  isOptCorrect && { color: AppColors.successGreen },
                                  isOptWrong && { color: AppColors.errorRed },
                                ]}
                              >
                                {opt.key}.
                              </Text>
                              <Text style={styles.optText}>{opt.text}</Text>
                              {isOptCorrect && (
                                <Ionicons
                                  name="checkmark-circle"
                                  size={18}
                                  color={AppColors.successGreen}
                                />
                              )}
                              {isOptWrong && (
                                <Ionicons
                                  name="close-circle"
                                  size={18}
                                  color={AppColors.errorRed}
                                />
                              )}
                            </View>
                          );
                        })}
                      </View>

                      {Boolean(q.explanation) && (
                        <View style={styles.expBox}>
                          <Text style={styles.expLabel}>Explanation:</Text>
                          <Text style={styles.expText}>{q.explanation}</Text>
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            )}
          </>
        ) : (
          <>
            <View style={[AppStyles.card, styles.hero]}>
              <Ionicons name="checkmark-circle" size={54} color={AppColors.successGreen} />
              <Text style={styles.title}>Test Submitted Successfully!</Text>
              <Text style={styles.pendingNote}>
                Results & answers are currently hidden. Your marks, accuracy, correct/wrong counts, and rank will appear once the Administrator reveals the results.
              </Text>
            </View>

            <View style={styles.grid}>
              <StatBox
                label="Total Questions"
                value={submission?.totalMarks ?? 0}
                color={AppColors.primaryNavy}
              />
              <StatBox
                label="Attempted"
                value={attemptedCount}
                color={AppColors.goldBorder}
              />
              <StatBox
                label="Skipped"
                value={submission?.skippedCount ?? 0}
                color={AppColors.textSecondary}
              />
              <StatBox
                label="Result Status"
                value="Pending"
                color={AppColors.secondaryMaroon}
              />
            </View>
          </>
        )}

        <TouchableOpacity
          style={AppStyles.navyButton}
          onPress={() => navigation.navigate('MainNav')}
        >
          <Text style={AppStyles.primaryButtonText}>Back to Dashboard</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
};

const StatBox: React.FC<{ label: string; value: string | number; color: string }> = ({
  label,
  value,
  color,
}) => (
  <View style={[AppStyles.card, styles.statBox]}>
    <Text style={[styles.statVal, { color }]}>{value}</Text>
    <Text style={styles.statLbl}>{label}</Text>
  </View>
);

const styles = StyleSheet.create({
  scroll: { padding: 16, gap: 16 },
  hero: { padding: 24, alignItems: 'center', gap: 8 },
  title: { fontSize: 18, fontWeight: '600', color: AppColors.primaryNavy, textAlign: 'center' },
  pendingNote: {
    fontSize: 13,
    color: AppColors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 4,
  },
  score: { fontSize: 34, fontWeight: '600', color: AppColors.secondaryMaroon },
  percent: { fontSize: 14, fontWeight: '500', color: AppColors.successGreen },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  statBox: { width: '48%', padding: 16, alignItems: 'center', gap: 4 },
  statVal: { fontSize: 22, fontWeight: '600' },
  statLbl: { fontSize: 12, fontWeight: '500', color: AppColors.textSecondary },
  answerSection: { gap: 12, marginTop: 4 },
  sectionTitle: { fontSize: 17, fontWeight: '600', color: AppColors.primaryNavy },
  qCard: { padding: 14, gap: 10 },
  qHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  qNum: { fontSize: 13, fontWeight: '600', color: AppColors.primaryNavy },
  qBadge: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 8 },
  qBadgeText: { fontSize: 11, fontWeight: '600' },
  qText: { fontSize: 14, fontWeight: '500', color: AppColors.textPrimary, lineHeight: 20 },
  optsWrap: { gap: 6 },
  optRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: AppColors.surfaceWhite,
  },
  optCorrect: {
    borderColor: AppColors.successGreen,
    backgroundColor: AppColors.successGreenBg,
  },
  optWrong: {
    borderColor: AppColors.errorRed,
    backgroundColor: '#FEF2F2',
  },
  optKey: { fontSize: 13, fontWeight: '600', color: AppColors.textSecondary },
  optText: { flex: 1, fontSize: 13, color: AppColors.textPrimary },
  expBox: {
    backgroundColor: AppColors.surfaceCream,
    borderRadius: 8,
    padding: 10,
    gap: 2,
  },
  expLabel: { fontSize: 11, fontWeight: '600', color: AppColors.primaryNavy },
  expText: { fontSize: 12, color: AppColors.textSecondary, lineHeight: 18 },
});
