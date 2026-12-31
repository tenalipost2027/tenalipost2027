import AsyncStorage from '@react-native-async-storage/async-storage';
import { DataSync } from '../core/utils/dataSync';
import { cachedFetch } from '../core/utils/readCache';
import { Announcement, announcementFromJson } from '../models';
import { AuthService } from './authService';
import { SupabaseService } from './supabaseService';
import { adminNotices } from '../shared/AdminControls';

const ANNOUNCEMENTS_STORAGE_KEY = 'tenali_post_announcements_v1';

class AnnouncementServiceClass {
  private _localAnnouncements: Announcement[] = [];
  private _localReadIds = new Set<string>();
  private _hydrated = false;

  private async _hydrate(): Promise<void> {
    if (this._hydrated) return;
    this._hydrated = true;
    try {
      const raw = await AsyncStorage.getItem(ANNOUNCEMENTS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          this._localAnnouncements = parsed.map((a) => announcementFromJson(a));
        }
      }
    } catch {
      // ignore hydration errors
    }
  }

  private async _persist(): Promise<void> {
    try {
      await AsyncStorage.setItem(
        ANNOUNCEMENTS_STORAGE_KEY,
        JSON.stringify(this._localAnnouncements)
      );
    } catch {
      // ignore persist errors
    }
  }

  async fetchAnnouncements(userId?: string | null, isAdmin = false): Promise<Announcement[]> {
    await this._hydrate();
    const client = SupabaseService.client;
    if (!client || AuthService.isLocalSession) {
      return this._getLocalAnnouncements(isAdmin);
    }

    const ttl = isAdmin ? 0 : 45_000;
    return cachedFetch(`announcements:${userId ?? 'anon'}:${isAdmin}`, ttl, async () => {
      let query = client.from('announcements').select();
      if (!isAdmin) {
        query = query.eq('is_published', true);
      }
      const { data, error } = await query.order('published_at', { ascending: false });
      if (error) throw error;

      const readIds = new Set<string>();
      const dismissedIds = new Set<string>();
      if (userId) {
        const [dismissedRes, readsRes] = await Promise.all([
          client.from('announcement_dismissals').select('announcement_id').eq('user_id', userId),
          client.from('announcement_reads').select('announcement_id').eq('user_id', userId),
        ]);
        if (dismissedRes.error) throw dismissedRes.error;
        for (const row of dismissedRes.data ?? []) dismissedIds.add(String(row.announcement_id));
        if (!readsRes.error) {
          for (const row of readsRes.data ?? []) {
            if (row.announcement_id) readIds.add(String(row.announcement_id));
          }
        }
      }

      return (data ?? []).filter((json: any) => !dismissedIds.has(String(json.id))).map((json: any) =>
        announcementFromJson(json, readIds.has(String(json.id ?? '')))
      );
    });
  }

  private _getLocalAnnouncements(isAdmin: boolean): Announcement[] {
    return this._localAnnouncements
      .filter((a) => isAdmin || a.isPublished)
      .map((a) => ({ ...a, isRead: this._localReadIds.has(a.id) }));
  }

  async dismissForUser(announcementIds: string[], userId: string): Promise<void> {
    const client = SupabaseService.client;
    if (!client || !userId) throw new Error('Sign in to remove notifications.');
    if (!announcementIds.length) return;
    const { error } = await client.from('announcement_dismissals').upsert(announcementIds.map(id => ({ user_id: userId, announcement_id: id })));
    if (error) throw new Error('Could not remove notification: ' + error.message);
    DataSync.emit('announcements');
  }

  async markAsRead(announcementId: string, userId: string): Promise<void> {
    this._localReadIds.add(announcementId);
    const client = SupabaseService.client;
    if (!client || !userId || AuthService.isLocalSession) return;

    try {
      await client.from('announcement_reads').upsert({
        announcement_id: announcementId,
        user_id: userId,
        read_at: new Date().toISOString(),
      });
    } catch (e) {
      console.warn('[AnnouncementService] markAsRead error:', e);
    }
  }

  async markAllAsRead(announcementIds: string[], userId: string): Promise<void> {
    announcementIds.forEach((id) => this._localReadIds.add(id));
    const client = SupabaseService.client;
    if (!client || !userId || !announcementIds.length || AuthService.isLocalSession) return;

    try {
      const now = new Date().toISOString();
      const records = announcementIds.map((aid) => ({
        announcement_id: aid,
        user_id: userId,
        read_at: now,
      }));
      await client.from('announcement_reads').upsert(records);
    } catch (e) {
      console.warn('[AnnouncementService] markAllAsRead error:', e);
    }
  }

  async dispatchPendingNotifications(): Promise<number> {
    const client = SupabaseService.client;
    if (!client) throw new Error('Sign in first.');
    const { data, error } = await client.functions.invoke('dispatch-announcements');
    if (error) throw new Error('Phone notification delivery is unavailable. Check the server configuration.');
    return Number(data?.accepted || 0);
  }

  private async _dispatchPush(): Promise<void> {
    try {
      await this.dispatchPendingNotifications();
      return;
    } catch {}
    adminNotices.show('Announcement published in the app. Device push is awaiting server/Firebase setup.', 'error');
  }

  async createAnnouncement(params: { title: string; message: string; isPublished?: boolean; createdBy?: string }): Promise<Announcement> {
    const client = SupabaseService.client;
    if (!client) throw new Error('Sign in before publishing.');
    if (!params.title.trim() || !params.message.trim()) throw new Error('Enter a title and a message.');
    const { data, error } = await client.from('announcements').insert({
      title: params.title.trim(), message: params.message.trim(), is_published: params.isPublished ?? true,
      created_by: AuthService.currentUser?.id,
    }).select().single();
    if (error) throw new Error('Could not publish announcement: ' + error.message);
    DataSync.emit('announcements');
    if (params.isPublished !== false) {
      await this._dispatchPush();
    }
    return announcementFromJson(data);
  }

  async updateAnnouncement(params: { id: string; title?: string; message?: string; isPublished?: boolean }): Promise<void> {
    const client = SupabaseService.client;
    if (!client) throw new Error('Sign in before saving.');
    const updates: Record<string, any> = { updated_at: new Date().toISOString() };
    if (params.title !== undefined) updates.title = params.title.trim();
    if (params.message !== undefined) updates.message = params.message.trim();
    if (params.isPublished !== undefined) updates.is_published = params.isPublished;
    const { error } = await client.from('announcements').update(updates).eq('id', params.id).select('id').single();
    if (error) throw new Error('Announcement was not updated: ' + error.message);
    DataSync.emit('announcements');
    if (params.isPublished === true) {
      await this._dispatchPush();
    }
  }

  async deleteAnnouncement(id: string): Promise<void> {
    const client = SupabaseService.client;
    if (!client) throw new Error('Sign in before deleting.');
    const { error } = await client.from('announcements').delete().eq('id', id);
    if (error) throw new Error('Announcement was not deleted: ' + error.message);
    DataSync.emit('announcements');
  }
}

export const AnnouncementService = new AnnouncementServiceClass();
