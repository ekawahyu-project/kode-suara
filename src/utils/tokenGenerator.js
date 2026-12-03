export const HEX_ALPHABET = '0123456789ABCDEF';

/**
 * Compute deterministic 1-character hex checksum from 3 hex characters:
 * checksumVal = (parseInt(C1, 16) + parseInt(C2, 16) + parseInt(C3, 16)) % 16
 */
export function computeChecksum(c1, c2, c3) {
  const v1 = parseInt(c1, 16);
  const v2 = parseInt(c2, 16);
  const v3 = parseInt(c3, 16);
  if (Number.isNaN(v1) || Number.isNaN(v2) || Number.isNaN(v3)) {
    return null;
  }
  return ((v1 + v2 + v3) % 16).toString(16).toUpperCase();
}

function getRandomHexChar() {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const arr = new Uint8Array(1);
    crypto.getRandomValues(arr);
    return HEX_ALPHABET[arr[0] % 16];
  }
  return HEX_ALPHABET[Math.floor(Math.random() * 16)];
}

/**
 * Generate a 4-character hex token: [C1, C2, C3, CHECKSUM]
 */
export function generateToken() {
  const c1 = getRandomHexChar();
  const c2 = getRandomHexChar();
  const c3 = getRandomHexChar();
  const checksum = computeChecksum(c1, c2, c3);
  return `${c1}${c2}${c3}${checksum}`;
}

/**
 * Validate whether a 4-character hex token has a matching checksum.
 * Returns boolean true/false per PRD specification.
 */
export function verifyChecksum(token) {
  if (typeof token !== 'string') return false;
  const normalized = token.trim().toUpperCase();
  if (!/^[0-9A-F]{4}$/.test(normalized)) return false;
  const expected = computeChecksum(normalized[0], normalized[1], normalized[2]);
  return normalized[3] === expected;
}

/**
 * Inspect detailed checksum calculation for UI/Inspector display.
 */
export function inspectTokenChecksum(token) {
  if (typeof token !== 'string') {
    return { valid: false, payload: '', actual: '', expected: '' };
  }
  const normalized = token.trim().toUpperCase();
  if (!/^[0-9A-F]{4}$/.test(normalized)) {
    return { valid: false, payload: normalized.slice(0, 3), actual: normalized[3] || '', expected: '' };
  }
  const expected = computeChecksum(normalized[0], normalized[1], normalized[2]);
  const actual = normalized[3];
  return {
    valid: actual === expected,
    payload: normalized.slice(0, 3),
    actual,
    expected,
  };
}

/**
 * Generate a realistic corrupted 4-character hex token (wrong checksum)
 * for fallback noise / checksum-error demo testing.
 */
export function generateCorruptToken(baseToken = null) {
  const valid = baseToken && /^[0-9A-F]{4}$/i.test(baseToken)
    ? baseToken.toUpperCase()
    : generateToken();
  const expected = computeChecksum(valid[0], valid[1], valid[2]);
  const wrongIdx = (parseInt(expected, 16) + 1 + Math.floor(Math.random() * 15)) % 16;
  const wrongChecksum = HEX_ALPHABET[wrongIdx];
  return `${valid.slice(0, 3)}${wrongChecksum}`;
}
