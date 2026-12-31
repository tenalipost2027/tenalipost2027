import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppConstants } from '../core/constants';
import { DataSync } from '../core/utils/dataSync';
import { cachedFetch, invalidateCache } from '../core/utils/readCache';
import { ImportParseResult } from '../core/utils/mcqImportParser';
import { SizeFormatter } from '../core/utils/sizeFormatter';
import {
  defaultLmsSettings,
  LiveTestFolder,
  liveTestFolderFromJson,
  LmsAuditLog,
  LmsLiveTest,
  lmsLiveTestFromJson,
  LmsLiveTestQuestion,
  lmsLiveTestQuestionFromJson,
  LmsLiveTestSubmission,
  lmsLiveTestSubmissionFromJson,
  LmsMcqQuestion,
  lmsMcqQuestionFromJson,
  LmsSettings,
  lmsSettingsFromKeyValueRows,
  LmsStudentSummary,
  McqAttemptRecord,
  McqChapter,
  mcqChapterFromJson,
  McqImportLog,
  McqMedium,
  mcqMediumFromJson,
  McqQuestionSet,
  mcqQuestionSetFromJson,
  McqTopic,
  mcqTopicFromJson,
  NoteFolder,
  noteFolderFromJson,
  PdfMaterial,
  pdfMaterialFromJson,
} from '../models/lms';
import { adminNotices } from '../shared/AdminControls';
import { AuthService } from './authService';
import { SupabaseService } from './supabaseService';

const uid = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
};
const LMS_STORE_STORAGE_KEY = 'tenali_post_lms_store_v1';

class LmsAdminServiceClass {
  private _settings: LmsSettings = { ...defaultLmsSettings };
  private _auditLogs: LmsAuditLog[] = [];
  private _topics: McqTopic[] = [];
  private _chapters: McqChapter[] = [];
  private _mediums: McqMedium[] = [];
  private _questionSets: McqQuestionSet[] = [];
  private _mcqQuestions: LmsMcqQuestion[] = [];
  private _importLogs: McqImportLog[] = [];
  private _mcqAttempts: McqAttemptRecord[] = [];
  private _bookmarksByUser: Record<string, Set<string>> = {};

  private _liveTestFolders: LiveTestFolder[] = [];
  private _liveTests: LmsLiveTest[] = [];
  private _liveTestQuestions: LmsLiveTestQuestion[] = [];
  private _liveTestSubmissions: LmsLiveTestSubmission[] = [];

  private _noteFolders: NoteFolder[] = [];
  private _pdfMaterials: PdfMaterial[] = [];
  private _localUsers: Record<string, any>[] = [];
  private _hydrated = false;
  private _questionMeta: Array<{ id: string; chapterId: string; questionSetId: string; status: string }> = [];
  private _signedUrlCache = new Map<string, { url: string; expiresAt: number }>();
  private _topicCountsRpcAvailable = true;
  private _liveTestCountsRpcAvailable = true;

  private _readTtlMs(studentTtlMs: number): number {
    return AuthService.isAdmin ? 0 : studentTtlMs;
  }

  private _isMissingRpcError(err: any): boolean {
    const code = String(err?.code ?? '');
    const msg = String(err?.message ?? '').toLowerCase();
    return code === 'PGRST202' || code === '42883' || msg.includes('could not find the function') || msg.includes('does not exist');
  }

  constructor() {
    this._seedInitialLocalData();
  }

  private get _hasLiveAuthSession(): boolean {
    const c = SupabaseService.client;
    return c !== null && !AuthService.isLocalSession;
  }

  private _mergeById<T extends { id: string }>(_local: T[], remote: T[]): T[] {
    return remote;
  }

  private async _syncFetch(
    table: string,
    orderCol?: string,
    options?: {
      columns?: string;
      limit?: number;
      ascending?: boolean;
      eq?: Array<[string, string | number | boolean]>;
      inFilter?: [string, string[]];
      testId?: string;
    }
  ): Promise<any[] | null> {
    const client = SupabaseService.client;
    if (!client) return null;
    if (table === 'live_test_questions') {
      const result = await client.rpc(
        'read_test_questions',
        options?.testId ? { p_test_id: options.testId } : {}
      );
      if (result.error) throw new Error(`Could not load ${table}: ${result.error.message}`);
      return result.data ?? [];
    }
    let query: any = options?.columns
      ? client.from(table).select(options.columns)
      : client.from(table).select();
    if (options?.eq) {
      for (const [col, val] of options.eq) {
        query = query.eq(col, val);
      }
    }
    if (options?.inFilter && options.inFilter[1].length > 0) {
      query = query.in(options.inFilter[0], options.inFilter[1]);
    }
    if (orderCol) {
      query = query.order(orderCol, { ascending: options?.ascending ?? true });
    }
    if (typeof options?.limit === 'number' && options.limit > 0) {
      query = query.limit(options.limit);
    }
    const result = await query;
    if (result.error) throw new Error(`Could not load ${table}: ${result.error.message}`);
    return result.data ?? [];
  }

  private async _syncUpsert(table: string, rows: Record<string, any> | Record<string, any>[]): Promise<void> {
    const client = SupabaseService.client;
    if (!client || !AuthService.isAuthenticated) throw new Error('Sign in before saving. Your changes have not been published.');
    if (Array.isArray(rows) && !rows.length) return;
    const { error } = await client.from(table).upsert(rows);
    if (error) { await this.reloadFromStorage(); throw new Error(`Could not save ${table}: ${error.message}`); }
    adminNotices.show('Saved to the app.');
  }

  private async _syncDelete(table: string, column: string, value: string): Promise<void> {
    await this._syncDeleteIn(table, column, [value]);
  }

  private async _syncDeleteIn(table: string, column: string, values: string[]): Promise<void> {
    const client = SupabaseService.client;
    if (!client || !AuthService.isAuthenticated) throw new Error('Sign in before deleting.');
    if (!values.length) return;
    const { error } = await client.from(table).delete().in(column, values);
    if (error) throw new Error(`Could not delete from ${table}: ${error.message}`);
  }

  private async _rpc(name: string, params: Record<string, any>): Promise<any> {
    const client = SupabaseService.client;
    if (!client) throw new Error('Sign in before saving.');
    const { data, error } = await client.rpc(name, params);
    if (error) { await this.reloadFromStorage(); throw new Error(error.message); }
    adminNotices.show('Saved to the app.');
    return data;
  }

  private _seedInitialLocalData() {
    if (this._mediums.length > 0) return;

    this._mediums = [
      { id: 'med-en', code: 'en', displayName: 'English', isActive: true },
      { id: 'med-te', code: 'te', displayName: 'Telugu', isActive: true },
      { id: 'med-hi', code: 'hi', displayName: 'Hindi', isActive: true },
    ];
  }

  async hydrate(): Promise<void> {
    if (this._hydrated) return;
    this._hydrated = true;
    try {
      const raw = await AsyncStorage.getItem(LMS_STORE_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed.settings) this._settings = { ...defaultLmsSettings, ...parsed.settings };
      if (Array.isArray(parsed.topics)) this._topics = parsed.topics;
      if (Array.isArray(parsed.chapters)) this._chapters = parsed.chapters;
      if (Array.isArray(parsed.mediums) && parsed.mediums.length > 0) this._mediums = parsed.mediums;
      if (Array.isArray(parsed.questionSets)) this._questionSets = parsed.questionSets;
      if (Array.isArray(parsed.mcqQuestions)) this._mcqQuestions = parsed.mcqQuestions;
      if (Array.isArray(parsed.liveTestFolders)) this._liveTestFolders = parsed.liveTestFolders;
      if (Array.isArray(parsed.liveTests)) this._liveTests = parsed.liveTests;
      if (Array.isArray(parsed.liveTestQuestions)) this._liveTestQuestions = parsed.liveTestQuestions;
      if (Array.isArray(parsed.liveTestSubmissions)) this._liveTestSubmissions = parsed.liveTestSubmissions;
      if (Array.isArray(parsed.noteFolders)) this._noteFolders = parsed.noteFolders;
      if (Array.isArray(parsed.pdfMaterials)) this._pdfMaterials = parsed.pdfMaterials;
      if (Array.isArray(parsed.auditLogs)) this._auditLogs = parsed.auditLogs;
    } catch (e) {
      console.warn('[LmsAdminService] Local store hydration notice:', e);
    }
  }

  async reloadFromStorage(): Promise<void> {
    this._hydrated = false;
    invalidateCache('lms:');
    this._topics = []; this._chapters = []; this._questionSets = []; this._mcqQuestions = [];
    this._questionMeta = [];
    this._liveTests = []; this._liveTestFolders = []; this._liveTestQuestions = []; this._liveTestSubmissions = [];
    this._noteFolders = []; this._pdfMaterials = []; this._auditLogs = [];
    await this.hydrate();
  }

  private async _persist(): Promise<void> {
    try {
      await AsyncStorage.setItem(
        LMS_STORE_STORAGE_KEY,
        JSON.stringify({
          settings: this._settings,
          topics: this._topics,
          chapters: this._chapters,
          mediums: this._mediums,
          questionSets: this._questionSets,
          mcqQuestions: this._mcqQuestions,
          liveTestFolders: this._liveTestFolders,
          liveTests: this._liveTests,
          liveTestQuestions: this._liveTestQuestions,
          liveTestSubmissions: this._liveTestSubmissions,
          noteFolders: this._noteFolders,
          pdfMaterials: this._pdfMaterials,
          auditLogs: this._auditLogs.slice(0, 100),
        })
      );
    } catch (e) {
      console.warn('[LmsAdminService] Local store persist notice:', e);
    }
  }

  private _recordLocalAudit(params: {
    actionType: string;
    targetType: string;
    targetName: string;
    previousValue?: Record<string, any> | null;
    newValue?: Record<string, any> | null;
  }) {
    const user = AuthService.currentUser;
    this._auditLogs.unshift({
      id: uid(),
      adminId: user?.id ?? 'admin-01',
      adminName: user?.fullName ?? 'Tenali Postal Admin',
      adminEmail: user?.email ?? AppConstants.authorizedAdminEmail,
      actionType: params.actionType,
      targetType: params.targetType,
      targetName: params.targetName,
      previousValue: params.previousValue ?? null,
      newValue: params.newValue ?? null,
      ipAddress: 'mobile-app',
      locationName: 'Tenali, Andhra Pradesh, India',
      createdAt: new Date().toISOString(),
    });
  }

  // 1. Settings & Audit
  async getSettings(): Promise<LmsSettings> {
    await this.hydrate();
    if (this._hasLiveAuthSession && SupabaseService.client) {
      return cachedFetch('lms:settings', this._readTtlMs(60_000), async () => {
        try {
          const { data } = await SupabaseService.client!.from('settings').select('key, value');
          if (data) {
            this._settings = lmsSettingsFromKeyValueRows(data);
            await this._persist();
            return this._settings;
          }
        } catch {
          // fallback
        }
        return this._settings;
      });
    }
    return this._settings;
  }

  async toggleMcqEnabled(enabled: boolean): Promise<void> {
    await this.updateSettings({ ...(await this.getSettings()), mcqEnabled: enabled });
  }

  async toggleLiveTestEnabled(enabled: boolean): Promise<void> {
    await this.updateSettings({ ...(await this.getSettings()), liveTestEnabled: enabled });
  }

  async toggleNotesEnabled(enabled: boolean): Promise<void> {
    await this.updateSettings({ ...(await this.getSettings()), notesEnabled: enabled });
  }

  async toggleVideosEnabled(enabled: boolean): Promise<void> {
    await this.updateSettings({ ...(await this.getSettings()), videosEnabled: enabled });
  }

  async updateSettings(next: LmsSettings): Promise<void> {
    const entries = {
      mcq_enabled: next.mcqEnabled, live_test_enabled: next.liveTestEnabled,
      notes_enabled: next.notesEnabled, videos_enabled: next.videosEnabled,
      maintenance_mode: next.maintenanceMode, live_notification_enabled: next.liveNotificationEnabled,
      live_notification_text: next.liveNotificationText, live_notification_link: next.liveNotificationLink,
    };
    if (next.liveNotificationLink && !/^https:\/\//i.test(next.liveNotificationLink)) throw new Error('Use an HTTPS link for the announcement.');
    await this._syncUpsert('settings', Object.entries(entries).map(([key, value]) => ({
      key, value: String(value), updated_at: new Date().toISOString(),
    })));
    this._settings = next;
    await this._persist();
    DataSync.emit('settings');
  }

  async updateAdminProfile(name: string, phone: string, _newPassword?: string): Promise<void> {
    const current = AuthService.currentUser;
    if (current) {
      await AuthService.saveProfile({ ...current, fullName: name.trim(), phoneNumber: phone.trim() });
      AuthService.updateCachedProfile(name.trim(), phone.trim());
    }
    this._recordLocalAudit({
      actionType: 'UPDATE_PROFILE',
      targetType: 'admin',
      targetName: name.trim(),
    });
  }

  async getAuditLogs(targetType = 'all', search = ''): Promise<LmsAuditLog[]> {
    if (SupabaseService.client) {
      const rows = await this._syncFetch('admin_audit_logs', 'timestamp', {
        ascending: false,
        limit: 100,
      });
      this._auditLogs = (rows ?? []).map(row => ({
        id: row.id, adminId: '', adminName: '', adminEmail: row.admin_email, actionType: row.action_type,
        targetType: row.target_entity, targetName: row.description, previousValue: null, newValue: null,
        ipAddress: '', locationName: '', createdAt: row.timestamp,
      }));
    }
    return this._auditLogs.filter((log) => {
      if (targetType !== 'all' && log.targetType !== targetType) return false;
      if (search.trim()) {
        const q = search.toLowerCase().trim();
        return (
          log.actionType.toLowerCase().includes(q) ||
          log.targetName.toLowerCase().includes(q) ||
          log.adminEmail.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }

  // 2. MCQ Hierarchy
  async getTopics(publishedOnly = false): Promise<McqTopic[]> {
    await this.hydrate();
    return cachedFetch(`lms:topics:${publishedOnly}`, this._readTtlMs(60_000), async () => {
      let rpcCounts: Map<string, { chapterCount: number; questionCount: number }> | null = null;
      const remoteTopics = await this._syncFetch('mcq_topics', 'display_order');
      if (remoteTopics !== null) {
        this._topics = this._mergeById(this._topics, remoteTopics.map(mcqTopicFromJson));
      }

      if (SupabaseService.client && this._topicCountsRpcAvailable) {
        try {
          const { data, error } = await SupabaseService.client.rpc('get_topic_question_counts', {
            p_published_only: publishedOnly,
          });
          if (error) {
            if (this._isMissingRpcError(error)) {
              this._topicCountsRpcAvailable = false;
            }
          } else if (Array.isArray(data) && data.length > 0) {
            rpcCounts = new Map();
            for (const row of data) {
              rpcCounts.set(String(row.topic_id), {
                chapterCount: Number(row.chapter_count ?? 0),
                questionCount: Number(row.question_count ?? 0),
              });
            }
          }
        } catch {
          this._topicCountsRpcAvailable = false;
        }
      }

      let changed = remoteTopics !== null;
      if (!rpcCounts) {
        const [remoteChapters, remoteQuestionMeta] = await Promise.all([
          this._syncFetch('mcq_chapters', 'display_order'),
          // Minimal columns only — never download full question text/options/explanations just to count.
          this._syncFetch('mcq_questions', undefined, { columns: 'id, chapter_id, question_set_id, status' }),
        ]);
        if (remoteChapters !== null) {
          this._chapters = this._mergeById(this._chapters, remoteChapters.map(mcqChapterFromJson));
          changed = true;
        }
        if (remoteQuestionMeta !== null) {
          this._questionMeta = remoteQuestionMeta.map((row: any) => ({
            id: String(row.id ?? ''),
            chapterId: String(row.chapter_id ?? ''),
            questionSetId: String(row.question_set_id ?? ''),
            status: String(row.status ?? 'draft'),
          }));
        }
      }
      if (changed) await this._persist();

      return this._topics
        .filter((t) => !publishedOnly || t.isPublished)
        .map((t) => {
          if (rpcCounts) {
            const counts = rpcCounts.get(t.id);
            return {
              ...t,
              chapterCount: counts?.chapterCount ?? 0,
              questionCount: counts?.questionCount ?? 0,
            };
          }
          const chapters = this._chapters.filter((c) => c.topicId === t.id && (!publishedOnly || c.isPublished));
          const chapterIds = new Set(chapters.map((c) => c.id));
          const sourceMeta = this._questionMeta.length > 0 ? this._questionMeta : this._mcqQuestions;
          const qCount = sourceMeta.filter((q) =>
            chapterIds.has(q.chapterId ?? '') && (!publishedOnly || q.status === 'published')
          ).length;
          return { ...t, chapterCount: chapters.length, questionCount: qCount };
        });
    });
  }

  async createTopic(params: {
    name: string;
    parentId?: string | null;
    description?: string;
    displayOrder?: number;
    isPublished?: boolean;
  }): Promise<McqTopic> {
    await this.hydrate();
    const topic: McqTopic = {
      id: uid(),
      slug: SizeFormatter.slugify(params.name),
      name: params.name.trim(),
      category: 'Departmental Rules',
      description: params.description ?? '',
      icon: 'book-open',
      displayOrder: params.displayOrder ?? this._topics.length + 1,
      isPublished: params.isPublished ?? true,
      isActive: true,
      parentId: params.parentId ?? null,
      chapterCount: 0,
      questionCount: 0,
    };
    this._topics.push(topic);
    await this._syncUpsert('mcq_topics', {
      id: topic.id,
      slug: topic.slug,
      name: topic.name,
      category: topic.category,
      description: topic.description,
      icon: topic.icon,
      display_order: topic.displayOrder,
      is_published: topic.isPublished,
      is_active: topic.isActive,
      parent_id: topic.parentId ?? null,
    });
    this._recordLocalAudit({
      actionType: 'CREATE_TOPIC',
      targetType: 'mcq_topic',
      targetName: topic.name,
    });
    await this._persist();
    DataSync.emit('mcq');
    return topic;
  }

  async updateTopic(topic: McqTopic): Promise<void> {
    await this.hydrate();
    const idx = this._topics.findIndex((t) => t.id === topic.id);
    if (idx !== -1) this._topics[idx] = topic;
    await this._syncUpsert('mcq_topics', {
      id: topic.id,
      slug: topic.slug,
      name: topic.name,
      category: topic.category,
      description: topic.description,
      icon: topic.icon,
      display_order: topic.displayOrder,
      is_published: topic.isPublished,
      is_active: topic.isActive,
      parent_id: topic.parentId ?? null,
    });
    this._recordLocalAudit({
      actionType: 'UPDATE_TOPIC',
      targetType: 'mcq_topic',
      targetName: topic.name,
    });
    await this._persist();
    DataSync.emit('mcq');
  }

  async deleteTopicTree(topicId: string): Promise<void> {
    await this._rpc('admin_delete_mcq_folder', { p_id: topicId });
    await this.getTopics();
    DataSync.emit('mcq');
  }

  async getChapters(topicId: string, publishedOnly = false): Promise<McqChapter[]> {
    await this.hydrate();
    return cachedFetch(`lms:chapters:${topicId}:${publishedOnly}`, this._readTtlMs(60_000), async () => {
      const remoteChapters = await this._syncFetch('mcq_chapters', 'display_order', {
        eq: [['topic_id', topicId]],
      });
      if (remoteChapters !== null) {
        const mapped = remoteChapters.map(mcqChapterFromJson);
        this._chapters = [
          ...this._chapters.filter((c) => c.topicId !== topicId),
          ...mapped,
        ];
      }
      const topicChapters = this._chapters.filter((c) => c.topicId === topicId);
      const chapterIds = topicChapters.map((c) => c.id);
      if (chapterIds.length > 0) {
        const [remoteSets, remoteQuestionMeta] = await Promise.all([
          this._syncFetch('mcq_question_sets', 'created_at', {
            inFilter: ['chapter_id', chapterIds],
          }),
          this._syncFetch('mcq_questions', undefined, {
            columns: 'id, chapter_id, question_set_id, status',
            inFilter: ['chapter_id', chapterIds],
          }),
        ]);
        if (remoteSets !== null) {
          const idSet = new Set(chapterIds);
          this._questionSets = [
            ...this._questionSets.filter((s) => !idSet.has(s.chapterId)),
            ...remoteSets.map(mcqQuestionSetFromJson),
          ];
        }
        if (remoteQuestionMeta !== null) {
          const idSet = new Set(chapterIds);
          this._questionMeta = [
            ...this._questionMeta.filter((q) => !idSet.has(q.chapterId)),
            ...remoteQuestionMeta.map((row: any) => ({
              id: String(row.id ?? ''),
              chapterId: String(row.chapter_id ?? ''),
              questionSetId: String(row.question_set_id ?? ''),
              status: String(row.status ?? 'draft'),
            })),
          ];
        }
      }
      if (remoteChapters !== null) await this._persist();

      const sourceMeta = this._questionMeta.length > 0 ? this._questionMeta : this._mcqQuestions;
      return this._chapters
        .filter((c) => c.topicId === topicId && (!publishedOnly || c.isPublished))
        .map((c) => {
          const qCount = sourceMeta.filter((q) => q.chapterId === c.id).length;
          const pubSets = this._questionSets.filter(
            (s) => s.chapterId === c.id && s.status === 'published'
          ).length;
          return { ...c, questionCount: qCount, publishedSetsCount: pubSets };
        });
    });
  }

  async createChapter(params: {
    topicId: string;
    title: string;
    description?: string;
    displayOrder?: number;
    isPublished?: boolean;
  }): Promise<McqChapter> {
    await this.hydrate();
    const chapter: McqChapter = {
      id: uid(),
      topicId: params.topicId,
      title: params.title.trim(),
      slug: SizeFormatter.slugify(params.title),
      description: params.description ?? '',
      displayOrder: params.displayOrder ?? 1,
      isPublished: false,
      questionCount: 0,
      publishedSetsCount: 0,
    };
    this._chapters.push(chapter);
    await this._syncUpsert('mcq_chapters', {
      id: chapter.id,
      topic_id: chapter.topicId,
      title: chapter.title,
      slug: chapter.slug,
      description: chapter.description || '',
      display_order: chapter.displayOrder,
      is_published: false,
    });
    const updatedSets = this._questionSets.filter((s) => s.chapterId === chapter.id);
    if (updatedSets.length > 0) {
      await this._syncUpsert(
        'mcq_question_sets',
        updatedSets.map((s) => ({
          id: s.id,
          chapter_id: s.chapterId,
          medium_id: s.mediumId,
          status: s.status,
          published_at: chapter.isPublished ? s.publishedAt || new Date().toISOString() : null,
        }))
      );
    }
    const updatedQuestions = this._mcqQuestions.filter((q) => q.chapterId === chapter.id);
    if (updatedQuestions.length > 0) {
      await this._syncUpsert(
        'mcq_questions',
        updatedQuestions.map((q) => ({
          id: q.id,
          question_set_id: q.questionSetId,
          chapter_id: q.chapterId,
          question_key: q.questionKey,
          question_text: q.questionText,
          option_a: q.optionA,
          option_b: q.optionB,
          option_c: q.optionC,
          option_d: q.optionD,
          correct_option: q.correctOption,
          explanation: q.explanation,
          language: q.language,
          difficulty: q.difficulty,
          display_order: q.displayOrder,
          status: q.status,
        }))
      );
    }
    this._recordLocalAudit({
      actionType: 'CREATE_CHAPTER',
      targetType: 'mcq_chapter',
      targetName: chapter.title,
    });
    await this._persist();
    DataSync.emit('mcq');
    return chapter;
  }

  async publishChapterContent(chapterId: string): Promise<void> {
    await this._rpc('admin_publish_chapter', { p_id: chapterId, p_published: true });
    DataSync.emit('mcq');
  }

  async updateChapter(chapter: McqChapter): Promise<void> {
    await this.hydrate();
    const original = this._chapters.find(c => c.id === chapter.id);
    if (chapter.isPublished && (!original || !original.isPublished)) {
      const sets = await this.getQuestionSetsForChapter(chapter.id);
      if (!sets.some(set => set.questionCount > 0)) throw new Error('Choose a medium and add questions before publishing.');
    }
    await this._syncUpsert('mcq_chapters', {
      id: chapter.id, topic_id: chapter.topicId, title: chapter.title, slug: chapter.slug,
      description: chapter.description || '', display_order: chapter.displayOrder,
    });
    if (!original || original.isPublished !== chapter.isPublished) {
      await this._rpc('admin_publish_chapter', { p_id: chapter.id, p_published: chapter.isPublished });
    }
    DataSync.emit('mcq');
  }

  async deleteChapter(chapterId: string): Promise<void> {
    await this.hydrate();
    this._mcqQuestions = this._mcqQuestions.filter((q) => q.chapterId !== chapterId);
    this._questionSets = this._questionSets.filter((s) => s.chapterId !== chapterId);
    this._chapters = this._chapters.filter((c) => c.id !== chapterId);
    await this._syncDelete('mcq_questions', 'chapter_id', chapterId);
    await this._syncDelete('mcq_question_sets', 'chapter_id', chapterId);
    await this._syncDelete('mcq_chapters', 'id', chapterId);
    await this._persist();
    DataSync.emit('mcq');
  }

  async getMediums(): Promise<McqMedium[]> {
    await this.hydrate();
    return cachedFetch('lms:mediums', this._readTtlMs(120_000), async () => {
      const remote = await this._syncFetch('mcq_mediums');
      if (remote !== null) this._mediums = remote.map(mcqMediumFromJson);
      return [...this._mediums];
    });
  }

  async createMedium(code: string, displayName: string): Promise<McqMedium> {
    await this.hydrate();
    const m: McqMedium = {
      id: `med-${code.toLowerCase()}`,
      code: code.toLowerCase(),
      displayName,
      isActive: true,
    };
    if (!/^[a-z]{2,5}$/.test(m.code) || !displayName.trim()) throw new Error('Enter a language code and name.');
    await this._syncUpsert('mcq_mediums', { id: m.id, code: m.code, display_name: m.displayName, is_active: true });
    this._mediums = [...this._mediums.filter(x => x.id !== m.id), m];
    await this._persist();
    DataSync.emit('mcq');
    return m;
  }

  async getQuestionSetsForChapters(
    chapterIds: string[],
    publishedOnly = false
  ): Promise<Record<string, McqQuestionSet[]>> {
    await this.hydrate();
    const uniqueIds = Array.from(new Set(chapterIds.filter(Boolean)));
    if (uniqueIds.length === 0) return {};
    const key = `lms:sets:${uniqueIds.slice().sort().join(',')}:${publishedOnly}`;
    return cachedFetch(key, this._readTtlMs(60_000), async () => {
      const [remoteSets, remoteQuestionMeta] = await Promise.all([
        this._syncFetch('mcq_question_sets', 'created_at', {
          inFilter: ['chapter_id', uniqueIds],
        }),
        this._syncFetch('mcq_questions', undefined, {
          columns: 'id, chapter_id, question_set_id, status',
          inFilter: ['chapter_id', uniqueIds],
        }),
      ]);
      const idSet = new Set(uniqueIds);
      if (remoteSets !== null) {
        this._questionSets = [
          ...this._questionSets.filter((s) => !idSet.has(s.chapterId)),
          ...remoteSets.map(mcqQuestionSetFromJson),
        ];
        await this._persist();
      }
      if (remoteQuestionMeta !== null) {
        this._questionMeta = [
          ...this._questionMeta.filter((q) => !idSet.has(q.chapterId)),
          ...remoteQuestionMeta.map((row: any) => ({
            id: String(row.id ?? ''),
            chapterId: String(row.chapter_id ?? ''),
            questionSetId: String(row.question_set_id ?? ''),
            status: String(row.status ?? 'draft'),
          })),
        ];
      }
      const sourceMeta = this._questionMeta.length > 0 ? this._questionMeta : this._mcqQuestions;
      const countsBySet = new Map<string, number>();
      for (const q of sourceMeta) {
        if (!q.questionSetId) continue;
        countsBySet.set(q.questionSetId, (countsBySet.get(q.questionSetId) ?? 0) + 1);
      }
      const result: Record<string, McqQuestionSet[]> = {};
      for (const id of uniqueIds) result[id] = [];
      for (const s of this._questionSets) {
        if (!idSet.has(s.chapterId)) continue;
        if (publishedOnly && s.status !== 'published') continue;
        result[s.chapterId].push({
          ...s,
          questionCount: countsBySet.get(s.id) ?? 0,
        });
      }
      return result;
    });
  }

  async getQuestionSetsForChapter(
    chapterId: string,
    publishedOnly = false
  ): Promise<McqQuestionSet[]> {
    const grouped = await this.getQuestionSetsForChapters([chapterId], publishedOnly);
    return grouped[chapterId] ?? [];
  }

  async attachChapterLanguage(chapterId: string, mediumId: string): Promise<McqQuestionSet> {
    await this.hydrate();
    const existing = this._questionSets.find(
      (s) => s.chapterId === chapterId && s.mediumId === mediumId
    );
    if (existing) return existing;
    const set: McqQuestionSet = {
      id: uid(),
      chapterId,
      mediumId,
      version: 1,
      status: 'draft',
      questionCount: 0,
      createdAt: new Date().toISOString(),
      publishedAt: null,
    };
    this._questionSets.push(set);
    await this._syncUpsert('mcq_question_sets', {
      id: set.id,
      chapter_id: set.chapterId,
      medium_id: set.mediumId,
      status: set.status,
      created_at: set.createdAt,
      published_at: set.publishedAt,
    });
    await this._persist();
    DataSync.emit('mcq');
    return set;
  }

  async deleteChapterLanguage(chapterId: string, mediumId: string): Promise<void> {
    await this.hydrate();
    const setIds = this._questionSets
      .filter((s) => s.chapterId === chapterId && s.mediumId === mediumId)
      .map((s) => s.id);
    this._mcqQuestions = this._mcqQuestions.filter((q) => !setIds.includes(q.questionSetId));
    this._questionSets = this._questionSets.filter((s) => !setIds.includes(s.id));
    await this._syncDeleteIn('mcq_questions', 'question_set_id', setIds);
    await this._syncDeleteIn('mcq_question_sets', 'id', setIds);
    await this._persist();
    DataSync.emit('mcq');
  }

  async getQuestionsForSet(setId: string): Promise<LmsMcqQuestion[]> {
    await this.hydrate();
    return cachedFetch(`lms:questions:set:${setId}`, this._readTtlMs(60_000), async () => {
      const remote = await this._syncFetch('mcq_questions', 'display_order', {
        eq: [['question_set_id', setId]],
      });
      if (remote !== null) {
        this._mcqQuestions = [
          ...this._mcqQuestions.filter((q) => q.questionSetId !== setId),
          ...remote.map(lmsMcqQuestionFromJson),
        ];
        await this._persist();
      }
      return this._mcqQuestions
        .filter((q) => q.questionSetId === setId)
        .sort((a, b) => a.displayOrder - b.displayOrder);
    });
  }

  async getPublishedQuestionsForChapter(
    chapterId: string,
    languageCode: string
  ): Promise<LmsMcqQuestion[]> {
    await this.hydrate();
    const normLang = languageCode.toLowerCase();
    return cachedFetch(`lms:questions:ch:${chapterId}:${normLang}`, this._readTtlMs(120_000), async () => {
      const [remote, remoteChapters] = await Promise.all([
        this._syncFetch('mcq_questions', 'display_order', {
          eq: [
            ['chapter_id', chapterId],
            ['language', normLang],
            ['status', 'published'],
          ],
        }),
        this._chapters.some((c) => c.id === chapterId)
          ? Promise.resolve(null)
          : this._syncFetch('mcq_chapters', 'display_order', {
              eq: [['id', chapterId]],
            }),
      ]);
      let changed = false;
      if (remote !== null) {
        const mapped = remote.map(lmsMcqQuestionFromJson);
        this._mcqQuestions = [
          ...this._mcqQuestions.filter(
            (q) => !(q.chapterId === chapterId && q.language.toLowerCase() === normLang)
          ),
          ...mapped,
        ];
        changed = true;
      }
      if (remoteChapters !== null) {
        this._chapters = [
          ...this._chapters.filter((c) => c.id !== chapterId),
          ...remoteChapters.map(mcqChapterFromJson),
        ];
        changed = true;
      }
      if (changed) {
        await this._persist();
      }
      const chapter = this._chapters.find((c) => c.id === chapterId);
      const chapterPublished = Boolean(chapter?.isPublished);
      return this._mcqQuestions
        .filter(
          (q) =>
            q.chapterId === chapterId &&
            q.language.toLowerCase() === normLang &&
            q.status === 'published' && chapterPublished
        )
        .sort((a, b) => a.displayOrder - b.displayOrder);
    });
  }

  async addMcqQuestion(q: LmsMcqQuestion): Promise<void> {
    await this.hydrate();
    const item = { ...q, id: q.id || uid() };
    this._mcqQuestions.push(item);
    await this._syncUpsert('mcq_questions', {
      id: item.id,
      question_set_id: item.questionSetId,
      chapter_id: item.chapterId,
      question_key: item.questionKey,
      question_text: item.questionText,
      option_a: item.optionA,
      option_b: item.optionB,
      option_c: item.optionC,
      option_d: item.optionD,
      correct_option: item.correctOption,
      explanation: item.explanation,
      language: item.language,
      difficulty: item.difficulty,
      display_order: item.displayOrder,
      status: item.status,
    });
    await this._persist();
    DataSync.emit('mcq');
  }

  async updateMcqQuestion(q: LmsMcqQuestion): Promise<void> {
    await this.hydrate();
    const idx = this._mcqQuestions.findIndex((x) => x.id === q.id);
    if (idx !== -1) this._mcqQuestions[idx] = q;
    await this._syncUpsert('mcq_questions', {
      id: q.id,
      question_set_id: q.questionSetId,
      chapter_id: q.chapterId,
      question_key: q.questionKey,
      question_text: q.questionText,
      option_a: q.optionA,
      option_b: q.optionB,
      option_c: q.optionC,
      option_d: q.optionD,
      correct_option: q.correctOption,
      explanation: q.explanation,
      language: q.language,
      difficulty: q.difficulty,
      display_order: q.displayOrder,
      status: q.status,
    });
    await this._persist();
    DataSync.emit('mcq');
  }

  async deleteMcqQuestion(questionId: string, _setId: string): Promise<void> {
    await this.hydrate();
    this._mcqQuestions = this._mcqQuestions.filter((q) => q.id !== questionId);
    await this._syncDelete('mcq_questions', 'id', questionId);
    await this._persist();
    DataSync.emit('mcq');
  }

  async clearMcqQuestionSet(setId: string): Promise<void> {
    await this.hydrate();
    this._mcqQuestions = this._mcqQuestions.filter((q) => q.questionSetId !== setId);
    await this._syncDelete('mcq_questions', 'question_set_id', setId);
    await this._persist();
    DataSync.emit('mcq');
  }

  async importMcqQuestions(params: {
    topicId: string;
    chapterId: string;
    mediumId: string;
    mediumCode: string;
    parsed: ImportParseResult;
    fileName: string;
    fileType: string;
    publishImmediately: boolean;
    replaceExisting: boolean;
  }): Promise<McqQuestionSet> {
    const sets = await this.getQuestionSetsForChapter(params.chapterId);
    let targetSet = sets.find(s => s.mediumId === params.mediumId);
    if (!targetSet) targetSet = await this.attachChapterLanguage(params.chapterId, params.mediumId);
    const rows = params.parsed.validQuestions.map(q => ({
      id: uid(), question_key: q.questionKey, question_text: q.questionText, option_a: q.optionA,
      option_b: q.optionB, option_c: q.optionC, option_d: q.optionD, correct_option: q.correctOption,
      explanation: q.explanation, language: params.mediumCode, difficulty: 'Medium', display_order: q.displayOrder,
    }));
    await this._rpc('admin_import_mcqs', { p_set_id: targetSet.id, p_rows: rows,
      p_replace: params.replaceExisting, p_publish: params.publishImmediately });
    await this.getTopics();
    await this.getQuestionSetsForChapter(params.chapterId);
    DataSync.emit('mcq');
    return { ...targetSet, status: params.publishImmediately ? 'published' : targetSet.status };
  }

  // 3. Live Tests & Folders
  async getLiveTestFolders(): Promise<LiveTestFolder[]> {
    await this.hydrate();
    return cachedFetch('lms:live_test_folders', this._readTtlMs(120_000), async () => {
      const remote = await this._syncFetch('live_test_folders', 'created_at');
      if (remote !== null) {
        this._liveTestFolders = this._mergeById(
          this._liveTestFolders,
          remote.map(liveTestFolderFromJson)
        );
        await this._persist();
      }
      return [...this._liveTestFolders];
    });
  }

  async createLiveTestFolder(name: string, parentId?: string | null): Promise<LiveTestFolder> {
    await this.hydrate();
    const now = new Date().toISOString();
    const folder: LiveTestFolder = {
      id: uid(),
      name: name.trim(),
      parentId: parentId ?? null,
      createdAt: now,
      updatedAt: now,
    };
    this._liveTestFolders.push(folder);
    await this._syncUpsert('live_test_folders', {
      id: folder.id,
      name: folder.name,
      parent_id: folder.parentId ?? null,
      created_at: folder.createdAt,
      updated_at: folder.updatedAt,
    });
    await this._persist();
    DataSync.emit('liveTests');
    return folder;
  }

  async updateLiveTestFolder(folder: LiveTestFolder): Promise<void> {
    await this.hydrate();
    const updated = { ...folder, name: folder.name.trim(), updatedAt: new Date().toISOString() };
    const idx = this._liveTestFolders.findIndex((f) => f.id === folder.id);
    if (idx !== -1) {
      this._liveTestFolders[idx] = updated;
    }
    await this._syncUpsert('live_test_folders', {
      id: updated.id,
      name: updated.name,
      parent_id: updated.parentId ?? null,
      created_at: updated.createdAt,
      updated_at: updated.updatedAt,
    });
    await this._persist();
    DataSync.emit('liveTests');
  }

  async deleteLiveTestFolder(folderId: string): Promise<void> {
    await this.hydrate();
    const toDelete = new Set<string>([folderId]);
    let added = true;
    while (added) {
      added = false;
      for (const f of this._liveTestFolders) {
        if (f.parentId && toDelete.has(f.parentId) && !toDelete.has(f.id)) {
          toDelete.add(f.id);
          added = true;
        }
      }
    }
    const delIds = Array.from(toDelete);
    this._liveTestFolders = this._liveTestFolders.filter((f) => !toDelete.has(f.id));
    this._liveTests = this._liveTests.map((t) =>
      t.folderId && toDelete.has(t.folderId) ? { ...t, folderId: null } : t
    );
    await this._syncDeleteIn('live_test_folders', 'id', delIds);
    await this._persist();
    DataSync.emit('liveTests');
  }

  async getLiveTests(): Promise<LmsLiveTest[]> {
    await this.hydrate();
    return cachedFetch('lms:live_tests', this._readTtlMs(60_000), async () => {
      const remoteTests = await this._syncFetch('lms_live_tests', 'created_at');
      let changed = false;
      if (remoteTests !== null) {
        this._liveTests = this._mergeById(this._liveTests, remoteTests.map(lmsLiveTestFromJson));
        changed = true;
      }

      let rpcCounts: Map<string, number> | null = null;
      if (SupabaseService.client && this._liveTestCountsRpcAvailable) {
        try {
          const { data, error } = await SupabaseService.client.rpc('get_live_test_question_counts');
          if (error) {
            if (this._isMissingRpcError(error)) {
              this._liveTestCountsRpcAvailable = false;
            }
          } else if (Array.isArray(data) && data.length > 0) {
            rpcCounts = new Map();
            for (const row of data) {
              rpcCounts.set(String(row.test_id), Number(row.question_count ?? 0));
            }
          }
        } catch {
          this._liveTestCountsRpcAvailable = false;
        }
      }

      if (!rpcCounts) {
        const remoteQs = await this._syncFetch('live_test_questions', 'display_order');
        if (remoteQs !== null) {
          this._liveTestQuestions = this._mergeById(
            this._liveTestQuestions,
            remoteQs.map(lmsLiveTestQuestionFromJson)
          );
          changed = true;
        }
      }
      if (changed) await this._persist();

      return this._liveTests.map((t) => ({
        ...t,
        questionCount: rpcCounts
          ? rpcCounts.get(t.id) ?? 0
          : this._liveTestQuestions.filter((q) => q.testId === t.id).length,
        attemptsCount: this._liveTestSubmissions.filter((s) => s.testId === t.id).length,
      }));
    });
  }

  async createLiveTest(params: {
    title: string;
    description: string;
    testDate: string;
    status?: string;
    folderId?: string | null;
    mediumCode?: string;
    shuffleQuestions?: boolean;
  }): Promise<LmsLiveTest> {
    await this.hydrate();
    const t: LmsLiveTest = {
      id: uid(),
      title: params.title.trim(),
      description: params.description.trim(),
      testDate: params.testDate,
      status: 'draft',
      questionCount: 0,
      answersReleased: false,
      attemptsCount: 0,
      folderId: params.folderId ?? null,
      mediumCode: params.mediumCode ?? 'en',
      shuffleQuestions: Boolean(params.shuffleQuestions ?? false),
      createdAt: new Date().toISOString(),
    };
    this._liveTests.unshift(t);
    await this._syncUpsert('lms_live_tests', {
      id: t.id,
      title: t.title,
      description: t.description,
      test_date: t.testDate,
      status: t.status,
      answers_released: t.answersReleased,
      folder_id: t.folderId ?? null,
      medium_code: t.mediumCode ?? 'en',
      shuffle_questions: Boolean(t.shuffleQuestions),
      created_at: t.createdAt,
    });
    await this._persist();
    DataSync.emit('liveTests');
    return t;
  }

  async updateLiveTest(test: LmsLiveTest): Promise<void> {
    await this.hydrate();
    const idx = this._liveTests.findIndex((t) => t.id === test.id);
    let saved = test;
    if (idx !== -1) {
      const prev = this._liveTests[idx];
      // Once a live test is closed, it cannot be re-opened or re-published
      let nextStatus = prev.status === 'closed' ? 'closed' : test.status;
      if (nextStatus === 'published' && prev.status !== 'published') {
        const questions = await this.getLiveTestQuestions(test.id);
        if (questions.length === 0) throw new Error('Add at least one question before publishing this live test.');
      }
      saved = { ...test, status: nextStatus };
      this._liveTests[idx] = saved;
    }
    await this._syncUpsert('lms_live_tests', {
      id: saved.id,
      title: saved.title,
      description: saved.description,
      test_date: saved.testDate,
      status: saved.status,
      answers_released: saved.answersReleased,
      folder_id: saved.folderId ?? null,
      medium_code: saved.mediumCode ?? 'en',
      shuffle_questions: Boolean(saved.shuffleQuestions),
      created_at: saved.createdAt,
    });
    await this._persist();
    DataSync.emit('liveTests');
  }

  async duplicateAndShuffleLiveTest(testId: string): Promise<LmsLiveTest | null> {
    const id = await this._rpc('admin_duplicate_test', { p_id: testId });
    const tests = await this.getLiveTests();
    DataSync.emit('liveTests');
    return tests.find(test => test.id === id) ?? null;
  }

  async deleteLiveTest(testId: string): Promise<void> {
    await this.hydrate();
    this._liveTests = this._liveTests.filter((t) => t.id !== testId);
    this._liveTestQuestions = this._liveTestQuestions.filter((q) => q.testId !== testId);
    await this._syncDelete('live_test_questions', 'test_id', testId);
    await this._syncDelete('lms_live_tests', 'id', testId);
    await this._persist();
    DataSync.emit('liveTests');
  }

  async getLiveTestQuestions(testId: string): Promise<LmsLiveTestQuestion[]> {
    await this.hydrate();
    return cachedFetch(`lms:live_test_q:${testId}`, this._readTtlMs(60_000), async () => {
      const remote = await this._syncFetch('live_test_questions', 'display_order', { testId });
      if (remote !== null) {
        this._liveTestQuestions = [
          ...this._liveTestQuestions.filter((q) => q.testId !== testId),
          ...remote.map(lmsLiveTestQuestionFromJson),
        ];
        await this._persist();
      }
      return this._liveTestQuestions
        .filter((q) => q.testId === testId)
        .sort((a, b) => a.displayOrder - b.displayOrder);
    });
  }

  async addLiveTestQuestion(q: LmsLiveTestQuestion): Promise<void> {
    await this.hydrate();
    const item = { ...q, id: q.id || uid() };
    this._liveTestQuestions.push(item);
    await this._syncUpsert('live_test_questions', {
      id: item.id,
      test_id: item.testId,
      question_key: item.questionKey,
      question_text: item.questionText,
      option_a: item.optionA,
      option_b: item.optionB,
      option_c: item.optionC,
      option_d: item.optionD,
      correct_option: item.correctOption ?? null,
      explanation: item.explanation ?? null,
      display_order: item.displayOrder,
    });
    await this._persist();
    DataSync.emit('liveTests');
  }

  async updateLiveTestQuestion(q: LmsLiveTestQuestion): Promise<void> {
    await this.hydrate();
    const idx = this._liveTestQuestions.findIndex((item) => item.id === q.id);
    if (idx !== -1) this._liveTestQuestions[idx] = q;
    await this._syncUpsert('live_test_questions', {
      id: q.id,
      test_id: q.testId,
      question_key: q.questionKey,
      question_text: q.questionText,
      option_a: q.optionA,
      option_b: q.optionB,
      option_c: q.optionC,
      option_d: q.optionD,
      correct_option: q.correctOption ?? null,
      explanation: q.explanation ?? null,
      display_order: q.displayOrder,
    });
    await this._persist();
    DataSync.emit('liveTests');
  }

  async deleteLiveTestQuestion(questionId: string): Promise<void> {
    await this.hydrate();
    this._liveTestQuestions = this._liveTestQuestions.filter((q) => q.id !== questionId);
    await this._syncDelete('live_test_questions', 'id', questionId);
    await this._persist();
    DataSync.emit('liveTests');
  }

  async importLiveTestQuestions(
    testId: string,
    parsed: ImportParseResult,
    replaceExisting = false
  ): Promise<number> {
    const current = await this.getLiveTestQuestions(testId);
    const offset = replaceExisting ? 0 : current.length;
    const rows = parsed.validQuestions.map((q, i) => ({
      id: uid(), question_key: q.questionKey || 'Q' + (offset + i + 1), question_text: q.questionText,
      option_a: q.optionA, option_b: q.optionB, option_c: q.optionC, option_d: q.optionD,
      correct_option: q.correctOption, explanation: q.explanation, display_order: offset + i + 1,
    }));
    await this._rpc('admin_import_test_questions', { p_test_id: testId, p_rows: rows, p_replace: replaceExisting });
    await this.getLiveTestQuestions(testId);
    DataSync.emit('liveTests');
    return rows.length;
  }

  async getLiveTestSubmissions(testId: string): Promise<LmsLiveTestSubmission[]> {
    await this.hydrate();
    const remote = await this._syncFetch('lms_live_test_submissions', 'submitted_at', {
      eq: [['test_id', testId]],
    });
    if (remote !== null) {
      this._liveTestSubmissions = [
        ...this._liveTestSubmissions.filter((s) => s.testId !== testId),
        ...remote.map(lmsLiveTestSubmissionFromJson),
      ];
      await this._persist();
    }
    return this._liveTestSubmissions
      .filter((s) => s.testId === testId)
      .sort((a, b) =>
        b.marksObtained - a.marksObtained ||
        b.percentage - a.percentage ||
        new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime()
      )
      .map((s, idx) => ({ ...s, rank: idx + 1 }));
  }

  async getUserLiveTestSubmissions(userId: string): Promise<LmsLiveTestSubmission[]> {
    await this.hydrate();
    if (!userId) return [];
    return cachedFetch(`lms:live_test_subs:user:${userId}`, this._readTtlMs(30_000), async () => {
      const remote = await this._syncFetch('lms_live_test_submissions', 'submitted_at', {
        eq: [['user_id', userId]],
      });
      if (remote !== null) {
        const mapped = remote.map(lmsLiveTestSubmissionFromJson);
        this._liveTestSubmissions = [
          ...this._liveTestSubmissions.filter((s) => s.userId !== userId),
          ...mapped,
        ];
        await this._persist();
        return mapped;
      }
      return this._liveTestSubmissions.filter((s) => s.userId === userId);
    });
  }

  async hasUserSubmittedLiveTest(
    testId: string,
    user?: { id?: string | null; email?: string | null; phoneNumber?: string | null } | null
  ): Promise<LmsLiveTestSubmission | null> {
    await this.hydrate();
    if (user?.id && SupabaseService.client) {
      const { data, error } = await SupabaseService.client
        .from('lms_live_test_submissions')
        .select('*')
        .eq('test_id', testId)
        .eq('user_id', user.id)
        .maybeSingle();
      if (!error) {
        return data ? lmsLiveTestSubmissionFromJson(data) : null;
      }
    }
    const subs = await this.getLiveTestSubmissions(testId);
    const match = subs.find(
      (s) =>
        (user?.id && s.userId === user.id) ||
        (user?.email && s.email && s.email.toLowerCase() === user.email.toLowerCase()) ||
        (user?.phoneNumber && s.phoneNumber === user.phoneNumber)
    );
    return match ?? null;
  }

  async recordLiveTestSubmission(sub: LmsLiveTestSubmission): Promise<void> {
    const client = SupabaseService.client;
    if (!client) throw new Error('Sign in before submitting your test.');
    const { data, error } = await client.rpc('submit_lms_test', { p_test_id: sub.testId, p_answers: sub.answers });
    if (error) throw error;
    this._liveTestSubmissions = (data ?? []).map(lmsLiveTestSubmissionFromJson);
    DataSync.emit('liveTests');
  }

  // 4. Notes & Folders
  async getNoteFolders(): Promise<NoteFolder[]> {
    await this.hydrate();
    return cachedFetch('lms:note_folders', this._readTtlMs(120_000), async () => {
      const remote = await this._syncFetch('note_folders', 'created_at');
      if (remote !== null) {
        this._noteFolders = this._mergeById(this._noteFolders, remote.map(noteFolderFromJson));
        await this._persist();
      }
      return [...this._noteFolders];
    });
  }

  async createNoteFolder(name: string, parentId?: string | null): Promise<NoteFolder> {
    await this.hydrate();
    const now = new Date().toISOString();
    const folder: NoteFolder = {
      id: uid(),
      name: name.trim(),
      parentId: parentId ?? null,
      createdAt: now,
      updatedAt: now,
    };
    await this._syncUpsert('note_folders', {
      id: folder.id,
      name: folder.name,
      parent_id: folder.parentId ?? null,
      created_at: folder.createdAt,
      updated_at: folder.updatedAt,
    });
    this._noteFolders.push(folder);
    await this._persist();
    DataSync.emit('notes');
    return folder;
  }

  async updateNoteFolder(folder: NoteFolder): Promise<void> {
    await this.hydrate();
    const updated = { ...folder, name: folder.name.trim(), updatedAt: new Date().toISOString() };
    await this._syncUpsert('note_folders', {
      id: updated.id,
      name: updated.name,
      parent_id: updated.parentId ?? null,
      created_at: updated.createdAt,
      updated_at: updated.updatedAt,
    });
    const idx = this._noteFolders.findIndex((f) => f.id === folder.id);
    if (idx !== -1) this._noteFolders[idx] = updated;
    await this._persist();
    DataSync.emit('notes');
  }

  async deleteNoteFolder(folderId: string): Promise<void> {
    await this.hydrate();
    const toDelete = new Set<string>([folderId]);
    let added = true;
    while (added) {
      added = false;
      for (const f of this._noteFolders) {
        if (f.parentId && toDelete.has(f.parentId) && !toDelete.has(f.id)) {
          toDelete.add(f.id);
          added = true;
        }
      }
    }
    const delIds = Array.from(toDelete);
    await this._syncDeleteIn('note_folders', 'id', delIds);
    this._noteFolders = this._noteFolders.filter((f) => !toDelete.has(f.id));
    this._pdfMaterials = this._pdfMaterials.map((n) =>
      n.folderId && toDelete.has(n.folderId) ? { ...n, folderId: null } : n
    );
    await this._persist();
    DataSync.emit('notes');
  }

  async getNotes(): Promise<PdfMaterial[]> {
    await this.hydrate();
    return cachedFetch('lms:notes', this._readTtlMs(60_000), async () => {
      const remote = await this._syncFetch('pdf_materials', 'created_at');
      if (remote !== null) {
        this._pdfMaterials = this._mergeById(
          this._pdfMaterials,
          remote.map(pdfMaterialFromJson)
        );
        await this._persist();
      }
      // Return metadata immediately — sign Storage URLs lazily only when a student opens/downloads a PDF.
      return this._pdfMaterials.map((note) => ({ ...note }));
    });
  }

  async resolveNoteSignedUrl(note: {
    storagePath?: string | null;
    pdfUrl?: string | null;
    allowDownload?: boolean;
    isPreviewable?: boolean;
  }): Promise<string> {
    const direct = note.pdfUrl?.trim() || '';
    if (direct && (/^https?:\/\//i.test(direct) || direct.startsWith('data:') || direct.startsWith('blob:') || direct.startsWith('file:'))) {
      return direct;
    }
    const storagePath = note.storagePath?.trim() || '';
    if (!storagePath) return direct;
    const cached = this._signedUrlCache.get(storagePath);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.url;
    }
    const client = SupabaseService.client;
    if (!client) throw new Error('Sign in to open this PDF.');
    if (!AuthService.isAdmin && note.isPreviewable === false && note.allowDownload === false) {
      throw new Error('This PDF is currently restricted.');
    }
    const { data, error } = await client.storage.from('study-materials').createSignedUrl(storagePath, 3600);
    if (error || !data?.signedUrl) {
      throw new Error('Could not open PDF: ' + (error?.message || 'Unknown error'));
    }
    this._signedUrlCache.set(storagePath, {
      url: data.signedUrl,
      expiresAt: Date.now() + 45 * 60_000,
    });
    return data.signedUrl;
  }

  private async _preparePdf(note: PdfMaterial): Promise<PdfMaterial> {
    if (note.storagePath || /^https:\/\//i.test(note.pdfUrl)) return note;
    if (!note.pdfUrl) throw new Error('Choose a PDF file or enter an HTTPS PDF link.');
    const client = SupabaseService.client;
    if (!client) throw new Error('Sign in before uploading.');
    let bytes: Uint8Array;
    if (Platform.OS === 'web') {
      const response = await fetch(note.pdfUrl);
      bytes = new Uint8Array(await response.arrayBuffer());
    } else {
      const base64 = await FileSystem.readAsStringAsync(note.pdfUrl, { encoding: FileSystem.EncodingType.Base64 });
      bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
    }
    if (bytes.byteLength > 25 * 1024 * 1024) throw new Error('Choose a PDF smaller than 25 MB.');
    if (String.fromCharCode(...bytes.slice(0, 5)) !== '%PDF-') throw new Error('This file is not a valid PDF.');
    const path = 'notes/' + uid() + '.pdf';
    const { error } = await client.storage.from('study-materials').upload(path, bytes, { contentType: 'application/pdf', upsert: false });
    if (error) throw new Error('Could not upload PDF: ' + error.message);
    return { ...note, storagePath: path, pdfUrl: '' };
  }

  async createPdfMaterial(note: PdfMaterial): Promise<PdfMaterial> {
    await this.hydrate();
    const created = { ...(await this._preparePdf(note)), id: note.id || uid() };
    await this._syncUpsert('pdf_materials', {
      id: created.id,
      title: created.title,
      description: created.description,
      category_code: created.categoryCode,
      storage_path: created.storagePath,
      pdf_url: created.pdfUrl,
      file_size: created.fileSize,
      pages_count: created.pagesCount,
      is_free: created.isFree,
      download_count: created.downloadCount,
      allow_download: created.allowDownload,
      is_previewable: created.isPreviewable,
      folder_id: created.folderId ?? null,
      medium_code: created.mediumCode ?? 'en',
      is_published: created.isPublished !== false,
      created_at: created.createdAt,
    });
    this._pdfMaterials.unshift(created);
    await this._persist();
    DataSync.emit('notes');
    return created;
  }

  async updatePdfMaterial(note: PdfMaterial): Promise<void> {
    note = await this._preparePdf(note);
    await this.hydrate();
    await this._syncUpsert('pdf_materials', {
      id: note.id,
      title: note.title,
      description: note.description,
      category_code: note.categoryCode,
      storage_path: note.storagePath,
      pdf_url: note.storagePath ? '' : note.pdfUrl,
      file_size: note.fileSize,
      pages_count: note.pagesCount,
      is_free: note.isFree,
      download_count: note.downloadCount,
      allow_download: note.allowDownload,
      is_previewable: note.isPreviewable,
      folder_id: note.folderId ?? null,
      medium_code: note.mediumCode ?? 'en',
      is_published: note.isPublished !== false,
      created_at: note.createdAt,
    });
    const idx = this._pdfMaterials.findIndex((n) => n.id === note.id);
    if (idx !== -1) this._pdfMaterials[idx] = note;
    await this._persist();
    DataSync.emit('notes');
  }

  async deletePdfMaterial(noteId: string): Promise<void> {
    await this.hydrate();
    await this._syncDelete('pdf_materials', 'id', noteId);
    this._pdfMaterials = this._pdfMaterials.filter((n) => n.id !== noteId);
    await this._persist();
    DataSync.emit('notes');
  }

  // 5. Students Directory
  async getStudentsDirectory(): Promise<LmsStudentSummary[]> {
    const remote = await this._syncFetch('profiles', 'created_at', {
      ascending: false,
      limit: 200,
    });
    this._localUsers = (remote ?? []).map(p => ({ ...p, name: p.full_name, phone: p.phone_number }));
    return this._localUsers.map((u) => {
      const uidStr = String(u.id);
      return {
        id: uidStr,
        name: String(u.name ?? 'Student'),
        email: String(u.email ?? ''),
        phone: String(u.phone ?? ''),
        role: String(u.role ?? 'customer'),
        createdAt: String(u.created_at ?? new Date().toISOString()),
        mcqAttempts: this._mcqAttempts.filter((a) => a.userId === uidStr),
        liveTestSubmissions: this._liveTestSubmissions.filter((s) => s.userId === uidStr),
        bookmarkCount: this._bookmarksByUser[uidStr]?.size ?? 0,
      };
    });
  }
}

export const LmsAdminService = new LmsAdminServiceClass();
