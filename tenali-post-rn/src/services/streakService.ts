import AsyncStorage from '@react-native-async-storage/async-storage';
import { SupabaseService } from './supabaseService';

export interface UserStreakStats {
  loginCount: number;
  practiceCount: number;
  currentStreak: number;
  bestStreak: number;
  lastActiveDate: string | null;
  lastPracticeDate: string | null;
}

const DEFAULT_STATS: UserStreakStats = {
  loginCount: 0,
  practiceCount: 0,
  currentStreak: 0,
  bestStreak: 0,
  lastActiveDate: null,
  lastPracticeDate: null,
};

function storageKey(userId?: string | null): string {
  return `@tenali_streak_v1_${userId || 'guest'}`;
}

export function getLocalDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getYesterdayKey(date = new Date()): string {
  const yesterday = new Date(date);
  yesterday.setDate(yesterday.getDate() - 1);
  return getLocalDateKey(yesterday);
}

function applyDailyStreak(stats: UserStreakStats, now = new Date()): UserStreakStats {
  const todayKey = getLocalDateKey(now);
  if (stats.lastActiveDate === todayKey) {
    const currentStreak = Math.max(1, stats.currentStreak);
    return {
      ...stats,
      currentStreak,
      bestStreak: Math.max(stats.bestStreak, currentStreak),
    };
  }

  const yesterdayKey = getYesterdayKey(now);
  const nextStreak =
    stats.lastActiveDate === yesterdayKey ? Math.max(1, stats.currentStreak) + 1 : 1;

  return {
    ...stats,
    currentStreak: nextStreak,
    bestStreak: Math.max(stats.bestStreak, nextStreak),
    lastActiveDate: todayKey,
  };
}

function mergeStats(local: UserStreakStats, remoteRow: any): UserStreakStats {
  const remote: UserStreakStats = {
    loginCount: Number(remoteRow.login_count ?? 0),
    practiceCount: Number(remoteRow.practice_count ?? 0),
    currentStreak: Number(remoteRow.current_streak ?? 0),
    bestStreak: Number(remoteRow.best_streak ?? 0),
    lastActiveDate: remoteRow.last_active_date ?? null,
    lastPracticeDate: remoteRow.last_practice_date ?? null,
  };

  return {
    loginCount: Math.max(local.loginCount, remote.loginCount),
    practiceCount: Math.max(local.practiceCount, remote.practiceCount),
    currentStreak: Math.max(local.currentStreak, remote.currentStreak),
    bestStreak: Math.max(local.bestStreak, remote.bestStreak),
    lastActiveDate:
      (remote.lastActiveDate || '') > (local.lastActiveDate || '')
        ? remote.lastActiveDate
        : local.lastActiveDate,
    lastPracticeDate:
      (remote.lastPracticeDate || '') > (local.lastPracticeDate || '')
        ? remote.lastPracticeDate
        : local.lastPracticeDate,
  };
}

export const StreakService = {
  async getStats(userId?: string | null): Promise<UserStreakStats> {
    let local: UserStreakStats = { ...DEFAULT_STATS };
    try {
      const raw = await AsyncStorage.getItem(storageKey(userId));
      if (raw) {
        local = { ...DEFAULT_STATS, ...JSON.parse(raw) };
      }
    } catch {
      // Ignore local read error
    }

    const client = SupabaseService.client;
    if (client && userId) {
      try {
        const { data, error } = await client
          .from('user_streaks')
          .select('*')
          .eq('user_id', userId)
          .maybeSingle();
        if (!error && data) {
          const merged = mergeStats(local, data);
          await AsyncStorage.setItem(storageKey(userId), JSON.stringify(merged));
          return merged;
        }
      } catch {
        // Fallback to local if offline or table missing
      }
    }

    return local;
  },

  async saveStats(userId: string | null | undefined, stats: UserStreakStats): Promise<void> {
    try {
      await AsyncStorage.setItem(storageKey(userId), JSON.stringify(stats));
    } catch {
      // Ignore local storage errors gracefully
    }

    const client = SupabaseService.client;
    if (client && userId) {
      try {
        await client.from('user_streaks').upsert(
          {
            user_id: userId,
            login_count: stats.loginCount,
            practice_count: stats.practiceCount,
            current_streak: stats.currentStreak,
            best_streak: stats.bestStreak,
            last_active_date: stats.lastActiveDate,
            last_practice_date: stats.lastPracticeDate,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id' }
        );
      } catch {
        // Ignore remote sync error if offline or table missing
      }
    }
  },

  async recordLogin(userId?: string | null): Promise<UserStreakStats> {
    const current = await this.getStats(userId);
    const withStreak = applyDailyStreak(current);
    const updated: UserStreakStats = {
      ...withStreak,
      loginCount: current.loginCount + 1,
    };
    await this.saveStats(userId, updated);
    return updated;
  },

  async recordDailyVisit(userId?: string | null): Promise<UserStreakStats> {
    const todayKey = getLocalDateKey();
    try {
      const raw = await AsyncStorage.getItem(storageKey(userId));
      if (raw) {
        const local: UserStreakStats = { ...DEFAULT_STATS, ...JSON.parse(raw) };
        if (local.lastActiveDate === todayKey && local.loginCount > 0) {
          return local;
        }
      }
    } catch {
      // Fallback to getStats below
    }
    const current = await this.getStats(userId);
    if (current.lastActiveDate === todayKey && current.loginCount > 0) {
      return current;
    }
    const withStreak = applyDailyStreak(current);
    const updated: UserStreakStats = {
      ...withStreak,
      loginCount: Math.max(1, current.loginCount),
    };
    await this.saveStats(userId, updated);
    return updated;
  },

  async recordPractice(userId?: string | null): Promise<UserStreakStats> {
    const current = await this.getStats(userId);
    const todayKey = getLocalDateKey();
    const withStreak = applyDailyStreak(current);
    const updated: UserStreakStats = {
      ...withStreak,
      practiceCount: current.practiceCount + 1,
      lastPracticeDate: todayKey,
    };
    await this.saveStats(userId, updated);
    return updated;
  },
};
