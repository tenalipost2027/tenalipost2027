import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { AppColors, AppStyles } from '../../core/theme';
import { DataSync } from '../../core/utils/dataSync';
import { extractYouTubeVideoId, getYouTubeThumbnailUrl } from '../../core/utils/youtubeUtils';
import { DataService } from '../../services/dataService';
import { Exam, VideoFolder, VideoLesson } from '../../models';

const UNCATEGORIZED_FOLDER_ID = '__uncategorized__';

export const VideosScreen: React.FC = () => {
  const navigation = useNavigation<any>();

  const [exams, setExams] = useState<Exam[]>([]);
  const [selectedExamId, setSelectedExamId] = useState('all');
  const [folders, setFolders] = useState<VideoFolder[]>([]);
  const [videos, setVideos] = useState<VideoLesson[]>([]);
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [examList, folderList, videoList] = await Promise.all([
        DataService.getExams(),
        DataService.getVideoFolders(selectedExamId),
        DataService.getVideos(selectedExamId),
      ]);
      const cadreExams = examList.filter((e) => e.code !== 'TOPIC');
      setExams(cadreExams);
      setFolders(folderList);
      setVideos(videoList);
    } catch {
      setError('Unable to load videos. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }, [selectedExamId]);

  useEffect(() => {
    setSelectedFolderId(null);
    setSearchQuery('');
    loadData();
  }, [selectedExamId, loadData]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  useEffect(() => {
    return DataSync.subscribe((topic) => {
      if (topic === 'all' || topic === 'videos' || topic === 'exams') {
        loadData();
      }
    });
  }, [loadData]);

  const folderMap = useMemo(() => {
    const map = new Map<string, VideoFolder>();
    for (const f of folders) map.set(f.id, f);
    return map;
  }, [folders]);

  const activeFolder = useMemo(() => {
    if (!selectedFolderId) return null;
    if (selectedFolderId === UNCATEGORIZED_FOLDER_ID) {
      return {
        id: UNCATEGORIZED_FOLDER_ID,
        examId: selectedExamId,
        parentFolderId: null,
        name: 'General Video Lessons',
        description: 'Videos not yet assigned to a specific topic folder',
        displayOrder: 9999,
      } as VideoFolder;
    }
    return folderMap.get(selectedFolderId) ?? null;
  }, [selectedFolderId, folderMap, selectedExamId]);

  const breadcrumbTrail = useMemo(() => {
    const trail: VideoFolder[] = [];
    const seen = new Set<string>();
    let cursor = activeFolder;
    while (cursor && !seen.has(cursor.id)) {
      seen.add(cursor.id);
      trail.unshift(cursor);
      cursor = cursor.parentFolderId ? folderMap.get(cursor.parentFolderId) ?? null : null;
    }
    return trail;
  }, [activeFolder, folderMap]);

  const childFolderCards = useMemo(() => {
    if (selectedFolderId === UNCATEGORIZED_FOLDER_ID) return [];
    const targetParent = selectedFolderId ?? null;
    const cards = folders
      .filter((f) => {
        const parent = f.parentFolderId || null;
        if (targetParent === null) {
          return parent === null || !folderMap.has(parent);
        }
        return parent === targetParent;
      })
      .map((folder) => ({
        folder,
        subCount: folders.filter((sub) => sub.parentFolderId === folder.id).length,
        videoCount: videos.filter((v) => v.folderId === folder.id).length,
      }));

    if (selectedFolderId === null) {
      const uncategorizedCount = videos.filter(
        (v) => !v.folderId || !folderMap.has(v.folderId)
      ).length;
      if (uncategorizedCount > 0) {
        cards.push({
          folder: {
            id: UNCATEGORIZED_FOLDER_ID,
            examId: selectedExamId,
            parentFolderId: null,
            name: 'General Video Lessons',
            description: 'Videos not yet assigned to a specific topic folder',
            displayOrder: 9999,
          },
          subCount: 0,
          videoCount: uncategorizedCount,
        });
      }
    }

    return cards;
  }, [folders, videos, selectedFolderId, folderMap, selectedExamId]);

  const activeFolderVideos = useMemo(() => {
    if (!selectedFolderId) return [];
    const list =
      selectedFolderId === UNCATEGORIZED_FOLDER_ID
        ? videos.filter((v) => !v.folderId || !folderMap.has(v.folderId))
        : videos.filter((v) => v.folderId === selectedFolderId);

    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (v) =>
        v.title.toLowerCase().includes(q) ||
        v.description.toLowerCase().includes(q)
    );
  }, [selectedFolderId, folderMap, videos, searchQuery]);

  const openVideo = (video: VideoLesson) => {
    navigation.navigate('VideoPlayer', {
      video,
      folderVideos: activeFolderVideos,
      folderName: activeFolder?.name || 'Video Lessons',
    });
  };

  return (
    <View style={AppStyles.screenContainer}>
      {exams.length > 0 && (
        <View style={styles.filterRow}>
          <TouchableOpacity
            style={[styles.chip, selectedExamId === 'all' && styles.chipActive]}
            onPress={() => setSelectedExamId('all')}
          >
            <Text style={[styles.chipText, selectedExamId === 'all' && styles.chipTextActive]}>
              ALL
            </Text>
          </TouchableOpacity>
          {exams.slice(0, 6).map((ex) => {
            const active = selectedExamId === ex.id;
            return (
              <TouchableOpacity
                key={ex.id}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => setSelectedExamId(ex.id)}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {ex.code}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      {selectedFolderId && activeFolder && (
        <View style={styles.breadcrumbBar}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => {
              setSelectedFolderId(activeFolder.parentFolderId ?? null);
              setSearchQuery('');
            }}
          >
            <Ionicons name="arrow-back" size={18} color={AppColors.primaryNavy} />
            <Text style={styles.backText}>Back</Text>
          </TouchableOpacity>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ alignItems: 'center', gap: 6 }}>
            <TouchableOpacity onPress={() => { setSelectedFolderId(null); setSearchQuery(''); }}>
              <Text style={styles.breadcrumbLink}>Folders</Text>
            </TouchableOpacity>
            {breadcrumbTrail.map((crumb, idx) => {
              const isLast = idx === breadcrumbTrail.length - 1;
              return (
                <React.Fragment key={crumb.id}>
                  <Ionicons name="chevron-forward" size={14} color={AppColors.textMuted} />
                  <TouchableOpacity
                    disabled={isLast}
                    onPress={() => {
                      setSelectedFolderId(crumb.id);
                      setSearchQuery('');
                    }}
                  >
                    <Text
                      style={isLast ? styles.breadcrumbTitle : styles.breadcrumbLink}
                      numberOfLines={1}
                    >
                      {crumb.name}
                    </Text>
                  </TouchableOpacity>
                </React.Fragment>
              );
            })}
          </ScrollView>
        </View>
      )}

      {selectedFolderId && (
        <View style={styles.searchWrap}>
          <Ionicons name="search" size={16} color={AppColors.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search videos in this folder..."
            placeholderTextColor={AppColors.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {!!searchQuery && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={18} color={AppColors.textMuted} />
            </TouchableOpacity>
          )}
        </View>
      )}

      {error && <View style={{ padding: 16, gap: 12 }}><Text accessibilityRole="alert">{error}</Text><TouchableOpacity style={AppStyles.primaryButton} onPress={loadData}><Text style={AppStyles.primaryButtonText}>Retry</Text></TouchableOpacity></View>}
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={AppColors.primaryNavy} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.list}>
          {childFolderCards.map((item) => (
            <TouchableOpacity
              key={item.folder.id}
              style={[AppStyles.card, styles.folderCard]}
              onPress={() => {
                setSelectedFolderId(item.folder.id);
                setSearchQuery('');
              }}
            >
              <View style={styles.folderIconBox}>
                <Ionicons name="folder" size={26} color={AppColors.goldGradientEnd} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{item.folder.name}</Text>
                {!!item.folder.description && (
                  <Text style={styles.desc} numberOfLines={2}>
                    {item.folder.description}
                  </Text>
                )}
                <Text style={styles.meta}>
                  {item.subCount > 0 ? `${item.subCount} Subfolder${item.subCount === 1 ? '' : 's'} • ` : ''}
                  {item.videoCount} {item.videoCount === 1 ? 'Video / Playlist' : 'Videos / Playlists'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={AppColors.primaryNavy} />
            </TouchableOpacity>
          ))}

          {activeFolderVideos.map((item, index) => {
            const videoId = extractYouTubeVideoId(item.videoUrl);
            const thumb = item.thumbnailUrl || (videoId ? getYouTubeThumbnailUrl(videoId) : null);

            return (
              <TouchableOpacity
                key={item.id}
                style={[AppStyles.card, styles.videoCard]}
                onPress={() => openVideo(item)}
              >
                <View style={styles.thumbWrap}>
                  {thumb ? (
                    <Image source={{ uri: thumb }} style={styles.thumb} />
                  ) : (
                    <View style={[styles.thumb, styles.playBox]}>
                      <Ionicons name="play" size={24} color={AppColors.surfaceWhite} />
                    </View>
                  )}
                  <View style={styles.playOverlay}>
                    <Ionicons name="play" size={16} color={AppColors.surfaceWhite} />
                  </View>
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.lessonTag}>Lesson {index + 1}</Text>
                  <Text style={styles.title} numberOfLines={2}>
                    {item.title}
                  </Text>
                  {!!item.description && (
                    <Text style={styles.desc} numberOfLines={2}>
                      {item.description}
                    </Text>
                  )}
                  <Text style={styles.meta}>
                    {item.duration} • {item.languageCode.toUpperCase()} • Plays In-App
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}

          {childFolderCards.length === 0 && activeFolderVideos.length === 0 && (
            <View style={styles.center}>
              <Ionicons
                name={selectedFolderId ? 'videocam-outline' : 'folder-open-outline'}
                size={52}
                color={AppColors.textMuted}
              />
              <Text style={styles.emptyTitle}>
                {selectedFolderId ? 'This Folder is Empty' : 'No Video Folders Yet'}
              </Text>
              <Text style={styles.emptySub}>
                {searchQuery ? 'Try a different search.' : 'Published lessons will appear here.'}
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
  emptyTitle: { fontSize: 17, fontWeight: '600', color: AppColors.primaryNavy, textAlign: 'center' },
  emptySub: { fontSize: 13, color: AppColors.textSecondary, textAlign: 'center', lineHeight: 19 },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    padding: 12,
    backgroundColor: AppColors.surfaceWarmWhite,
    borderBottomWidth: 1,
    borderBottomColor: AppColors.borderSubtle,
  },
  chip: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: AppColors.surfaceCream,
  },
  chipActive: { backgroundColor: AppColors.primaryNavy },
  chipText: { fontSize: 12, fontWeight: '600', color: AppColors.textSecondary },
  chipTextActive: { color: AppColors.surfaceWhite },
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
  breadcrumbTitle: { fontSize: 14, fontWeight: '600', color: AppColors.primaryNavy },
  breadcrumbLink: { fontSize: 13, fontWeight: '500', color: AppColors.secondaryMaroon },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: AppColors.surfaceWhite,
    borderWidth: 1,
    borderColor: AppColors.borderSubtle,
  },
  searchInput: { flex: 1, fontSize: 16, color: AppColors.textPrimary },
  list: { padding: 16, gap: 12 },
  folderCard: { padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  folderIconBox: {
    width: 50,
    height: 50,
    borderRadius: 12,
    backgroundColor: AppColors.primaryNavy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoCard: { padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumbWrap: {
    width: 112,
    height: 68,
    borderRadius: 10,
    overflow: 'hidden',
    position: 'relative',
  },
  thumb: { width: '100%', height: '100%' },
  playBox: {
    backgroundColor: AppColors.secondaryMaroon,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playOverlay: {
    position: 'absolute',
    right: 6,
    bottom: 6,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(142, 27, 27, 0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lessonTag: { fontSize: 10, fontWeight: '600', color: AppColors.secondaryMaroon },
  title: { fontSize: 15, fontWeight: '600', color: AppColors.primaryNavy },
  desc: { fontSize: 12, color: AppColors.textSecondary, marginTop: 2 },
  meta: { fontSize: 11, fontWeight: '500', color: AppColors.infoBlue, marginTop: 4 },
});
