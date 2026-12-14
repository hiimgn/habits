import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getThemeSystemBarColors,
  normalizeThemeMode,
  resolveTheme,
} from './theme';

test('normalizeThemeMode accepts dark, light, system and falls back to system', () => {
  assert.equal(normalizeThemeMode('dark'), 'dark');
  assert.equal(normalizeThemeMode('light'), 'light');
  assert.equal(normalizeThemeMode('system'), 'system');
  assert.equal(normalizeThemeMode('oled'), 'dark');
  assert.equal(normalizeThemeMode(''), 'system');
  assert.equal(normalizeThemeMode(undefined), 'system');
  assert.equal(normalizeThemeMode(null), 'system');
});

test('resolveTheme respects explicit modes and tracks OS preference in system mode', () => {
  assert.equal(resolveTheme('dark', false), 'dark');
  assert.equal(resolveTheme('dark', true), 'dark');
  assert.equal(resolveTheme('light', true), 'light');
  assert.equal(resolveTheme('light', false), 'light');
  assert.equal(resolveTheme('system', true), 'dark');
  assert.equal(resolveTheme('system', false), 'light');
});

test('getThemeSystemBarColors returns exact app surface hex and bar icon brightness', () => {
  assert.deepEqual(getThemeSystemBarColors('dark'), {
    backgroundColor: '#0a0a0a',
    isLight: false,
  });
  assert.deepEqual(getThemeSystemBarColors('light'), {
    backgroundColor: '#ffffff',
    isLight: true,
  });
});
