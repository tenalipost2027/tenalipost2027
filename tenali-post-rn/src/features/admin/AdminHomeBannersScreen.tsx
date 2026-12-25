import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  PanResponder,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Alert, TouchableOpacity, Switch } from '../../shared/AdminControls';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { AppColors, AppStyles } from '../../core/theme';
import { TenaliTopAppBar } from '../../shared/TenaliTopAppBar';
import { AdminSectionHeader, StatusBadge } from '../../core/widgets/AdminUi';
import {
  HomeBanner,
  HomeBannerActionType,
  HomeBannerCategory,
  HomeBannerService,
} from '../../services/homeBannerService';

const CATEGORIES: { key: HomeBannerCategory; label: string }[] = [
  { key: 'topper', label: 'Topper' },
  { key: 'festival', label: 'Festival' },
  { key: 'announcement', label: 'Announcement' },
];

const ACTION_TYPES: { key: HomeBannerActionType; label: string }[] = [
  { key: 'none', label: 'None' },
  { key: 'screen', label: 'Screen' },
  { key: 'url', label: 'URL' },
];

const QUICK_SCREENS = ['LiveTests', 'Notes', 'Videos'];

function confirmDelete(title: string, message: string, onConfirm: () => void) {
  if (
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    typeof window.confirm === 'function'
  ) {
    if (window.confirm(`${title}\n\n${message}`)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: onConfirm },
  ]);
}

function showMessage(title: string, message: string) {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.alert === 'function') {
    window.alert(`${title}: ${message}`);
    return;
  }
  Alert.alert(title, message);
}

export const AdminHomeBannersScreen: React.FC = () => {
  const [banners, setBanners] = useState<HomeBanner[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [pickedImage, setPickedImage] = useState<{
    uri: string;
    name: string;
    mimeType?: string;
    webFile?: any;
  } | null>(null);
  const [imgScale, setImgScale] = useState(1);
  const [imgOffsetX, setImgOffsetX] = useState(0);
  const [imgOffsetY, setImgOffsetY] = useState(0);
  const [previewWidth, setPreviewWidth] = useState(320);
  const dragStartRef = useRef({ x: 0, y: 0 });
  const offsetRef = useRef({ x: 0, y: 0 });
  offsetRef.current = { x: imgOffsetX, y: imgOffsetY };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        dragStartRef.current = { ...offsetRef.current };
      },
      onPanResponderMove: (_, gesture) => {
        setImgOffsetX(Math.round(dragStartRef.current.x + gesture.dx));
        setImgOffsetY(Math.round(dragStartRef.current.y + gesture.dy));
      },
    })
  ).current;

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<HomeBannerCategory>('topper');
  const [actionType, setActionType] = useState<HomeBannerActionType>('none');
  const [actionTarget, setActionTarget] = useState('');
  const [displayOrder, setDisplayOrder] = useState('0');

  const loadBanners = async () => {
    setLoading(true);
    try {
      const list = await HomeBannerService.fetchAllBanners();
      setBanners(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBanners();
  }, []);

  const pickImage = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: 'image/*',
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.length) return;
      const asset = res.assets[0];
      setPickedImage({
        uri: asset.uri,
        name: asset.name || `banner_${Date.now()}.jpg`,
        mimeType: asset.mimeType,
        webFile: (asset as any).file,
      });
      setImgScale(1);
      setImgOffsetX(0);
      setImgOffsetY(0);
    } catch (e: any) {
      showMessage('Image Picker Error', e?.message ?? String(e));
    }
  };

  const bakeFramedImageOnWeb = async (
    imageUri: string,
    boxW: number,
    boxH: number,
    scale: number,
    offsetX: number,
    offsetY: number
  ): Promise<Blob | null> => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return null;
    return new Promise((resolve) => {
      const img = new (window as any).Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const outScale = 2.5;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(boxW * outScale);
        canvas.height = Math.round(boxH * outScale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const fitScale = Math.min(boxW / img.width, boxH / img.height);
        const drawW = img.width * fitScale * scale * outScale;
        const drawH = img.height * fitScale * scale * outScale;
        const centerX = (boxW / 2 + offsetX) * outScale;
        const centerY = (boxH / 2 + offsetY) * outScale;

        ctx.drawImage(img, centerX - drawW / 2, centerY - drawH / 2, drawW, drawH);
        canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.92);
      };
      img.onerror = () => resolve(null);
      img.src = imageUri;
    });
  };

  const handleUploadAndSave = async () => {
    if (!pickedImage) {
      showMessage('Image Required', 'Please pick a poster image (recommended ~16:7 aspect ratio).');
      return;
    }
    setSubmitting(true);
    try {
      let uploadWebFile = pickedImage.webFile;
      let uploadMime = pickedImage.mimeType;
      let uploadName = pickedImage.name;

      if (Platform.OS === 'web') {
        const bakedBlob = await bakeFramedImageOnWeb(
          pickedImage.uri,
          previewWidth || 320,
          120,
          imgScale,
          imgOffsetX,
          imgOffsetY
        );
        if (bakedBlob) {
          uploadWebFile = bakedBlob;
          uploadMime = 'image/jpeg';
          uploadName = uploadName.replace(/\.[^.]+$/, '') + '.jpg';
        }
      }

      const uploaded = await HomeBannerService.uploadBannerImage({
        uri: pickedImage.uri,
        fileName: uploadName,
        mimeType: uploadMime,
        webFile: uploadWebFile,
      });

      await HomeBannerService.createBanner({
        title: title.trim() || 'Home Banner',
        category,
        imageUrl: uploaded.imageUrl,
        storagePath: uploaded.storagePath,
        actionType,
        actionTarget: actionType === 'none' ? null : actionTarget.trim(),
        isActive: true,
        displayOrder: parseInt(displayOrder, 10) || 0,
      });

      setPickedImage(null);
      setImgScale(1);
      setImgOffsetX(0);
      setImgOffsetY(0);
      setTitle('');
      setActionType('none');
      setActionTarget('');
      setDisplayOrder('0');
      await loadBanners();
      showMessage('Success', 'Banner uploaded and added to Home Hero Carousel.');
    } catch (e: any) {
      showMessage('Upload Failed', e?.message ?? String(e));
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggle = async (banner: HomeBanner, value: boolean) => {
    setBanners((prev) => prev.map((b) => (b.id === banner.id ? { ...b, isActive: value } : b)));
    try {
      await HomeBannerService.toggleBannerActive(banner.id, value);
    } catch (e: any) {
      setBanners((prev) =>
        prev.map((b) => (b.id === banner.id ? { ...b, isActive: !value } : b))
      );
      showMessage('Update Failed', e?.message ?? String(e));
    }
  };

  const handleDelete = (banner: HomeBanner) => {
    confirmDelete(
      'Delete Banner',
      `Remove "${banner.title || 'this banner'}" from the database and storage?`,
      async () => {
        try {
          await HomeBannerService.deleteBanner(banner);
          setBanners((prev) => prev.filter((b) => b.id !== banner.id));
        } catch (e: any) {
          showMessage('Delete Failed', e?.message ?? String(e));
        }
      }
    );
  };

  return (
    <View style={AppStyles.screenContainer}>
      <TenaliTopAppBar title="Home Banners" showBack />
      <ScrollView contentContainerStyle={styles.scroll}>
        <AdminSectionHeader
          title="Upload Carousel Poster"
          subtitle="Appears in the student Home carousel in display-order. Two built-in slides (Mission 2027 and the personalized welcome slide) always remain available; uploaded posters can be toggled or deleted below. Use a wide poster (1600 × 700 px)."
        />

        <View style={[AppStyles.card, styles.formCard]}>
          <TouchableOpacity style={styles.pickerBtn} onPress={pickImage} disabled={submitting}>
            <Ionicons name="image-outline" size={20} color={AppColors.primaryNavy} />
            <Text style={styles.pickerBtnText} numberOfLines={1}>
              {pickedImage ? pickedImage.name : 'Pick Poster Image (16:7 recommended)'}
            </Text>
          </TouchableOpacity>

          {pickedImage && (
            <View style={{ gap: 8 }}>
              <View
                style={styles.previewWrap}
                onLayout={(e) => {
                  const w = Math.floor(e.nativeEvent.layout.width);
                  if (w > 0 && w !== previewWidth) setPreviewWidth(w);
                }}
                {...panResponder.panHandlers}
              >
                <Image
                  source={{ uri: pickedImage.uri }}
                  style={[
                    styles.previewImg,
                    {
                      transform: [
                        { translateX: imgOffsetX },
                        { translateY: imgOffsetY },
                        { scale: imgScale },
                      ],
                    },
                  ]}
                  resizeMode="contain"
                />
              </View>

              <View style={styles.adjustBar}>
                <TouchableOpacity
                  style={styles.adjustBtn}
                  onPress={() => setImgOffsetX((x) => x - 12)}
                >
                  <Ionicons name="arrow-back" size={15} color={AppColors.primaryNavy} />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.adjustBtn}
                  onPress={() => setImgOffsetX((x) => x + 12)}
                >
                  <Ionicons name="arrow-forward" size={15} color={AppColors.primaryNavy} />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.adjustBtn}
                  onPress={() => setImgOffsetY((y) => y - 10)}
                >
                  <Ionicons name="arrow-up" size={15} color={AppColors.primaryNavy} />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.adjustBtn}
                  onPress={() => setImgOffsetY((y) => y + 10)}
                >
                  <Ionicons name="arrow-down" size={15} color={AppColors.primaryNavy} />
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.adjustBtn}
                  onPress={() =>
                    setImgScale((s) => Math.max(0.4, Number((s - 0.15).toFixed(2))))
                  }
                >
                  <Ionicons name="remove" size={16} color={AppColors.primaryNavy} />
                </TouchableOpacity>
                <Text style={styles.zoomLabel}>{Math.round(imgScale * 100)}%</Text>
                <TouchableOpacity
                  style={styles.adjustBtn}
                  onPress={() =>
                    setImgScale((s) => Math.min(3, Number((s + 0.15).toFixed(2))))
                  }
                >
                  <Ionicons name="add" size={16} color={AppColors.primaryNavy} />
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.resetBtn}
                  onPress={() => {
                    setImgScale(1);
                    setImgOffsetX(0);
                    setImgOffsetY(0);
                  }}
                >
                  <Text style={styles.resetText}>Reset</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          <Text style={styles.label}>Title</Text>
          <TextInput
            style={AppStyles.input}
            placeholder="e.g., Live Test #12 Topper / Ugadi Wishes"
            value={title}
            onChangeText={setTitle}
          />

          <Text style={styles.label}>Category</Text>
          <View style={styles.chipRow}>
            {CATEGORIES.map((c) => (
              <TouchableOpacity
                key={c.key}
                style={[styles.chip, category === c.key && styles.chipActive]}
                onPress={() => setCategory(c.key)}
              >
                <Text style={[styles.chipText, category === c.key && styles.chipTextActive]}>
                  {c.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.label}>Tap Action (Optional)</Text>
          <View style={styles.chipRow}>
            {ACTION_TYPES.map((a) => (
              <TouchableOpacity
                key={a.key}
                style={[styles.chip, actionType === a.key && styles.chipActive]}
                onPress={() => setActionType(a.key)}
              >
                <Text style={[styles.chipText, actionType === a.key && styles.chipTextActive]}>
                  {a.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {actionType !== 'none' && (
            <>
              <Text style={styles.label}>
                {actionType === 'screen' ? 'Screen Name' : 'Target URL'}
              </Text>
              <TextInput
                style={AppStyles.input}
                placeholder={
                  actionType === 'screen' ? 'LiveTests, Notes, or Videos' : 'https://...'
                }
                value={actionTarget}
                onChangeText={setActionTarget}
                autoCapitalize="none"
              />
              {actionType === 'screen' && (
                <View style={styles.chipRow}>
                  {QUICK_SCREENS.map((scr) => (
                    <TouchableOpacity
                      key={scr}
                      style={[styles.quickChip, actionTarget === scr && styles.chipActive]}
                      onPress={() => setActionTarget(scr)}
                    >
                      <Text
                        style={[
                          styles.quickChipText,
                          actionTarget === scr && styles.chipTextActive,
                        ]}
                      >
                        {scr}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </>
          )}

          <Text style={styles.label}>Display Order (lower appears first)</Text>
          <TextInput
            style={AppStyles.input}
            placeholder="0"
            keyboardType="numeric"
            value={displayOrder}
            onChangeText={setDisplayOrder}
          />

          <TouchableOpacity
            style={[AppStyles.primaryButton, submitting && { opacity: 0.7 }]}
            onPress={handleUploadAndSave}
            disabled={submitting}
          >
            {submitting ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Text style={AppStyles.primaryButtonText}>Upload & Publish Banner</Text>
            )}
          </TouchableOpacity>
        </View>

        <AdminSectionHeader
          title={`Uploaded Banners (${banners.length})`}
          subtitle="Toggle visibility or delete poster & storage file"
        />

        {loading ? (
          <ActivityIndicator size="small" color={AppColors.primaryNavy} style={{ marginTop: 16 }} />
        ) : banners.length === 0 ? (
          <View style={[AppStyles.card, styles.emptyCard]}>
            <Ionicons name="images-outline" size={34} color={AppColors.textMuted} />
            <Text style={styles.emptyText}>No custom banners uploaded yet.</Text>
          </View>
        ) : (
          <View style={{ gap: 12 }}>
            {banners.map((banner) => (
              <View key={banner.id} style={[AppStyles.card, styles.bannerRow]}>
                <Image
                  source={{ uri: banner.imageUrl }}
                  style={styles.thumb}
                  resizeMode="cover"
                />
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.bannerTitle} numberOfLines={1}>
                    {banner.title || 'Untitled Banner'}
                  </Text>
                  <View style={styles.metaRow}>
                    <StatusBadge
                      label={banner.category.toUpperCase()}
                      variant={
                        banner.category === 'topper'
                          ? 'warning'
                          : banner.category === 'festival'
                          ? 'success'
                          : 'info'
                      }
                    />
                    <Text style={styles.metaText}>Order: {banner.displayOrder}</Text>
                  </View>
                  {banner.actionType !== 'none' && banner.actionTarget ? (
                    <Text style={styles.metaText} numberOfLines={1}>
                      {banner.actionType}: {banner.actionTarget}
                    </Text>
                  ) : null}
                </View>
                <View style={styles.actionsCol}>
                  <Switch
                    value={banner.isActive}
                    onValueChange={(val) => handleToggle(banner, val)}
                    trackColor={{ true: AppColors.successGreen }}
                  />
                  <TouchableOpacity
                    style={styles.deleteBtn}
                    onPress={() => handleDelete(banner)}
                    hitSlop={8}
                  >
                    <Ionicons name="trash-outline" size={18} color={AppColors.errorRed} />
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 40, gap: 12 },
  formCard: { padding: 16, gap: 10 },
  pickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: AppColors.primaryNavy,
    backgroundColor: AppColors.surfaceCream,
    borderRadius: 12,
    padding: 14,
  },
  pickerBtnText: { flex: 1, fontSize: 13, fontWeight: '600', color: AppColors.primaryNavy },
  previewWrap: {
    height: 120,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: AppColors.borderSubtle,
    backgroundColor: '#FFFFFF',
  },
  previewImg: { width: '100%', height: '100%' },
  adjustBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    flexWrap: 'wrap',
  },
  adjustBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: AppColors.surfaceCream,
    borderWidth: 1,
    borderColor: AppColors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: AppColors.primaryNavy,
    minWidth: 40,
    textAlign: 'center',
  },
  resetBtn: {
    paddingHorizontal: 10,
    height: 32,
    borderRadius: 8,
    backgroundColor: AppColors.surfaceCream,
    borderWidth: 1,
    borderColor: AppColors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetText: {
    fontSize: 11,
    fontWeight: '600',
    color: AppColors.primaryNavy,
  },
  label: { fontSize: 12, fontWeight: '600', color: AppColors.textSecondary, marginTop: 2 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: AppColors.borderSubtle,
    backgroundColor: AppColors.surfaceCream,
  },
  chipActive: {
    backgroundColor: AppColors.primaryNavy,
    borderColor: AppColors.primaryNavy,
  },
  chipText: { fontSize: 12, fontWeight: '600', color: AppColors.primaryNavy },
  chipTextActive: { color: '#FFFFFF' },
  quickChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: AppColors.borderSubtle,
    backgroundColor: AppColors.surfaceWhite,
  },
  quickChipText: { fontSize: 11, fontWeight: '600', color: AppColors.textSecondary },
  emptyCard: { padding: 24, alignItems: 'center', gap: 8 },
  emptyText: { fontSize: 13, color: AppColors.textSecondary },
  bannerRow: {
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  thumb: {
    width: 84,
    height: 50,
    borderRadius: 8,
    backgroundColor: AppColors.surfaceCream,
  },
  bannerTitle: { fontSize: 14, fontWeight: '600', color: AppColors.primaryNavy },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  metaText: { fontSize: 11, color: AppColors.textSecondary },
  actionsCol: { alignItems: 'center', gap: 6 },
  deleteBtn: { padding: 4 },
});
