// Two-tier persistence: small prefs in localStorage, packet edits and test runs in IndexedDB (idb).
import { openDB, type IDBPDatabase } from 'idb';
import type { AppState } from './store.ts';

export const LS_KEY = 'vendoraudit:v1:state';
const DB_NAME = 'vendoraudit';
const STORE = 'kv';
export const CHANNEL = 'vendoraudit-sync';

type Light = Omit<AppState, 'edits' | 'injectionRuns'>;
export type Heavy = Pick<AppState, 'edits' | 'injectionRuns'>;

let dbPromise: Promise<IDBPDatabase> | null = null;

function db(): Promise<IDBPDatabase> {
  dbPromise ??= openDB(DB_NAME, 1, {
    upgrade(d) {
      if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE);
    },
    blocking() {
      // another tab wants to delete or upgrade: let go immediately so Reset never stalls
      void closeDb();
    },
  });
  return dbPromise;
}

export async function closeDb(): Promise<void> {
  const p = dbPromise;
  dbPromise = null;
  if (p) {
    try {
      (await p).close();
    } catch {
      /* already closed */
    }
  }
}

export function loadLight(): unknown {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/** Returns false when storage is unavailable (private mode, quota). The app keeps working in memory. */
export function saveLight(state: AppState): boolean {
  const { edits: _e, injectionRuns: _r, ...light } = state;
  void _e;
  void _r;
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(light satisfies Light));
    return true;
  } catch {
    return false;
  }
}

export async function loadHeavy(): Promise<Partial<Heavy>> {
  try {
    const d = await db();
    const [edits, injectionRuns] = await Promise.all([d.get(STORE, 'edits'), d.get(STORE, 'injectionRuns')]);
    return { edits: edits ?? {}, injectionRuns: injectionRuns ?? [] };
  } catch {
    return {};
  }
}

export async function saveHeavy(heavy: Heavy): Promise<boolean> {
  try {
    const d = await db();
    const tx = d.transaction(STORE, 'readwrite', { durability: 'strict' });
    await Promise.all([tx.store.put(heavy.edits, 'edits'), tx.store.put(heavy.injectionRuns, 'injectionRuns'), tx.done]);
    return true;
  } catch {
    return false;
  }
}

export async function wipeAll(): Promise<void> {
  try {
    localStorage.removeItem(LS_KEY);
  } catch {
    /* storage disabled */
  }
  await closeDb();
  await new Promise<void>((resolve) => {
    try {
      const req = indexedDB.deleteDatabase(DB_NAME);
      req.onsuccess = req.onerror = req.onblocked = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function broadcastReset(): void {
  try {
    const ch = new BroadcastChannel(CHANNEL);
    ch.postMessage({ type: 'reset' });
    ch.close();
  } catch {
    /* BroadcastChannel unsupported */
  }
}
