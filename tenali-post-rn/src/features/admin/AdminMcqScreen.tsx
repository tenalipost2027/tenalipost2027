import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Alert, TouchableOpacity } from '../../shared/AdminControls';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { AppColors, AppStyles } from '../../core/theme';
import { TenaliTopAppBar } from '../../shared/TenaliTopAppBar';
import { AdminSectionHeader, StatusBadge } from '../../core/widgets/AdminUi';
import { LmsAdminService } from '../../services/lmsAdminService';
import { useLmsAdmin } from '../../providers/LmsAdminContext';
import { McqImportParser } from '../../core/utils/mcqImportParser';
import { LmsMcqQuestion, McqChapter, McqQuestionSet, McqTopic } from '../../models/lms';

function confirmDelete(title: string, message: string, onConfirm: () => void) {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.confirm === 'function') {
    if (window.confirm(`${title}\n\n${message}`)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: onConfirm },
  ]);
}

async function readPickedTextFile(uri: string): Promise<string> {
  if (Platform.OS === 'web') {
    const res = await fetch(uri);
    return await res.text();
  }
  return await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.UTF8,
  });
}

export const AdminMcqScreen: React.FC = () => {
  const {
    topics,
    mediums,
    loadTopics,
    createTopic,
    updateTopic,
    deleteTopicTree,
    getChapters,
    createChapter,
    updateChapter,
    deleteChapter,
    createMedium,
    getQuestionSetsForChapter,
    attachChapterLanguage,
    getQuestionsForSet,
    addMcqQuestion,
    updateMcqQuestion,
    deleteMcqQuestion,
    importMcqQuestions,
  } = useLmsAdmin();

  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [chapters, setChapters] = useState<McqChapter[]>([]);
  const [selectedChapter, setSelectedChapter] = useState<McqChapter | null>(null);
  const [chapterSets, setChapterSets] = useState<McqQuestionSet[]>([]);
  const [selectedMediumId, setSelectedMediumId] = useState<string>('');
  const [questions, setQuestions] = useState<LmsMcqQuestion[]>([]);
  const [currentSetId, setCurrentSetId] = useState<string | null>(null);

  // Create / Rename Folder Modal
  const [folderModal, setFolderModal] = useState(false);
  const [editingFolder, setEditingFolder] = useState<McqTopic | null>(null);
  const [folderName, setFolderName] = useState('');

  // Create / Rename Chapter Modal
  const [chapterModal, setChapterModal] = useState(false);
  const [editingChapter, setEditingChapter] = useState<McqChapter | null>(null);
  const [chapterTitle, setChapterTitle] = useState('');

  // Add Language Modal
  const [langModal, setLangModal] = useState(false);
  const [langCodeInput, setLangCodeInput] = useState('');
  const [langNameInput, setLangNameInput] = useState('');

  // Paste JSON Modal
  const [jsonModal, setJsonModal] = useState(false);
  const [jsonText, setJsonText] = useState('');

  // Publish Prompt Modal after MCQ upload
  const [publishPromptModal, setPublishPromptModal] = useState(false);
  const [lastImportedCount, setLastImportedCount] = useState(0);

  // Add / Edit Single Question Modal
  const [addQModal, setAddQModal] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<LmsMcqQuestion | null>(null);
  const [qText, setQText] = useState('');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [optC, setOptC] = useState('');
  const [optD, setOptD] = useState('');
  const [correct, setCorrect] = useState<'A' | 'B' | 'C' | 'D'>('A');
  const [explanation, setExplanation] = useState('');

  useEffect(() => {
    loadTopics();
  }, []);

  const folderMap = useMemo(() => {
    const map = new Map<string, McqTopic>();
    for (const t of topics) map.set(t.id, t);
    return map;
  }, [topics]);

  const currentFolder = currentFolderId ? folderMap.get(currentFolderId) ?? null : null;

  const breadcrumbTrail = useMemo(() => {
    const trail: McqTopic[] = [];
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
    () => topics.filter((t) => (t.parentId ?? null) === (currentFolderId ?? null)),
    [topics, currentFolderId]
  );

  const openFolder = async (folderId: string | null) => {
    setCurrentFolderId(folderId);
    setSelectedChapter(null);
    setCurrentSetId(null);
    setQuestions([]);
    if (folderId) {
      setChapters(await getChapters(folderId));
    } else {
      setChapters([]);
    }
  };

  const selectChapter = async (ch: McqChapter, medId?: string) => {
    setSelectedChapter(ch);
    const sets = await getQuestionSetsForChapter(ch.id);
    setChapterSets(sets);
    const targetMedId = medId ?? sets[0]?.mediumId ?? '';
    setSelectedMediumId(targetMedId);
    const match = sets.find((s) => s.mediumId === targetMedId) ?? sets[0];
    if (match) {
      setSelectedMediumId(match.mediumId);
      setCurrentSetId(match.id);
      setQuestions(await getQuestionsForSet(match.id));
    } else {
      setCurrentSetId(null);
      setQuestions([]);
      setLangModal(true);
      setLangModal(true);
    }
  };

  const handleSaveFolder = async () => {
    if (!folderName.trim()) { Alert.alert('Name needed', 'Enter a folder name.'); return; }
    if (editingFolder) {
      await updateTopic({ ...editingFolder, name: folderName.trim() });
    } else {
      await createTopic({ name: folderName.trim(), parentId: currentFolderId });
    }
    setFolderName('');
    setEditingFolder(null);
    setFolderModal(false);
  };

  const handleSaveChapter = async () => {
    if (!chapterTitle.trim() || !currentFolderId) { Alert.alert('Title needed', 'Open a subject folder and enter a chapter title.'); return; }
    if (editingChapter) {
      await updateChapter({ ...editingChapter, title: chapterTitle.trim() });
      if (selectedChapter?.id === editingChapter.id) {
        setSelectedChapter({ ...editingChapter, title: chapterTitle.trim() });
      }
    } else {
      await createChapter({
        topicId: currentFolderId,
        title: chapterTitle.trim(),
        isPublished: false,
      });
    }
    setChapters(await getChapters(currentFolderId));
    setChapterTitle('');
    setEditingChapter(null);
    setChapterModal(false);
  };

  const handleAddLanguage = async () => {
    const code = langCodeInput.trim().toLowerCase();
    const name = langNameInput.trim();
    if (!code || !name) { Alert.alert('Details needed', 'Enter the language code and name.'); return; }
    await createMedium(code, name);
    setLangCodeInput('');
    setLangNameInput('');
    setLangModal(false);
  };

  const runJsonImport = async (rawJson: string, fileName = 'pasted-mcqs.json') => {
    if (!currentFolderId || !selectedChapter) {
      Alert.alert('Select Chapter', 'Open a folder and select a chapter first.');
      return;
    }
    if (!currentSetId || !selectedMediumId) { Alert.alert('Choose medium first', 'Add or select a medium before entering questions.'); setLangModal(true); return; }
    const med = mediums.find((m) => m.id === selectedMediumId);
    const langCode = med?.code || 'en';
    const parsed = McqImportParser.parseAndValidateJson(rawJson, langCode);
    if (parsed.validQuestions.length === 0) {
      Alert.alert(
        'JSON Import Failed',
        parsed.errors[0]?.message || 'No valid MCQ questions found in JSON.'
      );
      return;
    }
    const targetSet = await importMcqQuestions({
      topicId: currentFolderId,
      chapterId: selectedChapter.id,
      mediumId: selectedMediumId,
      mediumCode: langCode,
      parsed,
      fileName,
      fileType: 'json',
      publishImmediately: false,
      replaceExisting: false,
    });
    setCurrentSetId(targetSet.id);
    setChapterSets(await getQuestionSetsForChapter(selectedChapter.id));
    setQuestions(await getQuestionsForSet(targetSet.id));
    setChapters(await getChapters(currentFolderId));
    setLastImportedCount(parsed.validQuestions.length);
    setPublishPromptModal(true);
  };

  const handleBulkImport = async () => {
    if (!currentSetId || !selectedMediumId) { Alert.alert('Choose medium first', 'Select a medium before uploading questions.'); setLangModal(true); return; }
    if (!currentFolderId || !selectedChapter) {
      Alert.alert('Select Chapter', 'Please open a folder and select a chapter first.');
      return;
    }
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: [
          'application/json',
          'text/csv',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          '*/*',
        ],
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.length) return;
      const file = res.assets[0];
      if ((file.size ?? 0) > 10 * 1024 * 1024) { Alert.alert('File too large', 'Choose an import file smaller than 10 MB.'); return; }
      const name = file.name || 'import.json';
      const lower = name.toLowerCase();
      const med = mediums.find((m) => m.id === selectedMediumId);
      const langCode = med?.code || 'en';

      let parsed;
      if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
        const bytes = Platform.OS === 'web'
          ? new Uint8Array(await (await fetch(file.uri)).arrayBuffer())
          : await FileSystem.readAsStringAsync(file.uri, { encoding: FileSystem.EncodingType.Base64 });
        parsed = McqImportParser.parseAndValidateExcel(bytes, langCode);
      } else {
        const text = await readPickedTextFile(file.uri);
        parsed = lower.endsWith('.json') || text.trim().startsWith('[') || text.trim().startsWith('{')
          ? McqImportParser.parseAndValidateJson(text, langCode)
          : McqImportParser.parseAndValidateCsv(text, langCode);
      }

      if (parsed.validQuestions.length === 0) {
        Alert.alert(
          'Import Failed',
          parsed.errors[0]?.message || 'No valid questions found in file.'
        );
        return;
      }

      const targetSet = await importMcqQuestions({
        topicId: currentFolderId,
        chapterId: selectedChapter.id,
        mediumId: selectedMediumId,
        mediumCode: langCode,
        parsed,
        fileName: name,
        fileType: lower.endsWith('.json') ? 'json' : lower.endsWith('.xlsx') ? 'xlsx' : 'csv',
        publishImmediately: false,
        replaceExisting: false,
      });
      setCurrentSetId(targetSet.id);
      setChapterSets(await getQuestionSetsForChapter(selectedChapter.id));
      setQuestions(await getQuestionsForSet(targetSet.id));
      setChapters(await getChapters(currentFolderId));
      setLastImportedCount(parsed.validQuestions.length);
      setPublishPromptModal(true);
    } catch (e: any) {
      Alert.alert('Import Error', e?.message ?? String(e));
    }
  };

  const openEditQuestion = (q: LmsMcqQuestion) => {
    setEditingQuestion(q);
    setQText(q.questionText);
    setOptA(q.optionA);
    setOptB(q.optionB);
    setOptC(q.optionC);
    setOptD(q.optionD);
    setCorrect((q.correctOption?.toUpperCase() as 'A' | 'B' | 'C' | 'D') || 'A');
    setExplanation(q.explanation || '');
    setAddQModal(true);
  };

  const handleAddQuestion = async () => {
    if (!currentSetId || !selectedMediumId) { Alert.alert('Choose medium first', 'Select a medium before adding questions.'); setLangModal(true); return; }
    if (!selectedChapter || !qText.trim() || !optA.trim() || !optB.trim()) {
      Alert.alert('Validation', 'Please fill question text and options.');
      return;
    }
    if (editingQuestion) {
      await updateMcqQuestion({
        ...editingQuestion,
        questionText: qText.trim(),
        optionA: optA.trim(),
        optionB: optB.trim(),
        optionC: optC.trim() || 'None of the above',
        optionD: optD.trim() || 'All of the above',
        correctOption: correct,
        explanation: explanation.trim(),
      });
      setQuestions(await getQuestionsForSet(editingQuestion.questionSetId));
      setEditingQuestion(null);
      setQText('');
      setOptA('');
      setOptB('');
      setOptC('');
      setOptD('');
      setExplanation('');
      setAddQModal(false);
      return;
    }
    let setId = currentSetId;
    if (!setId) {
      const s = await attachChapterLanguage(selectedChapter.id, selectedMediumId);
      setId = s.id;
      setCurrentSetId(s.id);
    }
    const med = mediums.find((m) => m.id === selectedMediumId);
    await addMcqQuestion({
      id: `q-${Date.now()}`,
      questionSetId: setId,
      chapterId: selectedChapter.id,
      questionKey: `Q${questions.length + 1}`,
      questionText: qText.trim(),
      optionA: optA.trim(),
      optionB: optB.trim(),
      optionC: optC.trim() || 'None of the above',
      optionD: optD.trim() || 'All of the above',
      correctOption: correct,
      explanation: explanation.trim(),
      language: med?.code || 'en',
      difficulty: 'medium',
      displayOrder: questions.length + 1,
      status: 'draft',
    });
    setQuestions(await getQuestionsForSet(setId));
    setChapterSets(await getQuestionSetsForChapter(selectedChapter.id));
    setQText('');
    setOptA('');
    setOptB('');
    setOptC('');
    setOptD('');
    setExplanation('');
    setAddQModal(false);
  };

  return (
    <View style={AppStyles.screenContainer}>
      <TenaliTopAppBar title="MCQs Management" showBack />

      {currentFolderId && (
        <View style={styles.breadcrumbBar}>
          <TouchableOpacity
            style={styles.backPill}
            onPress={() => {
              if (selectedChapter) {
                setSelectedChapter(null);
                setCurrentSetId(null);
                setQuestions([]);
              } else {
                openFolder(currentFolder?.parentId ?? null);
              }
            }}
          >
            <Ionicons name="arrow-back" size={16} color={AppColors.primaryNavy} />
            <Text style={styles.backPillText}>Back</Text>
          </TouchableOpacity>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ alignItems: 'center', gap: 6 }}>
            <TouchableOpacity onPress={() => openFolder(null)}>
              <Text style={styles.backPillText}>Root</Text>
            </TouchableOpacity>
            {breadcrumbTrail.map((crumb, idx) => {
              const isLast = !selectedChapter && idx === breadcrumbTrail.length - 1;
              return (
                <React.Fragment key={crumb.id}>
                  <Ionicons name="chevron-forward" size={14} color={AppColors.textMuted} />
                  <TouchableOpacity
                    disabled={isLast}
                    onPress={() => openFolder(crumb.id)}
                  >
                    <Text
                      style={
                        isLast
                          ? styles.breadcrumbActive
                          : styles.backPillText
                      }
                    >
                      {crumb.name}
                    </Text>
                  </TouchableOpacity>
                </React.Fragment>
              );
            })}
            {selectedChapter && (
              <>
                <Ionicons name="chevron-forward" size={14} color={AppColors.textMuted} />
                <Text style={styles.breadcrumbActive}>{selectedChapter.title}</Text>
              </>
            )}
          </ScrollView>
        </View>
      )}

      <ScrollView contentContainerStyle={styles.scroll}>
        {!selectedChapter && (
          <>
            <AdminSectionHeader
              title={currentFolder ? `Subfolders in "${currentFolder.name}"` : 'MCQ Folders'}
              actionLabel={currentFolder ? '+ Subfolder' : '+ Folder'}
              onAction={() => {
                setEditingFolder(null);
                setFolderName('');
                setFolderModal(true);
              }}
            />

            <View style={{ gap: 8, marginBottom: 14 }}>
              {childFolders.map((folder) => {
                const subCount = topics.filter((t) => t.parentId === folder.id).length;
                return (
                  <TouchableOpacity
                    key={folder.id}
                    style={[AppStyles.card, styles.folderRow]}
                    onPress={() => openFolder(folder.id)}
                  >
                    <View style={styles.folderIcon}>
                      <Ionicons name="folder" size={22} color={AppColors.goldGradientEnd} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.chapterTitle}>{folder.name}</Text>
                      <Text style={styles.chapterMeta}>
                        {subCount > 0 ? `${subCount} Subfolders • ` : ''}
                        {folder.chapterCount} Chapters • {folder.questionCount} Qs
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.iconBtn}
                      onPress={() => {
                        setEditingFolder(folder);
                        setFolderName(folder.name);
                        setFolderModal(true);
                      }}
                    >
                      <Ionicons name="pencil-outline" size={18} color={AppColors.primaryNavy} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.iconBtn}
                      onPress={() =>
                        confirmDelete(
                          'Delete Folder?',
                          `Delete "${folder.name}" and all subfolders/chapters inside?`,
                          async () => {
                            await deleteTopicTree(folder.id);
                            if (currentFolderId === folder.id) openFolder(folder.parentId ?? null);
                          }
                        )
                      }
                    >
                      <Ionicons name="trash-outline" size={18} color={AppColors.errorRed} />
                    </TouchableOpacity>
                    <Ionicons name="chevron-forward" size={18} color={AppColors.textMuted} />
                  </TouchableOpacity>
                );
              })}
              {childFolders.length === 0 && !currentFolderId && (
                <Text style={styles.emptyHint}>No MCQ folders yet. Tap "+ Folder" to create one.</Text>
              )}
            </View>
          </>
        )}

        {currentFolderId && !selectedChapter && (
          <>
            <AdminSectionHeader
              title={`Chapters in "${currentFolder?.name}"`}
              actionLabel="+ Chapter"
              onAction={() => {
                setEditingChapter(null);
                setChapterTitle('');
                setChapterModal(true);
              }}
            />
            <View style={{ gap: 8, marginBottom: 14 }}>
              {chapters.map((ch) => {
                return (
                  <TouchableOpacity
                    key={ch.id}
                    style={[AppStyles.card, styles.chapterRow]}
                    onPress={() => selectChapter(ch)}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.chapterTitle}>{ch.title}</Text>
                      <Text style={styles.chapterMeta}>{ch.questionCount} Questions</Text>
                    </View>
                    <TouchableOpacity
                      onPress={async () => {
                        const updated = { ...ch, isPublished: !ch.isPublished };
                        await updateChapter(updated);
                        if (currentFolderId) setChapters(await getChapters(currentFolderId));
                      }}
                    >
                      <StatusBadge
                        label={ch.isPublished ? 'Published' : 'Draft'}
                        variant={ch.isPublished ? 'success' : 'warning'}
                      />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.iconBtn}
                      onPress={() => {
                        setEditingChapter(ch);
                        setChapterTitle(ch.title);
                        setChapterModal(true);
                      }}
                    >
                      <Ionicons name="pencil-outline" size={17} color={AppColors.primaryNavy} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.iconBtn}
                      onPress={() =>
                        confirmDelete('Delete Chapter?', ch.title, async () => {
                          await deleteChapter(ch.id);
                          setChapters(await getChapters(currentFolderId));
                        })
                      }
                    >
                      <Ionicons name="trash-outline" size={17} color={AppColors.errorRed} />
                    </TouchableOpacity>
                  </TouchableOpacity>
                );
              })}
              {chapters.length === 0 && (
                <Text style={styles.emptyHint}>
                  No chapters in this folder yet. Tap "+ Chapter" to add one.
                </Text>
              )}
            </View>
          </>
        )}

        {selectedChapter && (
          <>
            <AdminSectionHeader title={`1. Choose medium for "${selectedChapter.title}"`} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.medRow}>
              {chapterSets.map((set) => {
                const m = mediums.find((med) => med.id === set.mediumId);
                if (!m) return null;
                const active = selectedMediumId === m.id;
                return (
                  <TouchableOpacity
                    key={set.id}
                    style={[styles.medChip, active && styles.medChipActive]}
                    onPress={() => {
                      setSelectedMediumId(m.id);
                      selectChapter(selectedChapter, m.id);
                    }}
                  >
                    <Text style={[styles.medText, active && { color: '#fff' }]}>
                      {m.displayName} ({set.questionCount} Qs)
                    </Text>
                  </TouchableOpacity>
                );
              })}
              <TouchableOpacity
                style={[styles.medChip, { borderWidth: 1, borderColor: AppColors.primaryNavy }]}
                onPress={() => setLangModal(true)}
              >
                <Text style={styles.medText}>+ Add Medium</Text>
              </TouchableOpacity>
            </ScrollView>
            {chapterSets.length === 0 && (
              <Text style={[styles.emptyHint, { paddingVertical: 4, marginBottom: 8 }]}>
                No mediums added to "{selectedChapter.title}" yet. Tap "+ Add Medium" to choose or create a language.
              </Text>
            )}

            <View style={styles.actionRow}>
              <TouchableOpacity
                style={[AppStyles.navyButton, { flex: 1, opacity: currentSetId ? 1 : 0.5 }]}
                disabled={!currentSetId}
                onPress={() => setAddQModal(true)}
              >
                <Ionicons name="add" size={18} color="#fff" />
                <Text style={styles.btnText}>Add Question</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[AppStyles.primaryButton, { flex: 1, opacity: currentSetId ? 1 : 0.5 }]}
                disabled={!currentSetId}
                onPress={() => {
                  if (!currentSetId) { setLangModal(true); return; }
                  setJsonText('');
                  setJsonModal(true);
                }}
              >
                <Ionicons name="code-slash-outline" size={17} color="#fff" />
                <Text style={styles.btnText}>Paste JSON</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={[AppStyles.outlinedButton, { marginTop: 8, opacity: currentSetId ? 1 : 0.5 }]}
              disabled={!currentSetId}
              onPress={handleBulkImport}
            >
              <Ionicons name="cloud-upload-outline" size={18} color={AppColors.primaryNavy} />
              <Text style={[AppStyles.outlinedButtonText, { marginLeft: 6 }]}>
                Upload JSON / CSV / XLSX File
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                selectedChapter.isPublished ? AppStyles.outlinedButton : AppStyles.navyButton,
                { marginTop: 8, opacity: chapterSets.some(s => s.questionCount > 0) || questions.length > 0 ? 1 : 0.5 },
              ]}
              disabled={!chapterSets.some(s => s.questionCount > 0) && questions.length === 0}
              onPress={async () => {
                if (!chapterSets.some(s => s.questionCount > 0) && questions.length === 0) { Alert.alert('Add questions first', 'Choose a medium, add or upload questions, review them, then publish.'); return; }
                const updated = { ...selectedChapter, isPublished: true };
                await LmsAdminService.publishChapterContent(updated.id);
                if (currentFolderId) setChapters(await getChapters(currentFolderId));
                setSelectedChapter(updated);
              }}
            >
              <Ionicons
                name={selectedChapter.isPublished ? 'eye-off-outline' : 'checkmark-circle-outline'}
                size={18}
                color={selectedChapter.isPublished ? AppColors.primaryNavy : '#fff'}
              />
              <Text
                style={
                  selectedChapter.isPublished
                    ? [AppStyles.outlinedButtonText, { marginLeft: 6 }]
                    : styles.btnText
                }
              >
                {selectedChapter.isPublished
                  ? 'Publish reviewed changes'
                  : 'Publish Chapter for Students'}
              </Text>
            </TouchableOpacity>

            {!chapterSets.some(s => s.questionCount > 0) && questions.length === 0 && <Text style={styles.emptyHint}>2. Add questions in a medium, review the answers, then publish for students.</Text>}

            {selectedChapter.isPublished && <TouchableOpacity style={[AppStyles.outlinedButton, { marginTop: 8 }]} onPress={async () => {
              const draft = { ...selectedChapter, isPublished: false };
              await updateChapter(draft);
              setSelectedChapter(draft);
              if (currentFolderId) setChapters(await getChapters(currentFolderId));
            }}><Text style={AppStyles.outlinedButtonText}>Move chapter to draft</Text></TouchableOpacity>}
            <View style={{ gap: 10, marginTop: 12 }}>
              {questions.map((q, idx) => {
                const ans = (q.correctOption || 'A').toUpperCase();
                const opts = [
                  { k: 'A', val: q.optionA },
                  { k: 'B', val: q.optionB },
                  { k: 'C', val: q.optionC },
                  { k: 'D', val: q.optionD },
                ];
                return (
                  <View key={q.id} style={[AppStyles.card, styles.qCard]}>
                    <View style={styles.qHead}>
                      <Text style={styles.qKey}>
                        {q.questionKey || `Q${idx + 1}`} • Ans: {ans} • {q.language.toUpperCase()}
                      </Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                        <TouchableOpacity onPress={() => openEditQuestion(q)}>
                          <Ionicons name="pencil-outline" size={18} color={AppColors.primaryNavy} />
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={async () => {
                            await deleteMcqQuestion(q.id, q.questionSetId);
                            if (currentSetId) setQuestions(await getQuestionsForSet(currentSetId));
                            setChapterSets(await getQuestionSetsForChapter(selectedChapter.id));
                          }}
                        >
                          <Ionicons name="trash-outline" size={18} color={AppColors.errorRed} />
                        </TouchableOpacity>
                      </View>
                    </View>
                    <Text style={styles.qText}>{q.questionText}</Text>
                    <View style={{ gap: 4, marginTop: 4 }}>
                      {opts.map((o) => {
                        const isCorrect = o.k === ans;
                        return (
                          <View
                            key={o.k}
                            style={[styles.optLine, isCorrect && styles.optLineCorrect]}
                          >
                            <Text
                              style={[
                                styles.optText,
                                isCorrect && { color: AppColors.successGreen, fontWeight: '600' },
                              ]}
                            >
                              {o.k}. {o.val} {isCorrect ? '✓' : ''}
                            </Text>
                          </View>
                        );
                      })}
                    </View>
                    {!!q.explanation && (
                      <Text style={styles.expText}>Explanation: {q.explanation}</Text>
                    )}
                  </View>
                );
              })}
            </View>
          </>
        )}
      </ScrollView>

      {/* Create / Rename Folder Modal */}
      <Modal visible={folderModal} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {editingFolder
                ? 'Rename Folder'
                : currentFolder
                  ? `Create Subfolder in "${currentFolder.name}"`
                  : 'Create MCQ Folder'}
            </Text>
            <TextInput
              style={AppStyles.input}
              placeholder="Folder name (e.g. PO Guide Part II)"
              value={folderName}
              onChangeText={setFolderName}
            />
            <View style={styles.modalBtns}>
              <TouchableOpacity onPress={() => setFolderModal(false)} style={AppStyles.outlinedButton}>
                <Text style={AppStyles.outlinedButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={AppStyles.navyButton} onPress={handleSaveFolder}>
                <Text style={styles.btnText}>{editingFolder ? 'Save' : 'Create'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Create / Rename Chapter Modal */}
      <Modal visible={chapterModal} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {editingChapter ? 'Rename Chapter' : 'Create Chapter'}
            </Text>
            <TextInput
              style={AppStyles.input}
              placeholder="Chapter title"
              value={chapterTitle}
              onChangeText={setChapterTitle}
            />
            <View style={styles.modalBtns}>
              <TouchableOpacity onPress={() => setChapterModal(false)} style={AppStyles.outlinedButton}>
                <Text style={AppStyles.outlinedButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={AppStyles.navyButton} onPress={handleSaveChapter}>
                <Text style={styles.btnText}>{editingChapter ? 'Save' : 'Create'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Add / Attach Medium Modal */}
      <Modal visible={langModal} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Add Medium to Chapter</Text>
            <Text style={styles.chapterMeta}>Select an existing medium to attach:</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {mediums.map((m) => (
                <TouchableOpacity
                  key={m.id}
                  style={[styles.medChip, { borderWidth: 1, borderColor: AppColors.borderSubtle }]}
                  onPress={async () => {
                    if (selectedChapter) {
                      const createdSet = await attachChapterLanguage(selectedChapter.id, m.id);
                      setChapterSets(await getQuestionSetsForChapter(selectedChapter.id));
                      setSelectedMediumId(m.id);
                      setCurrentSetId(createdSet.id);
                      setQuestions(await getQuestionsForSet(createdSet.id));
                    }
                    setLangModal(false);
                  }}
                >
                  <Text style={styles.medText}>
                    {m.displayName} ({m.code.toUpperCase()})
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={[styles.chapterMeta, { marginTop: 4 }]}>Or create a new language:</Text>
            <TextInput
              style={AppStyles.input}
              placeholder="Language Code (e.g. kn, ta, mr)"
              value={langCodeInput}
              onChangeText={setLangCodeInput}
              autoCapitalize="none"
            />
            <TextInput
              style={AppStyles.input}
              placeholder="Display Name (e.g. Kannada, Tamil)"
              value={langNameInput}
              onChangeText={setLangNameInput}
            />
            <View style={styles.modalBtns}>
              <TouchableOpacity onPress={() => setLangModal(false)} style={AppStyles.outlinedButton}>
                <Text style={AppStyles.outlinedButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={AppStyles.navyButton} onPress={handleAddLanguage}>
                <Text style={styles.btnText}>Create & Attach</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Paste JSON MCQs Modal */}
      <Modal visible={jsonModal} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Paste JSON MCQs</Text>
            <TouchableOpacity onPress={() => setJsonText(McqImportParser.sampleJsonTemplate)}>
              <Text style={styles.sampleLink}>Load Sample JSON Format</Text>
            </TouchableOpacity>
            <TextInput
              style={[AppStyles.input, { minHeight: 170, textAlignVertical: 'top' }]}
              placeholder="Paste JSON array of MCQs here..."
              multiline
              value={jsonText}
              onChangeText={setJsonText}
            />
            <View style={styles.modalBtns}>
              <TouchableOpacity onPress={() => setJsonModal(false)} style={AppStyles.outlinedButton}>
                <Text style={AppStyles.outlinedButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={AppStyles.primaryButton}
                onPress={async () => {
                  if (!jsonText.trim()) return;
                  await runJsonImport(jsonText.trim());
                  setJsonModal(false);
                }}
              >
                <Text style={styles.btnText}>Convert & Import</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Publish Chapter Prompt Modal after MCQ upload */}
      <Modal visible={publishPromptModal} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>MCQs Uploaded ({lastImportedCount})</Text>
            <Text style={styles.chapterMeta}>
              Would you like to publish "{selectedChapter?.title}" for students now, or keep it as Draft to review and edit answers first?
            </Text>
            <View style={styles.modalBtns}>
              <TouchableOpacity
                onPress={() => setPublishPromptModal(false)}
                style={AppStyles.outlinedButton}
              >
                <Text style={AppStyles.outlinedButtonText}>Keep as Draft</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={AppStyles.primaryButton}
                onPress={async () => {
                  if (selectedChapter) {
                    const updated = { ...selectedChapter, isPublished: true };
                    await LmsAdminService.publishChapterContent(updated.id);
                    if (currentFolderId) setChapters(await getChapters(currentFolderId));
                    setSelectedChapter(updated);
                  }
                  setPublishPromptModal(false);
                }}
              >
                <Text style={styles.btnText}>Publish Now</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Add Single Question Modal */}
      <Modal visible={addQModal} transparent animationType="slide">
        <View style={styles.modalBg}>
          <ScrollView contentContainerStyle={styles.modalScroll}>
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>
                {editingQuestion ? 'Edit MCQ Question & Answer' : 'Add MCQ Question'}
              </Text>
              <TextInput
                style={[AppStyles.input, { minHeight: 70 }]}
                placeholder="Question text"
                multiline
                value={qText}
                onChangeText={setQText}
              />
              <TextInput style={AppStyles.input} placeholder="Option A" value={optA} onChangeText={setOptA} />
              <TextInput style={AppStyles.input} placeholder="Option B" value={optB} onChangeText={setOptB} />
              <TextInput style={AppStyles.input} placeholder="Option C" value={optC} onChangeText={setOptC} />
              <TextInput style={AppStyles.input} placeholder="Option D" value={optD} onChangeText={setOptD} />
              <View style={styles.medRow}>
                {(['A', 'B', 'C', 'D'] as const).map((k) => (
                  <TouchableOpacity
                    key={k}
                    style={[styles.medChip, correct === k && styles.medChipActive]}
                    onPress={() => setCorrect(k)}
                  >
                    <Text style={[styles.medText, correct === k && { color: '#fff' }]}>
                      Ans: {k}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <TextInput
                style={AppStyles.input}
                placeholder="Explanation (optional)"
                value={explanation}
                onChangeText={setExplanation}
              />
              <View style={styles.modalBtns}>
                <TouchableOpacity
                  onPress={() => {
                    setEditingQuestion(null);
                    setAddQModal(false);
                  }}
                  style={AppStyles.outlinedButton}
                >
                  <Text style={AppStyles.outlinedButtonText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={AppStyles.primaryButton} onPress={handleAddQuestion}>
                  <Text style={styles.btnText}>Save Question</Text>
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 40 },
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
  backPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: AppColors.surfaceCream,
  },
  backPillText: { fontSize: 12, fontWeight: '500', color: AppColors.primaryNavy },
  breadcrumbActive: { fontSize: 13, fontWeight: '500', color: AppColors.secondaryMaroon },
  folderRow: { padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  folderIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: AppColors.primaryNavy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtn: { padding: 6 },
  chapterRow: { padding: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  chapterActive: { borderColor: AppColors.secondaryMaroon, borderWidth: 1.5 },
  chapterTitle: { fontSize: 14, fontWeight: '500', color: AppColors.primaryNavy },
  chapterMeta: { fontSize: 11, color: AppColors.textSecondary },
  medRow: { flexDirection: 'row', gap: 8, marginBottom: 10, alignItems: 'center' },
  medChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: AppColors.surfaceCream,
  },
  medChipActive: { backgroundColor: AppColors.primaryNavy },
  medText: { fontSize: 12, fontWeight: '600', color: AppColors.primaryNavy },
  actionRow: { flexDirection: 'row', gap: 10 },
  btnText: { color: '#fff', fontSize: 13, fontWeight: '600', marginLeft: 6 },
  qCard: { padding: 12, gap: 6 },
  qHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  qKey: { fontSize: 12, fontWeight: '500', color: AppColors.secondaryMaroon },
  qText: { fontSize: 13, color: AppColors.textPrimary, fontWeight: '500' },
  optLine: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: AppColors.bgWarm,
  },
  optLineCorrect: {
    backgroundColor: AppColors.successGreenBg,
    borderWidth: 1,
    borderColor: AppColors.successGreen,
  },
  optText: { fontSize: 12, color: AppColors.textSecondary },
  expText: { fontSize: 11, color: AppColors.textSecondary, marginTop: 4, fontStyle: 'italic' },
  emptyHint: { fontSize: 13, color: AppColors.textMuted, textAlign: 'center', paddingVertical: 12 },
  sampleLink: { fontSize: 12, fontWeight: '600', color: AppColors.infoBlue },
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalScroll: { flexGrow: 1, justifyContent: 'center' },
  modalCard: {
    backgroundColor: AppColors.surfaceWhite,
    borderRadius: 16,
    padding: 18,
    gap: 12,
  },
  modalTitle: { fontSize: 17, fontWeight: '500', color: AppColors.primaryNavy },
  modalBtns: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 6 },
});
