import { CONSONANTS, VOWELS } from './normalization.ts';

export type SyllableWeight = 'L' | 'H' | 'S';
export type MeterFilter = 'all' | 'count' | 'weight';

/**
 * Conservative Persian word-level syllabification (C?V C{0,2}).
 * Adjacent vowels, impossible clusters and explicit multiword phrases are
 * ambiguous in the flat phoneme representation, so return null rather than guess.
 * A long vowel followed by syllable-final n counts as short in Persian prosody.
 * The signature describes isolated syllables, not contextual verse scansion.
 */
export function syllablePattern(phonemes: string, word = ''): string | null {
  if (!phonemes || /\s/u.test(word) || [...phonemes].some(c => !VOWELS.has(c) && !CONSONANTS.has(c))) return null;
  const vowels = [...phonemes].flatMap((p, i) => VOWELS.has(p) ? [i] : []);
  if (!vowels.length || vowels[0]! > 1) return null;
  let pattern = '';
  for (let i = 0; i < vowels.length; i++) {
    const at = vowels[i]!;
    const next = vowels[i + 1];
    // One consonant before the next nucleus is its onset.
    const coda = next === undefined ? phonemes.slice(at + 1) : phonemes.slice(at + 1, next - 1);
    if ((next !== undefined && next - at < 2) || coda.length > 2) return null;
    const long = 'Aiu'.includes(phonemes[at]!) && !coda.startsWith('n');
    const units = (long ? 2 : 1) + coda.length;
    pattern += units === 1 ? 'L' : units === 2 ? 'H' : 'S';
  }
  return pattern;
}
