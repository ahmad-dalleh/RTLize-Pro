// Builds the zip files to upload to the browser stores.
//   npm run package:extension
// It rebuilds extension/content.js first (see package.json), then writes:
//   release/rtlize-pro-<version>.zip          Chrome Web Store, Edge Add-ons, Opera add-ons
//   release/rtlize-pro-<version>-firefox.zip  Firefox Add-ons (AMO): same files, Firefox manifest
//   release/rtlize-pro-<version>-source.zip   source code AMO asks for, since content.js is bundled
// Source files the browser doesn't need (extension/src/, icon.svg) are left out
// of the extension zips.
// Plain Node only (no `zip` command needed), so it works on Windows, macOS and Linux.
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';

const root = fileURLToPath(new URL('..', import.meta.url));
export const EXTENSION_DIR = join(root, 'extension');
const EXCLUDE = [/^src\//, /^icon\.svg$/, /(^|\/)\.DS_Store$/, /(^|\/)Thumbs\.db$/];

export function listExtensionFiles(dir = EXTENSION_DIR) {
  const out = [];
  const walk = (d) => {
    for (const name of readdirSync(d).sort()) {
      const full = join(d, name);
      if (statSync(full).isDirectory()) walk(full);
      else {
        const rel = relative(dir, full).split(sep).join('/');
        if (!EXCLUDE.some((re) => re.test(rel))) out.push(rel);
      }
    }
  };
  walk(dir);
  return out;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// Minimal zip writer (deflate, no zip64): plenty for a small extension.
export function createZip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  // Fixed timestamp (1 Jan 2025) so the same files always give the same zip.
  const dosTime = 0;
  const dosDate = ((2025 - 1980) << 9) | (1 << 5) | 1;
  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, 'utf8');
    const compressed = deflateRawSync(data, { level: 9 });
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 names
    local.writeUInt16LE(8, 8); // deflate
    local.writeUInt16LE(dosTime, 10);
    local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, nameBuf, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(dosTime, 12);
    central.writeUInt16LE(dosDate, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBuf);
    offset += local.length + nameBuf.length + compressed.length;
  }
  const centralSize = centrals.reduce((n, b) => n + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, ...centrals, end]);
}

// Firefox add-on ID. Never change it after the first upload to AMO:
// Firefox treats a new ID as a different add-on.
export const GECKO_ID = 'rtlize-pro@ahmad-dalleh.github.io';

// Firefox has no background service workers; it runs the same file as a
// background script. It also needs an add-on ID and, for new add-ons, a
// statement of what data is collected (none). Firefox restarts content scripts
// in open tabs by itself after an update, so the permissions for that are dropped.
export function firefoxManifest(manifest) {
  const { background, ...rest } = manifest;
  return {
    ...rest,
    permissions: rest.permissions.filter((p) => p !== 'scripting'),
    host_permissions: rest.host_permissions.filter((h) => h !== '<all_urls>'),
    background: { scripts: [background.service_worker] },
    browser_specific_settings: {
      gecko: {
        id: GECKO_ID,
        strict_min_version: '140.0',
        data_collection_permissions: { required: ['none'] },
      },
      // Firefox for Android reads data_collection_permissions from 142 on.
      gecko_android: { strict_min_version: '142.0' },
    },
  };
}

// Files for the source-code zip: everything tracked in git except store images.
function listSourceFiles() {
  return execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' })
    .split('\n')
    .filter((f) => f && !f.startsWith('store/images/') && !f.startsWith('.github/'));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const manifestText = readFileSync(join(EXTENSION_DIR, 'manifest.json'), 'utf8');
  const manifest = JSON.parse(manifestText);
  const files = listExtensionFiles();
  const entries = files.map((name) => ({ name, data: readFileSync(join(EXTENSION_DIR, name)) }));
  const outDir = join(root, 'release');
  mkdirSync(outDir, { recursive: true });
  const base = join(outDir, `rtlize-pro-${manifest.version}`);

  writeFileSync(`${base}.zip`, createZip(entries));

  const ffManifest = Buffer.from(JSON.stringify(firefoxManifest(manifest), null, 2) + '\n');
  writeFileSync(
    `${base}-firefox.zip`,
    createZip(entries.map((e) => (e.name === 'manifest.json' ? { name: e.name, data: ffManifest } : e))),
  );

  const sources = listSourceFiles();
  writeFileSync(`${base}-source.zip`, createZip(sources.map((name) => ({ name, data: readFileSync(join(root, name)) }))));

  console.log(`Packed ${files.length} files:\n  ${files.join('\n  ')}`);
  console.log(`\nChrome Web Store, Edge Add-ons, Opera add-ons: ${relative(root, base)}.zip`);
  console.log(`Firefox Add-ons:                              ${relative(root, base)}-firefox.zip`);
  console.log(`Source code for Firefox review (${sources.length} files): ${relative(root, base)}-source.zip`);
}
