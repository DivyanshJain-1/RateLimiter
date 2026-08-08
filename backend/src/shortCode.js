/**
 * Base62 encoding for short codes.
 * ---------------------------------------------------------------
 * We encode the database auto-increment ID (1, 2, 3, ...) into base62
 * (0-9, a-z, A-Z) instead of storing a random string. This means:
 *   - Codes are as short as possible for the number of links you have
 *     (link #1000000 is only 5 chars: "4c92"), unlike random codes which
 *     need extra length to avoid collisions.
 *   - No collision checks needed on insert — the ID is already unique.
 *   - Codes are sequential-but-not-obvious (they look random enough that
 *     users won't guess "the next link" by incrementing a URL).
 */

const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const BASE = ALPHABET.length; // 62

function encode(num) {
  if (num === 0) return ALPHABET[0];
  let result = '';
  while (num > 0) {
    result = ALPHABET[num % BASE] + result;
    num = Math.floor(num / BASE);
  }
  return result;
}

function decode(str) {
  let num = 0;
  for (const char of str) {
    num = num * BASE + ALPHABET.indexOf(char);
  }
  return num;
}

module.exports = { encode, decode };
