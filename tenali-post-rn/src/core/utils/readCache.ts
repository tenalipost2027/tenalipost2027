interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const entries = new Map<string, CacheEntry<any>>();
const inFlight = new Map<string, Promise<any>>();

/**
 * In-memory TTL cache + in-flight request deduplication.
 * - `ttlMs > 0`: caches resolved value until `Date.now() + ttlMs` AND deduplicates concurrent callers.
 * - `ttlMs <= 0`: deduplicates concurrent in-flight callers without storing stale results after settle.
 */
export async function cachedFetch<T>(
  key: string,
  ttlMs: number,
  fetcher: () => Promise<T>
): Promise<T> {
  const now = Date.now();
  if (ttlMs > 0) {
    const existing = entries.get(key);
    if (existing && existing.expiresAt > now) {
      return existing.value as T;
    }
  }

  const active = inFlight.get(key);
  if (active) {
    return active as Promise<T>;
  }

  const promise = Promise.resolve()
    .then(fetcher)
    .then((result) => {
      if (ttlMs > 0) {
        entries.set(key, { value: result, expiresAt: Date.now() + ttlMs });
      }
      return result;
    })
    .finally(() => {
      if (inFlight.get(key) === promise) {
        inFlight.delete(key);
      }
    });

  inFlight.set(key, promise);
  return promise;
}

export function invalidateCache(prefixes?: string | string[]): void {
  if (!prefixes) {
    entries.clear();
    return;
  }
  const list = Array.isArray(prefixes) ? prefixes : [prefixes];
  for (const key of Array.from(entries.keys())) {
    if (list.some((prefix) => key.startsWith(prefix))) {
      entries.delete(key);
    }
  }
}

export function invalidateCacheForTopic(topic: string): void {
  switch (topic) {
    case 'all':
      entries.clear();
      return;
    case 'settings':
      invalidateCache('lms:settings');
      return;
    case 'mcq':
    case 'exams':
      invalidateCache(['lms:topics', 'lms:chapters', 'lms:sets', 'lms:questions', 'lms:mediums', 'data:exams', 'data:cadre_exams', 'data:chapters', 'data:questions']);
      return;
    case 'liveTests':
      invalidateCache(['lms:live_tests', 'lms:live_test_folders', 'lms:live_test_q', 'lms:live_test_subs', 'data:live_tests']);
      return;
    case 'notes':
      invalidateCache(['lms:note_folders', 'lms:notes', 'data:notes']);
      return;
    case 'videos':
      invalidateCache(['data:video_folders', 'data:videos']);
      return;
    case 'announcements':
      invalidateCache('announcements:');
      return;
    default:
      return;
  }
}
