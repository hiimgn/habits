import assert from 'node:assert/strict';
import test from 'node:test';
import { shouldShowHealthConnectAutoRow } from './habitForm';

test('shouldShowHealthConnectAutoRow hides row when Health Connect is disconnected unless already linked', () => {
  assert.equal(
    shouldShowHealthConnectAutoRow({
      type: 'count',
      goalType: 'positive',
      name: 'Tập thể dục',
      unit: 'lần',
      healthAutoSource: 'none',
      healthConnectConnected: false,
    }),
    false,
  );

  // Always show if an existing link is present so the user can inspect or turn it off
  assert.equal(
    shouldShowHealthConnectAutoRow({
      type: 'timer',
      goalType: 'positive',
      name: 'Study',
      unit: 'min',
      healthAutoSource: 'workout_any',
      healthConnectConnected: false,
    }),
    true,
  );
});

test('shouldShowHealthConnectAutoRow hides row for non-fitness habits when connected', () => {
  for (const [name, unit, type] of [
    ['Study', 'min', 'timer'],
    ['Học bài', 'phút', 'timer'],
    ['Read', 'pages', 'count'],
    ['Đọc sách', 'trang', 'count'],
    ['Drink Water', 'glasses', 'count'],
    ['Uống nước', 'ly', 'count'],
    ['Meditate', 'min', 'timer'],
    ['Viết code', 'giờ', 'timer'],
    ['Sleep Early', 'times', 'count'],
    ['Dọn phòng', 'lần', 'count'],
    ['', 'lần', 'count'],
  ] as const) {
    assert.equal(
      shouldShowHealthConnectAutoRow({
        type,
        goalType: 'positive',
        name,
        unit,
        healthAutoSource: 'none',
        healthConnectConnected: true,
      }),
      false,
      `Expected Auto (Health Connect) hidden for "${name}" (${unit})`,
    );
  }
});

test('shouldShowHealthConnectAutoRow shows row for fitness/sleep names or activity units when connected', () => {
  for (const [name, unit, type] of [
    ['Tập thể dục', 'lần', 'count'],
    ['Exercise', 'min', 'timer'],
    ['Chạy bộ', 'phút', 'timer'],
    ['Running', 'min', 'timer'],
    ['Nâng tạ', 'lần', 'count'],
    ['Yoga', 'phút', 'timer'],
    ['Ngủ', 'giờ', 'timer'],
    ['Sleep', 'hours', 'timer'],
    ['Bước chân', 'bước', 'count'],
    ['Custom Morning Goal', 'steps', 'count'],
    ['Mục tiêu tuần', 'km', 'count'],
    ['Đốt năng lượng', 'kcal', 'count'],
    ['Đạp xe cuối tuần', 'lần', 'count'],
    ['Bơi', 'lần', 'count'],
  ] as const) {
    assert.equal(
      shouldShowHealthConnectAutoRow({
        type,
        goalType: 'positive',
        name,
        unit,
        healthAutoSource: 'none',
        healthConnectConnected: true,
      }),
      true,
      `Expected Auto (Health Connect) visible for "${name}" (${unit})`,
    );
  }

  // Negative goals and journal/quit/weight/mood never show Auto (Health Connect)
  assert.equal(
    shouldShowHealthConnectAutoRow({
      type: 'count',
      goalType: 'negative',
      name: 'Exercise',
      unit: 'steps',
      healthAutoSource: 'none',
      healthConnectConnected: true,
    }),
    false,
  );
  assert.equal(
    shouldShowHealthConnectAutoRow({
      type: 'journal',
      goalType: 'positive',
      name: 'Running',
      unit: 'km',
      healthAutoSource: 'workout_running',
      healthConnectConnected: true,
    }),
    false,
  );
});
