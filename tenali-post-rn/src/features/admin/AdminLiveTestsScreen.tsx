import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import { useFocusEffect } from '@react-navigation/native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { AppColors, AppStyles } from '../../core/theme';
import { DataSync } from '../../core/utils/dataSync';
import { TenaliTopAppBar } from '../../shared/TenaliTopAppBar';
import { AdminSectionHeader, StatusBadge } from '../../core/widgets/AdminUi';
import { useLmsAdmin } from '../../providers/LmsAdminContext';
import { LiveTestExporter } from '../../core/utils/liveTestExporter';
import { McqImportParser } from '../../core/utils/mcqImportParser';
import {
  LiveTestFolder,
  LmsLiveTest,
  LmsLiveTestQuestion,
  LmsLiveTestSubmission,
} from '../../models/lms';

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

export const AdminLiveTestsScreen: React.FC = () => {
  const {
    liveTestFolders,
    liveTests,
    mediums,
    loadOverview,
    createLiveTestFolder,
    updateLiveTestFolder,
    deleteLiveTestFolder,
    createLiveTest,
    updateLiveTest,
    deleteLiveTest,
    getLiveTestQuestions,
    addLiveTestQuestion,
    updateLiveTestQuestion,
    deleteLiveTestQuestion,
    importLiveTestQuestions,
    getLiveTestSubmissions,
    createMedium,
  } = useLmsAdmin();

  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);

  // Folder Modal
  const [folderModal, setFolderModal] = useState(false);
  const [editingFolder, setEditingFolder] = useState<LiveTestFolder | null>(null);
  const [folderName, setFolderName] = useState('');

  // Create Test Modal
  const [createModal, setCreateModal] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [selectedMediumCode, setSelectedMediumCode] = useState('en');
  const [shuffleQuestions, setShuffleQuestions] = useState(false);

  // Add Language Modal
  const [langModal, setLangModal] = useState(false);
  const [langCodeInput, setLangCodeInput] = useState('');
  const [langNameInput, setLangNameInput] = useState('');

  // JSON Import Modal
  const [jsonModal, setJsonModal] = useState(false);
  const [jsonTargetTest, setJsonTargetTest] = useState<LmsLiveTest | null>(null);
  const [jsonText, setJsonText] = useState('');

  // Questions Review & Edit Modal
  const [questionsModal, setQuestionsModal] = useState(false);
  const [qTest, setQTest] = useState<LmsLiveTest | null>(null);
  const [testQuestions, setTestQuestions] = useState<LmsLiveTestQuestion[]>([]);
  const [addingLtQ, setAddingLtQ] = useState(false);
  const [editingLtQ, setEditingLtQ] = useState<LmsLiveTestQuestion | null>(null);
  const [ltQText, setLtQText] = useState('');
  const [ltOptA, setLtOptA] = useState('');
  const [ltOptB, setLtOptB] = useState('');
  const [ltOptC, setLtOptC] = useState('');
  const [ltOptD, setLtOptD] = useState('');
  const [ltCorrect, setLtCorrect] = useState<'A' | 'B' | 'C' | 'D'>('A');
  const [ltExp, setLtExp] = useState('');

  // Results Modal
  const [resultsModal, setResultsModal] = useState(false);
  const [activeTest, setActiveTest] = useState<LmsLiveTest | null>(null);
  const [submissions, setSubmissions] = useState<LmsLiveTestSubmission[]>([]);

  useEffect(() => {
    loadOverview();
    return DataSync.subscribe((topic) => {
      if (topic === 'all' || topic === 'liveTests') {
        loadOverview();
      }
    });
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadOverview();
    }, [])
  );

  const folderMap = useMemo(() => {
    const map = new Map<string, LiveTestFolder>();
    for (const f of liveTestFolders) map.set(f.id, f);
    return map;
  }, [liveTestFolders]);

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
    () => liveTestFolders.filter((f) => (f.parentId ?? null) === (currentFolderId ?? null)),
    [liveTestFolders, currentFolderId]
  );

  const currentTests = useMemo(
    () => liveTests.filter((t) => (t.folderId ?? null) === (currentFolderId ?? null)),
    [liveTests, currentFolderId]
  );

  const openResults = async (t: LmsLiveTest) => {
    setActiveTest(t);
    const rows = await getLiveTestSubmissions(t.id);
    setSubmissions([...rows].sort((a, b) => {
      if (b.marksObtained !== a.marksObtained) return b.marksObtained - a.marksObtained;
      return new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime();
    }).map((row, index) => ({ ...row, rank: index + 1 })));
    setResultsModal(true);
  };

  const openQuestionsModal = async (t: LmsLiveTest) => {
    setQTest(t);
    setAddingLtQ(false);
    setEditingLtQ(null);
    setTestQuestions(await getLiveTestQuestions(t.id));
    setQuestionsModal(true);
  };

  const startAddLtQuestion = () => {
    setEditingLtQ(null);
    setLtQText('');
    setLtOptA('');
    setLtOptB('');
    setLtOptC('');
    setLtOptD('');
    setLtCorrect('A');
    setLtExp('');
    setAddingLtQ(true);
  };

  const startEditLtQuestion = (q: LmsLiveTestQuestion) => {
    setAddingLtQ(false);
    setEditingLtQ(q);
    setLtQText(q.questionText);
    setLtOptA(q.optionA);
    setLtOptB(q.optionB);
    setLtOptC(q.optionC);
    setLtOptD(q.optionD);
    setLtCorrect((q.correctOption?.toUpperCase() as 'A' | 'B' | 'C' | 'D') || 'A');
    setLtExp(q.explanation || '');
  };

  const handleSaveLtQuestion = async () => {
    if (!qTest || !ltQText.trim() || !ltOptA.trim() || !ltOptB.trim()) { Alert.alert('Details needed', 'Enter a question and at least options A and B.'); return; }
    if (editingLtQ) {
      await updateLiveTestQuestion({
        ...editingLtQ,
        questionText: ltQText.trim(),
        optionA: ltOptA.trim(),
        optionB: ltOptB.trim(),
        optionC: ltOptC.trim() || 'None of the above',
        optionD: ltOptD.trim() || 'All of the above',
        correctOption: ltCorrect,
        explanation: ltExp.trim(),
      });
      setEditingLtQ(null);
    } else if (addingLtQ) {
      await addLiveTestQuestion({
        id: `ltq-${Date.now()}`,
        testId: qTest.id,
        questionKey: `Q${testQuestions.length + 1}`,
        questionText: ltQText.trim(),
        optionA: ltOptA.trim(),
        optionB: ltOptB.trim(),
        optionC: ltOptC.trim() || 'None of the above',
        optionD: ltOptD.trim() || 'All of the above',
        correctOption: ltCorrect,
        explanation: ltExp.trim(),
        displayOrder: testQuestions.length + 1,
      });
      setAddingLtQ(false);
    }
    setTestQuestions(await getLiveTestQuestions(qTest.id));
  };

  const handleSaveFolder = async () => {
    if (!folderName.trim()) { Alert.alert('Name needed', 'Enter a folder name.'); return; }
    if (editingFolder) {
      await updateLiveTestFolder({ ...editingFolder, name: folderName.trim() });
    } else {
      await createLiveTestFolder(folderName.trim(), currentFolderId);
    }
    setFolderName('');
    setEditingFolder(null);
    setFolderModal(false);
  };

  const handleAddLanguage = async () => {
    const code = langCodeInput.trim().toLowerCase();
    const name = langNameInput.trim();
    if (!code || !name) { Alert.alert('Details needed', 'Enter the language code and name.'); return; }
    await createMedium(code, name);
    setSelectedMediumCode(code);
    setLangCodeInput('');
    setLangNameInput('');
    setLangModal(false);
  };

  const runJsonImportForTest = async (rawJson: string, test: LmsLiveTest) => {
    const parsed = McqImportParser.parseAndValidateJson(rawJson, test.mediumCode || 'en');
    if (parsed.validQuestions.length === 0) {
      Alert.alert(
        'JSON Import Failed',
        parsed.errors[0]?.message || 'No valid MCQs found in JSON.'
      );
      return;
    }
    const count = await importLiveTestQuestions(test.id, parsed, false);
    Alert.alert(
      'JSON Imported',
      `Converted & added ${count} MCQs to "${test.title}" (${parsed.errors.length} skipped).`
    );
  };

  const handlePickJsonFile = async () => {
    if (!jsonTargetTest) return;
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['application/json', '*/*'],
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.length) return;
      const text = await readPickedTextFile(res.assets[0].uri);
      await runJsonImportForTest(text, jsonTargetTest);
      setJsonModal(false);
    } catch (e: any) {
      Alert.alert('Import Error', e?.message ?? String(e));
    }
  };

  return (
    <View style={AppStyles.screenContainer}>
      <TenaliTopAppBar title="Live Test Management" showBack />

      {currentFolderId && (
        <View style={styles.breadcrumbBar}>
          <TouchableOpacity
            style={styles.backPill}
            onPress={() => setCurrentFolderId(currentFolder?.parentId ?? null)}
          >
            <Ionicons name="arrow-back" size={16} color={AppColors.primaryNavy} />
            <Text style={styles.backPillText}>Back</Text>
          </TouchableOpacity>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ alignItems: 'center', gap: 6 }}>
            <TouchableOpacity onPress={() => setCurrentFolderId(null)}>
              <Text style={styles.backPillText}>Root</Text>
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
                        : styles.backPillText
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

      <ScrollView contentContainerStyle={styles.scroll}>
        <AdminSectionHeader
          title={currentFolder ? `Subfolders in "${currentFolder.name}"` : 'Test Folders'}
          actionLabel={currentFolder ? '+ Subfolder' : '+ Folder'}
          onAction={() => {
            setEditingFolder(null);
            setFolderName('');
            setFolderModal(true);
          }}
        />

        <View style={{ gap: 8, marginBottom: 14 }}>
          {childFolders.map((f) => {
            const subCount = liveTestFolders.filter((sf) => sf.parentId === f.id).length;
            const testCount = liveTests.filter((t) => t.folderId === f.id).length;
            return (
              <TouchableOpacity
                key={f.id}
                style={[AppStyles.card, styles.folderCard]}
                onPress={() => setCurrentFolderId(f.id)}
              >
                <View style={styles.folderIcon}>
                  <Ionicons name="folder" size={22} color={AppColors.goldGradientEnd} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.folderName} numberOfLines={1}>
                    {f.name}
                  </Text>
                  <Text style={styles.meta}>
                    {subCount > 0 ? `${subCount} Subfolders • ` : ''}
                    {testCount} Tests
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.iconBtn}
                  onPress={() => {
                    setEditingFolder(f);
                    setFolderName(f.name);
                    setFolderModal(true);
                  }}
                >
                  <Ionicons name="pencil-outline" size={17} color={AppColors.primaryNavy} />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.iconBtn}
                  onPress={() =>
                    confirmDelete(
                      'Delete Folder?',
                      `Delete "${f.name}"? Tests inside will move to Root.`,
                      async () => {
                        await deleteLiveTestFolder(f.id);
                        if (currentFolderId === f.id) setCurrentFolderId(f.parentId ?? null);
                      }
                    )
                  }
                >
                  <Ionicons name="trash-outline" size={17} color={AppColors.errorRed} />
                </TouchableOpacity>
                <Ionicons name="chevron-forward" size={18} color={AppColors.textMuted} />
              </TouchableOpacity>
            );
          })}
        </View>

        <AdminSectionHeader
          title={currentFolder ? `Live Tests in "${currentFolder.name}"` : 'Scheduled Live Tests'}
          actionLabel="+ New Test"
          onAction={() => setCreateModal(true)}
        />

        <View style={{ gap: 12 }}>
          {currentTests.map((t) => (
            <View key={t.id} style={[AppStyles.card, styles.card]}>
              <View style={styles.rowBetween}>
                <Text style={styles.title}>{t.title}</Text>
                <StatusBadge
                  label={t.status.toUpperCase()}
                  variant={
                    t.status === 'published'
                      ? 'success'
                      : t.status === 'closed'
                        ? 'error'
                        : 'warning'
                  }
                />
              </View>
              <Text style={styles.desc}>{t.description}</Text>
              <Text style={styles.meta}>
                {t.questionCount} Questions • {(t.mediumCode || 'en').toUpperCase()} • Submissions: {t.attemptsCount} •{' '}
                Shuffle: {t.shuffleQuestions ? 'ON' : 'OFF'} • Answers:{' '}
                {t.answersReleased ? 'Released' : 'Hidden'}
              </Text>

              <View style={styles.btnRow}>
                <TouchableOpacity
                  style={[styles.smallBtn, { backgroundColor: AppColors.secondaryMaroon }]}
                  onPress={() => {
                    setJsonTargetTest(t);
                    setJsonText('');
                    setJsonModal(true);
                  }}
                >
                  <Text style={[styles.smallBtnText, { color: '#fff' }]}>Import JSON MCQs</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.smallBtn}
                  onPress={() => openQuestionsModal(t)}
                >
                  <Text style={styles.smallBtnText}>Questions ({t.questionCount})</Text>
                </TouchableOpacity>
                {t.status === 'closed' ? (
                  <View style={[styles.smallBtn, { backgroundColor: AppColors.errorRedBg }]}>
                    <Text style={[styles.smallBtnText, { color: AppColors.errorRed }]}>
                      Closed (Locked)
                    </Text>
                  </View>
                ) : t.status === 'published' ? (
                  <TouchableOpacity
                    style={styles.smallBtn}
                    onPress={() =>
                      confirmDelete(
                        'Close Live Test?',
                        `Close "${t.title}"? Once closed, it cannot be re-published.`,
                        () => updateLiveTest({ ...t, status: 'closed' })
                      )
                    }
                  >
                    <Text style={styles.smallBtnText}>Close Test</Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    style={styles.smallBtn}
                    onPress={() => updateLiveTest({ ...t, status: 'published' })}
                  >
                    <Text style={styles.smallBtnText}>Publish</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  style={[
                    styles.smallBtn,
                    t.shuffleQuestions && { backgroundColor: AppColors.goldGradientStart },
                  ]}
                  onPress={() =>
                    updateLiveTest({ ...t, shuffleQuestions: !t.shuffleQuestions })
                  }
                >
                  <Text style={styles.smallBtnText}>
                    Shuffle: {t.shuffleQuestions ? 'ON' : 'OFF'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.smallBtn,
                    t.answersReleased && { backgroundColor: AppColors.successGreenBg },
                  ]}
                  onPress={() =>
                    updateLiveTest({ ...t, answersReleased: !t.answersReleased })
                  }
                >
                  <Text
                    style={[
                      styles.smallBtnText,
                      t.answersReleased && { color: AppColors.successGreen },
                    ]}
                  >
                    {t.answersReleased ? 'Results Revealed ✓' : 'Reveal Results'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.smallBtn, { backgroundColor: AppColors.primaryNavy }]}
                  onPress={() => openResults(t)}
                >
                  <Text style={[styles.smallBtnText, { color: '#fff' }]}>
                    Results ({t.attemptsCount})
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() =>
                    confirmDelete('Delete Test?', t.title, () => deleteLiveTest(t.id))
                  }
                >
                  <Ionicons name="trash-outline" size={20} color={AppColors.errorRed} />
                </TouchableOpacity>
              </View>
            </View>
          ))}
          {currentTests.length === 0 && (
            <Text style={styles.empty}>
              No live tests here yet. Tap "+ New Test" to create one and import JSON MCQs.
            </Text>
          )}
        </View>
      </ScrollView>

      {/* Create / Rename Folder Modal */}
      <Modal visible={folderModal} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {editingFolder
                ? 'Rename Test Folder'
                : currentFolder
                  ? `Create Subfolder in "${currentFolder.name}"`
                  : 'Create Test Folder'}
            </Text>
            <TextInput
              style={AppStyles.input}
              placeholder="Folder Name"
              value={folderName}
              onChangeText={setFolderName}
            />
            <View style={styles.modalBtns}>
              <TouchableOpacity onPress={() => setFolderModal(false)} style={AppStyles.outlinedButton}>
                <Text style={AppStyles.outlinedButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={AppStyles.navyButton} onPress={handleSaveFolder}>
                <Text style={{ color: '#fff', fontWeight: '600' }}>
                  {editingFolder ? 'Save' : 'Create'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Create Live Test Modal */}
      <Modal visible={createModal} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {currentFolder ? `Create Live Test in "${currentFolder.name}"` : 'Create Live Mock Test'}
            </Text>
            <TextInput
              style={AppStyles.input}
              placeholder="Test Title"
              value={title}
              onChangeText={setTitle}
            />
            <TextInput
              style={[AppStyles.input, { minHeight: 70 }]}
              placeholder="Description"
              multiline
              value={description}
              onChangeText={setDescription}
            />
            <Text style={styles.fieldLabel}>Select Medium (Language)</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.medRow}>
              {mediums.map((m) => {
                const active = selectedMediumCode === m.code;
                return (
                  <TouchableOpacity
                    key={m.id}
                    style={[styles.medChip, active && styles.medChipActive]}
                    onPress={() => setSelectedMediumCode(m.code)}
                  >
                    <Text style={[styles.medText, active && { color: '#fff' }]}>
                      {m.displayName}
                    </Text>
                  </TouchableOpacity>
                );
              })}
              <TouchableOpacity
                style={[styles.medChip, { borderWidth: 1, borderColor: AppColors.primaryNavy }]}
                onPress={() => setLangModal(true)}
              >
                <Text style={styles.medText}>+ Add Language</Text>
              </TouchableOpacity>
            </ScrollView>
            <Text style={styles.fieldLabel}>Shuffle MCQs for Students</Text>
            <View style={styles.medRow}>
              <TouchableOpacity
                style={[styles.medChip, !shuffleQuestions && styles.medChipActive]}
                onPress={() => setShuffleQuestions(false)}
              >
                <Text style={[styles.medText, !shuffleQuestions && { color: '#fff' }]}>OFF</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.medChip, shuffleQuestions && styles.medChipActive]}
                onPress={() => setShuffleQuestions(true)}
              >
                <Text style={[styles.medText, shuffleQuestions && { color: '#fff' }]}>
                  ON (Shuffle Order)
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.modalBtns}>
              <TouchableOpacity
                onPress={() => setCreateModal(false)}
                style={AppStyles.outlinedButton}
              >
                <Text style={AppStyles.outlinedButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={AppStyles.primaryButton}
                onPress={async () => {
                  if (!title.trim()) { Alert.alert('Title needed', 'Enter a name for the test.'); return; }
                  await createLiveTest({
                    title,
                    description,
                    testDate: new Date().toISOString(),
                    status: 'draft',
                    folderId: currentFolderId,
                    mediumCode: selectedMediumCode,
                    shuffleQuestions,
                  });
                  setTitle('');
                  setDescription('');
                  setShuffleQuestions(false);
                  setCreateModal(false);
                }}
              >
                <Text style={{ color: '#fff', fontWeight: '600' }}>Create</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Import JSON MCQs Modal */}
      <Modal visible={jsonModal} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              Import JSON MCQs {jsonTargetTest ? `→ ${jsonTargetTest.title}` : ''}
            </Text>
            <TouchableOpacity style={AppStyles.outlinedButton} onPress={handlePickJsonFile}>
              <Ionicons name="cloud-upload-outline" size={18} color={AppColors.primaryNavy} />
              <Text style={[AppStyles.outlinedButtonText, { marginLeft: 6 }]}>
                Upload .json File
              </Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setJsonText(McqImportParser.sampleJsonTemplate)}>
              <Text style={styles.sampleLink}>Load Sample JSON Format</Text>
            </TouchableOpacity>
            <TextInput
              style={[AppStyles.input, { minHeight: 150, textAlignVertical: 'top' }]}
              placeholder="Or paste JSON array of MCQs here..."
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
                  if (!jsonTargetTest || !jsonText.trim()) return;
                  await runJsonImportForTest(jsonText.trim(), jsonTargetTest);
                  setJsonModal(false);
                }}
              >
                <Text style={{ color: '#fff', fontWeight: '600' }}>Convert & Import</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Add Language Modal */}
      <Modal visible={langModal} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Add Language / Medium</Text>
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
                <Text style={{ color: '#fff', fontWeight: '600' }}>Add Language</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Questions Review & Edit Modal */}
      <Modal visible={questionsModal} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={[styles.modalCard, { maxHeight: '88%' }]}>
            <View style={styles.rowBetween}>
              <Text style={styles.modalTitle} numberOfLines={1}>
                MCQs & Answers ({testQuestions.length})
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                {!editingLtQ && !addingLtQ && (
                  <TouchableOpacity
                    style={[styles.smallBtn, { backgroundColor: AppColors.primaryNavy }]}
                    onPress={startAddLtQuestion}
                  >
                    <Text style={[styles.smallBtnText, { color: '#fff' }]}>+ Add MCQ</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity onPress={() => setQuestionsModal(false)}>
                  <Ionicons name="close" size={24} color={AppColors.primaryNavy} />
                </TouchableOpacity>
              </View>
            </View>

            {editingLtQ || addingLtQ ? (
              <ScrollView contentContainerStyle={{ gap: 10 }}>
                <Text style={styles.fieldLabel}>
                  {editingLtQ ? `Editing ${editingLtQ.questionKey}` : `Add New Question (Q${testQuestions.length + 1})`}
                </Text>
                <TextInput
                  style={[AppStyles.input, { minHeight: 64 }]}
                  placeholder="Question text"
                  multiline
                  value={ltQText}
                  onChangeText={setLtQText}
                />
                <TextInput style={AppStyles.input} placeholder="Option A" value={ltOptA} onChangeText={setLtOptA} />
                <TextInput style={AppStyles.input} placeholder="Option B" value={ltOptB} onChangeText={setLtOptB} />
                <TextInput style={AppStyles.input} placeholder="Option C" value={ltOptC} onChangeText={setLtOptC} />
                <TextInput style={AppStyles.input} placeholder="Option D" value={ltOptD} onChangeText={setLtOptD} />
                <View style={styles.medRow}>
                  {(['A', 'B', 'C', 'D'] as const).map((k) => (
                    <TouchableOpacity
                      key={k}
                      style={[styles.medChip, ltCorrect === k && styles.medChipActive]}
                      onPress={() => setLtCorrect(k)}
                    >
                      <Text style={[styles.medText, ltCorrect === k && { color: '#fff' }]}>
                        Ans: {k}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <TextInput
                  style={AppStyles.input}
                  placeholder="Explanation (optional)"
                  value={ltExp}
                  onChangeText={setLtExp}
                />
                <View style={styles.modalBtns}>
                  <TouchableOpacity
                    onPress={() => {
                      setEditingLtQ(null);
                      setAddingLtQ(false);
                    }}
                    style={AppStyles.outlinedButton}
                  >
                    <Text style={AppStyles.outlinedButtonText}>Back</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={AppStyles.primaryButton} onPress={handleSaveLtQuestion}>
                    <Text style={{ color: '#fff', fontWeight: '500' }}>
                      {editingLtQ ? 'Save Answer' : 'Add Question'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </ScrollView>
            ) : (
              <ScrollView contentContainerStyle={{ gap: 10 }}>
                {testQuestions.map((q, idx) => {
                  const ans = (q.correctOption || 'A').toUpperCase();
                  const opts = [
                    { k: 'A', val: q.optionA },
                    { k: 'B', val: q.optionB },
                    { k: 'C', val: q.optionC },
                    { k: 'D', val: q.optionD },
                  ];
                  return (
                    <View key={q.id} style={[AppStyles.card, { padding: 12, gap: 6 }]}>
                      <View style={styles.rowBetween}>
                        <Text style={{ fontSize: 12, fontWeight: '600', color: AppColors.secondaryMaroon }}>
                          {q.questionKey || `Q${idx + 1}`} • Ans: {ans}
                        </Text>
                        <View style={{ flexDirection: 'row', gap: 10 }}>
                          <TouchableOpacity onPress={() => startEditLtQuestion(q)}>
                            <Ionicons name="pencil-outline" size={18} color={AppColors.primaryNavy} />
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={async () => {
                              await deleteLiveTestQuestion(q.id);
                              if (qTest) setTestQuestions(await getLiveTestQuestions(qTest.id));
                            }}
                          >
                            <Ionicons name="trash-outline" size={18} color={AppColors.errorRed} />
                          </TouchableOpacity>
                        </View>
                      </View>
                      <Text style={{ fontSize: 13, color: AppColors.textPrimary }}>{q.questionText}</Text>
                      {opts.map((o) => (
                        <Text
                          key={o.k}
                          style={{
                            fontSize: 12,
                            color: o.k === ans ? AppColors.successGreen : AppColors.textSecondary,
                            fontWeight: o.k === ans ? '600' : '400',
                          }}
                        >
                          {o.k}. {o.val} {o.k === ans ? '✓' : ''}
                        </Text>
                      ))}
                      {!!q.explanation && (
                        <Text style={{ fontSize: 11, color: AppColors.textMuted }}>
                          Explanation: {q.explanation}
                        </Text>
                      )}
                    </View>
                  );
                })}
                {testQuestions.length === 0 && (
                  <Text style={styles.empty}>No questions imported yet. Tap "Import JSON MCQs".</Text>
                )}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* Results & Export Modal */}
      <Modal visible={resultsModal} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={[styles.modalCard, { maxHeight: '85%' }]}>
            <View style={styles.rowBetween}>
              <Text style={styles.modalTitle}>Ranked Results ({submissions.length})</Text>
              <TouchableOpacity onPress={() => setResultsModal(false)}>
                <Ionicons name="close" size={24} color={AppColors.primaryNavy} />
              </TouchableOpacity>
            </View>

            {activeTest && (
              <View style={styles.exportRow}>
                <TouchableOpacity
                  style={[AppStyles.navyButton, { flex: 1 }]}
                  onPress={() => LiveTestExporter.shareExcel(activeTest, submissions)}
                >
                  <Text style={{ color: '#fff', fontWeight: '600', fontSize: 12 }}>
                    Export Excel
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[AppStyles.primaryButton, { flex: 1 }]}
                  onPress={() => LiveTestExporter.shareOrPrintPdf(activeTest, submissions)}
                >
                  <Text style={{ color: '#fff', fontWeight: '600', fontSize: 12 }}>
                    Download PDF
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            <ScrollView style={{ marginTop: 8 }}>
              {submissions.map((s) => (
                <View key={s.id} style={styles.subRow}>
                  <Text style={styles.rankBadge}>#{s.rank}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.subName}>{s.studentName}</Text>
                    <Text style={styles.subMeta}>
                      {s.phoneNumber} • {s.location}
                      {s.email ? ` • ${s.email}` : ''}
                    </Text>
                    <Text style={styles.subMeta}>
                      Marks: {s.marksObtained.toFixed(2)} / {s.totalQuestions} • Submitted:{' '}
                      {new Date(s.submittedAt).toLocaleString()}
                    </Text>
                  </View>
                  <Text style={styles.subScore}>{s.percentage.toFixed(1)}%</Text>
                </View>
              ))}
              {submissions.length === 0 && (
                <Text style={styles.empty}>No submissions yet.</Text>
              )}
            </ScrollView>
          </View>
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
  folderCard: { padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  folderIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: AppColors.primaryNavy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  folderName: { fontSize: 14, fontWeight: '500', color: AppColors.primaryNavy },
  iconBtn: { padding: 6 },
  card: { padding: 14, gap: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { flex: 1, fontSize: 15, fontWeight: '500', color: AppColors.primaryNavy },
  desc: { fontSize: 12, color: AppColors.textSecondary },
  meta: { fontSize: 11, fontWeight: '600', color: AppColors.textMuted },
  btnRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4, flexWrap: 'wrap' },
  smallBtn: {
    backgroundColor: AppColors.surfaceCream,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  smallBtnText: { fontSize: 12, fontWeight: '600', color: AppColors.primaryNavy },
  fieldLabel: { fontSize: 12, fontWeight: '600', color: AppColors.textSecondary },
  medRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  medChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: AppColors.surfaceCream,
  },
  medChipActive: { backgroundColor: AppColors.primaryNavy },
  medText: { fontSize: 12, fontWeight: '600', color: AppColors.primaryNavy },
  sampleLink: { fontSize: 12, fontWeight: '600', color: AppColors.infoBlue },
  modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 20 },
  modalCard: { backgroundColor: AppColors.surfaceWhite, borderRadius: 16, padding: 18, gap: 12 },
  modalTitle: { fontSize: 17, fontWeight: '500', color: AppColors.primaryNavy },
  modalBtns: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  exportRow: { flexDirection: 'row', gap: 10 },
  subRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: AppColors.borderSubtle,
  },
  rankBadge: { fontSize: 14, fontWeight: '500', color: AppColors.secondaryMaroon, width: 32 },
  subName: { fontSize: 14, fontWeight: '500', color: AppColors.primaryNavy },
  subMeta: { fontSize: 11, color: AppColors.textSecondary },
  subScore: { fontSize: 14, fontWeight: '500', color: AppColors.successGreen },
  empty: { textAlign: 'center', color: AppColors.textMuted, padding: 20 },
});
