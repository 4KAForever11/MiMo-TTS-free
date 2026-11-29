import { describe, expect, it } from 'vitest';
import { countCharacters, formatDuration, PREVIEW_TEXT, VOICES } from './mimo';

describe('MiMo TTS helpers', () => {
  it('counts unicode characters as users see them', () => {
    expect(countCharacters('你好，MiMo')).toBe(7);
  });

  it('formats audio duration as mm:ss', () => {
    expect(formatDuration(75)).toBe('01:15');
  });

  it('keeps a short preview phrase for voice audition', () => {
    expect(PREVIEW_TEXT.length).toBeGreaterThan(0);
    expect(PREVIEW_TEXT.length).toBeLessThan(30);
  });

  it('uses the official MiMo built-in voice identifiers', () => {
    expect(VOICES.map((voice) => voice.id)).toEqual(['冰糖', '茉莉', '苏打', '白桦', 'Mia', 'Milo']);
  });
});
