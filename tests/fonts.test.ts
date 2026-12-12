// @vitest-environment node
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

type Font = { value: string; ar: string; en: string; arNote: string };
const sandbox: { globalThis?: unknown; RTLIZE_FONTS?: Font[] } = {};
sandbox.globalThis = sandbox;
runInNewContext(readFileSync(new URL('../extension/fonts.js', import.meta.url), 'utf8'), sandbox);
const fonts = sandbox.RTLIZE_FONTS ?? [];

describe('font list (extension/fonts.js)', () => {
  it('has the fonts, each once', () => {
    expect(fonts.length).toBeGreaterThanOrEqual(40);
    expect(new Set(fonts.map((f) => f.value)).size).toBe(fonts.length);
  });

  it('every font has an Arabic name, and notes in both languages', () => {
    for (const f of fonts) {
      expect(f.ar, f.value).toMatch(/[؀-ۿ]/);
      expect(f.arNote, f.value).toMatch(/[؀-ۿ]/);
      expect(f.en, f.value).toMatch(/^[A-Za-z]/);
      expect(f.value, f.value).toMatch(/^[A-Za-z0-9 ]+$/);
    }
  });

  it('keeps every font from the first release so saved choices still work', () => {
    const original = ['Cairo', 'Amiri', 'Tajawal', 'Almarai', 'El Messiri', 'IBM Plex Sans Arabic', 'Changa',
      'Reem Kufi', 'Readex Pro', 'Noto Sans Arabic', 'Noto Naskh Arabic', 'Noto Kufi Arabic', 'Amiri Quran',
      'Jomhuria', 'Lalezar', 'Aref Ruqaa', 'Mada', 'Lemonada', 'Kufam', 'Baloo Bhaijaan 2', 'Harmattan', 'Katibeh',
      'Lateef', 'Markazi Text', 'Ruwudu', 'Scheherazade New', 'Marhey', 'Qahiri', 'Rakkas', 'Vibes', 'Cairo Play',
      'Zain'];
    const values = fonts.map((f) => f.value);
    for (const name of original) expect(values).toContain(name);
  });
});
