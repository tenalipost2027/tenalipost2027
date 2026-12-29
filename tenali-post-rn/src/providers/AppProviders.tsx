import React, { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { DataSync, DataSyncTopic } from '../core/utils/dataSync';
import { AdminService } from '../services/adminService';
import { LmsAdminService } from '../services/lmsAdminService';
import { SupabaseService } from '../services/supabaseService';
import { AuthProvider } from './AuthContext';
import { McqProvider } from './McqContext';
import { LiveTestProvider } from './LiveTestContext';
import { NotificationProvider } from './NotificationContext';
import { LmsAdminProvider } from './LmsAdminContext';

const TABLE_TOPIC_MAP: Array<[string, DataSyncTopic]> = [
  ['exams', 'exams'],
  ['chapters', 'mcq'],
  ['questions', 'mcq'],
  ['mcq_topics', 'mcq'],
  ['mcq_chapters', 'mcq'],
  ['mcq_question_sets', 'mcq'],
  ['mcq_questions', 'mcq'],
  ['live_test_folders', 'liveTests'],
  ['live_tests', 'liveTests'],
  ['lms_live_tests', 'liveTests'],
  ['lms_live_test_submissions', 'liveTests'],
  ['home_banners', 'all'],
  ['live_test_questions', 'liveTests'],
  ['note_folders', 'notes'],
  ['pdf_materials', 'notes'],
  ['study_notes', 'notes'],
  ['video_folders', 'videos'],
  ['videos', 'videos'],
  ['announcements', 'announcements'],
  ['settings', 'settings'],
];

const LiveSyncBridge: React.FC = () => {
  useEffect(() => {
    let lastResumeEmitAt = Date.now();
    let realtimeSubscribed = false;

    const refreshLocalAndNotify = async (topic: DataSyncTopic = 'all') => {
      const now = Date.now();
      if (topic === 'all' && now - lastResumeEmitAt < 60_000) return;
      lastResumeEmitAt = now;
      await Promise.all([
        AdminService.reloadFromStorage(),
        LmsAdminService.reloadFromStorage(),
      ]);
      DataSync.emit(topic);
    };

    const appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        refreshLocalAndNotify('all');
      }
    });

    const onVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        refreshLocalAndNotify('all');
      }
    };
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange);
    }

    // Only poll as a 5-minute fallback when Realtime is disconnected.
    let refreshing = false;
    const poll = setInterval(() => {
      if (
        realtimeSubscribed ||
        refreshing ||
        AppState.currentState === 'background' ||
        (Platform.OS === 'web' && document.visibilityState === 'hidden')
      ) {
        return;
      }
      refreshing = true;
      try { DataSync.emit('all'); } finally { refreshing = false; }
    }, 300_000);

    let channel: any = null;
    let attachedClient: any = null;
    let retryTimer: ReturnType<typeof setInterval> | null = null;
    let disposed = false;

    const tryAttachRealtime = () => {
      if (disposed || channel) return;
      const client = SupabaseService.client;
      if (!client) return;
      try {
        attachedClient = client;
        channel = client.channel('tenali-live-sync');
        for (const [table, topic] of TABLE_TOPIC_MAP) {
          channel = channel.on(
            'postgres_changes',
            { event: '*', schema: 'public', table },
            () => {
              DataSync.emit(topic);
            }
          );
        }
        channel.subscribe((status: string) => {
          realtimeSubscribed = status === 'SUBSCRIBED';
        });
        if (retryTimer) {
          clearInterval(retryTimer);
          retryTimer = null;
        }
      } catch {
        channel = null;
      }
    };

    tryAttachRealtime();
    if (!channel) {
      let attempts = 0;
      retryTimer = setInterval(() => {
        attempts += 1;
        tryAttachRealtime();
        if (channel || attempts >= 20) {
          if (retryTimer) {
            clearInterval(retryTimer);
            retryTimer = null;
          }
        }
      }, 500);
    }

    return () => {
      disposed = true;
      clearInterval(poll);
      if (retryTimer) {
        clearInterval(retryTimer);
        retryTimer = null;
      }
      appStateSub.remove();
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
      if (channel && attachedClient) {
        try {
          attachedClient.removeChannel(channel);
        } catch {
          // ignore
        }
      }
    };
  }, []);

  return null;
};

export const AppProviders: React.FC<{ children: React.ReactNode; adminMode?: boolean }> = ({
  children,
  adminMode = false,
}) => {
  return (
    <AuthProvider>
      <McqProvider>
        <LiveTestProvider>
          <NotificationProvider>
              <LmsAdminProvider adminMode={adminMode}>
                <LiveSyncBridge />
                {children}
              </LmsAdminProvider>
          </NotificationProvider>
        </LiveTestProvider>
      </McqProvider>
    </AuthProvider>
  );
};
