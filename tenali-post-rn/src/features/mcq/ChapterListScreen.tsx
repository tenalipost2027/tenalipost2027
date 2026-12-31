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
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { AppColors, AppStyles } from '../../core/theme';
import { DataSync } from '../../core/utils/dataSync';
import { TenaliTopAppBar } from '../../shared/TenaliTopAppBar';
import { useMcq } from '../../providers/McqContext';
import { useLmsAdmin } from '../../providers/LmsAdminContext';
import { Chapter, Exam } from '../../models';
import { McqMedium, McqQuestionSet, McqTopic } from '../../models/lms';

const MEDIUM_ICON_PALETTES = [
  { bg: '#FAF2DC', icon: AppColors.goldBorder },
  { bg: '#ECFDF5', icon: AppColors.successGreen },
  { bg: '#FEF2F2', icon: AppColors.secondaryMaroon },
  { bg: '#F1F5F9', icon: AppColors.primaryNavy },
];

export const ChapterListScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const rootExam: Exam | undefined = route.params?.exam;

  const { chapters, isLoading, selectExam, selectChapterAndLanguage } = useMcq();
  const {
    topics,
    mediums,
    loadTopics,
    getQuestionSetsForChapters,
  } = useLmsAdmin();

  const [currentTopicId, setCurrentTopicId] = useState<string | null>(rootExam?.id ?? null);
  const [selectedChapter, setSelectedChapter] = useState<Chapter | null>(null);
  const [setsByChapter, setSetsByChapter] = useState<Record<string, McqQuestionSet[]>>({});

  useEffect(() => {
    setCurrentTopicId(rootExam?.id ?? null);
    setSelectedChapter(null);
  }, [rootExam?.id]);

  const activeExam: Exam | undefined = useMemo(() => {
    if (!currentTopicId) return rootExam;
    const found = topics.find((t) => t.id === currentTopicId);
    if (!found) return rootExam;
    return {
      id: found.id,
      title: found.name,
      subtitle: found.description || found.category || 'Departmental MCQ Topic',
      code: 'TOPIC',
      totalChapters: found.chapterCount,
      totalQuestions: found.questionCount,
      iconName: 'school',
    };
  }, [currentTopicId, topics, rootExam]);

  const loadCurrentLevel = useCallback(async () => {
    await loadTopics(true);
    if (activeExam) {
      await selectExam(activeExam);
    }
  }, [activeExam?.id]);

  useFocusEffect(
    useCallback(() => {
      loadCurrentLevel();
    }, [loadCurrentLevel])
  );

  useFocusEffect(
    useCallback(() => {
      const hasNestedLevel = Boolean(selectedChapter) || currentTopicId !== (rootExam?.id ?? null);
      if (!hasNestedLevel) return undefined;
      const onBackPress = () => {
        if (selectedChapter) {
          setSelectedChapter(null);
        } else {
          const parentId = topics.find((topic) => topic.id === currentTopicId)?.parentId;
          setCurrentTopicId(parentId ?? rootExam?.id ?? null);
        }
        return true;
      };
      const subscription = BackHandler.addEventListener('hardwareBackPress', onBackPress);
      return () => subscription.remove();
    }, [selectedChapter, currentTopicId, rootExam, topics])
  );

  useEffect(() => {
    return DataSync.subscribe((topic) => {
      if (topic === 'all' || topic === 'mcq' || topic === 'exams') {
        loadCurrentLevel();
      }
    });
  }, [loadCurrentLevel]);

  useEffect(() => {
    let active = true;
    const ids = chapters.map((ch) => ch.id);
    if (ids.length === 0) {
      setSetsByChapter({});
      return () => { active = false; };
    }
    getQuestionSetsForChapters(ids, true)
      .then((grouped) => {
        if (active) setSetsByChapter(grouped);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [chapters]);

  const topicMap = useMemo(() => {
    const map = new Map<string, McqTopic>();
    for (const t of topics) map.set(t.id, t);
    return map;
  }, [topics]);

  const currentTopic = currentTopicId ? topicMap.get(currentTopicId) ?? null : null;

  const breadcrumbTrail = useMemo(() => {
    const trail: McqTopic[] = [];
    const seen = new Set<string>();
    let cursor = currentTopic;
    while (cursor && !seen.has(cursor.id)) {
      seen.add(cursor.id);
      trail.unshift(cursor);
      cursor = cursor.parentId ? topicMap.get(cursor.parentId) ?? null : null;
    }
    return trail;
  }, [currentTopic, topicMap]);

  const childFolders = useMemo(
    () => topics.filter((t) => (t.parentId ?? null) === (currentTopicId ?? null) && t.isPublished),
    [topics, currentTopicId]
  );

  const handleStartTest = async (chapter: Chapter, langCode: string, langLabel: string) => {
    await selectChapterAndLanguage(chapter, langCode);
    navigation.navigate('McqPractice', {
      chapter,
      topicName: activeExam?.title || 'Tenali Exams',
      mediumLabel: langLabel,
    });
  };

  const selectedChapterMediums = useMemo(() => {
    if (!selectedChapter) return [];
    const chSets = setsByChapter[selectedChapter.id] || [];
    const list: { code: string; label: string; count: number }[] = [];
    for (const s of chSets) {
      if (s.questionCount <= 0) continue;
      const med: McqMedium | undefined = mediums.find((m) => m.id === s.mediumId);
      if (med && !list.some((item) => item.code === med.code)) {
        list.push({
          code: med.code,
          label: med.displayName,
          count: s.questionCount,
        });
      }
    }
    if (list.length === 0 && selectedChapter.totalQuestions > 0) {
      list.push({
        code: 'en',
        label: 'English',
        count: selectedChapter.totalQuestions,
      });
    }
    return list;
  }, [selectedChapter, setsByChapter, mediums]);

  return (
    <View style={AppStyles.screenContainer}>
      <TenaliTopAppBar
        title={selectedChapter ? selectedChapter.title : activeExam?.title || 'Chapters'}
        showBack
      />

      {selectedChapter ? (
        <View style={styles.breadcrumbBar}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => setSelectedChapter(null)}
          >
            <Ionicons name="arrow-back" size={16} color={AppColors.primaryNavy} />
            <Text style={styles.backText}>All Chapters</Text>
          </TouchableOpacity>
          <Ionicons name="chevron-forward" size={14} color={AppColors.textMuted} />
          <Text style={styles.breadcrumbActive} numberOfLines={1}>
            Select Medium
          </Text>
        </View>
      ) : (
        breadcrumbTrail.length > 1 && (
          <View style={styles.breadcrumbBar}>
            <TouchableOpacity
              style={styles.backBtn}
              onPress={() => setCurrentTopicId(currentTopic?.parentId ?? rootExam?.id ?? null)}
            >
              <Ionicons name="arrow-back" size={16} color={AppColors.primaryNavy} />
              <Text style={styles.backText}>Back</Text>
            </TouchableOpacity>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ alignItems: 'center', gap: 6 }}>
              {breadcrumbTrail.map((crumb, idx) => (
                <React.Fragment key={crumb.id}>
                  {idx > 0 && <Ionicons name="chevron-forward" size={14} color={AppColors.textMuted} />}
                  <TouchableOpacity
                    disabled={idx === breadcrumbTrail.length - 1}
                    onPress={() => setCurrentTopicId(crumb.id)}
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
        )
      )}

      {selectedChapter ? (
        <ScrollView contentContainerStyle={styles.mediumList}>
          {selectedChapterMediums.map((m, idx) => {
            const palette = MEDIUM_ICON_PALETTES[idx % MEDIUM_ICON_PALETTES.length];
            return (
              <TouchableOpacity
                key={m.code}
                style={[AppStyles.card, styles.mediumCard]}
                onPress={() => handleStartTest(selectedChapter, m.code, m.label)}
              >
                <View style={styles.mediumTopRow}>
                  <View style={[styles.mediumIconBox, { backgroundColor: palette.bg }]}>
                    <Ionicons name="globe-outline" size={22} color={palette.icon} />
                  </View>
                  <View style={styles.publishedPill}>
                    <Text style={styles.publishedPillText}>Published</Text>
                  </View>
                </View>

                <Text style={styles.mediumTitle}>{m.label}</Text>

                <View style={styles.mediumFooterRow}>
                  <View style={styles.qCountWrap}>
                    <Ionicons name="help-circle-outline" size={16} color={AppColors.textSecondary} />
                    <Text style={styles.qCountText}>{m.count} Questions</Text>
                  </View>
                  <View style={styles.startLinkWrap}>
                    <Text style={styles.startLinkText}>Start Test</Text>
                    <Ionicons name="chevron-forward" size={16} color={AppColors.secondaryMaroon} />
                  </View>
                </View>
              </TouchableOpacity>
            );
          })}

          {selectedChapterMediums.length === 0 && (
            <View style={styles.center}>
              <Ionicons name="globe-outline" size={48} color={AppColors.textMuted} />
              <Text style={styles.emptyText}>
                No published question sets for this chapter yet.
              </Text>
            </View>
          )}
        </ScrollView>
      ) : isLoading && chapters.length === 0 && childFolders.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={AppColors.primaryNavy} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.list}>
          {childFolders.map((sub) => (
            <TouchableOpacity
              key={sub.id}
              style={[AppStyles.card, styles.card]}
              onPress={() => setCurrentTopicId(sub.id)}
            >
              <View style={styles.folderBox}>
                <Ionicons name="folder" size={22} color={AppColors.goldGradientEnd} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{sub.name}</Text>
                <Text style={styles.meta}>
                  {sub.chapterCount} Chapters • {sub.questionCount} Questions
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={AppColors.primaryNavy} />
            </TouchableOpacity>
          ))}

          {chapters.map((item) => {
            const chSets = setsByChapter[item.id] || [];
            const medCount = chSets.filter((s) => s.questionCount > 0).length;
            return (
              <TouchableOpacity
                key={item.id}
                style={[AppStyles.card, styles.card]}
                onPress={() => setSelectedChapter(item)}
              >
                <View style={styles.numBox}>
                  <Text style={styles.numText}>CH {item.chapterNumber}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.title}>{item.title}</Text>
                  {!!item.description && (
                    <Text style={styles.desc} numberOfLines={2}>
                      {item.description}
                    </Text>
                  )}
                  <Text style={styles.meta}>
                    {item.totalQuestions} Questions
                    {medCount > 0 ? ` • ${medCount} Medium${medCount === 1 ? '' : 's'}` : ''}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={AppColors.primaryNavy} />
              </TouchableOpacity>
            );
          })}

          {childFolders.length === 0 && chapters.length === 0 && (
            <View style={styles.center}>
              <Text style={styles.emptyText}>No chapters or subfolders available here yet.</Text>
            </View>
          )}
        </ScrollView>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 10 },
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
  list: { padding: 16, gap: 12 },
  card: { padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  folderBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: AppColors.primaryNavy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numBox: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: AppColors.surfaceCream,
    borderWidth: 1,
    borderColor: AppColors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numText: { fontSize: 12, fontWeight: '600', color: AppColors.primaryNavy },
  title: { fontSize: 15, fontWeight: '600', color: AppColors.primaryNavy },
  desc: { fontSize: 12, color: AppColors.textSecondary, marginTop: 2 },
  meta: { fontSize: 11, fontWeight: '500', color: AppColors.secondaryMaroon, marginTop: 4 },
  mediumList: { padding: 16, gap: 14 },
  mediumCard: { padding: 18, gap: 14 },
  mediumTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  mediumIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  publishedPill: {
    backgroundColor: AppColors.successGreenBg,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
  },
  publishedPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: AppColors.successGreen,
  },
  mediumTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: AppColors.primaryNavy,
  },
  mediumFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 2,
  },
  qCountWrap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  qCountText: { fontSize: 13, fontWeight: '500', color: AppColors.textSecondary },
  startLinkWrap: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  startLinkText: { fontSize: 13, fontWeight: '600', color: AppColors.secondaryMaroon },
  emptyText: { fontSize: 14, color: AppColors.textMuted, textAlign: 'center' },
});
