import { expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { designTokens } from '../packages/shared/src';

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
