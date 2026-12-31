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
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { AppColors, AppStyles } from '../../core/theme';
import { DataSync } from '../../core/utils/dataSync';
import { DataService } from '../../services/dataService';
import { StudyNote } from '../../models';
import { NoteFolder } from '../../models/lms';
import { useLmsAdmin } from '../../providers/LmsAdminContext';
import { isGoogleDriveUrl } from '../../core/utils/googleDrive';

export const NotesScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const { noteFolders, notes: lmsNotes, errorMessage, loadNotesCatalog } = useLmsAdmin();
  const [selectedExamId] = useState('mts');
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [notes, setNotes] = useState<StudyNote[]>([]);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [list] = await Promise.all([
        DataService.getNotes(selectedExamId),
        loadNotesCatalog(),
      ]);
      setNotes(list);
    } catch { setLoadError('Unable to load study materials. Please check your connection.'); } finally {
      setLoading(false);
    }
  }, [selectedExamId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useFocusEffect(
    useCallback(() => {
      loadAll();
    }, [loadAll])
  );

  useFocusEffect(
    useCallback(() => {
      if (!currentFolderId) return undefined;
      const onBackPress = () => {
        setCurrentFolderId(noteFolders.find((folder) => folder.id === currentFolderId)?.parentId ?? null);
        return true;
      };
      const subscription = BackHandler.addEventListener('hardwareBackPress', onBackPress);
      return () => subscription.remove();
    }, [currentFolderId, noteFolders])
  );

  useEffect(() => {
    return DataSync.subscribe((topic) => {
      if (topic === 'all' || topic === 'notes') {
        loadAll();
      }
    });
  }, [loadAll]);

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

  const combinedNotes: StudyNote[] = useMemo(() => {
    const lmsFiltered = lmsNotes
      .filter(
        (m) =>
          (m.folderId ?? null) === (currentFolderId ?? null) &&
          m.isPublished !== false
      )
      .map((m) => ({
        id: m.id,
        examId: selectedExamId,
        title: m.title,
        description: m.description || 'Protected Study Material',
        fileUrl: m.pdfUrl,
        storagePath: m.storagePath || null,
        fileSize: m.fileSize,
        pageCount: m.pagesCount,
        languageCode: m.mediumCode || 'en',
        isFree: m.isFree,
        allowDownload: m.allowDownload,
        isPreviewable: m.isPreviewable,
      }));
    return currentFolderId === null ? [...notes, ...lmsFiltered] : lmsFiltered;
  }, [notes, lmsNotes, currentFolderId, selectedExamId]);

  return (
    <View style={AppStyles.screenContainer}>
      {(errorMessage || loadError) && <Text accessibilityRole="alert" style={{ color: AppColors.errorRed, padding: 14 }}>{loadError || errorMessage}</Text>}
      {currentFolderId && (
        <View style={styles.breadcrumbBar}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => setCurrentFolderId(currentFolder?.parentId ?? null)}
          >
            <Ionicons name="arrow-back" size={16} color={AppColors.primaryNavy} />
            <Text style={styles.backText}>Back</Text>
          </TouchableOpacity>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ alignItems: 'center', gap: 6 }}>
            <TouchableOpacity onPress={() => setCurrentFolderId(null)}>
              <Text style={styles.backText}>Notes</Text>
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
      )}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={AppColors.primaryNavy} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.list}>
          {childFolders.map((f) => {
            const subCount = noteFolders.filter((sf) => sf.parentId === f.id).length;
            const noteCount = lmsNotes.filter((n) => n.folderId === f.id).length;
            return (
              <TouchableOpacity
                key={f.id}
                style={[AppStyles.card, styles.card]}
                onPress={() => setCurrentFolderId(f.id)}
              >
                <View style={styles.folderIcon}>
                  <Ionicons name="folder" size={24} color={AppColors.goldGradientEnd} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.title}>{f.name}</Text>
                  <Text style={styles.meta}>
                    {subCount > 0 ? `${subCount} Subfolders • ` : ''}
                    {noteCount} PDFs
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={AppColors.primaryNavy} />
              </TouchableOpacity>
            );
          })}

          {combinedNotes.map((item) => (
            <TouchableOpacity
              key={item.id}
              style={[AppStyles.card, styles.card]}
              onPress={() => navigation.navigate('ProtectedPdfViewer', { note: item })}
            >
              <View style={styles.pdfIcon}>
                <Ionicons name="document-lock" size={24} color={AppColors.secondaryMaroon} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{item.title}</Text>
                <Text style={styles.desc} numberOfLines={2}>
                  {item.description}
                </Text>
                <Text style={styles.meta}>
                  {item.fileSize || 'PDF'} • {item.pageCount} Pages • {item.languageCode.toUpperCase()} •{' '}
                  {isGoogleDriveUrl(item.fileUrl) ? 'Google Drive' : item.allowDownload ? 'Downloadable' : 'Preview Only'}
                </Text>
              </View>
              <Ionicons name="eye-outline" size={22} color={AppColors.primaryNavy} />
            </TouchableOpacity>
          ))}

          {childFolders.length === 0 && combinedNotes.length === 0 && (
            <View style={styles.center}>
              <Ionicons name="document-text-outline" size={52} color={AppColors.textMuted} />
              <Text style={styles.emptyTitle}>No Study Notes Available</Text>
              <Text style={styles.emptySub}>
                Protected PDF guides uploaded by Admin will appear here.
              </Text>
            </View>
          )}
        </ScrollView>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 36, gap: 10 },
  emptyTitle: { fontSize: 17, fontWeight: '500', color: AppColors.primaryNavy },
  emptySub: { fontSize: 13, color: AppColors.textSecondary, textAlign: 'center' },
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
  backText: { fontSize: 12, fontWeight: '500', color: AppColors.primaryNavy },
  breadcrumbActive: { fontSize: 13, fontWeight: '500', color: AppColors.secondaryMaroon },
  list: { padding: 16, gap: 12 },
  card: { padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  folderIcon: {
    width: 46,
    height: 46,
    borderRadius: 12,
    backgroundColor: AppColors.primaryNavy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pdfIcon: {
    width: 46,
    height: 46,
    borderRadius: 12,
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 15, fontWeight: '500', color: AppColors.primaryNavy },
  desc: { fontSize: 12, color: AppColors.textSecondary, marginTop: 2 },
  meta: { fontSize: 11, fontWeight: '600', color: AppColors.successGreen, marginTop: 4 },
});
