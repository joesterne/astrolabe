const DB_NAME = 'folio_branch_media_v1';
const STORE_NAME = 'scene_images';
const DB_VERSION = 1;

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

export function makeSceneImageKey(worldId: string, nodeId: string): string {
  return `${worldId}::${nodeId}`;
}

export interface StoredImageRecord {
  imageUrl: string;
  imageSize: '1K' | '2K' | '4K';
  updatedAt: number;
}

export async function saveSceneImageToIdb(
  worldId: string,
  nodeId: string,
  record: StoredImageRecord
): Promise<void> {
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record, makeSceneImageKey(worldId, nodeId));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Gracefully fall back to in-memory state if IndexedDB is blocked
  }
}

export async function loadAllSceneImagesFromIdb(): Promise<Record<string, StoredImageRecord>> {
  try {
    const db = await openMediaDb();
    const result = await new Promise<Record<string, StoredImageRecord>>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const out: Record<string, StoredImageRecord> = {};
      const cursorReq = store.openCursor();
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (cursor) {
          out[String(cursor.key)] = cursor.value as StoredImageRecord;
          cursor.continue();
        } else {
          resolve(out);
        }
      };
      cursorReq.onerror = () => reject(cursorReq.error);
    });
    db.close();
    return result;
  } catch {
    return {};
  }
}

export async function deleteWorldImagesFromIdb(worldId: string): Promise<void> {
  try {
    const db = await openMediaDb();
    const prefix = `${worldId}::`;
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const cursorReq = store.openCursor();
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (cursor) {
          if (String(cursor.key).startsWith(prefix)) {
            cursor.delete();
          }
          cursor.continue();
        } else {
          resolve();
        }
      };
      cursorReq.onerror = () => reject(cursorReq.error);
    });
    db.close();
  } catch {
    // Ignore errors
  }
}
