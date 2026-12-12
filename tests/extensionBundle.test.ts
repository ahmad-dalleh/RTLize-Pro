// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BUNDLES, bundle } from '../scripts/build-extension.mjs';

describe('generated bundles', () => {
  for (const { entry, outfile } of BUNDLES) {
    it(`${outfile.split('/').slice(-2).join('/')} matches a fresh build (run \`npm run build:extension\`)`, async () => {
      expect(readFileSync(outfile, 'utf8')).toBe(await bundle(entry));
    });
  }
});
