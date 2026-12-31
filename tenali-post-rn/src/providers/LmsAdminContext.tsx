import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { DataSync } from '../core/utils/dataSync';
import { ImportParseResult } from '../core/utils/mcqImportParser';
import {
  defaultLmsSettings,
  LiveTestFolder,
  LmsAuditLog,
  LmsLiveTest,
  LmsLiveTestQuestion,
  LmsLiveTestSubmission,
  LmsMcqQuestion,
  LmsSettings,
  LmsStudentSummary,
  McqChapter,
  McqMedium,
  McqQuestionSet,
  McqTopic,
  NoteFolder,
  PdfMaterial,
} from '../models/lms';
import { LmsAdminService } from '../services/lmsAdminService';

interface LmsAdminContextValue {
  settings: LmsSettings;
  auditLogs: LmsAuditLog[];
  topics: McqTopic[];
  mediums: McqMedium[];
  liveTestFolders: LiveTestFolder[];
  liveTests: LmsLiveTest[];
  noteFolders: NoteFolder[];
  notes: PdfMaterial[];
  students: LmsStudentSummary[];
  isLoading: boolean;
  errorMessage: string | null;
  totalMcqQuestionsCount: number;
  activeLiveTestsCount: number;
  totalLiveTestSubmissionsCount: number;
  loadOverview: () => Promise<void>;
  loadPublicSettings: () => Promise<LmsSettings>;
  loadLiveTestCatalog: () => Promise<void>;
  loadNotesCatalog: () => Promise<void>;
  toggleMcqEnabled: (enabled: boolean) => Promise<void>;
  toggleLiveTestEnabled: (enabled: boolean) => Promise<void>;
  toggleNotesEnabled: (enabled: boolean) => Promise<void>;
  toggleVideosEnabled: (enabled: boolean) => Promise<void>;
  updateSettings: (next: LmsSettings) => Promise<void>;
  updateAdminProfile: (name: string, phone: string, newPassword?: string) => Promise<void>;
  loadAuditLogs: (targetType?: string, search?: string) => Promise<void>;
  loadTopics: (publishedOnly?: boolean) => Promise<void>;
  createTopic: (params: {
    name: string;
    parentId?: string | null;
    description?: string;
    displayOrder?: number;
    isPublished?: boolean;
  }) => Promise<void>;
  updateTopic: (topic: McqTopic) => Promise<void>;
  deleteTopicTree: (topicId: string) => Promise<void>;
  getChapters: (topicId: string, publishedOnly?: boolean) => Promise<McqChapter[]>;
  createChapter: (params: {
    topicId: string;
    title: string;
    description?: string;
    displayOrder?: number;
    isPublished?: boolean;
  }) => Promise<void>;
  updateChapter: (chapter: McqChapter) => Promise<void>;
  deleteChapter: (chapterId: string) => Promise<void>;
  createMedium: (code: string, displayName: string) => Promise<void>;
  getQuestionSetsForChapter: (
    chapterId: string,
    publishedOnly?: boolean
  ) => Promise<McqQuestionSet[]>;
  getQuestionSetsForChapters: (
    chapterIds: string[],
    publishedOnly?: boolean
  ) => Promise<Record<string, McqQuestionSet[]>>;
  attachChapterLanguage: (chapterId: string, mediumId: string) => Promise<McqQuestionSet>;
  deleteChapterLanguage: (chapterId: string, mediumId: string) => Promise<void>;
  getQuestionsForSet: (setId: string) => Promise<LmsMcqQuestion[]>;
  addMcqQuestion: (q: LmsMcqQuestion) => Promise<void>;
  updateMcqQuestion: (q: LmsMcqQuestion) => Promise<void>;
  deleteMcqQuestion: (questionId: string, setId: string) => Promise<void>;
  clearMcqQuestionSet: (setId: string) => Promise<void>;
  importMcqQuestions: (params: {
    topicId: string;
    chapterId: string;
    mediumId: string;
    mediumCode: string;
    parsed: ImportParseResult;
    fileName: string;
    fileType: string;
    publishImmediately: boolean;
    replaceExisting: boolean;
  }) => Promise<McqQuestionSet>;
  createLiveTestFolder: (name: string, parentId?: string | null) => Promise<LiveTestFolder>;
  updateLiveTestFolder: (folder: LiveTestFolder) => Promise<void>;
  deleteLiveTestFolder: (folderId: string) => Promise<void>;
  createLiveTest: (params: {
    title: string;
    description: string;
    testDate: string;
    status?: string;
    folderId?: string | null;
    mediumCode?: string;
    shuffleQuestions?: boolean;
  }) => Promise<LmsLiveTest>;
  updateLiveTest: (test: LmsLiveTest) => Promise<void>;
  duplicateAndShuffleLiveTest: (testId: string) => Promise<LmsLiveTest | null>;
  deleteLiveTest: (testId: string) => Promise<void>;
  getLiveTestQuestions: (testId: string) => Promise<LmsLiveTestQuestion[]>;
  addLiveTestQuestion: (q: LmsLiveTestQuestion) => Promise<void>;
  updateLiveTestQuestion: (q: LmsLiveTestQuestion) => Promise<void>;
  deleteLiveTestQuestion: (questionId: string) => Promise<void>;
  importLiveTestQuestions: (
    testId: string,
    parsed: ImportParseResult,
    replaceExisting?: boolean
  ) => Promise<number>;
  getLiveTestSubmissions: (testId: string) => Promise<LmsLiveTestSubmission[]>;
  createNoteFolder: (name: string, parentId?: string | null) => Promise<NoteFolder>;
  updateNoteFolder: (folder: NoteFolder) => Promise<void>;
  deleteNoteFolder: (folderId: string) => Promise<void>;
  createPdfMaterial: (note: PdfMaterial) => Promise<PdfMaterial>;
  updatePdfMaterial: (note: PdfMaterial) => Promise<void>;
  deletePdfMaterial: (noteId: string) => Promise<void>;
}

const LmsAdminContext = createContext<LmsAdminContextValue | null>(null);

export const LmsAdminProvider: React.FC<{ children: React.ReactNode; adminMode?: boolean }> = ({
  children,
  adminMode = false,
}) => {
  const [settings, setSettings] = useState<LmsSettings>(defaultLmsSettings);
  const [auditLogs, setAuditLogs] = useState<LmsAuditLog[]>([]);
  const [topics, setTopics] = useState<McqTopic[]>([]);
  const [mediums, setMediums] = useState<McqMedium[]>([]);
  const [liveTestFolders, setLiveTestFolders] = useState<LiveTestFolder[]>([]);
  const [liveTests, setLiveTests] = useState<LmsLiveTest[]>([]);
  const [noteFolders, setNoteFolders] = useState<NoteFolder[]>([]);
  const [notes, setNotes] = useState<PdfMaterial[]>([]);
  const [students, setStudents] = useState<LmsStudentSummary[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const totalMcqQuestionsCount = topics.reduce((sum, t) => sum + t.questionCount, 0);
  const activeLiveTestsCount = liveTests.filter((t) => t.status === 'published').length;
  const totalLiveTestSubmissionsCount = liveTests.reduce(
    (sum, t) => sum + t.attemptsCount,
    0
  );

  const loadOverview = async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const [s, t, m, ltf, lt, nf, n, stu, logs] = await Promise.all([
        LmsAdminService.getSettings(),
        LmsAdminService.getTopics(),
        LmsAdminService.getMediums(),
        LmsAdminService.getLiveTestFolders(),
        LmsAdminService.getLiveTests(),
        LmsAdminService.getNoteFolders(),
        LmsAdminService.getNotes(),
        adminMode ? LmsAdminService.getStudentsDirectory() : Promise.resolve<LmsStudentSummary[]>([]),
        adminMode ? LmsAdminService.getAuditLogs() : Promise.resolve<LmsAuditLog[]>([]),
      ]);
      setSettings(s);
      setTopics(t);
      setMediums(m);
      setLiveTestFolders(ltf);
      setLiveTests(lt);
      setNoteFolders(nf);
      setNotes(n);
      if (adminMode) {
        setStudents(stu);
        setAuditLogs(logs);
      }
    } catch (e: any) {
      setErrorMessage(e?.message ?? String(e));
    } finally {
      setIsLoading(false);
    }
  };

  const syncingRef = useRef(false);

  useEffect(() => {
    if (adminMode) {
      loadOverview();
    } else {
      void loadPublicSettings();
    }
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;
    return DataSync.subscribe((topic) => {
      if (syncingRef.current) return;
      if (topic === 'videos' || topic === 'announcements') return;
      if (refreshTimer) clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => {
        syncingRef.current = true;
        const job = adminMode
          ? loadOverview()
          : topic === 'mcq'
          ? Promise.all([LmsAdminService.getTopics(), LmsAdminService.getMediums()]).then(([t, m]) => {
              setTopics(t);
              setMediums(m);
            })
          : topic === 'liveTests'
          ? Promise.all([LmsAdminService.getLiveTestFolders(), LmsAdminService.getLiveTests()]).then(([ltf, lt]) => {
              setLiveTestFolders(ltf);
              setLiveTests(lt);
            })
          : topic === 'notes'
          ? Promise.all([LmsAdminService.getNoteFolders(), LmsAdminService.getNotes()]).then(([nf, n]) => {
              setNoteFolders(nf);
              setNotes(n);
            })
          : loadPublicSettings();
        Promise.resolve(job).catch(() => {}).finally(() => {
          syncingRef.current = false;
        });
      }, 350);
    });
  }, [adminMode]);

  const loadPublicSettings = async (): Promise<LmsSettings> => {
    try {
      const next = await LmsAdminService.getSettings();
      setSettings(next);
      return next;
    } catch {
      return settings;
    }
  };

  const loadLiveTestCatalog = async () => {
    try {
      const [ltf, lt] = await Promise.all([
        LmsAdminService.getLiveTestFolders(),
        LmsAdminService.getLiveTests(),
      ]);
      setLiveTestFolders(ltf);
      setLiveTests(lt);
    } catch (e: any) {
      setErrorMessage(e?.message ?? String(e));
    }
  };

  const loadNotesCatalog = async () => {
    try {
      const [nf, n] = await Promise.all([
        LmsAdminService.getNoteFolders(),
        LmsAdminService.getNotes(),
      ]);
      setNoteFolders(nf);
      setNotes(n);
    } catch (e: any) {
      setErrorMessage(e?.message ?? String(e));
    }
  };

  const toggleMcqEnabled = async (enabled: boolean) => {
    await LmsAdminService.toggleMcqEnabled(enabled);
    setSettings((prev) => ({ ...prev, mcqEnabled: enabled }));
  };

  const toggleLiveTestEnabled = async (enabled: boolean) => {
    await LmsAdminService.toggleLiveTestEnabled(enabled);
    setSettings((prev) => ({ ...prev, liveTestEnabled: enabled }));
  };

  const toggleNotesEnabled = async (enabled: boolean) => {
    await LmsAdminService.toggleNotesEnabled(enabled);
    setSettings((prev) => ({ ...prev, notesEnabled: enabled }));
  };

  const toggleVideosEnabled = async (enabled: boolean) => {
    await LmsAdminService.toggleVideosEnabled(enabled);
    setSettings((prev) => ({ ...prev, videosEnabled: enabled }));
  };

  const updateSettings = async (next: LmsSettings) => {
    await LmsAdminService.updateSettings(next);
    setSettings(next);
    setAuditLogs(await LmsAdminService.getAuditLogs());
  };

  const updateAdminProfile = async (
    name: string,
    phone: string,
    newPassword?: string
  ) => {
    await LmsAdminService.updateAdminProfile(name, phone, newPassword);
    setAuditLogs(await LmsAdminService.getAuditLogs());
  };

  const loadAuditLogs = async (targetType = 'all', search = '') => {
    setAuditLogs(await LmsAdminService.getAuditLogs(targetType, search));
  };

  const loadTopics = async (publishedOnly = false) => {
    const [t, m] = await Promise.all([
      LmsAdminService.getTopics(publishedOnly),
      LmsAdminService.getMediums(),
    ]);
    setTopics(t);
    setMediums(m);
  };

  const createTopic = async (params: {
    name: string;
    parentId?: string | null;
    description?: string;
    displayOrder?: number;
    isPublished?: boolean;
  }) => {
    await LmsAdminService.createTopic(params);
    await loadTopics();
  };

  const updateTopic = async (topic: McqTopic) => {
    await LmsAdminService.updateTopic(topic);
    await loadTopics();
  };

  const deleteTopicTree = async (topicId: string) => {
    await LmsAdminService.deleteTopicTree(topicId);
    await loadTopics();
  };

  const getChapters = (topicId: string, publishedOnly = false) =>
    LmsAdminService.getChapters(topicId, publishedOnly);

  const createChapter = async (params: {
    topicId: string;
    title: string;
    description?: string;
    displayOrder?: number;
    isPublished?: boolean;
  }) => {
    await LmsAdminService.createChapter(params);
    await loadTopics();
  };

  const updateChapter = async (chapter: McqChapter) => {
    await LmsAdminService.updateChapter(chapter);
  };

  const deleteChapter = async (chapterId: string) => {
    await LmsAdminService.deleteChapter(chapterId);
    await loadTopics();
  };

  const createMedium = async (code: string, displayName: string) => {
    await LmsAdminService.createMedium(code, displayName);
    setMediums(await LmsAdminService.getMediums());
  };

  const getQuestionSetsForChapter = (chapterId: string, publishedOnly = false) =>
    LmsAdminService.getQuestionSetsForChapter(chapterId, publishedOnly);

  const getQuestionSetsForChapters = (chapterIds: string[], publishedOnly = false) =>
    LmsAdminService.getQuestionSetsForChapters(chapterIds, publishedOnly);

  const attachChapterLanguage = (chapterId: string, mediumId: string) =>
    LmsAdminService.attachChapterLanguage(chapterId, mediumId);

  const deleteChapterLanguage = (chapterId: string, mediumId: string) =>
    LmsAdminService.deleteChapterLanguage(chapterId, mediumId);

  const getQuestionsForSet = (setId: string) => LmsAdminService.getQuestionsForSet(setId);

  const addMcqQuestion = async (q: LmsMcqQuestion) => {
    await LmsAdminService.addMcqQuestion(q);
    await loadTopics();
  };

  const updateMcqQuestion = (q: LmsMcqQuestion) => LmsAdminService.updateMcqQuestion(q);

  const deleteMcqQuestion = async (questionId: string, setId: string) => {
    await LmsAdminService.deleteMcqQuestion(questionId, setId);
    await loadTopics();
  };

  const clearMcqQuestionSet = async (setId: string) => {
    await LmsAdminService.clearMcqQuestionSet(setId);
    await loadTopics();
  };

  const importMcqQuestions = async (params: {
    topicId: string;
    chapterId: string;
    mediumId: string;
    mediumCode: string;
    parsed: ImportParseResult;
    fileName: string;
    fileType: string;
    publishImmediately: boolean;
    replaceExisting: boolean;
  }) => {
    const res = await LmsAdminService.importMcqQuestions(params);
    await loadTopics();
    return res;
  };

  const createLiveTestFolder = async (name: string, parentId?: string | null) => {
    const f = await LmsAdminService.createLiveTestFolder(name, parentId);
    setLiveTestFolders(await LmsAdminService.getLiveTestFolders());
    return f;
  };

  const updateLiveTestFolder = async (folder: LiveTestFolder) => {
    await LmsAdminService.updateLiveTestFolder(folder);
    setLiveTestFolders(await LmsAdminService.getLiveTestFolders());
  };

  const deleteLiveTestFolder = async (folderId: string) => {
    await LmsAdminService.deleteLiveTestFolder(folderId);
    setLiveTestFolders(await LmsAdminService.getLiveTestFolders());
    setLiveTests(await LmsAdminService.getLiveTests());
  };

  const createLiveTest = async (params: {
    title: string;
    description: string;
    testDate: string;
    status?: string;
    folderId?: string | null;
    mediumCode?: string;
    shuffleQuestions?: boolean;
  }) => {
    const t = await LmsAdminService.createLiveTest(params);
    setLiveTests(await LmsAdminService.getLiveTests());
    return t;
  };

  const updateLiveTest = async (test: LmsLiveTest) => {
    await LmsAdminService.updateLiveTest(test);
    setLiveTests(await LmsAdminService.getLiveTests());
  };

  const duplicateAndShuffleLiveTest = async (testId: string) => {
    const created = await LmsAdminService.duplicateAndShuffleLiveTest(testId);
    setLiveTests(await LmsAdminService.getLiveTests());
    return created;
  };

  const deleteLiveTest = async (testId: string) => {
    await LmsAdminService.deleteLiveTest(testId);
    setLiveTests(await LmsAdminService.getLiveTests());
  };

  const getLiveTestQuestions = (testId: string) =>
    LmsAdminService.getLiveTestQuestions(testId);

  const addLiveTestQuestion = async (q: LmsLiveTestQuestion) => {
    await LmsAdminService.addLiveTestQuestion(q);
    setLiveTests(await LmsAdminService.getLiveTests());
  };

  const updateLiveTestQuestion = async (q: LmsLiveTestQuestion) => {
    await LmsAdminService.updateLiveTestQuestion(q);
    setLiveTests(await LmsAdminService.getLiveTests());
  };

  const deleteLiveTestQuestion = async (questionId: string) => {
    await LmsAdminService.deleteLiveTestQuestion(questionId);
    setLiveTests(await LmsAdminService.getLiveTests());
  };

  const importLiveTestQuestions = async (
    testId: string,
    parsed: ImportParseResult,
    replaceExisting = false
  ) => {
    const count = await LmsAdminService.importLiveTestQuestions(testId, parsed, replaceExisting);
    setLiveTests(await LmsAdminService.getLiveTests());
    return count;
  };

  const getLiveTestSubmissions = (testId: string) =>
    LmsAdminService.getLiveTestSubmissions(testId);

  const createNoteFolder = async (name: string, parentId?: string | null) => {
    const f = await LmsAdminService.createNoteFolder(name, parentId);
    setNoteFolders(await LmsAdminService.getNoteFolders());
    return f;
  };

  const updateNoteFolder = async (folder: NoteFolder) => {
    await LmsAdminService.updateNoteFolder(folder);
    setNoteFolders(await LmsAdminService.getNoteFolders());
  };

  const deleteNoteFolder = async (folderId: string) => {
    await LmsAdminService.deleteNoteFolder(folderId);
    setNoteFolders(await LmsAdminService.getNoteFolders());
    setNotes(await LmsAdminService.getNotes());
  };

  const createPdfMaterial = async (note: PdfMaterial) => {
    const created = await LmsAdminService.createPdfMaterial(note);
    setNotes(await LmsAdminService.getNotes());
    return created;
  };

  const updatePdfMaterial = async (note: PdfMaterial) => {
    await LmsAdminService.updatePdfMaterial(note);
    setNotes(await LmsAdminService.getNotes());
  };

  const deletePdfMaterial = async (noteId: string) => {
    await LmsAdminService.deletePdfMaterial(noteId);
    setNotes(await LmsAdminService.getNotes());
  };

  return (
    <LmsAdminContext.Provider
      value={{
        settings,
        auditLogs,
        topics,
        mediums,
        liveTestFolders,
        liveTests,
        noteFolders,
        notes,
        students,
        isLoading,
        errorMessage,
        totalMcqQuestionsCount,
        activeLiveTestsCount,
        totalLiveTestSubmissionsCount,
        loadOverview,
        loadPublicSettings,
        loadLiveTestCatalog,
        loadNotesCatalog,
        toggleMcqEnabled,
        toggleLiveTestEnabled,
        toggleNotesEnabled,
        toggleVideosEnabled,
        updateSettings,
        updateAdminProfile,
        loadAuditLogs,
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
        getQuestionSetsForChapters,
        attachChapterLanguage,
        deleteChapterLanguage,
        getQuestionsForSet,
        addMcqQuestion,
        updateMcqQuestion,
        deleteMcqQuestion,
        clearMcqQuestionSet,
        importMcqQuestions,
        createLiveTestFolder,
        updateLiveTestFolder,
        deleteLiveTestFolder,
        createLiveTest,
        updateLiveTest,
        duplicateAndShuffleLiveTest,
        deleteLiveTest,
        getLiveTestQuestions,
        addLiveTestQuestion,
        updateLiveTestQuestion,
        deleteLiveTestQuestion,
        importLiveTestQuestions,
        getLiveTestSubmissions,
        createNoteFolder,
        updateNoteFolder,
        deleteNoteFolder,
        createPdfMaterial,
        updatePdfMaterial,
        deletePdfMaterial,
      }}
    >
      {children}
    </LmsAdminContext.Provider>
  );
};

export const useLmsAdmin = () => {
  const ctx = useContext(LmsAdminContext);
  if (!ctx) throw new Error('useLmsAdmin must be used inside LmsAdminProvider');
  return ctx;
};
