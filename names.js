import { NAME_RULES } from '../config.js';

export function cleanName(raw) {
  return String(raw).trim().replace(/\s+/g, ' ');
}

export function validateName(raw) {
  const name = cleanName(raw);
  if (name.length < NAME_RULES.min) return { ok: false, error: `Use at least ${NAME_RULES.min} characters.` };
  if (name.length > NAME_RULES.max) return { ok: false, error: `Use ${NAME_RULES.max} characters or fewer.` };
  if (!NAME_RULES.pattern.test(name)) return { ok: false, error: 'Use letters, numbers, spaces, hyphens or underscores.' };
  return { ok: true, name };
}

// In-game display format required by the spec: CAPTAIN [PLAYER NAME]
export function captainName(name) {
  return `CAPTAIN ${cleanName(name).toUpperCase()}`;
}
