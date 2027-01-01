// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GECKO_ID, createZip, firefoxManifest, listExtensionFiles } from '../scripts/package-extension.mjs';
import { inflateRawSync } from 'node:zlib';

type Messages = Record<string, { message: string; placeholders?: Record<string, unknown> }>;
const read = (p: string) => readFileSync(new URL(`../extension/${p}`, import.meta.url), 'utf8');
const manifest = JSON.parse(read('manifest.json'));
const locales: Record<string, Messages> = {
  en: JSON.parse(read('_locales/en/messages.json')),
  ar: JSON.parse(read('_locales/ar/messages.json')),
};

describe('extension translations', () => {
  it('English and Arabic have the same keys', () => {
    expect(Object.keys(locales.ar).sort()).toEqual(Object.keys(locales.en).sort());
  });

  it('every message the manifest, popup.html and popup.js use exists', () => {
    const used = new Set<string>();
    for (const m of JSON.stringify(manifest).matchAll(/__MSG_(\w+)__/g)) used.add(m[1]);
    for (const m of read('popup.html').matchAll(/data-i18n(?:-title|-alt)?="(\w+)"/g)) used.add(m[1]);
    for (const m of read('popup.js').matchAll(/msg\('(\w+)'/g)) used.add(m[1]);
    for (const m of read('popup.js').matchAll(/'(select(?:Another)?(?:Rtl|Ltr))'/g)) used.add(m[1]);
    expect(used.size).toBeGreaterThan(15);
    for (const lang of ['en', 'ar']) {
      for (const key of used) expect(locales[lang][key]?.message, `${lang}: ${key}`).toBeTruthy();
    }
  });

  it('fits Chrome Web Store limits', () => {
    expect(manifest.default_locale).toBe('en');
    expect(manifest.version).toMatch(/^\d+(\.\d+){0,3}$/);
    // Opera's validator rejects a __MSG_...__ short_name, so it stays literal (12 chars at most).
    expect(manifest.short_name).toBe('RTLize Pro');
    for (const lang of ['en', 'ar']) {
      expect(locales[lang].extName.message.length).toBeLessThanOrEqual(75);
      expect(locales[lang].extDescription.message.length).toBeLessThanOrEqual(132);
    }
  });

  it('placeholders use $COUNT$ in both languages', () => {
    expect(locales.en.elementsFixed.message).toContain('$COUNT$');
    expect(locales.ar.elementsFixed.message).toContain('$COUNT$');
  });
});

describe('store zip', () => {
  it('includes what Chrome needs and leaves out the sources', () => {
    const files: string[] = listExtensionFiles();
    for (const f of ['manifest.json', 'content.js', 'background.js', 'popup.html', 'popup.js', 'icon128.png',
      '_locales/en/messages.json', '_locales/ar/messages.json', 'fonts.js']) expect(files).toContain(f);
    expect(files.some((f) => f.startsWith('src/'))).toBe(false);
  });

  it('writes a zip whose entries unpack to the original bytes', () => {
    const data = Buffer.from('مرحبا hello '.repeat(50));
    const zip: Buffer = createZip([{ name: '_locales/ar/x.txt', data }]);
    expect(zip.readUInt32LE(0)).toBe(0x04034b50);
    const nameLen = zip.readUInt16LE(26);
    const size = zip.readUInt32LE(18);
    const body = zip.subarray(30 + nameLen, 30 + nameLen + size);
    expect(zip.subarray(30, 30 + nameLen).toString()).toBe('_locales/ar/x.txt');
    expect(inflateRawSync(body).equals(data)).toBe(true);
  });

  it('makes a Firefox manifest with background scripts, an add-on ID and no data collection', () => {
    const ff = firefoxManifest(manifest);
    expect(ff.background).toEqual({ scripts: ['background.js'] });
    expect(ff.browser_specific_settings.gecko.id).toBe(GECKO_ID);
    expect(ff.browser_specific_settings.gecko.data_collection_permissions).toEqual({ required: ['none'] });
    const { background: _b, browser_specific_settings: _g, ...ffRest } = ff;
    const { background: _c, ...chromeRest } = manifest;
    // Firefox restarts content scripts in open tabs itself, so it doesn't ask for these.
    expect(ffRest).toEqual({
      ...chromeRest,
      permissions: ['storage', 'activeTab'],
      host_permissions: ['https://fonts.googleapis.com/*', 'https://fonts.gstatic.com/*'],
    });
    expect(manifest.background).toEqual({ service_worker: 'background.js' });
  });
});
