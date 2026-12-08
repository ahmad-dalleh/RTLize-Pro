import { describe, expect, it } from 'vitest';
import { hasArabic, isMostlyArabic } from '../src/utils/rtlUtils';

// Detection ranges: Arabic, Persian and Urdu are detected; Hebrew is not.
describe('script detection', () => {
  it('detects Arabic', () => {
    expect(hasArabic('مرحبا')).toBe(true);
  });

  it('detects Persian text and Persian-specific letters', () => {
    expect(hasArabic('سلام دنیا')).toBe(true);
    for (const ch of ['پ', 'چ', 'ژ', 'گ', 'ی', 'ک']) expect(hasArabic(ch), ch).toBe(true);
  });

  it('detects Urdu text and Urdu-specific letters', () => {
    expect(hasArabic('ہیلو دنیا')).toBe(true);
    for (const ch of ['ٹ', 'ڈ', 'ڑ', 'ں', 'ے', 'ھ']) expect(hasArabic(ch), ch).toBe(true);
  });

  it('detects extended Arabic blocks', () => {
    for (const ch of ['\u0750', '\u08A0', '\u0870', '\uFB50', '\uFDF2', '\uFE8D']) {
      expect(hasArabic(ch), ch).toBe(true);
    }
  });

  it('counts Persian and Urdu as Arabic when deciding direction', () => {
    expect(isMostlyArabic('سلام دنیا')).toBe(true);
    expect(isMostlyArabic('ہیلو دنیا')).toBe(true);
    expect(isMostlyArabic('\u0870\u0871\u0872')).toBe(true);
  });

  it('does not detect Hebrew', () => {
    expect(hasArabic('שלום')).toBe(false);
    expect(hasArabic('\u05B0')).toBe(false); // sheva (niqqud)
    expect(hasArabic('\uFB2A')).toBe(false); // Hebrew presentation form
  });

  it('ignores LTR text, the BOM and non-characters', () => {
    for (const s of ['', 'Hello world', 'Привет', '你好', 'Ελληνικά', '12345', '\uFEFF', '\uFDD0', '\u0589']) {
      expect(hasArabic(s), JSON.stringify(s)).toBe(false);
    }
  });
});
