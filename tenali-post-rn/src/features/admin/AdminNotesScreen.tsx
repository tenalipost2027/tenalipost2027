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
import { AppColors, AppStyles } from '../../core/theme';
import { TenaliTopAppBar } from '../../shared/TenaliTopAppBar';
import { AdminSectionHeader, StatusBadge } from '../../core/widgets/AdminUi';
import { useLmsAdmin } from '../../providers/LmsAdminContext';
import { SizeFormatter } from '../../core/utils/sizeFormatter';
import { NoteFolder, PdfMaterial } from '../../models/lms';
import { isGoogleDriveUrl } from '../../core/utils/googleDrive';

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

export const AdminNotesScreen: React.FC = () => {
  const {
    noteFolders,
    notes,
    mediums,
    loadOverview,
    createNoteFolder,
    updateNoteFolder,
    deleteNoteFolder,
    createPdfMaterial,
    updatePdfMaterial,
    deletePdfMaterial,
    createMedium,
  } = useLmsAdmin();

  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);

  const [folderModal, setFolderModal] = useState(false);
  const [editingFolder, setEditingFolder] = useState<NoteFolder | null>(null);
  const [folderName, setFolderName] = useState('');

  const [noteModal, setNoteModal] = useState(false);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteDesc, setNoteDesc] = useState('');
  const [noteUrl, setNoteUrl] = useState('');
  const [pickedSize, setPickedSize] = useState('1.2 MB');
  const [selectedMediumCode, setSelectedMediumCode] = useState('en');
  const [allowDownload, setAllowDownload] = useState(false);

  const [langModal, setLangModal] = useState(false);
  const [langCodeInput, setLangCodeInput] = useState('');
  const [langNameInput, setLangNameInput] = useState('');
  const [publishNoteTarget, setPublishNoteTarget] = useState<PdfMaterial | null>(null);

  useEffect(() => {
    loadOverview();
  }, []);

  const folderMap = useMemo(() => {
    const map = new Map<string, NoteFolder>();
    for (const f of noteFolders) map.set(f.id, f);
    return map;
  }, [noteFolders]);

  const currentFolder = currentFolderId ? folderMap.get(currentFolderId) ?? null : null;

  const breadcrumbTrail = useMemo(() => {
    const trail: NoteFolder[] = [];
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
    () => noteFolders.filter((f) => (f.parentId ?? null) === (currentFolderId ?? null)),
    [noteFolders, currentFolderId]
  );

  const currentNotes = useMemo(
    () => notes.filter((n) => (n.folderId ?? null) === (currentFolderId ?? null)),
    [notes, currentFolderId]
  );

  const pickPdf = async () => {
    const res = await DocumentPicker.getDocumentAsync({ type: 'application/pdf' });
    if (!res.canceled && res.assets?.length) {
      const f = res.assets[0];
      if (!noteTitle) setNoteTitle(f.name.replace(/\.pdf$/i, ''));
      setPickedSize(SizeFormatter.formatBytes(f.size ?? 102400));
      setNoteUrl(f.uri);
    }
  };

  const noteUrlIsDrive = isGoogleDriveUrl(noteUrl.trim());

  const handleSaveFolder = async () => {
    if (!folderName.trim()) { Alert.alert('Name needed', 'Enter a folder name.'); return; }
    if (editingFolder) {
      await updateNoteFolder({ ...editingFolder, name: folderName.trim() });
    } else {
      await createNoteFolder(folderName.trim(), currentFolderId);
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

  return (
    <View style={AppStyles.screenContainer}>
      <TenaliTopAppBar title="Notes Management" showBack />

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
          title={currentFolder ? `Subfolders in "${currentFolder.name}"` : 'Folders'}
          actionLabel={currentFolder ? '+ Subfolder' : '+ Folder'}
          onAction={() => {
            setEditingFolder(null);
            setFolderName('');
            setFolderModal(true);
          }}
        />
        <View style={{ gap: 8, marginBottom: 14 }}>
          {childFolders.map((f) => {
            const subCount = noteFolders.filter((sf) => sf.parentId === f.id).length;
            const noteCount = notes.filter((n) => n.folderId === f.id).length;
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
                  <Text style={styles.noteMeta}>
                    {subCount > 0 ? `${subCount} Subfolders • ` : ''}
                    {noteCount} PDFs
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
                      `Delete "${f.name}"? Notes inside will move to Root.`,
                      async () => {
                        await deleteNoteFolder(f.id);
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
          title={currentFolder ? `PDFs in "${currentFolder.name}"` : 'Direct PDF Study Materials'}
          actionLabel="+ Upload PDF"
          onAction={() => setNoteModal(true)}
        />
        <View style={{ gap: 10 }}>
          {currentNotes.map((n) => (
            <View key={n.id} style={[AppStyles.card, styles.noteRow]}>
              <Ionicons name="document-lock" size={24} color={AppColors.secondaryMaroon} />
              <View style={{ flex: 1 }}>
                <Text style={styles.noteTitle}>{n.title}</Text>
                <Text style={styles.noteMeta}>
                  {n.fileSize} • {n.pagesCount} pages • {(n.mediumCode || 'en').toUpperCase()}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => updatePdfMaterial({ ...n, allowDownload: !n.allowDownload })}
              >
                <StatusBadge
                  label={n.allowDownload ? 'Downloadable' : 'Preview Only'}
                  variant={n.allowDownload ? 'info' : 'neutral'}
                />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => updatePdfMaterial({ ...n, isPublished: n.isPublished === false })}
              >
                <StatusBadge
                  label={n.isPublished === false ? 'Draft' : 'Published'}
                  variant={n.isPublished === false ? 'warning' : 'success'}
                />
              </TouchableOpacity>
              <TouchableOpacity onPress={() => deletePdfMaterial(n.id)}>
                <Ionicons name="trash-outline" size={20} color={AppColors.errorRed} />
              </TouchableOpacity>
            </View>
          ))}
          {currentNotes.length === 0 && (
            <Text style={styles.empty}>
              No PDFs here yet. Tap "+ Upload PDF" to upload directly, or create a folder.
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
                ? 'Rename Note Folder'
                : currentFolder
                  ? `Create Subfolder in "${currentFolder.name}"`
                  : 'Create Note Folder'}
            </Text>
            <TextInput
              style={AppStyles.input}
              placeholder="Folder Name"
              value={folderName}
              onChangeText={setFolderName}
            />
            <Text style={styles.fieldLabel}>Student Access</Text>
            <View style={styles.medRow}>
              <TouchableOpacity
                style={[styles.medChip, !allowDownload && styles.medChipActive]}
                onPress={() => setAllowDownload(false)}
              >
                <Text style={[styles.medText, !allowDownload && { color: '#fff' }]}>
                  Preview Only
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.medChip, allowDownload && styles.medChipActive]}
                onPress={() => setAllowDownload(true)}
              >
                <Text style={[styles.medText, allowDownload && { color: '#fff' }]}>
                  Downloadable
                </Text>
              </TouchableOpacity>
            </View>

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

      {/* Upload PDF Modal */}
      <Modal visible={noteModal} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {currentFolder ? `Upload PDF to "${currentFolder.name}"` : 'Upload PDF Study Material'}
            </Text>
            <TouchableOpacity style={AppStyles.outlinedButton} onPress={pickPdf}>
              <Ionicons name="document-attach-outline" size={18} color={AppColors.primaryNavy} />
              <Text style={[AppStyles.outlinedButtonText, { marginLeft: 6 }]}>
                {noteUrl ? 'PDF Selected ✓' : 'Choose PDF File'}
              </Text>
            </TouchableOpacity>
            <TextInput
              style={AppStyles.input}
              placeholder="Note Title"
              value={noteTitle}
              onChangeText={setNoteTitle}
            />
            <TextInput
              style={AppStyles.input}
              placeholder="Description (optional)"
              value={noteDesc}
              onChangeText={setNoteDesc}
            />
            <TextInput
              style={AppStyles.input}
              placeholder="Or paste a PDF / Google Drive link"
              value={noteUrl}
              onChangeText={setNoteUrl}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <Text style={styles.helperText}>
              {noteUrlIsDrive
                ? 'Google Drive link detected. Set the file to “Anyone with the link” so students can open it.'
                : 'For Google Drive, paste the sharing link to a PDF file. The app keeps the link; it does not copy the file.'}
            </Text>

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

            <Text style={styles.fieldLabel}>Student Access</Text>
            <View style={styles.medRow}>
              <TouchableOpacity
                style={[styles.medChip, !allowDownload && styles.medChipActive]}
                onPress={() => setAllowDownload(false)}
              >
                <Text style={[styles.medText, !allowDownload && { color: '#fff' }]}>
                  Preview Only
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.medChip, allowDownload && styles.medChipActive]}
                onPress={() => setAllowDownload(true)}
              >
                <Text style={[styles.medText, allowDownload && { color: '#fff' }]}>
                  Downloadable
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.modalBtns}>
              <TouchableOpacity onPress={() => setNoteModal(false)} style={AppStyles.outlinedButton}>
                <Text style={AppStyles.outlinedButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={AppStyles.primaryButton}
                onPress={async () => {
                  if (!noteTitle.trim()) { Alert.alert('Title needed', 'Enter a name for this PDF.'); return; }
                  if (!noteUrl.trim()) { Alert.alert('PDF needed', 'Choose a PDF file or paste a PDF / Google Drive link.'); return; }
                  if (!/^(?:file|blob|data):/i.test(noteUrl.trim()) && !/^https:\/\//i.test(noteUrl.trim())) {
                    Alert.alert('Invalid link', 'Use a local PDF file or an HTTPS PDF / Google Drive link.');
                    return;
                  }
                  const created = await createPdfMaterial({
                    id: `pdf-${Date.now()}`,
                    title: noteTitle.trim(),
                    description: noteDesc.trim(),
                    categoryCode: 'NOTES',
                    storagePath: '',
                    pdfUrl: noteUrl.trim(),
                    fileSize: pickedSize,
                    pagesCount: 10,
                    isFree: true,
                    downloadCount: 0,
                    allowDownload,
                    isPreviewable: true,
                    folderId: currentFolderId,
                    mediumCode: selectedMediumCode,
                    isPublished: false,
                    createdAt: new Date().toISOString(),
                  });
                  setNoteTitle('');
                  setNoteDesc('');
                  setNoteUrl('');
                  setNoteModal(false);
                  setPublishNoteTarget(created);
                }}
              >
                <Text style={{ color: '#fff', fontWeight: '600' }}>Save PDF</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Publish Note Prompt Modal */}
      <Modal visible={Boolean(publishNoteTarget)} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>PDF Uploaded</Text>
            <Text style={styles.noteMeta}>
              Would you like to publish "{publishNoteTarget?.title}" for students now, or keep it as Draft?
            </Text>
            <Text style={styles.fieldLabel}>Student Access</Text>
            <View style={styles.medRow}>
              <TouchableOpacity
                style={[styles.medChip, !allowDownload && styles.medChipActive]}
                onPress={() => setAllowDownload(false)}
              >
                <Text style={[styles.medText, !allowDownload && { color: '#fff' }]}>
                  Preview Only
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.medChip, allowDownload && styles.medChipActive]}
                onPress={() => setAllowDownload(true)}
              >
                <Text style={[styles.medText, allowDownload && { color: '#fff' }]}>
                  Downloadable
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.modalBtns}>
              <TouchableOpacity
                onPress={() => setPublishNoteTarget(null)}
                style={AppStyles.outlinedButton}
              >
                <Text style={AppStyles.outlinedButtonText}>Keep as Draft</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={AppStyles.primaryButton}
                onPress={async () => {
                  if (publishNoteTarget) {
                    await updatePdfMaterial({ ...publishNoteTarget, isPublished: true, allowDownload });
                  }
                  setPublishNoteTarget(null);
                }}
              >
                <Text style={{ color: '#fff', fontWeight: '600' }}>Publish Now</Text>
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
            <Text style={styles.fieldLabel}>Student Access</Text>
            <View style={styles.medRow}>
              <TouchableOpacity
                style={[styles.medChip, !allowDownload && styles.medChipActive]}
                onPress={() => setAllowDownload(false)}
              >
                <Text style={[styles.medText, !allowDownload && { color: '#fff' }]}>
                  Preview Only
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.medChip, allowDownload && styles.medChipActive]}
                onPress={() => setAllowDownload(true)}
              >
                <Text style={[styles.medText, allowDownload && { color: '#fff' }]}>
                  Downloadable
                </Text>
              </TouchableOpacity>
            </View>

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
  noteRow: { padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  noteTitle: { fontSize: 14, fontWeight: '500', color: AppColors.primaryNavy },
  noteMeta: { fontSize: 12, color: AppColors.textSecondary },
  helperText: { fontSize: 11, lineHeight: 16, color: AppColors.textMuted },
  empty: { fontSize: 13, color: AppColors.textMuted, textAlign: 'center', padding: 20 },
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
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: AppColors.surfaceWhite,
    borderRadius: 16,
    padding: 18,
    gap: 12,
  },
  modalTitle: { fontSize: 17, fontWeight: '500', color: AppColors.primaryNavy },
  modalBtns: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
});
