// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const html = readFileSync(new URL('../extension/popup.html', import.meta.url), 'utf8');

describe('popup on phones (Edge / Firefox for Android)', () => {
  it('has a viewport tag so the phone does not lay it out 980px wide', () => {
    expect(html).toMatch(/<meta name="viewport" content="width=device-width, initial-scale=1">/);
  });

  it('only changes layout for touch screens, so the desktop popup keeps its 320px width', () => {
    expect(html).toMatch(/body \{\s*width: 320px;/);
    expect(html).toContain('@media (hover: none) and (pointer: coarse)');
  });
});
