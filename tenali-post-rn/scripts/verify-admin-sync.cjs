const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');

function environment() {
  const calls = [], notices = [], saved = new Map(), rows = new Map(), faults = new Map(), cache = new Map();
  const auth = { isAuthenticated: true, isAdmin: true, isLocalSession: false, currentUser: { id: 'admin', email: 'admin@example.invalid' } };
  const remote = { client: null };
  const storage = { uploadError: null, async upload(name, bytes) {
    calls.push({ table: 'storage', action: 'upload', name, bytes });
    return { data: { path: name }, error: this.uploadError };
  }, async createSignedUrl(name) { return { data: { signedUrl: 'https://example.invalid/' + name }, error: null }; } };
  const client = {
    from(table) {
      const q = { table, action: 'select', payload: undefined,
        select() { return this; }, order() { return this; }, eq() { return this; }, in() { return this; }, limit() { return this; }, maybeSingle() { return this; }, single() { return this; },
        upsert(payload) { this.action = 'upsert'; this.payload = payload; return this; },
        insert(payload) { this.action = 'insert'; this.payload = payload; return this; },
        update(payload) { this.action = 'update'; this.payload = payload; return this; },
        delete() { this.action = 'delete'; return this; },
        then(resolve, reject) {
          calls.push({ table, action: this.action, payload: this.payload });
          return Promise.resolve({ data: rows.get(table) ?? [], error: faults.get(table + ':' + this.action) ?? null }).then(resolve, reject);
        } };
      return q;
    },
    async rpc(name, payload) { calls.push({ table: name, action: 'rpc', payload }); return { data: rows.get(name) ?? [], error: faults.get(name) ?? null }; },
    storage: { from: () => storage },
  };
  remote.client = client;
  const mocks = {
    '@react-native-async-storage/async-storage': { __esModule: true, default: { async getItem(key) { return saved.get(key) ?? null; }, async setItem(key,value) { saved.set(key,value); } } },
    'react-native': { Platform: { OS: 'web' } },
    'expo-file-system': {},
    'expo-file-system/legacy': {},
  };
  function load(filename) {
    filename = path.resolve(root, filename);
    if (cache.has(filename)) return cache.get(filename).exports;
    const module = { exports: {} }; cache.set(filename, module);
    function localRequire(request) {
      if (mocks[request]) return mocks[request];
      if (request.endsWith('/supabaseService')) return { SupabaseService: remote };
      if (request.endsWith('/authService')) return { AuthService: auth };
      if (request.endsWith('/AdminControls')) return { adminNotices: { show: (message,kind) => notices.push({ message,kind }) } };
      if (request.endsWith('/dataSync')) return { DataSync: { emit() {}, registerExternalRefresh() {}, subscribe() { return () => {}; } } };
      if (!request.startsWith('.')) return require(request);
      let target = path.resolve(path.dirname(filename), request);
      if (!path.extname(target)) target = fs.existsSync(target + '.ts') ? target + '.ts' : path.join(target, 'index.ts');
      return load(target);
    }
    const output = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
    const context = { module, exports: module.exports, require: localRequire, console, process, crypto: require('node:crypto').webcrypto,
      URL, URLSearchParams, atob, Uint8Array, setTimeout, clearTimeout, fetch: async () => ({ arrayBuffer: async () => Buffer.from('%PDF-1.4\nfixture') }) };
    vm.runInNewContext(output, context, { filename });
    return module.exports;
  }
  return { calls, notices, saved, rows, faults, storage, load, auth, remote };
}

async function main() {
  const e = environment();
  const service = e.load('src/services/lmsAdminService.ts').LmsAdminService;
  const settings = { mcqEnabled: false, liveTestEnabled: true, notesEnabled: true, videosEnabled: true, maintenanceMode: false,
    liveNotificationEnabled: true, liveNotificationText: 'New lesson', liveNotificationLink: 'https://example.invalid' };
  await service.updateSettings(settings);
  const write = e.calls.find(c => c.table === 'settings' && c.action === 'upsert');
  assert.equal(write.payload.length, 8, 'all settings must reach the server');
  assert.equal(write.payload.find(p => p.key === 'mcq_enabled').value, 'false');

  e.faults.set('settings:upsert', { message: 'RLS denied' });
  const successes = e.notices.length;
  await assert.rejects(service.updateSettings({ ...settings, mcqEnabled: true }), /RLS denied/);
  assert.equal(e.notices.length, successes, 'a failed save must not report success');
  assert.equal(service._settings.mcqEnabled, false, 'failed save must not override the last saved setting');

  service._topics = [{ id: 'deleted-on-server' }];
  e.rows.set('mcq_topics', []);
  assert.equal((await service.getTopics()).length, 0, 'empty server response must clear stale content');

  await service.createMedium('ta', 'Tamil');
  assert(e.calls.some(c => c.table === 'mcq_mediums' && c.payload?.display_name === 'Tamil'), 'new languages must be saved remotely');

  await service.attachChapterLanguage('chapter', 'med-en');
  const setWrite = e.calls.find(c => c.table === 'mcq_question_sets' && c.action === 'upsert');
  assert(!('version' in setWrite.payload), 'do not send a version column that the schema does not have');
  assert.equal(setWrite.payload.status, 'draft', 'an empty medium must start as a draft');
  assert.equal(setWrite.payload.published_at, null);
  const draftChapter = await service.createChapter({ topicId: 'topic', title: 'Chapter', isPublished: true });
  const chapterWrite = e.calls.find(c => c.table === 'mcq_chapters' && c.action === 'upsert');
  assert.equal(chapterWrite.payload.description, '', 'optional descriptions must meet the database constraint');
  assert.equal(chapterWrite.payload.is_published, false, 'new chapters must remain drafts even if a caller requests immediate publication');
  await assert.rejects(service.updateChapter({ ...draftChapter, isPublished: true }), /add questions before publishing/);

  const learnerData = e.load('src/services/dataService.ts').DataService;
  e.rows.set('mcq_topics', [
    { id: 'root-subject', name: 'Postal Rules', is_published: true, is_active: true },
    { id: 'child-subject', name: 'Subfolder', parent_id: 'root-subject', is_published: true, is_active: true },
    { id: 'draft-subject', name: 'Draft subject', is_published: false, is_active: true },
  ]);
  const folders = await learnerData.getMcqFolders();
  assert.equal(folders.length, 1, 'learner root lists must show root subjects without preset exam cadres, child folders or drafts');
  assert.equal(folders[0].id, 'root-subject');

  const pdf = { id: 'pdf-fixture', title: 'Fixture', pdfUrl: 'blob:fixture', storagePath: '', description: '',
    categoryCode: 'NOTES', fileSize: '1 KB', pagesCount: 1, isFree: true, downloadCount: 0, allowDownload: false,
    isPreviewable: true, isPublished: false, createdAt: new Date().toISOString() };
  await service.createPdfMaterial(pdf);
  const pdfWrite = e.calls.find(c => c.table === 'pdf_materials' && c.action === 'upsert');
  assert(pdfWrite.payload.storage_path.startsWith('notes/'));
  assert.equal(pdfWrite.payload.pdf_url, '', 'device-local URLs must not be persisted as published PDF links');
  e.storage.uploadError = { message: 'Upload unavailable' };
  const count = e.calls.filter(c => c.table === 'pdf_materials').length;
  await assert.rejects(service.createPdfMaterial(pdf), /Upload unavailable/);
  assert.equal(e.calls.filter(c => c.table === 'pdf_materials').length, count);

  // A disconnected admin must never see device-only folder/PDF changes as saved.
  const offline = environment();
  const offlineService = offline.load('src/services/lmsAdminService.ts').LmsAdminService;
  await offlineService.hydrate();
  const folder = { id: 'existing-folder', name: 'Saved folder', parentId: null, createdAt: pdf.createdAt, updatedAt: pdf.createdAt };
  const savedPdf = { ...pdf, pdfUrl: 'https://example.invalid/saved.pdf', folderId: folder.id, isPublished: true };
  offlineService._noteFolders = [folder];
  offlineService._pdfMaterials = [savedPdf];
  offline.remote.client = null;
  await assert.rejects(offlineService.createNoteFolder('Unsaved folder'), /not been published/);
  assert.equal(offlineService._noteFolders.length, 1, 'failed creation must not leave a phantom folder');
  await assert.rejects(offlineService.updateNoteFolder({ ...folder, name: 'Unsaved rename' }), /not been published/);
  assert.equal(offlineService._noteFolders[0].name, folder.name);
  await assert.rejects(offlineService.deleteNoteFolder(folder.id), /Sign in/);
  assert.equal(offlineService._noteFolders.length, 1);
  assert.equal(offlineService._pdfMaterials[0].folderId, folder.id);
  await assert.rejects(offlineService.createPdfMaterial({ ...savedPdf, id: 'unsaved-pdf' }), /not been published/);
  assert.equal(offlineService._pdfMaterials.length, 1, 'failed save must not leave a phantom PDF');
  await assert.rejects(offlineService.updatePdfMaterial({ ...savedPdf, title: 'Unsaved title' }), /not been published/);
  assert.equal(offlineService._pdfMaterials[0].title, savedPdf.title);
  await assert.rejects(offlineService.deletePdfMaterial(savedPdf.id), /Sign in/);
  assert.equal(offlineService._pdfMaterials.length, 1);
  assert.equal(offline.notices.length, 0, 'offline mutations must not report success');

  e.rows.set('submit_lms_test', [{ id: 'server-id', test_id: 'test', student_name: 'Student', phone_number: '',
    marks_obtained: 3, total_questions: 4, correct_count: 3, wrong_count: 1, attempted_count: 4, percentage: 75, answers: {}, submitted_at: new Date().toISOString() }]);
  const data = e.load('src/services/dataService.ts').DataService;
  const result = await data.submitLiveTest({ testId: 'test', studentName: 'Student', phoneNumber: '', answers: { q: 'A' } });
  assert.equal(result.marksObtained, 3, 'live-test scores must come from the server');
  assert.equal(result.id, 'server-id');
  e.faults.set('submit_lms_test', { message: 'Test closed' });
  await assert.rejects(data.submitLiveTest({ testId: 'test', studentName: '', phoneNumber: '', answers: {} }), /Test closed/);
  console.log('PASS — remote settings, failed-save recovery, cache deletion, languages, PDF upload errors, offline folder/PDF integrity and server scoring');
}
main().catch(error => { console.error(error); process.exitCode = 1; });

