import { HEX_ALPHABET } from './tokenGenerator.js';

export const STORAGE_KEYS = {
  LOGS: 'kodesuara_logs_v1',
  DEVICE_ID: 'kodesuara_device_id',
  USED_TOKENS: 'kodesuara_used_tokens',
  PROFILE: 'kodesuara_profile',
};

// Initial example entries required by PRD, explicitly tagged as demo seed records.
export const SEED_LOGS = [
  {
    id: 'log-1732760001',
    timestamp: '2026-11-28T10:30:12Z',
    studentName: 'Budi Santoso',
    nim: '24051204001',
    deviceId: 'DEV-9F2A1C',
    token: 'A723',
    checksumValid: true,
    mode: 'ULTRASONIC',
    snrDb: 28,
    status: 'Contoh Demo',
    isDemoSeed: true,
  },
  {
    id: 'log-1732760002',
    timestamp: '2026-11-28T10:31:45Z',
    studentName: 'Siti Rahmawati',
    nim: '24051204018',
    deviceId: 'DEV-4C8B3E',
    token: '4C11',
    checksumValid: true,
    mode: 'AUDIBLE',
    snrDb: 34,
    status: 'Contoh Demo',
    isDemoSeed: true,
  },
];

function safeReadJSON(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function safeWriteJSON(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or restricted storage errors.
  }
}

function generateDeviceId() {
  let hex = '';
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(6);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < 6; i += 1) {
      hex += HEX_ALPHABET[bytes[i] % 16];
    }
  } else {
    for (let i = 0; i < 6; i += 1) {
      hex += HEX_ALPHABET[Math.floor(Math.random() * 16)];
    }
  }
  return `DEV-${hex}`;
}

export function getOrCreateDeviceId() {
  try {
    const existing = window.localStorage.getItem(STORAGE_KEYS.DEVICE_ID);
    if (existing && /^DEV-[0-9A-F]{6}$/.test(existing)) {
      return existing;
    }
    const created = generateDeviceId();
    window.localStorage.setItem(STORAGE_KEYS.DEVICE_ID, created);
    return created;
  } catch {
    return generateDeviceId();
  }
}

export function getUsedTokens() {
  const list = safeReadJSON(STORAGE_KEYS.USED_TOKENS, []);
  return Array.isArray(list) ? list : [];
}

export function isTokenClaimedByDevice(token) {
  if (!token) return false;
  const normalized = token.trim().toUpperCase();
  return getUsedTokens().includes(normalized);
}

export function markTokenClaimedByDevice(token) {
  if (!token) return [];
  const normalized = token.trim().toUpperCase();
  const current = getUsedTokens();
  if (!current.includes(normalized)) {
    const updated = [...current, normalized];
    safeWriteJSON(STORAGE_KEYS.USED_TOKENS, updated);
    return updated;
  }
  return current;
}

export function getProfile() {
  const saved = safeReadJSON(STORAGE_KEYS.PROFILE, null);
  if (saved && typeof saved === 'object') {
    return {
      studentName: typeof saved.studentName === 'string' ? saved.studentName : '',
      nim: typeof saved.nim === 'string' ? saved.nim : '',
    };
  }
  return { studentName: '', nim: '' };
}

export function saveProfile(profile) {
  safeWriteJSON(STORAGE_KEYS.PROFILE, {
    studentName: (profile?.studentName || '').trim(),
    nim: (profile?.nim || '').trim(),
  });
}

export function getAttendanceLogs() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.LOGS);
    if (raw === null) {
      safeWriteJSON(STORAGE_KEYS.LOGS, SEED_LOGS);
      return [...SEED_LOGS];
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed;
    }
    safeWriteJSON(STORAGE_KEYS.LOGS, SEED_LOGS);
    return [...SEED_LOGS];
  } catch {
    return [...SEED_LOGS];
  }
}

export function addAttendanceLog({
  studentName,
  nim,
  deviceId,
  token,
  checksumValid = true,
  mode = 'AUDIBLE',
  snrDb = 0,
  status = 'Terverifikasi',
}) {
  const logs = getAttendanceLogs();
  const entry = {
    id: `log-${Date.now()}`,
    timestamp: new Date().toISOString(),
    studentName: studentName.trim(),
    nim: nim.trim(),
    deviceId: deviceId || getOrCreateDeviceId(),
    token: token.trim().toUpperCase(),
    checksumValid: Boolean(checksumValid),
    mode,
    snrDb: Math.round(snrDb),
    status,
    isDemoSeed: false,
  };
  const next = [entry, ...logs];
  safeWriteJSON(STORAGE_KEYS.LOGS, next);
  return { entry, logs: next };
}

// Restores initial demo entries and clears claimed tokens so judges can re-scan immediately.
export function resetDemoData() {
  safeWriteJSON(STORAGE_KEYS.LOGS, SEED_LOGS);
  safeWriteJSON(STORAGE_KEYS.USED_TOKENS, []);
  return [...SEED_LOGS];
}

// Clears all records completely so users can start an empty live class session.
export function clearAllLogs() {
  safeWriteJSON(STORAGE_KEYS.LOGS, []);
  safeWriteJSON(STORAGE_KEYS.USED_TOKENS, []);
  return [];
}
