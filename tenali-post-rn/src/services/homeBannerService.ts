import AsyncStorage from '@react-native-async-storage/async-storage';
import { SupabaseService } from './supabaseService';
import { DataSync } from '../core/utils/dataSync';
import { cachedFetch, invalidateCache } from '../core/utils/readCache';

export type HomeBannerCategory = 'topper' | 'festival' | 'announcement';
export type HomeBannerActionType = 'none' | 'url' | 'screen';

export interface HomeBanner {
  id: string;
  title: string;
  category: HomeBannerCategory;
  imageUrl: string;
  storagePath?: string | null;
  actionType: HomeBannerActionType;
  actionTarget?: string | null;
  isActive: boolean;
  displayOrder: number;
  createdAt: string;
}

export interface CreateHomeBannerInput {
  title: string;
  category: HomeBannerCategory;
  imageUrl: string;
  storagePath?: string | null;
  actionType: HomeBannerActionType;
  actionTarget?: string | null;
  isActive?: boolean;
  displayOrder?: number;
}

const BUCKET_NAME = 'home-banners';
const MAX_BANNER_BYTES = 5 * 1024 * 1024;
const LOCAL_BANNERS_KEY = '@tenali_home_banners_v1';

function mapRow(row: any): HomeBanner {
  return {
    id: String(row.id),
    title: row.title ?? '',
    category: (row.category as HomeBannerCategory) || 'announcement',
    imageUrl: row.image_url ?? '',
    storagePath: row.storage_path ?? null,
    actionType: (row.action_type as HomeBannerActionType) || 'none',
    actionTarget: row.action_target ?? null,
    isActive: row.is_active !== false,
    displayOrder: Number(row.display_order ?? 0),
    createdAt: row.created_at ?? new Date().toISOString(),
  };
}

function extractStoragePath(banner: Pick<HomeBanner, 'storagePath' | 'imageUrl'>): string | null {
  if (banner.storagePath) return banner.storagePath;
  const marker = `/storage/v1/object/public/${BUCKET_NAME}/`;
  const idx = banner.imageUrl.indexOf(marker);
  if (idx !== -1) {
    return decodeURIComponent(banner.imageUrl.slice(idx + marker.length).split('?')[0]);
  }
  return null;
}

async function readLocalBanners(): Promise<HomeBanner[]> {
  try {
    const raw = await AsyncStorage.getItem(LOCAL_BANNERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeLocalBanners(banners: HomeBanner[]): Promise<void> {
  try {
    await AsyncStorage.setItem(LOCAL_BANNERS_KEY, JSON.stringify(banners));
  } catch {
    // Ignore local storage errors
  }
}

async function toDataUrl(params: {
  uri: string;
  mimeType?: string;
  webFile?: any;
}): Promise<string> {
  if (params.webFile && typeof FileReader !== 'undefined') {
    return new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        resolve(typeof reader.result === 'string' ? reader.result : params.uri);
      };
      reader.onerror = () => resolve(params.uri);
      reader.readAsDataURL(params.webFile);
    });
  }
  return params.uri;
}

function isFallbackableError(err: any): boolean {
  const msg = String(err?.message || '').toLowerCase();
  return (
    msg.includes('bucket not found') ||
    msg.includes('does not exist') ||
    msg.includes('schema cache') ||
    msg.includes('row-level security') ||
    msg.includes('permission') ||
    msg.includes('unauthorized') ||
    err?.statusCode === '403' ||
    err?.status === 403 ||
    err?.code === '42P01' ||
    err?.code === 'PGRST205' ||
    err?.code === '42501'
  );
}

export const HomeBannerService = {
  async fetchActiveBanners(): Promise<HomeBanner[]> {
    return cachedFetch('home_banners:active', 120_000, async () => {
      const client = SupabaseService.client;
      if (client) {
        try {
          const { data, error } = await client
            .from('home_banners')
            .select('*')
            .eq('is_active', true)
            .order('display_order', { ascending: true })
            .order('created_at', { ascending: false });
          if (!error && data) {
            const mapped = data.map(mapRow);
            return mapped;
          }
        } catch {
          // Fallback to local
        }
      }
      const local = await readLocalBanners();
      return local
        .filter((b) => b.isActive)
        .sort((a, b) => a.displayOrder - b.displayOrder);
    });
  },

  async fetchAllBanners(): Promise<HomeBanner[]> {
    const client = SupabaseService.client;
    if (client) {
      try {
        const { data, error } = await client
          .from('home_banners')
          .select('*')
          .order('display_order', { ascending: true })
          .order('created_at', { ascending: false });
        if (!error && data) {
          const mapped = data.map(mapRow);
          await writeLocalBanners(mapped);
          return mapped;
        }
      } catch {
        // Fallback to local
      }
    }
    const local = await readLocalBanners();
    return [...local].sort((a, b) => a.displayOrder - b.displayOrder);
  },

  async uploadBannerImage(params: {
    uri: string;
    fileName?: string;
    mimeType?: string;
    webFile?: any;
  }): Promise<{ imageUrl: string; storagePath: string }> {
    const client = SupabaseService.client;
    if (!client) {
      throw new Error('Supabase client is not initialized.');
    }

    const ext =
      (params.fileName?.split('.').pop()?.toLowerCase() || 'jpg').replace(/[^a-z0-9]/g, '') ||
      'jpg';
    const contentType = params.mimeType || (ext === 'png' ? 'image/png' : 'image/jpeg');
    const storagePath = `banners/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;

    let body: any;
    if (params.webFile) {
      body = params.webFile;
    } else {
      const response = await fetch(params.uri);
      body = await response.arrayBuffer();
    }

    const byteLength = typeof body?.size === 'number'
      ? body.size
      : typeof body?.byteLength === 'number'
        ? body.byteLength
        : 0;
    if (byteLength > MAX_BANNER_BYTES) {
      throw new Error('Choose a banner image smaller than 5 MB.');
    }
    if (!contentType.toLowerCase().startsWith('image/')) {
      throw new Error('Choose a valid image file for the banner.');
    }

    let { error: uploadError } = await client.storage
      .from(BUCKET_NAME)
      .upload(storagePath, body, {
        contentType,
        upsert: false,
      });

    if (uploadError && isFallbackableError(uploadError)) {
      const { error: bucketErr } = await client.storage.createBucket(BUCKET_NAME, {
        public: true,
      });
      if (!bucketErr) {
        const retry = await client.storage.from(BUCKET_NAME).upload(storagePath, body, {
          contentType,
          upsert: false,
        });
        uploadError = retry.error;
      }
    }

    if (uploadError) {
      throw new Error(uploadError.message || 'Failed to upload image to home-banners bucket.');
    }

    const { data: urlData } = client.storage.from(BUCKET_NAME).getPublicUrl(storagePath);
    return {
      imageUrl: urlData.publicUrl,
      storagePath,
    };
  },

  async createBanner(input: CreateHomeBannerInput): Promise<HomeBanner> {
    const client = SupabaseService.client;
    const payload = {
      title: input.title.trim(),
      category: input.category,
      image_url: input.imageUrl.trim(),
      storage_path: input.storagePath ?? null,
      action_type: input.actionType,
      action_target: input.actionTarget?.trim() || null,
      is_active: input.isActive ?? true,
      display_order: Number(input.displayOrder ?? 0),
    };

    if (client) {
      const { data, error } = await client
        .from('home_banners')
        .insert(payload)
        .select('*')
        .single();
      if (!error && data) {
        const created = mapRow(data);
        const local = await readLocalBanners();
        await writeLocalBanners([created, ...local.filter((b) => b.id !== created.id)]);
        invalidateCache('home_banners:');
        DataSync.emit('all');
        return created;
      }
      if (error) {
        throw new Error(error.message || 'Failed to save banner record.');
      }
    }

    throw new Error('The poster was not saved to the server. Check the connection and try again.');
  },

  async toggleBannerActive(id: string, isActive: boolean): Promise<void> {
    const client = SupabaseService.client;
    if (!client || id.startsWith('local_')) throw new Error('This poster has not been saved to the server. Upload it again.');
    if (client) {
      const { error } = await client
        .from('home_banners')
        .update({ is_active: isActive })
        .eq('id', id);
      if (error) {
        throw new Error(error.message || 'Failed to update banner status.');
      }
    }
    const local = await readLocalBanners();
    await writeLocalBanners(
      local.map((b) => (b.id === id ? { ...b, isActive } : b))
    );
    invalidateCache('home_banners:');
    DataSync.emit('all');
  },

  async deleteBanner(banner: HomeBanner): Promise<void> {
    const client = SupabaseService.client;
    if (client && !banner.id.startsWith('local_')) {
      const storagePath = extractStoragePath(banner);
      if (storagePath) {
        const { error: storageError } = await client.storage.from(BUCKET_NAME).remove([storagePath]);
        if (storageError) throw new Error('Could not remove the poster image: ' + storageError.message);
      }
      const { error } = await client.from('home_banners').delete().eq('id', banner.id);
      if (error) {
        throw new Error(error.message || 'Failed to delete banner record.');
      }
    }
    const local = await readLocalBanners();
    await writeLocalBanners(local.filter((b) => b.id !== banner.id));
    invalidateCache('home_banners:');
    DataSync.emit('all');
  },
};
