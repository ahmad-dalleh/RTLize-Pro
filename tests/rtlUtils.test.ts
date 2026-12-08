import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { RTL_REGEX, hasRTL, hasArabic, ARABIC_REGEX } from '../src/utils/rtlUtils.ts';

const root = fileURLToPath(new URL('..', import.meta.url));

test('detects Arabic', () => {
  assert.ok(hasRTL('مرحبا بالعالم'));
});

test('detects Hebrew, including niqqud and presentation forms', () => {
  assert.ok(hasRTL('שלום עולם'));
  assert.ok(hasRTL('ְ')); // sheva (niqqud)
  assert.ok(hasRTL('שׁ')); // shin with shin dot
});

test('detects Persian text and Persian-specific letters', () => {
  assert.ok(hasRTL('سلام دنیا'));
  for (const ch of ['پ', 'چ', 'ژ', 'گ', 'ی', 'ک']) assert.ok(hasRTL(ch), ch);
});

test('detects Urdu text and Urdu-specific letters', () => {
  assert.ok(hasRTL('ہیلو دنیا'));
  for (const ch of ['ٹ', 'ڈ', 'ڑ', 'ں', 'ے', 'ھ']) assert.ok(hasRTL(ch), ch);
});

test('detects extended Arabic blocks', () => {
  assert.ok(hasRTL('ݐ')); // Arabic Supplement
  assert.ok(hasRTL('ࢠ')); // Arabic Extended-A
  assert.ok(hasRTL('ࡰ')); // Arabic Extended-B
  assert.ok(hasRTL('ﭐ')); // Presentation Forms-A
  assert.ok(hasRTL('ﷲ')); // Allah ligature (Forms-A)
  assert.ok(hasRTL('ﺍ')); // Presentation Forms-B
});

test('finds RTL text mixed into LTR text', () => {
  assert.ok(hasRTL('Hello שלום world'));
  assert.ok(hasRTL('Price: ۱۲۳ تومان'));
});

test('ignores LTR text and lookalike non-RTL characters', () => {
  for (const s of ['', 'Hello world', 'Привет', '你好', 'Ελληνικά', '12345', '﻿', '﷐', '։']) {
    assert.equal(hasRTL(s), false, JSON.stringify(s));
  }
});

test('legacy Arabic names still work', () => {
  assert.equal(ARABIC_REGEX, RTL_REGEX);
  assert.ok(hasArabic('שלום'));
});

test('extension and clipboard snippet use the same regex', () => {
  const content = readFileSync(`${root}/extension/content.js`, 'utf8');
  const extMatch = content.match(/const RTL_REGEX = \/(.+)\/;/);
  assert.ok(extMatch, 'RTL_REGEX not found in extension/content.js');
  assert.equal(extMatch[1], RTL_REGEX.source);

  const app = readFileSync(`${root}/src/App.tsx`, 'utf8');
  const appMatch = app.match(/const RTL_REGEX = \/(.+)\/;/);
  assert.ok(appMatch, 'RTL_REGEX not found in src/App.tsx snippet');
  // The snippet lives inside a template literal, so backslashes are doubled.
  assert.equal(appMatch[1].replace(/\\\\/g, '\\'), RTL_REGEX.source);
});
