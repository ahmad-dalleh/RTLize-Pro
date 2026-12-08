// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bundleExtension, OUTFILE } from '../scripts/build-extension.mjs';

describe('extension/content.js', () => {
  it('matches a fresh build of src/utils/rtlUtils.ts (run `npm run build:extension`)', async () => {
    expect(readFileSync(OUTFILE, 'utf8')).toBe(await bundleExtension());
  });
});
