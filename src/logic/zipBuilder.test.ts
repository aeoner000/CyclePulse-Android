import test from 'node:test';
import assert from 'node:assert/strict';
import { buildZipArchive, computeCrc32 } from './zipBuilder';

test('computeCrc32 matches IEEE 802.3 standard vector for "123456789"', () => {
  const bytes = new TextEncoder().encode('123456789');
  assert.equal(computeCrc32(bytes), 0xcbf43926);
});

test('buildZipArchive emits valid PKZIP signatures and entry counts', () => {
  const zip = buildZipArchive([
    { path: 'CyclePulse/settings.gradle.kts', content: 'rootProject.name = "CyclePulse"\n' },
    { path: 'CyclePulse/app/src/main/AndroidManifest.xml', content: '<manifest/>' },
  ]);

  const view = new DataView(zip.buffer);
  // First 4 bytes must be PK\x03\x04 (0x04034b50 little-endian)
  assert.equal(view.getUint32(0, true), 0x04034b50);

  // Last 22 bytes must be End of Central Directory (0x06054b50)
  const eocdOffset = zip.length - 22;
  assert.equal(view.getUint32(eocdOffset, true), 0x06054b50);
  assert.equal(view.getUint16(eocdOffset + 10, true), 2); // 2 entries

  // Central directory starts at offset recorded in EOCD
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  assert.equal(view.getUint32(cdOffset, true), 0x02014b50);
});
