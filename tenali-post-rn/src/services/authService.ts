import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppConstants } from '../core/constants';
import {
  isUserAdmin,
  UserProfile,
  userProfileFromJson,
} from '../models';
import { SupabaseService } from './supabaseService';

const GOOGLE_SESSION_KEY = '@tenali_google_session_v1';

class AuthServiceClass {
  private _currentUser: UserProfile | null = null;
  private _isAdmin = false;
  private _isLocalSession = false;
  private _isGoogleSession = false;

  get currentUser(): UserProfile | null {
    return this._currentUser;
  }
  get isAuthenticated(): boolean {
    return this._currentUser !== null;
  }
  get isAdmin(): boolean {
    return this._isAdmin;
  }
  get isLocalSession(): boolean {
    return this._isLocalSession;
  }
  get isGoogleSession(): boolean {
    return this._isGoogleSession;
  }

  isAuthorizedAdminEmail(email?: string | null): boolean {
    if (!email) return false;
    const normalized = email.trim().toLowerCase();
    return normalized === AppConstants.authorizedAdminEmail.toLowerCase();
  }

  async restoreSession(): Promise<UserProfile | null> {
    if ((this._isLocalSession || this._isGoogleSession) && this._currentUser) {
      return this._currentUser;
    }

    try {
      const savedGoogle = await AsyncStorage.getItem(GOOGLE_SESSION_KEY);
      if (savedGoogle) {
        const parsed = JSON.parse(savedGoogle) as UserProfile;
        if (parsed?.id && parsed?.email) {
          this._isGoogleSession = true;
          this._isLocalSession = false;
          this._isAdmin = this.isAuthorizedAdminEmail(parsed.email);
          this._currentUser = {
            ...parsed,
            role: this._isAdmin ? 'admin' : 'student',
          };
          return this._currentUser;
        }
      }
    } catch {
      // ignore local read error
    }

    const client = SupabaseService.client;
    if (!client) return this._currentUser;

    try {
      const { data } = await client.auth.getSession();
      const user = data.session?.user;
      if (user) {
        const profile = await this.fetchProfile(
          user.id,
          user.email,
          user.user_metadata?.full_name
        );
        this._currentUser = profile;
        this._isAdmin = await this.verifyAdminStatus(user.id, user.email);
        return this._currentUser;
      }
    } catch (e) {
      console.warn('[AuthService] Error restoring session:', e);
    }

    return this._currentUser;
  }

  async signInWithPassword(email: string, password: string): Promise<UserProfile> {
    const client = SupabaseService.client;
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      throw new Error('Email and password are required.');
    }
    if (!client) {
      throw new Error(
        'Authentication service is unavailable. Please check your internet connection and Supabase configuration.'
      );
    }

    const { data, error } = await client.auth.signInWithPassword({
      email: trimmedEmail,
      password,
    });
    if (error) throw error;
    if (!data.user) throw new Error('Authentication failed: No user returned from server.');

    this._isLocalSession = false;
    this._isAdmin = await this.verifyAdminStatus(data.user.id, data.user.email);
    const profile = await this.fetchProfile(
      data.user.id,
      data.user.email,
      data.user.user_metadata?.full_name
    );
    this._currentUser = profile;
    return profile;
  }

  async signUp(fullName: string, email: string, password: string): Promise<UserProfile> {
    const client = SupabaseService.client;
    const trimmedEmail = email.trim();
    const trimmedName = fullName.trim();

    if (!client) {
      const adminCheck = this.isAuthorizedAdminEmail(trimmedEmail);
      this._isAdmin = adminCheck;
      this._currentUser = {
        id: `user-${Date.now()}`,
        email: trimmedEmail,
        fullName: trimmedName,
        role: adminCheck ? 'admin' : 'student',
        createdAt: new Date().toISOString(),
      };
      return this._currentUser;
    }

    const { data, error } = await client.auth.signUp({
      email: trimmedEmail,
      password,
      options: { data: { full_name: trimmedName } },
    });
    if (error) throw error;
    if (!data.user) throw new Error('Registration failed: User could not be created.');

    this._isAdmin = await this.verifyAdminStatus(data.user.id, data.user.email);
    const initialProfile: UserProfile = {
      id: data.user.id,
      email: data.user.email ?? trimmedEmail,
      fullName: trimmedName,
      role: this._isAdmin ? 'admin' : 'student',
      createdAt: new Date().toISOString(),
    };

    try {
      await this.saveProfile(initialProfile);
    } catch (e) {
      console.warn('[AuthService] Could not write initial profile to DB:', e);
    }

    this._currentUser = initialProfile;
    return initialProfile;
  }

  async fetchProfile(
    userId: string,
    defaultEmail?: string | null,
    defaultFullName?: string | null
  ): Promise<UserProfile> {
    const client = SupabaseService.client;
    if (!client) {
      return (
        this._currentUser ?? {
          id: userId,
          email: defaultEmail ?? '',
          fullName: defaultFullName ?? 'Candidate',
          role: 'student',
          createdAt: new Date().toISOString(),
        }
      );
    }

    try {
      const { data } = await client
        .from('profiles')
        .select()
        .eq('id', userId)
        .maybeSingle();

      if (data) {
        return userProfileFromJson(data);
      }
    } catch (e) {
      console.warn('[AuthService] Error fetching profile:', e);
    }

    return {
      id: userId,
      email: defaultEmail ?? '',
      fullName: defaultFullName ?? 'Candidate',
      role: this._isAdmin ? 'admin' : 'student',
      createdAt: new Date().toISOString(),
    };
  }

  async saveProfile(profile: UserProfile): Promise<UserProfile> {
    const updatedProfile: UserProfile = {
      ...profile,
      fullName: profile.fullName.trim(),
      phoneNumber: profile.phoneNumber?.trim() ?? null,
      location: profile.location?.trim() ?? null,
      postalCircle: profile.location?.trim() ?? profile.postalCircle ?? null,
    };
    this._currentUser = updatedProfile;

    if (this._isGoogleSession) {
      try {
        await AsyncStorage.setItem(GOOGLE_SESSION_KEY, JSON.stringify(updatedProfile));
      } catch {
        // ignore local storage error
      }
      return updatedProfile;
    }

    const client = SupabaseService.client;
    if (client && !this._isLocalSession) {
      const { error } = await client.from('profiles').upsert({
        id: updatedProfile.id,
        email: updatedProfile.email,
        full_name: updatedProfile.fullName,
        phone_number: updatedProfile.phoneNumber,
        location: updatedProfile.location,
        updated_at: new Date().toISOString(),
      });
      if (error) throw error;
    }

    return updatedProfile;
  }

  async verifyAdminStatus(userId: string, email?: string | null): Promise<boolean> {
    const client = SupabaseService.client;
    if (!client || this._isLocalSession) return false;

    try {
      const { data: authData, error: authErr } = await client.auth.getUser();
      if (authErr || !authData.user || authData.user.id !== userId) {
        return false;
      }

      const verifiedEmail = authData.user.email ?? email;
      const { data: userRow } = await client
        .from('users')
        .select('role')
        .eq('id', userId)
        .maybeSingle();
      if (userRow && String(userRow.role ?? '').toLowerCase() === 'admin') {
        return true;
      }

      if (!this.isAuthorizedAdminEmail(verifiedEmail)) return false;

      const { data: adminRow } = await client
        .from('admin_users')
        .select('user_id, role')
        .eq('user_id', userId)
        .maybeSingle();
      if (adminRow) return true;

      return this.isAuthorizedAdminEmail(verifiedEmail);
    } catch {
      return false;
    }
  }

  async resetPasswordForEmail(email: string): Promise<void> {
    const client = SupabaseService.client;
    const trimmed = email.trim();
    if (!trimmed) throw new Error('Email address is required.');
    if (!client) {
      throw new Error('Authentication service is unavailable.');
    }
    const { error } = await client.auth.resetPasswordForEmail(trimmed);
    if (error) throw error;
  }

  async signInWithGoogle(redirectTo?: string): Promise<string | null> {
    const client = SupabaseService.client;
    if (!client) {
      throw new Error('Authentication service is unavailable.');
    }
    const { data, error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: redirectTo ? { redirectTo } : undefined,
    });
    if (error) throw error;
    return data?.url ?? null;
  }

  async signInWithGoogleProfile(googleUser: {
    id: string;
    email: string;
    name?: string;
    picture?: string;
  }): Promise<UserProfile> {
    const email = (googleUser.email || '').trim().toLowerCase();
    if (!email) {
      throw new Error('Google account did not return an email address.');
    }
    const adminCheck = this.isAuthorizedAdminEmail(email);
    const profile: UserProfile = {
      id: `google_${googleUser.id}`,
      email,
      fullName: googleUser.name || email.split('@')[0],
      phoneNumber: null,
      location: null,
      role: adminCheck ? 'admin' : 'student',
      createdAt: new Date().toISOString(),
    };
    this._isGoogleSession = true;
    this._isLocalSession = false;
    this._isAdmin = adminCheck;
    this._currentUser = profile;
    try {
      await AsyncStorage.setItem(GOOGLE_SESSION_KEY, JSON.stringify(profile));
    } catch {
      // ignore storage warning
    }
    return profile;
  }

  async signOut(): Promise<void> {
    const client = SupabaseService.client;
    if (client && !this._isLocalSession && !this._isGoogleSession) {
      try {
        await client.auth.signOut();
      } catch (e) {
        console.warn('[AuthService] Error during signOut:', e);
      }
    }
    try {
      await AsyncStorage.removeItem(GOOGLE_SESSION_KEY);
    } catch {
      // ignore
    }
    this._isGoogleSession = false;
    this._isLocalSession = false;
    this._currentUser = null;
    this._isAdmin = false;
  }

  setCurrentUser(user: UserProfile | null, isAdmin?: boolean): void {
    this._currentUser = user;
    this._isAdmin = isAdmin !== undefined ? isAdmin : isUserAdmin(user);
  }
}

export const AuthService = new AuthServiceClass();
