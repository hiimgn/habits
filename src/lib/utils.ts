import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { canonicalHabitNameKey } from './habitNames';

/** Merge Tailwind utility classes without conflicts (shadcn/ui standard helper). */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Generate a RFC4122-compatible UUID even in non-HTTPS LAN browser contexts. */
export function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Normalize Vietnamese text for diacritic-insensitive search matching. */
export function normalizeVietnamese(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

export function matchesSearch(text: string, query: string): boolean {
  const trimmed = query.trim();
  if (!trimmed) return true;
  return (
    text.toLowerCase().includes(trimmed.toLowerCase()) ||
    normalizeVietnamese(text).includes(normalizeVietnamese(trimmed))
  );
}

/** Check whether a habit/task is active (not deleted and not archived). */
export function isActiveHabit(h: { deletedAt?: string | null; archived?: boolean }): boolean {
  return !h.deletedAt && !h.archived;
}

/** Check whether a habit/task is archived (not deleted and archived). */
export function isArchivedHabit(h: { deletedAt?: string | null; archived?: boolean }): boolean {
  return !h.deletedAt && Boolean(h.archived);
}

/** Shared selector for active (non-deleted, non-archived) habits/tasks. */
export function getActiveHabits<
  T extends { deletedAt?: string | null; archived?: boolean; type?: string },
>(habits: T[], filter: 'all' | 'habits' | 'tasks' = 'all'): T[] {
  return habits.filter((h) => {
    if (!isActiveHabit(h)) return false;
    if (filter === 'habits') return h.type !== 'task';
    if (filter === 'tasks') return h.type === 'task';
    return true;
  });
}

/** Shared selector for archived (non-deleted, archived) habits. */
export function getArchivedHabits<T extends { deletedAt?: string | null; archived?: boolean }>(
  habits: T[],
): T[] {
  return habits.filter((h) => isArchivedHabit(h));
}

/** Canonicalize habit name for duplicate detection (trim, collapse spaces, case- and diacritic-insensitive). */
export function normalizeHabitNameKey(name: string): string {
  return normalizeVietnamese(name).trim().replace(/\s+/g, ' ');
}

/** Find an existing non-deleted, non-task habit matching `name` (optionally excluding `excludeId`). */
export function findDuplicateHabit<
  T extends {
    id: string;
    name: string;
    type?: string;
    deletedAt?: string | null;
    archived?: boolean;
  },
>(habits: T[], name: string, excludeId?: string): T | undefined {
  const key = canonicalHabitNameKey(name);
  if (!key) return undefined;
  const matches = habits.filter(
    (h) =>
      !h.deletedAt &&
      h.type !== 'task' &&
      h.id !== excludeId &&
      canonicalHabitNameKey(h.name) === key,
  );
  return matches.find((h) => !h.archived) ?? matches[0];
}

