/**
 * Demo records use the oldest possible timestamp so that, under last-write-wins sync,
 * a fresh install can never overwrite an edit or deletion made on another device.
 */
export const SEED_UPDATED_AT = '1970-01-01T00:00:00.000Z';

interface SeedLike {
  id: string;
  updatedAt: string;
  createdAt?: string;
}

/** Demo records from older installs that the user never touched, re-stamped to SEED_UPDATED_AT. */
export function restampUntouchedSeeds<H extends SeedLike, E extends SeedLike>(
  habits: H[],
  entries: E[],
): { habits: H[]; entries: E[] } {
  const untouched = habits.filter(
    (h) => h.id.startsWith('demo-') && h.createdAt === h.updatedAt,
  );
  const seedTimes = new Set(
    habits.filter((h) => h.id.startsWith('demo-')).map((h) => h.createdAt),
  );
  const restamp = <T extends SeedLike>(r: T): T => ({ ...r, updatedAt: SEED_UPDATED_AT });
  return {
    habits: untouched.map(restamp),
    entries: entries.filter((e) => e.id.startsWith('demo-') && seedTimes.has(e.updatedAt)).map(restamp),
  };
}
