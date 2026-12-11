export interface PublicGiftCandidate {
  contributorName?: string | null;
  contributorType?: string | null;
  fundCategory?: string | null;
  amount?: number | null;
  notes?: string | null;
}

const SYSTEM_OR_BANK_PATTERN =
  /\b(interest|int\.pd|opening\s*balance|idfy|verification|unknown|anonymous|system|reversal|reversed)\b/i;

const ABBREVIATED_CODE_PATTERN = /^(?:[A-Z]{1,6}|(?:MD|MR|MS|MRS|DR)\.?\s+[A-Z]{1,3}\.?)$/;

export const isProperPersonName = (name?: string | null): boolean => {
  const trimmed = typeof name === 'string' ? name.trim().replace(/\s+/g, ' ') : '';
  if (trimmed.length < 3) return false;
  if (SYSTEM_OR_BANK_PATTERN.test(trimmed)) return false;
  if (/\d/.test(trimmed)) return false;

  // Reject all-uppercase short codes or initial-like strings (e.g. "LATI", "MD A", "MD I", "MD N")
  if (trimmed === trimmed.toUpperCase()) return false;
  if (ABBREVIATED_CODE_PATTERN.test(trimmed)) return false;

  const words = trimmed.split(' ').filter(Boolean);
  // Require the final word to have at least 2 alphabetic characters (rejects "Md A", "Aariz X")
  const lastWord = words[words.length - 1] || '';
  if (lastWord.replace(/[^a-zA-Z]/g, '').length < 2) return false;

  // Require at least one lowercase letter and reasonable length
  if (!/[a-z]/.test(trimmed)) return false;

  return true;
};

export const isEligiblePublicGift = (row: PublicGiftCandidate): boolean => {
  if (!row || typeof row.amount !== 'number' || row.amount <= 0) return false;
  if (row.fundCategory === 'Interest') return false;
  if (row.contributorType && row.contributorType !== 'Individual') return false;

  const notes = typeof row.notes === 'string' ? row.notes : '';
  if (/\b(?:int\.pd|idfy)\b/i.test(notes)) return false;

  return isProperPersonName(row.contributorName);
};
