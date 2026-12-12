import { expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { designTokens } from '../packages/shared/src';
import { readStaffLiveFrame } from '../apps/shared/src/live-frame';

it('rejects duplicate, out-of-order, buffered and expired staff snapshots', () => {
  const now = 20_000;
  const frame = { type: 'snapshot', sequence: 5, checkedAt: now - 2000, data: { context: 'active', expiresAt: now + 3000 } };
  const read = (value: unknown, last = 4) => readStaffLiveFrame(JSON.stringify(value), 'active', last, now);
  expect(read(frame)).toEqual({ kind: 'snapshot', sequence: 5, freshFor: 3000 });
  expect(read(frame, 5)).toBeNull();
  expect(read({ ...frame, sequence: 2 })).toBeNull();
  expect(read({ ...frame, sequence: 9 })).toMatchObject({ kind: 'snapshot', sequence: 9 });
  expect(read({ ...frame, checkedAt: now - 6000 })).toBeNull();
  expect(read({ ...frame, data: { ...frame.data, expiresAt: now } })).toBeNull();
  expect(read({ ...frame, data: { ...frame.data, context: 'old' } })).toEqual({ kind: 'changed' });
  expect(read({ type: 'unavailable' })).toEqual({ kind: 'unavailable' });
});

it.each(readdirSync('packages'))('resolves both declared entries for %s', (name) => {
  const directory = join('packages', name);
  const manifest = JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8'));
  for (const entry of [manifest.main, manifest.types]) {
    expect(existsSync(join(directory, entry))).toBe(true);
  }
});

it('preserves the foundation typography and neutral color tokens', () => {
  expect(designTokens.slate[600]).toBe('#475569');
  expect(designTokens.fonts.sans).toContain('Geist');
  expect(designTokens.fonts.display).toContain('Instrument Serif');
});
