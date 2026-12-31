import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { QuestionPalette } from '../../shared/QuestionPalette';
import { AppColors, AppStyles } from '../../core/theme';
import { useMcq } from '../../providers/McqContext';
import { useAuth } from '../../providers/AuthContext';
import { StreakService } from '../../services/streakService';
import { getOptionText } from '../../models';
import { SafeAreaView } from 'react-native-safe-area-context';

export const McqPracticeScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const topicName: string | undefined = route.params?.topicName;
  const mediumLabel: string | undefined = route.params?.mediumLabel;

  const {
    questions,
    currentIndex,
    currentQuestion,
    selectedChapter,
    selectedLanguage,
    selectedOptionForCurrent,
    isCurrentLocked,
    correctAnswersCount,
    wrongAnswersCount,
    userAnswers,
    isLoading,
    chooseOption,
    nextQuestion,
    previousQuestion,
    goToQuestion,
    resetPractice,
  } = useMcq();

  const { user } = useAuth();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);

  const answeredCount = Object.keys(userAnswers).length;

  const openSummary = () => {
    setPaletteOpen(false);
    setSummaryOpen(true);
    if (answeredCount > 0) {
      StreakService.recordPractice(user?.id);
    }
  };

  if (isLoading) {
    return (
      <View style={[AppStyles.screenContainer, styles.center]}>
        <ActivityIndicator size="large" color={AppColors.primaryNavy} />
      </View>
    );
  }

  if (!currentQuestion) {
    return (
      <SafeAreaView style={AppStyles.screenContainer}>
        <View style={styles.topBar}>
          <TouchableOpacity style={styles.backIconBtn} onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={20} color={AppColors.primaryNavy} />
          </TouchableOpacity>
          <Text style={styles.topTitle} numberOfLines={1}>
            {selectedChapter?.title || 'MCQ Practice'}
          </Text>
        </View>
        <View style={styles.center}>
          <Ionicons name="help-circle-outline" size={52} color={AppColors.textMuted} />
          <Text style={styles.emptyTitle}>No Questions Found</Text>
          <Text style={styles.emptySub}>
            Try switching medium or ask the administrator to publish questions for this chapter.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  const options = ['A', 'B', 'C', 'D'] as const;
  const correctKey = (currentQuestion.correctOption || '').toUpperCase();
  const progressPct = questions.length > 0 ? ((currentIndex + 1) / questions.length) * 100 : 0;
  const accuracy = answeredCount > 0 ? Math.round((correctAnswersCount / answeredCount) * 100) : 0;

  return (
    <SafeAreaView style={AppStyles.screenContainer}>
      {/* Top Bar matching reference UI */}
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.backIconBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color={AppColors.primaryNavy} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.topTitle} numberOfLines={1}>
            {(topicName || selectedChapter?.title || 'TENALI EXAMS').toUpperCase()}
          </Text>
          <Text style={styles.topSub} numberOfLines={1}>
            {(mediumLabel || selectedLanguage).toUpperCase()} • Q {currentIndex + 1}/{questions.length}
          </Text>
        </View>
        <View style={styles.answeredPill}>
          <Text style={styles.answeredGreen}>{answeredCount}</Text>
          <Text style={styles.answeredRest}> / {questions.length} answered</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={[AppStyles.card, styles.qCard]}>
          <View style={styles.qMetaRow}>
            <Text style={styles.qNumber}>
              QUESTION {currentIndex + 1} OF {questions.length}
            </Text>
            <Text style={styles.qRef}>
              Ref: Q{String(currentQuestion.questionNumber || currentIndex + 1).padStart(3, '0')}
            </Text>
          </View>

          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
          </View>

          <Text style={styles.qText}>{currentQuestion.questionText}</Text>

          <View style={{ gap: 10, marginTop: 6 }}>
            {options.map((opt) => {
              const text = getOptionText(currentQuestion, opt);
              const isSelected = selectedOptionForCurrent === opt;
              const isCorrect = correctKey === opt;

              let bg: string = AppColors.surfaceWhite;
              let border: string = AppColors.borderSubtle;
              if (isCurrentLocked) {
                if (isCorrect) {
                  bg = AppColors.successGreenBg;
                  border = AppColors.successGreen;
                } else if (isSelected) {
                  bg = AppColors.errorRedBg;
                  border = AppColors.errorRed;
                }
              } else if (isSelected) {
                border = AppColors.primaryNavy;
              }

              return (
                <TouchableOpacity
                  key={opt}
                  style={[styles.optionCard, { backgroundColor: bg, borderColor: border }]}
                  onPress={() => chooseOption(opt)}
                  disabled={isCurrentLocked}
                >
                  <View
                    style={[
                      styles.optBadge,
                      isCurrentLocked && isCorrect && { backgroundColor: AppColors.successGreen, borderColor: AppColors.successGreen },
                      isCurrentLocked && isSelected && !isCorrect && { backgroundColor: AppColors.errorRed, borderColor: AppColors.errorRed },
                    ]}
                  >
                    <Text
                      style={[
                        styles.optBadgeText,
                        isCurrentLocked && (isCorrect || isSelected) && { color: '#fff' },
                      ]}
                    >
                      {opt}
                    </Text>
                  </View>
                  <Text style={styles.optText}>{text}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {isCurrentLocked && (currentQuestion.explanation || currentQuestion.postalRuleRef) && (
          <View style={[AppStyles.card, styles.expCard]}>
            <Text style={styles.expTitle}>Explanation & Reference</Text>
            {!!currentQuestion.explanation && (
              <Text style={styles.expText}>{currentQuestion.explanation}</Text>
            )}
            {!!currentQuestion.postalRuleRef && (
              <Text style={styles.ruleRef}>Ref: {currentQuestion.postalRuleRef}</Text>
            )}
          </View>
        )}
      </ScrollView>

      {/* Bottom Sticky Bar matching reference UI */}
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
            <Text style={styles.navNextText}>
              {isCurrentLocked ? 'Next →' : 'Skip →'}
            </Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={styles.navNextBtn} onPress={openSummary}>
            <Text style={styles.navNextText}>Finish ✓</Text>
          </TouchableOpacity>
        )}
      </View>

      <QuestionPalette
        visible={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        total={questions.length}
        title="Questions"
        subtitle={`${answeredCount}/${questions.length} answered`}
        answered={answeredCount}
        legend={[
          { color: AppColors.successGreen, label: 'Correct' },
          { color: AppColors.errorRed, label: 'Incorrect' },
          { color: AppColors.goldBorder, label: 'Current' },
          { color: AppColors.textMuted, label: 'Pending' },
        ]}
        onReview={openSummary}
      >
        {questions.map((q, idx) => {
          const chosen = userAnswers[idx];
          const isCurrent = idx === currentIndex;
          const isCorrect =
            chosen && chosen.toUpperCase() === (q.correctOption || '').toUpperCase();
          const isWrong = chosen && !isCorrect;

          return (
            <TouchableOpacity
              key={q.id || idx}
              style={[
                styles.gridCell,
                isCorrect && { backgroundColor: AppColors.successGreenBg, borderColor: AppColors.successGreen },
                isWrong && { backgroundColor: AppColors.errorRedBg, borderColor: AppColors.errorRed },
                isCurrent && { borderColor: AppColors.goldBorder, borderWidth: 2 },
              ]}
              onPress={() => {
                goToQuestion(idx);
                setPaletteOpen(false);
              }}
            >
              <Text
                style={[
                  styles.gridCellText,
                  isCorrect && { color: AppColors.successGreen },
                  isWrong && { color: AppColors.errorRed },
                  isCurrent && { color: AppColors.primaryNavy, fontWeight: '600' },
                ]}
              >
                {idx + 1}
              </Text>
            </TouchableOpacity>
          );
        })}
      </QuestionPalette>

      {/* Test Summary Modal */}
      <Modal visible={summaryOpen} transparent animationType="fade">
        <View style={styles.summaryBackdrop}>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryTitle}>Practice Summary</Text>
            <Text style={styles.summarySub}>{selectedChapter?.title}</Text>
            <View style={styles.summaryGrid}>
              <View style={styles.summaryStat}>
                <Text style={styles.statNum}>{questions.length}</Text>
                <Text style={styles.statLbl}>Total</Text>
              </View>
              <View style={styles.summaryStat}>
                <Text style={[styles.statNum, { color: AppColors.primaryNavy }]}>{answeredCount}</Text>
                <Text style={styles.statLbl}>Attempted</Text>
              </View>
              <View style={styles.summaryStat}>
                <Text style={[styles.statNum, { color: AppColors.successGreen }]}>{correctAnswersCount}</Text>
                <Text style={styles.statLbl}>Correct</Text>
              </View>
              <View style={styles.summaryStat}>
                <Text style={[styles.statNum, { color: AppColors.errorRed }]}>{wrongAnswersCount}</Text>
                <Text style={styles.statLbl}>Wrong</Text>
              </View>
              <View style={styles.summaryStat}>
                <Text style={[styles.statNum, { color: AppColors.goldBorder }]}>{accuracy}%</Text>
                <Text style={styles.statLbl}>Accuracy</Text>
              </View>
            </View>
            <View style={styles.summaryBtns}>
              <TouchableOpacity
                style={[AppStyles.navyButton, { width: '100%', minHeight: 46 }]}
                onPress={() => setSummaryOpen(false)}
              >
                <Text style={{ color: '#fff', fontWeight: '600' }}>Continue</Text>
              </TouchableOpacity>
              <View style={styles.summaryBtnRow}>
                <TouchableOpacity
                  style={[AppStyles.outlinedButton, { flex: 1, minHeight: 44 }]}
                  onPress={() => {
                    resetPractice();
                    setSummaryOpen(false);
                  }}
                >
                  <Text style={AppStyles.outlinedButtonText}>Restart</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[AppStyles.outlinedButton, { flex: 1, minHeight: 44 }]}
                  onPress={() => {
                    setSummaryOpen(false);
                    navigation.navigate('MainNav');
                  }}
                >
                  <Text style={AppStyles.outlinedButtonText}>Home</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 10 },
  emptyTitle: { fontSize: 17, fontWeight: '600', color: AppColors.primaryNavy },
  emptySub: { fontSize: 13, color: AppColors.textSecondary, textAlign: 'center' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: AppColors.surfaceWhite,
    borderBottomWidth: 1,
    borderBottomColor: AppColors.borderSubtle,
  },
  backIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: AppColors.surfaceCream,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: { fontSize: 14, fontWeight: '600', color: AppColors.primaryNavy },
  topSub: { fontSize: 11, color: AppColors.textSecondary, marginTop: 1 },
  answeredPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: AppColors.surfaceCream,
  },
  answeredGreen: { fontSize: 12, fontWeight: '600', color: AppColors.successGreen },
  answeredRest: { fontSize: 12, color: AppColors.textSecondary },
  scroll: { padding: 14, gap: 14, paddingBottom: 32 },
  qCard: { padding: 16, gap: 12 },
  qMetaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  qNumber: { fontSize: 11, fontWeight: '600', color: AppColors.secondaryMaroon },
  qRef: { fontSize: 11, color: AppColors.textMuted },
  progressTrack: {
    height: 4,
    borderRadius: 4,
    backgroundColor: AppColors.surfaceCream,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', backgroundColor: AppColors.secondaryMaroon, borderRadius: 4 },
  qText: { fontSize: 16, fontWeight: '500', color: AppColors.textPrimary, lineHeight: 24 },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  optBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: AppColors.borderSubtle,
    backgroundColor: AppColors.surfaceWhite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optBadgeText: { fontSize: 12, fontWeight: '600', color: AppColors.textSecondary },
  optText: { flex: 1, fontSize: 14, fontWeight: '400', color: AppColors.textPrimary, lineHeight: 20 },
  expCard: { padding: 14, backgroundColor: '#FFFBEB', borderColor: AppColors.goldBorder, gap: 6 },
  expTitle: { fontSize: 13, fontWeight: '600', color: AppColors.primaryNavy },
  expText: { fontSize: 13, color: AppColors.textSecondary, lineHeight: 19 },
  ruleRef: { fontSize: 12, fontWeight: '500', color: AppColors.secondaryMaroon },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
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
  summaryBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  summaryCard: {
    backgroundColor: AppColors.surfaceWhite,
    borderRadius: 18,
    padding: 20,
    gap: 12,
  },
  summaryTitle: { fontSize: 18, fontWeight: '600', color: AppColors.primaryNavy, textAlign: 'center' },
  summarySub: { fontSize: 13, color: AppColors.textSecondary, textAlign: 'center' },
  summaryGrid: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 10, flexWrap: 'wrap', rowGap: 10 },
  summaryStat: { alignItems: 'center', gap: 4 },
  statNum: { fontSize: 20, fontWeight: '600', color: AppColors.primaryNavy },
  statLbl: { fontSize: 12, color: AppColors.textSecondary },
  summaryBtns: { gap: 10, marginTop: 4 },
  summaryBtnRow: { flexDirection: 'row', gap: 10 },
});
