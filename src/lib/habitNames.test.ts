import assert from 'node:assert/strict';
import test from 'node:test';
import { canonicalHabitNameKey, displayHabitName } from './habitNames.ts';
import { findDuplicateHabit } from './utils.ts';

test('displayHabitName translates known preset habits and synonyms bidirectionally', () => {
  assert.equal(displayHabitName('Cân nặng', 'en'), 'Body Weight');
  assert.equal(displayHabitName('Body Weight', 'vi'), 'Cân nặng');
  assert.equal(displayHabitName('Weight', 'vi'), 'Cân nặng');

  assert.equal(displayHabitName('Study', 'vi'), 'Học bài');
  assert.equal(displayHabitName('Học bài', 'en'), 'Study');
  assert.equal(displayHabitName('study', 'vi'), 'Học bài');

  assert.equal(displayHabitName('Exercise', 'vi'), 'Tập thể dục');
  assert.equal(displayHabitName('Workout', 'vi'), 'Tập thể dục');
  assert.equal(displayHabitName('Tập thể dục', 'en'), 'Exercise');

  assert.equal(displayHabitName('Bước chân', 'en'), 'Steps');
  assert.equal(displayHabitName('Steps', 'vi'), 'Bước chân');
});

test('displayHabitName preserves custom user-authored habit names untouched', () => {
  assert.equal(displayHabitName('Ôn thi Giải tích', 'en'), 'Ôn thi Giải tích');
  assert.equal(displayHabitName('Morning Journaling Club', 'vi'), 'Morning Journaling Club');
  assert.equal(displayHabitName('', 'vi'), '');
});

test('canonicalHabitNameKey and findDuplicateHabit detect duplicates across VI/EN', () => {
  assert.equal(canonicalHabitNameKey('Cân nặng'), canonicalHabitNameKey('Body Weight'));
  assert.equal(canonicalHabitNameKey('Weight'), canonicalHabitNameKey('Cân nặng'));
  assert.equal(canonicalHabitNameKey('Học bài'), canonicalHabitNameKey('Study'));
  assert.equal(canonicalHabitNameKey('hoc bai'), canonicalHabitNameKey('Study'));

  const habits = [
    { id: 'h-weight', name: 'Cân nặng', type: 'weight', deletedAt: null, archived: false },
    { id: 'h-study', name: 'Study', type: 'timer', deletedAt: null, archived: false },
  ];

  assert.equal(findDuplicateHabit(habits, 'Body Weight')?.id, 'h-weight');
  assert.equal(findDuplicateHabit(habits, 'Weight')?.id, 'h-weight');
  assert.equal(findDuplicateHabit(habits, 'Học bài')?.id, 'h-study');
  assert.equal(findDuplicateHabit(habits, 'Học bài', 'h-study'), undefined);
  assert.equal(findDuplicateHabit(habits, 'Custom Habit'), undefined);
});
