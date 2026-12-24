import AsyncStorage from '@react-native-async-storage/async-storage';
import { SupabaseService } from './supabaseService';
import { UserProfile } from '../models';

export interface UserSuggestion {
  id: string;
  userId?: string | null;
  userName: string;
  userEmail: string;
  userPhone: string;
  userLocation: string;
  userRole: string;
  message: string;
  createdAt: string;
}

const LOCAL_SUGGESTIONS_KEY = '@tenali_suggestions_v1';

function mapRow(row: any): UserSuggestion {
  return {
    id: String(row.id),
    userId: row.user_id ?? null,
    userName: row.user_name || 'Aspirant',
    userEmail: row.user_email || '',
    userPhone: row.user_phone || '',
    userLocation: row.user_location || '',
    userRole: row.user_role || 'student',
    message: row.message || '',
    createdAt: row.created_at || new Date().toISOString(),
  };
}

async function readLocal(): Promise<UserSuggestion[]> {
  try {
    const raw = await AsyncStorage.getItem(LOCAL_SUGGESTIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeLocal(list: UserSuggestion[]): Promise<void> {
  try {
    await AsyncStorage.setItem(LOCAL_SUGGESTIONS_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage error
  }
}

export const SuggestionService = {
  async submitSuggestion(user: UserProfile | null, message: string): Promise<UserSuggestion> {
    const trimmed = message.trim();
    if (!trimmed) {
      throw new Error('Please enter your suggestion.');
    }

    const payload = {
      user_id: user?.id ?? null,
      user_name: user?.fullName || 'Aspirant',
      user_email: user?.email || '',
      user_phone: user?.phoneNumber || '',
      user_location: user?.location || user?.postalCircle || '',
      user_role: user?.role || 'student',
      message: trimmed,
    };

    const client = SupabaseService.client;
    if (client) {
      try {
        const { data, error } = await client
          .from('suggestions')
          .insert(payload)
          .select('*')
          .single();
        if (!error && data) {
          const created = mapRow(data);
          const local = await readLocal();
          await writeLocal([created, ...local.filter((s) => s.id !== created.id)]);
          return created;
        }
      } catch {
        // Fallback to local
      }
    }

    const localItem: UserSuggestion = {
      id: `local_sug_${Date.now()}`,
      userId: payload.user_id,
      userName: payload.user_name,
      userEmail: payload.user_email,
      userPhone: payload.user_phone,
      userLocation: payload.user_location,
      userRole: payload.user_role,
      message: payload.message,
      createdAt: new Date().toISOString(),
    };
    const local = await readLocal();
    await writeLocal([localItem, ...local]);
    return localItem;
  },

  async fetchSuggestions(): Promise<UserSuggestion[]> {
    const client = SupabaseService.client;
    const local = await readLocal();
    if (client) {
      try {
        const { data, error } = await client
          .from('suggestions')
          .select('*')
          .order('created_at', { ascending: false });
        if (!error && Array.isArray(data)) {
          const remote = data.map(mapRow);
          return remote.sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
        }
      } catch {
        // Fallback to local
      }
    }
    return [...local].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  },

  async deleteSuggestion(id: string): Promise<void> {
    const client = SupabaseService.client;
    if (client && !id.startsWith('local_sug_')) {
      try {
        const { error } = await client.from('suggestions').delete().eq('id', id);
        if (error) throw error;
      } catch (error) { throw error; }
    }
    const local = await readLocal();
    await writeLocal(local.filter((s) => s.id !== id));
  },
};
