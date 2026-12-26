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

export const SuggestionService = {
  async submitSuggestion(user: UserProfile | null, message: string): Promise<void> {
    const trimmed = message.trim();
    if (!trimmed) throw new Error('Please enter your suggestion.');
    const client = SupabaseService.client;
    if (!client) throw new Error('Connect to the internet and try sending again.');
    const { data, error: sessionError } = await client.auth.getSession();
    const account = data.session?.user;
    if (sessionError || !account || !user || account.id !== user.id) {
      throw new Error('Please sign in again before sending your suggestion.');
    }

    // Students may insert, but only administrators may read the inbox.
    // Asking PostgREST for the inserted row would roll back a student's insert.
    const { error } = await client.from('suggestions').insert({
      user_id: account.id,
      user_name: user.fullName || 'Aspirant',
      user_email: account.email || '',
      user_phone: user.phoneNumber || '',
      user_location: user.location || user.postalCircle || '',
      user_role: user.role || 'student',
      message: trimmed,
    });
    if (error) {
      if (error.code === '42501' || error.code === 'PGRST301') {
        throw new Error('Please sign in again before sending your suggestion.');
      }
      throw new Error('Could not send your suggestion. Check your connection and try again.');
    }
  },

  async fetchSuggestions(): Promise<UserSuggestion[]> {
    const client = SupabaseService.client;
    if (!client) throw new Error('Connect to the internet to load suggestions.');
    const { data, error } = await client
      .from('suggestions')
      .select('*')
      .order('created_at', { ascending: false });
    if (error || !data) throw new Error('Could not load suggestions. Please refresh.');
    return data.map(mapRow);
  },

  async deleteSuggestion(id: string): Promise<void> {
    const client = SupabaseService.client;
    if (!client) throw new Error('Connect to the internet to delete this suggestion.');
    const { error, data } = await client.from('suggestions').delete().eq('id', id).select('id').single();
    if (error || !data) throw new Error('Could not delete this suggestion. Please refresh.');
  },
};
