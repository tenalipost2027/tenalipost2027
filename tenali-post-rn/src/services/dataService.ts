import {
  Chapter,
  chapterFromJson,
  Exam,
  examFromJson,
  LiveTest,
  liveTestFromJson,
  LiveTestSubmission,
  Question,
  questionFromJson,
  StudyNote,
  studyNoteFromJson,
  VideoFolder,
  videoFolderFromJson,
  VideoLesson,
  videoLessonFromJson,
} from '../models';
import { DataSync } from '../core/utils/dataSync';
import { cachedFetch } from '../core/utils/readCache';
import { AdminService } from './adminService';
import { AuthService } from './authService';
import { LmsAdminService } from './lmsAdminService';
import { SupabaseService } from './supabaseService';

function mergeById<T extends { id: string }>(...lists: T[][]): T[] {
  const seen = new Set<string>();
  const merged: T[] = [];
  for (const list of lists) {
    for (const item of list) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        merged.push(item);
      }
    }
  }
  return merged;
}

class DataServiceClass {
  constructor() {
    DataSync.registerExternalRefresh(async () => {
      await Promise.all([
        AdminService.reloadFromStorage(),
        LmsAdminService.reloadFromStorage(),
      ]);
    });
  }

  private get _useRemoteSupabase(): boolean {
    return (
      SupabaseService.isInitialized &&
      SupabaseService.client !== null &&
      !AuthService.isLocalSession
    );
  }

  async getMcqFolders(): Promise<Exam[]> {
    const topics = await LmsAdminService.getTopics(true);
    return topics.filter(t => !t.parentId && t.isActive).map(t => ({
      id: t.id, title: t.name, subtitle: t.description || 'Open this subject to choose a chapter and medium.',
      code: 'TOPIC', totalChapters: t.chapterCount, totalQuestions: t.questionCount, iconName: 'folder',
    }));
  }

  async getCadreExams(): Promise<Exam[]> {
    const ttl = AuthService.isAdmin ? 0 : 120_000;
    return cachedFetch('data:cadre_exams', ttl, async () => {
      let remoteExams: Exam[] = [];
      if (this._useRemoteSupabase && SupabaseService.client) {
        try {
          const { data, error } = await SupabaseService.client
            .from('exams')
            .select()
            .order('created_at');
          if (!error && Array.isArray(data)) {
            remoteExams = data.map(examFromJson);
          }
        } catch (e) {
          console.warn('[DataService] Exams query notice:', e);
        }
      }
      const adminExams = await AdminService.getExams();
      return mergeById(adminExams, remoteExams);
    });
  }

  async getExams(): Promise<Exam[]> {
    const ttl = AuthService.isAdmin ? 0 : 60_000;
    return cachedFetch('data:exams', ttl, async () => {
      const [localExams, lmsTopics] = await Promise.all([
        this.getCadreExams(),
        LmsAdminService.getTopics(true),
      ]);

      const topicAsExams: Exam[] = lmsTopics
        .filter((t) => !t.parentId && !localExams.some((e) => e.id === t.id))
        .map((t) => ({
          id: t.id,
          title: t.name,
          subtitle: t.description || t.category || 'Departmental MCQ Topic',
          code: 'TOPIC',
          totalChapters: t.chapterCount,
          totalQuestions: t.questionCount,
          iconName: 'school',
        }));

      return mergeById(localExams, topicAsExams);
    });
  }

  async getChapters(examId: string): Promise<Chapter[]> {
    let remoteChapters: Chapter[] = [];
    if (this._useRemoteSupabase && SupabaseService.client) {
      try {
        const { data, error } = await SupabaseService.client
          .from('chapters')
          .select()
          .eq('exam_id', examId)
          .order('chapter_number');
        if (!error && Array.isArray(data)) {
          remoteChapters = data.map(chapterFromJson);
        }
      } catch (e) {
        console.warn('[DataService] Chapters query notice:', e);
      }
    }

    const [adminChapters, lmsChapters] = await Promise.all([
      AdminService.getChapters(examId),
      LmsAdminService.getChapters(examId, true),
    ]);

    const mappedLmsChapters: Chapter[] = lmsChapters.map((c) => ({
      id: c.id,
      examId: c.topicId,
      title: c.title,
      description: c.description ?? null,
      chapterNumber: c.displayOrder,
      totalQuestions: c.questionCount,
      supportedLanguages: ['en', 'te', 'hi'],
    }));

    return mergeById(mappedLmsChapters, adminChapters, remoteChapters);
  }

  async getPracticeQuestions(
    chapterId: string,
    languageCode: string
  ): Promise<Question[]> {
    let remoteQuestions: Question[] = [];
    if (this._useRemoteSupabase && SupabaseService.client) {
      try {
        const { data, error } = await SupabaseService.client
          .from('questions')
          .select()
          .eq('chapter_id', chapterId)
          .eq('language_code', languageCode)
          .order('question_number');
        if (!error && Array.isArray(data)) {
          remoteQuestions = data.map(questionFromJson);
        }
      } catch (e) {
        console.warn('[DataService] Questions query notice:', e);
      }
    }

    const [adminQuestions, lmsQuestions] = await Promise.all([
      AdminService.getQuestions({ chapterId, languageCode, isPublished: true }),
      LmsAdminService.getPublishedQuestionsForChapter(chapterId, languageCode),
    ]);

    const mappedLms: Question[] = lmsQuestions.map((q, idx) => ({
      id: q.id,
      chapterId: q.chapterId ?? chapterId,
      examId: '',
      languageCode: q.language,
      questionText: q.questionText,
      optionA: q.optionA,
      optionB: q.optionB,
      optionC: q.optionC,
      optionD: q.optionD,
      correctOption: q.correctOption,
      explanation: q.explanation ?? null,
      postalRuleRef: null,
      questionNumber: q.displayOrder || idx + 1,
      difficulty: q.difficulty || 'Medium',
      isPublished: true,
    }));

    return mergeById(mappedLms, adminQuestions, remoteQuestions);
  }

  async getLiveTests(): Promise<LiveTest[]> {
    const ttl = AuthService.isAdmin ? 0 : 60_000;
    return cachedFetch('data:live_tests', ttl, async () => {
      let remoteTests: LiveTest[] = [];
      if (this._useRemoteSupabase && SupabaseService.client) {
        try {
          const { data, error } = await SupabaseService.client
            .from('live_tests')
            .select()
            .eq('is_published', true)
            .order('start_time', { ascending: false });
          if (!error && Array.isArray(data)) {
            remoteTests = data.map(liveTestFromJson);
          }
        } catch (e) {
          console.warn('[DataService] LiveTests query notice:', e);
        }
      }

      const [adminTests, lmsTests] = await Promise.all([
        AdminService.getLiveTests(),
        LmsAdminService.getLiveTests(),
      ]);

      const publishedLmsTests: LiveTest[] = lmsTests
        .filter((t) => {
          const status = String(t.status || '').trim().toLowerCase();
          return status === 'published' || status === 'closed' || status === 'live';
        })
        .map((t) => {
          const isClosed = t.status === 'closed';
          const start = new Date(t.testDate || t.createdAt);
          const end = isClosed
            ? new Date(Date.now() - 60 * 1000)
            : new Date(start.getTime() + 7 * 24 * 3600 * 1000);
          return {
            id: t.id,
            title: t.title,
            description: t.description,
            examId: 'mts',
            startTime: start.toISOString(),
            endTime: end.toISOString(),
            durationMinutes: 60,
            totalMarks: t.questionCount || 0,
            totalQuestions: t.questionCount || 0,
            passMarks: Math.ceil((t.questionCount || 0) * 0.4),
            negativeMarksPerWrong: 0,
            isPublished: true,
            isResultsPublished: t.answersReleased,
          };
        });

      return mergeById(
        publishedLmsTests,
        adminTests.filter((t) => t.isPublished),
        remoteTests
      );
    });
  }

  async getLiveTestQuestions(testId: string): Promise<Question[]> {
    const [lmsTests, lmsQs] = await Promise.all([
      LmsAdminService.getLiveTests(),
      LmsAdminService.getLiveTestQuestions(testId),
    ]);
    if (lmsQs.length > 0) {
      const targetTest = lmsTests.find((t) => t.id === testId);
      const list = [...lmsQs];
      if (targetTest?.shuffleQuestions) {
        for (let i = list.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [list[i], list[j]] = [list[j], list[i]];
        }
      }
      return list.map((q, idx) => ({
        id: q.id,
        chapterId: testId,
        examId: 'mts',
        languageCode: targetTest?.mediumCode || 'en',
        questionText: q.questionText,
        optionA: q.optionA,
        optionB: q.optionB,
        optionC: q.optionC,
        optionD: q.optionD,
        correctOption: null,
        explanation: null,
        postalRuleRef: null,
        questionNumber: idx + 1,
        difficulty: 'Medium',
        isPublished: true,
      }));
    }

    const adminQs = await AdminService.getQuestions({ isPublished: true });
    return adminQs.map((q) => ({
      ...q,
      correctOption: null,
      explanation: null,
    }));
  }

  async submitLiveTest(params: {
    testId: string;
    studentName: string;
    phoneNumber: string;
    answers: Record<string, string>;
  }): Promise<LiveTestSubmission> {
    const client = SupabaseService.client;
    if (!client) throw new Error('Sign in before submitting your test.');
    const { data, error } = await client.rpc('submit_lms_test', { p_test_id: params.testId, p_answers: params.answers });
    if (error) throw new Error(error.message);
    const row = data?.[0];
    if (!row) throw new Error('The server did not confirm your submission. Try again.');
    DataSync.emit('liveTests');
    return {
      id: row.id, testId: row.test_id, studentName: row.student_name, phoneNumber: row.phone_number,
      marksObtained: row.marks_obtained, totalMarks: row.total_questions, correctCount: row.correct_count,
      wrongCount: row.wrong_count, skippedCount: row.total_questions - row.attempted_count, percentage: row.percentage,
      rank: 0, answers: row.answers, submittedAt: row.submitted_at,
    };
  }

  async getVideoFolders(examId?: string): Promise<VideoFolder[]> {
    const filterExam = examId && examId !== 'all' ? examId : undefined;
    const ttl = AuthService.isAdmin ? 0 : 60_000;
    return cachedFetch(`data:video_folders:${filterExam || 'all'}`, ttl, async () => {
      if (this._useRemoteSupabase && SupabaseService.client) {
        try {
          let query = SupabaseService.client
            .from('video_folders')
            .select('*')
            .order('display_order', { ascending: true });
          if (filterExam) query = query.eq('exam_id', filterExam);
          const { data, error } = await query;
          if (!error && Array.isArray(data)) {
            return data
              .map(videoFolderFromJson)
              .sort((a, b) => a.displayOrder - b.displayOrder);
          }
          if (error) {
            throw error;
          }
        } catch (e) {
          throw e;
        }
      }
      await AdminService.reloadFromStorage();
      return AdminService.getVideoFolders(filterExam);
    });
  }

  async getVideos(examId?: string): Promise<VideoLesson[]> {
    const filterExam = examId && examId !== 'all' ? examId : undefined;
    const ttl = AuthService.isAdmin ? 0 : 60_000;
    return cachedFetch(`data:videos:${filterExam || 'all'}`, ttl, async () => {
      if (this._useRemoteSupabase && SupabaseService.client) {
        try {
          let query = SupabaseService.client
            .from('videos')
            .select('*')
            .eq('is_published', true)
            .order('display_order', { ascending: true });
          if (filterExam) query = query.eq('exam_id', filterExam);
          const { data, error } = await query;
          if (!error && Array.isArray(data)) {
            return data
              .map(videoLessonFromJson)
              .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
          }
          if (error) {
            throw error;
          }
        } catch (e) {
          throw e;
        }
      }
      await AdminService.reloadFromStorage();
      return AdminService.getVideos(filterExam);
    });
  }

  async getNotes(examId: string): Promise<StudyNote[]> {
    const ttl = AuthService.isAdmin ? 0 : 60_000;
    return cachedFetch(`data:notes:${examId}`, ttl, async () => {
      let remoteNotes: StudyNote[] = [];
      if (this._useRemoteSupabase && SupabaseService.client) {
        try {
          const { data, error } = await SupabaseService.client
            .from('notes')
            .select()
            .eq('exam_id', examId);
          if (!error && Array.isArray(data)) {
            remoteNotes = data.map(studyNoteFromJson);
          }
        } catch (e) {
          console.warn('[DataService] Notes query notice:', e);
        }
      }
      const localNotes = await AdminService.getNotes(examId);
      return mergeById(localNotes, remoteNotes);
    });
  }
}

export const DataService = new DataServiceClass();
