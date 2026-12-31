import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useRoute } from '@react-navigation/native';
import * as ScreenCapture from 'expo-screen-capture';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { WebView } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { AppColors, AppStyles } from '../../core/theme';
import { TenaliTopAppBar } from '../../shared/TenaliTopAppBar';
import { StudyNote } from '../../models';
import { useAuth } from '../../providers/AuthContext';
import { LmsAdminService } from '../../services/lmsAdminService';
import {
  toGoogleDriveDownloadUrl,
  toGoogleDrivePreviewUrl,
} from '../../core/utils/googleDrive';

export const ProtectedPdfViewerScreen: React.FC = () => {
  const route = useRoute<any>();
  const note: StudyNote | undefined = route.params?.note;
  const { user } = useAuth();
  const canDownload = Boolean(note?.allowDownload);
  const [resolvedUrl, setResolvedUrl] = useState<string>(note?.fileUrl?.trim() || '');
  const [resolving, setResolving] = useState<boolean>(
    Boolean(!note?.fileUrl?.trim() && note?.storagePath?.trim())
  );
  const [resolveError, setResolveError] = useState<string>('');

  useEffect(() => {
    if (!canDownload) {
      ScreenCapture.preventScreenCaptureAsync().catch(() => {});
    }
    return () => {
      ScreenCapture.allowScreenCaptureAsync().catch(() => {});
    };
  }, [canDownload]);

  useEffect(() => {
    let active = true;
    const direct = note?.fileUrl?.trim() || '';
    const storagePath = note?.storagePath?.trim() || '';
    if (direct || !storagePath) {
      setResolvedUrl(direct);
      setResolving(false);
      setResolveError('');
      return () => { active = false; };
    }
    setResolving(true);
    setResolveError('');
    LmsAdminService.resolveNoteSignedUrl({
      storagePath,
      pdfUrl: direct,
      allowDownload: note?.allowDownload,
      isPreviewable: note?.isPreviewable,
    })
      .then((url) => {
        if (!active) return;
        setResolvedUrl(url);
      })
      .catch((e: any) => {
        if (!active) return;
        setResolveError(e?.message || 'Could not load this PDF.');
      })
      .finally(() => {
        if (active) setResolving(false);
      });
    return () => {
      active = false;
    };
  }, [note?.fileUrl, note?.storagePath, note?.allowDownload, note?.isPreviewable]);

  const rawUrl = resolvedUrl.trim();
  const drivePreviewUrl = toGoogleDrivePreviewUrl(rawUrl);
  const viewerUrl = drivePreviewUrl || rawUrl;
  const isLocalOrDataUrl =
    rawUrl.startsWith('data:') || rawUrl.startsWith('blob:') || rawUrl.startsWith('file:');

  const webSrc = rawUrl
    ? drivePreviewUrl
      ? drivePreviewUrl
      : isLocalOrDataUrl || rawUrl.toLowerCase().includes('.pdf')
      ? canDownload
        ? rawUrl
        : `${rawUrl}${rawUrl.includes('#') ? '' : '#toolbar=0'}`
      : `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(rawUrl)}`
    : null;

  const nativeViewerUrl = rawUrl
    ? isLocalOrDataUrl
      ? rawUrl
      : viewerUrl.toLowerCase().includes('/preview')
        ? viewerUrl
        : `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(rawUrl)}`
    : null;

  const handleDownload = async () => {
    if (!rawUrl || !canDownload) return;
    const safeName = `${(note?.title || 'Study_Note').replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
    const downloadUrl = toGoogleDriveDownloadUrl(rawUrl) || rawUrl;

    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = safeName;
      link.target = '_blank';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }

    try {
      let fileUri = downloadUrl;
      if (downloadUrl.startsWith('http://') || downloadUrl.startsWith('https://')) {
        const dl = await FileSystem.downloadAsync(downloadUrl, `${FileSystem.cacheDirectory}${safeName}`);
        fileUri = dl.uri;
      }
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(fileUri, {
          mimeType: 'application/pdf',
          dialogTitle: note?.title || 'Download PDF',
        });
      }
    } catch (e: any) {
      Alert.alert('Download Error', e?.message ?? 'Could not download PDF.');
    }
  };

  return (
    <View style={AppStyles.screenContainer}>
      <TenaliTopAppBar
        title={note?.title || 'Study Material'}
        showBack
        rightAction={
          canDownload && rawUrl ? (
            <TouchableOpacity style={styles.dlBtn} onPress={handleDownload}>
              <Ionicons name="download-outline" size={16} color="#fff" />
              <Text style={styles.dlBtnText}>Download</Text>
            </TouchableOpacity>
          ) : undefined
        }
      />
      <View style={styles.banner}>
        <Ionicons
          name={canDownload ? 'download-outline' : 'shield-checkmark'}
          size={14}
          color={AppColors.goldGradientEnd}
        />
        <Text style={styles.bannerText}>
          {canDownload
            ? `Downloadable • ${user?.email || 'Candidate'}`
            : `Preview Only • ${user?.email || 'Candidate'}`}
        </Text>
      </View>

      {resolving ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={AppColors.primaryNavy} />
          <Text style={styles.note}>Preparing secure PDF preview...</Text>
        </View>
      ) : resolveError ? (
        <View style={styles.center}>
          <Ionicons name="alert-circle-outline" size={48} color={AppColors.errorRed} />
          <Text style={styles.title}>Unable to Open PDF</Text>
          <Text style={styles.note}>{resolveError}</Text>
        </View>
      ) : rawUrl ? (
        Platform.OS === 'web' ? (
          React.createElement('iframe', {
            src: webSrc || rawUrl,
            title: note?.title || 'Study PDF',
            style: { width: '100%', height: '100%', border: 'none', flex: 1, backgroundColor: '#FAF7EE' },
          })
        ) : (
          <WebView
            source={{ uri: nativeViewerUrl || rawUrl }}
            style={{ flex: 1 }}
            startInLoadingState
          />
        )
      ) : (
        <View style={styles.center}>
          <Ionicons name="document-lock-outline" size={56} color={AppColors.primaryNavy} />
          <Text style={styles.title}>{note?.title || 'Study Material'}</Text>
          <Text style={styles.desc}>{note?.description}</Text>
          <Text style={styles.note}>
            No remote PDF URL attached yet. Upload a PDF or add a Google Drive link from the Admin Notes Console.
          </Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  dlBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: AppColors.primaryNavy,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  dlBtnText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: AppColors.primaryNavy,
    paddingVertical: 6,
  },
  bannerText: { color: AppColors.goldGradientEnd, fontSize: 11, fontWeight: '500' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 10 },
  title: { fontSize: 18, fontWeight: '600', color: AppColors.primaryNavy, textAlign: 'center' },
  desc: { fontSize: 13, color: AppColors.textSecondary, textAlign: 'center' },
  note: { fontSize: 12, color: AppColors.textMuted, textAlign: 'center', marginTop: 8 },
});
