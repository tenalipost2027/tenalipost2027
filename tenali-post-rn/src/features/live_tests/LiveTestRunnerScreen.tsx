import React, { useEffect, useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { AppColors, AppStyles } from '../../core/theme';
import { TenaliTopAppBar } from '../../shared/TenaliTopAppBar';
import { useLiveTest } from '../../providers/LiveTestContext';
import { useAuth } from '../../providers/AuthContext';
import { StreakService } from '../../services/streakService';
import { getOptionText } from '../../models';

export const LiveTestRunnerScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const { user } = useAuth();
  const {
    currentTest,
    questions,
    currentIndex,
    currentQuestion,
    selectedAnswers,
    formattedTimeRemaining,
    selectOption,
    clearOption,
    goToQuestion,
    nextQuestion,
    previousQuestion,
    submitTest,
    errorMessage,
  } = useLiveTest();

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [visitedIndices, setVisitedIndices] = useState<Set<number>>(() => new Set([0]));

  useEffect(() => {
    setVisitedIndices((prev) => {
      if (prev.has(currentIndex)) return prev;
      const next = new Set(prev);
      next.add(currentIndex);
      return next;
    });
  }, [currentIndex]);

  const attemptedCount = questions.filter((q) => Boolean(selectedAnswers[q.id])).length;
  const skippedCount = questions.filter(
    (q, idx) => !selectedAnswers[q.id] && visitedIndices.has(idx) && idx !== currentIndex
  ).length;
  const notAttemptedCount = Math.max(0, questions.length - attemptedCount - skippedCount);

  const confirmSubmit = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const sub = await submitTest(
        user?.fullName || 'Candidate',
        user?.phoneNumber || '0000000000'
      );
      setSubmitModalOpen(false);
      if (sub) {
        StreakService.recordPractice(user?.id);
        navigation.replace('LiveTestResult', {
          submission: sub,
          test: currentTest,
          resultsReleased: Boolean(currentTest?.isResultsPublished),
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (!currentQuestion) {
    return (
      <View style={AppStyles.screenContainer}>
        <TenaliTopAppBar title={currentTest?.title || 'Live Test'} showBack />
        <View style={styles.center}>
          <Text style={styles.emptyText}>{errorMessage || 'No questions loaded for this test.'}</Text>
        </View>
      </View>
    );
  }

  const options = ['A', 'B', 'C', 'D'] as const;
  const chosen = selectedAnswers[currentQuestion.id];

  return (
    <View style={AppStyles.screenContainer}>
      <TenaliTopAppBar
        title={currentTest?.title || 'Live Test'}
        showBack
        rightAction={
          <View style={styles.timerPill}>
            <Text style={styles.timerText}>{formattedTimeRemaining}</Text>
          </View>
        }
      />

      {errorMessage && <Text accessibilityRole="alert" style={{ color: AppColors.errorRed, padding: 14 }}>{errorMessage}</Text>}
      <View style={styles.progressBar}>
        <Text style={styles.progressText}>
          Q{currentIndex + 1} / {questions.length} • {attemptedCount} Attempted
        </Text>
        <TouchableOpacity onPress={() => setSubmitModalOpen(true)} style={styles.submitMini}>
          <Text style={styles.submitMiniText}>Submit Test</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={[AppStyles.card, styles.qCard]}>
          <Text style={styles.qLabel}>
            QUESTION {currentIndex + 1} OF {questions.length}
          </Text>
          <Text style={styles.qText}>{currentQuestion.questionText}</Text>
        </View>

        <View style={{ gap: 10 }}>
          {options.map((opt) => {
            const isSelected = chosen === opt;
            return (
              <TouchableOpacity
                key={opt}
                style={[
                  styles.optionCard,
                  isSelected && {
                    borderColor: AppColors.goldBorder,
                    backgroundColor: AppColors.goldGradientStart,
                  },
                ]}
                onPress={() => selectOption(currentQuestion.id, opt)}
              >
                <View style={[styles.optBadge, isSelected && { backgroundColor: AppColors.primaryNavy }]}>
                  <Text style={[styles.optBadgeText, isSelected && { color: '#fff' }]}>
                    {opt}
                  </Text>
                </View>
                <Text style={styles.optText}>{getOptionText(currentQuestion, opt)}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {chosen && (
          <TouchableOpacity
            style={styles.clearBtn}
            onPress={() => clearOption(currentQuestion.id)}
          >
            <Text style={styles.clearText}>Clear Response</Text>
          </TouchableOpacity>
        )}
      </ScrollView>

      <View style={styles.navBar}>
        <TouchableOpacity
          style={[styles.navGhostBtn, currentIndex === 0 && { opacity: 0.4 }]}
          onPress={previousQuestion}
          disabled={currentIndex === 0}
        >
          <Text style={styles.navGhostText}>← Prev</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.paletteBtn}
          onPress={() => setPaletteOpen(true)}
        >
          <Ionicons name="grid-outline" size={16} color={AppColors.primaryNavy} />
          <Text style={styles.paletteBtnText}>Palette</Text>
        </TouchableOpacity>

        {currentIndex < questions.length - 1 ? (
          <TouchableOpacity style={styles.navNextBtn} onPress={nextQuestion}>
            <Text style={styles.navNextText}>{chosen ? 'Next →' : 'Skip →'}</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={styles.navNextBtn} onPress={() => setSubmitModalOpen(true)}>
            <Text style={styles.navNextText}>Submit ✓</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Question Palette Modal (Sequence, Attempted, Skipped, Not Attempted) */}
      <Modal visible={paletteOpen} transparent animationType="slide">
        <View style={styles.sheetBackdrop}>
          <View style={styles.sheetCard}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>
                All Questions ({questions.length})
              </Text>
              <TouchableOpacity style={styles.closeBtn} onPress={() => setPaletteOpen(false)}>
                <Ionicons name="close" size={18} color={AppColors.primaryNavy} />
              </TouchableOpacity>
            </View>

            <View style={styles.legendRow}>
              <View style={styles.legendItem}>
                <View style={[styles.dot, { backgroundColor: AppColors.successGreen }]} />
                <Text style={styles.legendText}>Attempted ({attemptedCount})</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.dot, { backgroundColor: AppColors.warningAmber }]} />
                <Text style={styles.legendText}>Skipped ({skippedCount})</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.dot, { backgroundColor: AppColors.textMuted }]} />
                <Text style={styles.legendText}>Not Attempted ({notAttemptedCount})</Text>
              </View>
            </View>

            <ScrollView style={{ maxHeight: 280 }}>
              <View style={styles.paletteGrid}>
                {questions.map((q, idx) => {
                  const isAttempted = Boolean(selectedAnswers[q.id]);
                  const isSkipped = !isAttempted && visitedIndices.has(idx) && idx !== currentIndex;
                  const isCurrent = idx === currentIndex;

                  return (
                    <TouchableOpacity
                      key={q.id || idx}
                      style={[
                        styles.gridCell,
                        isAttempted && {
                          backgroundColor: AppColors.successGreenBg,
                          borderColor: AppColors.successGreen,
                        },
                        isSkipped && {
                          backgroundColor: '#FEF3C7',
                          borderColor: AppColors.warningAmber,
                        },
                        isCurrent && {
                          borderColor: AppColors.secondaryMaroon,
                          borderWidth: 2,
                        },
                      ]}
                      onPress={() => {
                        goToQuestion(idx);
                        setPaletteOpen(false);
                      }}
                    >
                      <Text
                        style={[
                          styles.gridCellText,
                          isAttempted && { color: AppColors.successGreen },
                          isSkipped && { color: '#B45309' },
                          isCurrent && { color: AppColors.primaryNavy, fontWeight: '600' },
                        ]}
                      >
                        {idx + 1}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>

            <TouchableOpacity
              style={styles.submitFullBtn}
              onPress={() => {
                setPaletteOpen(false);
                setSubmitModalOpen(true);
              }}
            >
              <Ionicons name="paper-plane-outline" size={16} color="#fff" />
              <Text style={styles.submitFullText}>
                Review & Submit Test ({attemptedCount}/{questions.length})
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Review & Submit Confirmation Modal (works on Web + Mobile) */}
      <Modal visible={submitModalOpen} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Submit Live Test?</Text>
            <Text style={styles.modalSub}>{currentTest?.title}</Text>

            <View style={styles.summaryStatsRow}>
              <View style={[styles.statPill, { backgroundColor: AppColors.successGreenBg }]}>
                <Text style={[styles.statVal, { color: AppColors.successGreen }]}>{attemptedCount}</Text>
                <Text style={styles.statLbl}>Attempted</Text>
              </View>
              <View style={[styles.statPill, { backgroundColor: '#FEF3C7' }]}>
                <Text style={[styles.statVal, { color: '#B45309' }]}>{skippedCount}</Text>
                <Text style={styles.statLbl}>Skipped</Text>
              </View>
              <View style={[styles.statPill, { backgroundColor: AppColors.surfaceCream }]}>
                <Text style={[styles.statVal, { color: AppColors.textSecondary }]}>{notAttemptedCount}</Text>
                <Text style={styles.statLbl}>Not Attempted</Text>
              </View>
            </View>

            <View style={styles.modalBtns}>
              <TouchableOpacity
                style={[AppStyles.outlinedButton, { flex: 1 }]}
                onPress={() => setSubmitModalOpen(false)}
                disabled={submitting}
              >
                <Text style={AppStyles.outlinedButtonText}>Back to Test</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[AppStyles.primaryButton, { flex: 1 }]}
                onPress={confirmSubmit}
                disabled={submitting}
              >
                <Text style={AppStyles.primaryButtonText}>
                  {submitting ? 'Submitting...' : 'Confirm Submit'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  emptyText: { fontSize: 14, color: AppColors.textMuted },
  timerPill: {
    backgroundColor: AppColors.secondaryMaroon,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  timerText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  progressBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: AppColors.surfaceWarmWhite,
    borderBottomWidth: 1,
    borderBottomColor: AppColors.borderSubtle,
  },
  progressText: { fontSize: 13, fontWeight: '600', color: AppColors.primaryNavy },
  submitMini: {
    backgroundColor: AppColors.successGreen,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  submitMiniText: { color: '#fff', fontSize: 12, fontWeight: '500' },
  scroll: { padding: 16, gap: 14 },
  qCard: { padding: 16, gap: 8 },
  qLabel: { fontSize: 11, fontWeight: '600', color: AppColors.secondaryMaroon },
  qText: { fontSize: 16, fontWeight: '500', color: AppColors.textPrimary, lineHeight: 23 },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: AppColors.borderSubtle,
    backgroundColor: AppColors.surfaceWhite,
  },
  optBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: AppColors.surfaceCream,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optBadgeText: { fontSize: 13, fontWeight: '600', color: AppColors.primaryNavy },
  optText: { flex: 1, fontSize: 14, fontWeight: '500', color: AppColors.textPrimary },
  clearBtn: { alignSelf: 'flex-end', padding: 6 },
  clearText: { fontSize: 12, fontWeight: '500', color: AppColors.secondaryMaroon },
  navBar: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: AppColors.surfaceWhite,
    borderTopWidth: 1,
    borderTopColor: AppColors.borderSubtle,
  },
  navGhostBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: AppColors.borderSubtle,
    alignItems: 'center',
  },
  navGhostText: { fontSize: 13, fontWeight: '500', color: AppColors.textSecondary },
  paletteBtn: {
    flex: 1.1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: AppColors.goldBorder,
    backgroundColor: AppColors.goldGradientStart,
  },
  paletteBtnText: { fontSize: 13, fontWeight: '600', color: AppColors.primaryNavy },
  navNextBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: AppColors.secondaryMaroon,
    alignItems: 'center',
  },
  navNextText: { fontSize: 13, fontWeight: '600', color: AppColors.surfaceWhite },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  sheetCard: {
    backgroundColor: AppColors.surfaceWhite,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 18,
    gap: 14,
  },
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: AppColors.borderSubtle,
    alignSelf: 'center',
  },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sheetTitle: { fontSize: 16, fontWeight: '600', color: AppColors.primaryNavy },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: AppColors.surfaceCream,
    alignItems: 'center',
    justifyContent: 'center',
  },
  legendRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 12, color: AppColors.textSecondary },
  paletteGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingVertical: 4 },
  gridCell: {
    width: 48,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: AppColors.borderSubtle,
    backgroundColor: AppColors.surfaceCream,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridCellText: { fontSize: 14, fontWeight: '500', color: AppColors.textPrimary },
  submitFullBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: AppColors.primaryNavy,
    paddingVertical: 14,
    borderRadius: 12,
  },
  submitFullText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: AppColors.surfaceWhite,
    borderRadius: 18,
    padding: 20,
    gap: 14,
  },
  modalTitle: { fontSize: 18, fontWeight: '600', color: AppColors.primaryNavy, textAlign: 'center' },
  modalSub: { fontSize: 13, color: AppColors.textSecondary, textAlign: 'center' },
  summaryStatsRow: { flexDirection: 'row', gap: 8 },
  statPill: { flex: 1, borderRadius: 12, padding: 12, alignItems: 'center', gap: 4 },
  statVal: { fontSize: 18, fontWeight: '600' },
  statLbl: { fontSize: 11, color: AppColors.textSecondary, textAlign: 'center' },
  modalBtns: { flexDirection: 'row', gap: 10, marginTop: 4 },
});
