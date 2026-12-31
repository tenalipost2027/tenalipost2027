import { invalidateCacheForTopic } from './readCache';

export type DataSyncTopic =
  | 'all'
  | 'exams'
  | 'mcq'
  | 'liveTests'
  | 'notes'
  | 'videos'
  | 'announcements'
  | 'settings';

type Listener = (topic: DataSyncTopic) => void;
type ExternalRefreshHook = () => Promise<void>;

class DataSyncBus {
  private _listeners = new Set<Listener>();
  private _externalHooks = new Set<ExternalRefreshHook>();
  private _version = 0;
  private _channel: BroadcastChannel | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      if (typeof BroadcastChannel !== 'undefined') {
        try {
          this._channel = new BroadcastChannel('tenali_data_sync');
          this._channel.onmessage = (ev) => {
            const topic = (ev?.data as DataSyncTopic) || 'all';
            this._handleExternalSync(topic);
          };
        } catch {
          this._channel = null;
        }
      }
      window.addEventListener?.('storage', (ev) => {
        if (
          ev.key &&
          ev.key === 'tenali_data_change'
        ) {
          this._handleExternalSync('all');
        }
      });
    }
  }

  private async _handleExternalSync(topic: DataSyncTopic) {
    for (const hook of this._externalHooks) {
      try {
        await hook();
      } catch {
        // ignore hook errors
      }
    }
    this._notifyLocal(topic);
  }

  private _notifyLocal(topic: DataSyncTopic) {
    invalidateCacheForTopic(topic);
    this._version++;
    for (const listener of this._listeners) {
      try {
        listener(topic);
      } catch {
        // ignore subscriber errors
      }
    }
  }

  get version(): number {
    return this._version;
  }

  registerExternalRefresh(hook: ExternalRefreshHook): void {
    this._externalHooks.add(hook);
  }

  emit(topic: DataSyncTopic = 'all'): void {
    this._notifyLocal(topic);
    if (!this._channel && typeof window !== 'undefined') {
      try { window.localStorage.setItem('tenali_data_change', JSON.stringify({ topic, at: Date.now() })); } catch {}
    }
    if (this._channel) {
      try {
        this._channel.postMessage(topic);
      } catch {
        // ignore broadcast errors
      }
    }
  }

  subscribe(listener: Listener): () => void {
    this._listeners.add(listener);
    return () => {
      this._listeners.delete(listener);
    };
  }
}

export const DataSync = new DataSyncBus();
