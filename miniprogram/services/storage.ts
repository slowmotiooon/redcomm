const STORAGE_COMPLETED_KEY = 'redcomm_completed_missions_v1';
const STORAGE_UNLOCKED_DOCS_KEY = 'redcomm_unlocked_docs_v1';

function readIds(key: string): string[] {
  try {
    if (typeof wx === 'undefined' || typeof wx.getStorageSync !== 'function') {
      return [];
    }
    const raw = wx.getStorageSync(key);
    if (Array.isArray(raw)) {
      return raw.filter((v): v is string => typeof v === 'string');
    }
    if (typeof raw === 'string' && raw) {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.filter((v): v is string => typeof v === 'string')
        : [];
    }
    return [];
  } catch {
    return [];
  }
}

function writeIds(key: string, ids: string[]): void {
  try {
    if (typeof wx === 'undefined' || typeof wx.setStorageSync !== 'function') {
      return;
    }
    wx.setStorageSync(key, ids);
  } catch {
    // Ignore storage quota errors
  }
}

export function loadCompletedMissions(): string[] {
  return readIds(STORAGE_COMPLETED_KEY);
}

export function saveCompletedMissions(ids: string[]): void {
  writeIds(STORAGE_COMPLETED_KEY, ids);
}

export function loadUnlockedDocIds(): string[] {
  return readIds(STORAGE_UNLOCKED_DOCS_KEY);
}

export function saveUnlockedDocIds(ids: string[]): void {
  writeIds(STORAGE_UNLOCKED_DOCS_KEY, ids);
}
