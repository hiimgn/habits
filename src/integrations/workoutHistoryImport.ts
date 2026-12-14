import { deduplicateWorkouts } from './healthConnectEngine';
import type { Workout } from './types';

export interface WorkoutImportFileInput {
  name: string;
  bytes: Uint8Array;
}

export interface WorkoutHistoryImportResult {
  workouts: Workout[];
  hevyCount: number;
  corosCount: number;
  otherCount: number;
  minDateKey: string | null;
  maxDateKey: string | null;
  processedFiles: number;
}

const FIT_EPOCH_OFFSET_MS = Date.UTC(1989, 11, 31, 0, 0, 0, 0);

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function slugifyId(input: string): string {
  return (
    input
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'workout'
  );
}

/** Parse timestamps from Hevy ("19 Oct 2026, 09:33", "19 Thg 10 2026, 09:33"), Strava, or ISO-8601. */
export function parseFlexibleWorkoutDate(raw: string): Date | null {
  const s = raw.trim().replace(/^["']|["']$/g, '');
  if (!s) return null;

  // 1. ISO-8601 or YYYY-MM-DD HH:mm(:ss)
  const isoCandidate = /^\d{4}-\d{2}-\d{2}\s+\d{1,2}:\d{2}/.test(s)
    ? s.replace(/\s+/, 'T')
    : s;
  if (/^\d{4}-\d{2}-\d{2}/.test(isoCandidate)) {
    const dt = new Date(isoCandidate);
    if (!Number.isNaN(dt.getTime())) return dt;
  }

  // 2. Vietnamese localized: "19 Thg 10 2026, 09:33" or "19 thg 10, 2026, 09:33"
  const viMatch = s.match(
    /^(\d{1,2})\s+(?:thg|tháng|th)\s*(\d{1,2})[,\s]+(\d{4})(?:[,\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/i,
  );
  if (viMatch) {
    const day = Number(viMatch[1]);
    const month = Number(viMatch[2]);
    const year = Number(viMatch[3]);
    const hour = Number(viMatch[4] ?? 12);
    const min = Number(viMatch[5] ?? 0);
    const sec = Number(viMatch[6] ?? 0);
    const dt = new Date(year, month - 1, day, hour, min, sec, 0);
    if (!Number.isNaN(dt.getTime())) return dt;
  }

  // 3. Hevy English: "19 Oct 2026, 09:33" or "19 Oct 2026 09:33:10"
  const dmyMatch = s.match(
    /^(\d{1,2})\s+([A-Za-z]+)[,\s]+(\d{4})(?:[,\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?/i,
  );
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = MONTH_NAME_MAP[dmyMatch[2].toLowerCase()];
    const year = Number(dmyMatch[3]);
    if (month) {
      let hour = Number(dmyMatch[4] ?? 12);
      const min = Number(dmyMatch[5] ?? 0);
      const sec = Number(dmyMatch[6] ?? 0);
      const ampm = (dmyMatch[7] || '').toUpperCase();
      if (ampm === 'PM' && hour < 12) hour += 12;
      if (ampm === 'AM' && hour === 12) hour = 0;
      const dt = new Date(year, month - 1, day, hour, min, sec, 0);
      if (!Number.isNaN(dt.getTime())) return dt;
    }
  }

  // 4. Strava English: "Oct 19, 2026, 9:33:12 AM"
  const mdyMatch = s.match(
    /^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})(?:[,\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?/i,
  );
  if (mdyMatch) {
    const month = MONTH_NAME_MAP[mdyMatch[1].toLowerCase()];
    const day = Number(mdyMatch[2]);
    const year = Number(mdyMatch[3]);
    if (month) {
      let hour = Number(mdyMatch[4] ?? 12);
      const min = Number(mdyMatch[5] ?? 0);
      const sec = Number(mdyMatch[6] ?? 0);
      const ampm = (mdyMatch[7] || '').toUpperCase();
      if (ampm === 'PM' && hour < 12) hour += 12;
      if (ampm === 'AM' && hour === 12) hour = 0;
      const dt = new Date(year, month - 1, day, hour, min, sec, 0);
      if (!Number.isNaN(dt.getTime())) return dt;
    }
  }

  const fallback = new Date(s);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

/** RFC-4180 CSV parser supporting quoted multiline fields, UTF-8 BOM, and `,` or `;` delimiters. */
export function parseCsvRows(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, '');
  const firstLineEnd = text.indexOf('\n');
  const headerSample = firstLineEnd >= 0 ? text.slice(0, firstLineEnd) : text;
  const commaCount = (headerSample.match(/,/g) ?? []).length;
  const semiCount = (headerSample.match(/;/g) ?? []).length;
  const delimiter = semiCount > commaCount ? ';' : ',';

  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i += 1;
      row.push(field);
      if (row.some((cell) => cell.trim() !== '')) rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      if (row.some((cell) => cell.trim() !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  row.push(field);
  if (row.some((cell) => cell.trim() !== '')) rows.push(row);
  return rows;
}

function parseDurationToSeconds(raw: string): number {
  const s = raw.trim();
  if (!s) return 0;
  if (/^\d+(?:\.\d+)?$/.test(s)) {
    return Math.max(0, Math.round(Number(s)));
  }
  const parts = s.split(':').map((p) => Number(p.trim()));
  if (parts.every((n) => Number.isFinite(n))) {
    if (parts.length === 3) return Math.max(0, Math.round(parts[0] * 3600 + parts[1] * 60 + parts[2]));
    if (parts.length === 2) return Math.max(0, Math.round(parts[0] * 60 + parts[1]));
  }
  return 0;
}

function normalizeSportTypeFromText(raw: string): string {
  const s = raw.trim().toLowerCase();
  if (/run|chạy|jog|treadmill|trail/.test(s)) return 'running';
  if (/strength|weight|gym|lift|calisthenic|tạ|thể hình|workout/.test(s)) return 'strength';
  if (/walk|hike|đi bộ|leo núi/.test(s)) return 'walking';
  if (/bike|cycl|ride|đạp xe/.test(s)) return 'cycling';
  if (/swim|bơi/.test(s)) return 'swimming';
  if (/yoga|pilates|stretch|mobility/.test(s)) return 'mobility';
  if (/hiit|cardio/.test(s)) return 'hiit';
  return 'other';
}

export function parseCsvWorkouts(csvText: string): Workout[] {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const colIdx = (names: string[]): number => headers.findIndex((h) => names.includes(h));

  // 1. Hevy CSV format ("title","start_time","end_time",...,"exercise_title",...)
  const startIdx = colIdx(['start_time', 'starttime']);
  const endIdx = colIdx(['end_time', 'endtime']);
  const titleIdx = colIdx(['title', 'workout_title']);
  const exerciseTitleIdx = colIdx(['exercise_title', 'set_index']);

  if (startIdx >= 0 && (exerciseTitleIdx >= 0 || (titleIdx >= 0 && endIdx >= 0))) {
    const durCol = colIdx(['duration_seconds']);
    const distKmCol = colIdx(['distance_km']);
    const distMiCol = colIdx(['distance_miles']);

    interface HevyAcc {
      title: string;
      startDt: Date;
      endDt: Date | null;
      setDurationSec: number;
      distanceMeters: number;
    }

    const sessions = new Map<string, HevyAcc>();
    for (let r = 1; r < rows.length; r += 1) {
      const cells = rows[r];
      const rawStart = cells[startIdx] ?? '';
      const startDt = parseFlexibleWorkoutDate(rawStart);
      if (!startDt) continue;

      const rawTitle = (titleIdx >= 0 ? cells[titleIdx] : '')?.trim() || 'Hevy Workout';
      const rawEnd = endIdx >= 0 ? cells[endIdx] ?? '' : '';
      const endDt = parseFlexibleWorkoutDate(rawEnd);
      const key = `${startDt.getTime()}|${rawTitle}`;

      const setDur = durCol >= 0 ? Number(cells[durCol] || 0) || 0 : 0;
      const distMeters =
        distKmCol >= 0 && cells[distKmCol]
          ? (Number(cells[distKmCol]) || 0) * 1000
          : distMiCol >= 0 && cells[distMiCol]
            ? (Number(cells[distMiCol]) || 0) * 1609.344
            : 0;

      const existing = sessions.get(key);
      if (!existing) {
        sessions.set(key, {
          title: rawTitle,
          startDt,
          endDt,
          setDurationSec: Math.max(0, setDur),
          distanceMeters: Math.max(0, distMeters),
        });
      } else {
        if (endDt && (!existing.endDt || endDt.getTime() > existing.endDt.getTime())) {
          existing.endDt = endDt;
        }
        existing.setDurationSec += Math.max(0, setDur);
        existing.distanceMeters += Math.max(0, distMeters);
      }
    }

    const workouts: Workout[] = [];
    for (const acc of sessions.values()) {
      const diffSec = acc.endDt
        ? Math.round((acc.endDt.getTime() - acc.startDt.getTime()) / 1000)
        : 0;
      const durationSeconds =
        diffSec > 0 ? diffSec : acc.setDurationSec > 0 ? Math.round(acc.setDurationSec) : 45 * 60;
      const effectiveEnd =
        acc.endDt && acc.endDt.getTime() > acc.startDt.getTime()
          ? acc.endDt
          : new Date(acc.startDt.getTime() + durationSeconds * 1000);
      const dateKey = toLocalDateKey(acc.startDt);
      const hhmm = `${String(acc.startDt.getHours()).padStart(2, '0')}${String(acc.startDt.getMinutes()).padStart(2, '0')}`;

      workouts.push({
        id: `import:hevy:${dateKey}:${hhmm}:${slugifyId(acc.title)}`,
        dateKey,
        startedAt: acc.startDt.toISOString(),
        endedAt: effectiveEnd.toISOString(),
        durationSeconds,
        sportType: 'strength',
        title: acc.title,
        distanceMeters: acc.distanceMeters >= 50 ? Math.round(acc.distanceMeters) : undefined,
        sourcePackage: 'com.hevy',
        sourceProviderId: 'healthConnect',
      });
    }
    return workouts;
  }

  // 2. Generic / Strava / COROS summary CSV
  const dateCol = headers.findIndex((h) =>
    ['activity date', 'date', 'start date', 'started_at', 'start time', 'ngày', 'thời gian'].includes(h),
  );
  if (dateCol < 0) return [];

  const typeCol = headers.findIndex((h) =>
    ['activity type', 'sport', 'sport_type', 'type', 'workout type', 'loại'].includes(h),
  );
  const nameCol = headers.findIndex((h) =>
    ['activity name', 'name', 'title', 'workout name', 'tên'].includes(h),
  );
  const durCol = headers.findIndex((h) =>
    [
      'moving time',
      'elapsed time',
      'duration',
      'time',
      'total time',
      'duration_seconds',
      'thời lượng',
    ].includes(h),
  );
  const distCol = headers.findIndex((h) =>
    ['distance', 'distance (km)', 'distance_km', 'distance_m', 'total distance', 'quãng đường'].includes(h),
  );
  const calCol = headers.findIndex((h) =>
    ['calories', 'total calories', 'active calories', 'kcal'].includes(h),
  );

  const distHeader = distCol >= 0 ? headers[distCol] : '';
  const workouts: Workout[] = [];

  for (let r = 1; r < rows.length; r += 1) {
    const cells = rows[r];
    const startDt = parseFlexibleWorkoutDate(cells[dateCol] ?? '');
    if (!startDt) continue;

    const rawType = typeCol >= 0 ? (cells[typeCol] ?? '').trim() : '';
    const rawName = nameCol >= 0 ? (cells[nameCol] ?? '').trim() : '';
    const sportType = normalizeSportTypeFromText(`${rawType} ${rawName}`);
    const durationSeconds =
      durCol >= 0 ? Math.max(60, parseDurationToSeconds(cells[durCol] ?? '')) : 30 * 60;
    const endDt = new Date(startDt.getTime() + durationSeconds * 1000);

    let distanceMeters: number | undefined;
    if (distCol >= 0 && cells[distCol]) {
      const rawDist = Number(String(cells[distCol]).replace(/,/g, '.'));
      if (Number.isFinite(rawDist) && rawDist > 0) {
        const isMeters = distHeader.includes('_m') && !distHeader.includes('km');
        // Strava's "Distance" column can be km (e.g. 5.24) or meters depending on export column;
        // values < 200 on running/cycling without `_m` header are kilometres.
        distanceMeters = Math.round(
          isMeters || rawDist >= 300 ? rawDist : rawDist * 1000,
        );
      }
    }

    let caloriesKcal: number | undefined;
    if (calCol >= 0 && cells[calCol]) {
      const rawCal = Math.round(Number(String(cells[calCol]).replace(/,/g, '')));
      if (Number.isFinite(rawCal) && rawCal > 0) caloriesKcal = rawCal;
    }

    const dateKey = toLocalDateKey(startDt);
    const hhmm = `${String(startDt.getHours()).padStart(2, '0')}${String(startDt.getMinutes()).padStart(2, '0')}`;
    const isStrengthOnly = sportType === 'strength' && !distanceMeters;

    workouts.push({
      id: `import:csv:${dateKey}:${hhmm}:${slugifyId(rawName || rawType || sportType)}`,
      dateKey,
      startedAt: startDt.toISOString(),
      endedAt: endDt.toISOString(),
      durationSeconds,
      sportType,
      title: rawName || undefined,
      distanceMeters,
      caloriesKcal,
      sourcePackage: isStrengthOnly ? 'com.hevy' : 'com.yf.smart.coros',
      sourceProviderId: 'healthConnect',
    });
  }

  return workouts;
}

/** Parse COROS / Garmin Training Center XML (.tcx) workout files. */
export function parseTcxWorkouts(xmlText: string): Workout[] {
  const workouts: Workout[] = [];
  const activityRegex = /<Activity\b([^>]*)>([\s\S]*?)<\/Activity>/gi;
  let match: RegExpExecArray | null;

  while ((match = activityRegex.exec(xmlText)) !== null) {
    const attrs = match[1] ?? '';
    const body = match[2] ?? '';
    const sportAttr = attrs.match(/\bSport\s*=\s*["']([^"']+)["']/i)?.[1] ?? '';
    const idTag = body.match(/<Id>\s*([^<\s]+)\s*<\/Id>/i)?.[1] ?? '';
    const notesTag = body.match(/<Notes>([\s\S]*?)<\/Notes>/i)?.[1]?.trim() ?? '';

    let firstLapStart = '';
    let totalTimeSec = 0;
    let totalDistanceMeters = 0;
    let totalCalories = 0;

    const lapRegex = /<Lap\b([^>]*)>([\s\S]*?)<\/Lap>/gi;
    let lapMatch: RegExpExecArray | null;
    while ((lapMatch = lapRegex.exec(body)) !== null) {
      const lapAttrs = lapMatch[1] ?? '';
      const lapBody = lapMatch[2] ?? '';
      if (!firstLapStart) {
        firstLapStart = lapAttrs.match(/\bStartTime\s*=\s*["']([^"']+)["']/i)?.[1] ?? '';
      }
      const lapSec = Number(
        lapBody.match(/<TotalTimeSeconds>\s*([0-9.]+)\s*<\/TotalTimeSeconds>/i)?.[1] ?? 0,
      );
      const lapDist = Number(
        lapBody.match(/<DistanceMeters>\s*([0-9.]+)\s*<\/DistanceMeters>/i)?.[1] ?? 0,
      );
      const lapCal = Number(
        lapBody.match(/<Calories>\s*([0-9.]+)\s*<\/Calories>/i)?.[1] ?? 0,
      );
      if (Number.isFinite(lapSec)) totalTimeSec += lapSec;
      if (Number.isFinite(lapDist)) totalDistanceMeters += lapDist;
      if (Number.isFinite(lapCal)) totalCalories += lapCal;
    }

    const startDt = parseFlexibleWorkoutDate(firstLapStart || idTag);
    if (!startDt) continue;

    const durationSeconds = Math.max(60, Math.round(totalTimeSec || 1800));
    const endDt = new Date(startDt.getTime() + durationSeconds * 1000);
    const sportType = normalizeSportTypeFromText(`${sportAttr} ${notesTag}`);
    const dateKey = toLocalDateKey(startDt);
    const hhmm = `${String(startDt.getHours()).padStart(2, '0')}${String(startDt.getMinutes()).padStart(2, '0')}`;

    workouts.push({
      id: `import:coros:${dateKey}:${hhmm}:${sportType}`,
      dateKey,
      startedAt: startDt.toISOString(),
      endedAt: endDt.toISOString(),
      durationSeconds,
      sportType,
      title: notesTag || undefined,
      distanceMeters: totalDistanceMeters >= 50 ? Math.round(totalDistanceMeters) : undefined,
      caloriesKcal: totalCalories > 0 ? Math.round(totalCalories) : undefined,
      sourcePackage: 'com.yf.smart.coros',
      sourceProviderId: 'healthConnect',
    });
  }

  return workouts;
}

function mapFitSport(sport: number, subSport: number): string {
  switch (sport) {
    case 1:
      return 'running';
    case 2:
      return 'cycling';
    case 5:
      return 'swimming';
    case 10: // training
      return subSport === 26 ? 'hiit' : subSport === 43 || subSport === 14 ? 'mobility' : 'strength';
    case 11:
    case 17:
      return 'walking';
    case 4: // fitness_equipment
      if (subSport === 1) return 'running'; // treadmill
      if (subSport === 20) return 'strength';
      if (subSport === 3 || subSport === 8) return 'cycling';
      return 'strength';
    default:
      return 'other';
  }
}

/** Parse binary Garmin/ANT+/COROS .FIT files (extracting global message 18 = session). */
export function parseFitWorkouts(bytes: Uint8Array): Workout[] {
  const workouts: Workout[] = [];
  if (bytes.byteLength < 14) return workouts;

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let fileOffset = 0;

  while (fileOffset + 12 <= bytes.byteLength) {
    const headerSize = view.getUint8(fileOffset);
    if (headerSize < 12 || fileOffset + headerSize > bytes.byteLength) break;
    const sig = String.fromCharCode(
      view.getUint8(fileOffset + 8),
      view.getUint8(fileOffset + 9),
      view.getUint8(fileOffset + 10),
      view.getUint8(fileOffset + 11),
    );
    if (sig !== '.FIT') break;

    const dataSize = view.getUint32(fileOffset + 4, true);
    const dataEnd = Math.min(bytes.byteLength, fileOffset + headerSize + dataSize);
    let pos = fileOffset + headerSize;

    interface FitFieldDef {
      num: number;
      size: number;
      baseType: number;
    }
    interface FitMsgDef {
      littleEndian: boolean;
      globalMsgNum: number;
      fields: FitFieldDef[];
      totalBytes: number;
    }

    const localDefs = new Map<number, FitMsgDef>();
    let lastTimestamp = 0;

    while (pos < dataEnd) {
      const recordHeader = view.getUint8(pos);
      pos += 1;

      // Compressed timestamp header (bit 7 = 1)
      let localMsgType = 0;
      let isDefinition = false;
      let hasDeveloperData = false;

      if ((recordHeader & 0x80) !== 0) {
        localMsgType = (recordHeader >> 5) & 0x03;
        const timeOffset = recordHeader & 0x1f;
        lastTimestamp = (lastTimestamp & ~0x1f) + timeOffset;
        if (timeOffset < (lastTimestamp & 0x1f)) {
          lastTimestamp += 0x20;
        }
      } else {
        isDefinition = (recordHeader & 0x40) !== 0;
        hasDeveloperData = (recordHeader & 0x20) !== 0;
        localMsgType = recordHeader & 0x0f;
      }

      if (isDefinition) {
        if (pos + 5 > dataEnd) break;
        const arch = view.getUint8(pos + 1);
        const littleEndian = arch === 0;
        const globalMsgNum = view.getUint16(pos + 2, littleEndian);
        const numFields = view.getUint8(pos + 4);
        pos += 5;

        if (pos + numFields * 3 > dataEnd) break;
        const fields: FitFieldDef[] = [];
        let totalBytes = 0;
        for (let f = 0; f < numFields; f += 1) {
          const num = view.getUint8(pos);
          const size = view.getUint8(pos + 1);
          const baseType = view.getUint8(pos + 2);
          pos += 3;
          fields.push({ num, size, baseType });
          totalBytes += size;
        }

        if (hasDeveloperData) {
          if (pos + 1 > dataEnd) break;
          const numDevFields = view.getUint8(pos);
          pos += 1;
          if (pos + numDevFields * 3 > dataEnd) break;
          for (let df = 0; df < numDevFields; df += 1) {
            const devSize = view.getUint8(pos + 1);
            pos += 3;
            totalBytes += devSize;
          }
        }

        localDefs.set(localMsgType, {
          littleEndian,
          globalMsgNum,
          fields,
          totalBytes,
        });
        continue;
      }

      const def = localDefs.get(localMsgType);
      if (!def || pos + def.totalBytes > dataEnd) break;

      if (def.globalMsgNum === 18) {
        let fieldPos = pos;
        let startTimeFit: number | null = null;
        let endTimeFit: number | null = null;
        let elapsedMs: number | null = null;
        let timerMs: number | null = null;
        let distanceCm: number | null = null;
        let caloriesKcal: number | null = null;
        let sport = 0;
        let subSport = 0;

        const readUint = (p: number, size: number, le: boolean): number | null => {
          if (size === 1) {
            const v = view.getUint8(p);
            return v === 0xff ? null : v;
          }
          if (size === 2) {
            const v = view.getUint16(p, le);
            return v === 0xffff ? null : v;
          }
          if (size === 4) {
            const v = view.getUint32(p, le);
            return v === 0xffffffff ? null : v;
          }
          return null;
        };

        for (const f of def.fields) {
          if (f.num === 253) {
            const v = readUint(fieldPos, f.size, def.littleEndian);
            if (v !== null) {
              endTimeFit = v;
              lastTimestamp = v;
            }
          } else if (f.num === 2) {
            startTimeFit = readUint(fieldPos, f.size, def.littleEndian);
          } else if (f.num === 5) {
            sport = readUint(fieldPos, f.size, def.littleEndian) ?? 0;
          } else if (f.num === 6) {
            subSport = readUint(fieldPos, f.size, def.littleEndian) ?? 0;
          } else if (f.num === 7) {
            elapsedMs = readUint(fieldPos, f.size, def.littleEndian);
          } else if (f.num === 8) {
            timerMs = readUint(fieldPos, f.size, def.littleEndian);
          } else if (f.num === 9) {
            distanceCm = readUint(fieldPos, f.size, def.littleEndian);
          } else if (f.num === 11) {
            caloriesKcal = readUint(fieldPos, f.size, def.littleEndian);
          }
          fieldPos += f.size;
        }

        const rawDurationSec =
          timerMs !== null && timerMs > 0
            ? Math.round(timerMs / 1000)
            : elapsedMs !== null && elapsedMs > 0
              ? Math.round(elapsedMs / 1000)
              : startTimeFit !== null && endTimeFit !== null && endTimeFit > startTimeFit
                ? endTimeFit - startTimeFit
                : 0;

        const effectiveStartFit =
          startTimeFit ??
          (endTimeFit !== null && rawDurationSec > 0 ? endTimeFit - rawDurationSec : lastTimestamp || null);

        if (effectiveStartFit !== null && effectiveStartFit > 0) {
          const durationSeconds = Math.max(60, rawDurationSec || 1800);
          const startDt = new Date(FIT_EPOCH_OFFSET_MS + effectiveStartFit * 1000);
          const endDt = new Date(startDt.getTime() + durationSeconds * 1000);
          const sportType = mapFitSport(sport, subSport);
          const dateKey = toLocalDateKey(startDt);
          const hhmm = `${String(startDt.getHours()).padStart(2, '0')}${String(startDt.getMinutes()).padStart(2, '0')}`;
          const distanceMeters =
            distanceCm !== null && distanceCm >= 5000 ? Math.round(distanceCm / 100) : undefined;

          workouts.push({
            id: `import:coros:${dateKey}:${hhmm}:${sportType}`,
            dateKey,
            startedAt: startDt.toISOString(),
            endedAt: endDt.toISOString(),
            durationSeconds,
            sportType,
            distanceMeters,
            caloriesKcal: caloriesKcal !== null && caloriesKcal > 0 ? caloriesKcal : undefined,
            sourcePackage: 'com.yf.smart.coros',
            sourceProviderId: 'healthConnect',
          });
        }
      }

      pos += def.totalBytes;
    }

    // Advance past optional 2-byte CRC to support chained FIT files
    fileOffset = dataEnd + 2;
  }

  return workouts;
}

async function inflateRawDeflate(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Trình duyệt không hỗ trợ giải nén file .zip.');
  }
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  const copy = new Uint8Array(compressed.byteLength);
  copy.set(compressed);
  void writer.write(copy).then(() => writer.close());
  const ab = await new Response(ds.readable).arrayBuffer();
  return new Uint8Array(ab);
}

/** Extract .csv / .tcx / .fit files from a standard .zip archive (e.g. COROS Training Hub export). */
export async function unpackWorkoutZipEntries(zipBytes: Uint8Array): Promise<WorkoutImportFileInput[]> {
  const results: WorkoutImportFileInput[] = [];
  if (zipBytes.byteLength < 22) return results;

  const view = new DataView(zipBytes.buffer, zipBytes.byteOffset, zipBytes.byteLength);
  const maxCommentScan = Math.max(0, zipBytes.byteLength - 65557);
  let eocdOffset = -1;
  for (let i = zipBytes.byteLength - 22; i >= maxCommentScan; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) return results;

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  let cdPos = view.getUint32(eocdOffset + 16, true);
  const decoder = new TextDecoder('utf-8');

  for (let idx = 0; idx < totalEntries && cdPos + 46 <= zipBytes.byteLength; idx += 1) {
    if (view.getUint32(cdPos, true) !== 0x02014b50) break;

    const method = view.getUint16(cdPos + 10, true);
    const compSize = view.getUint32(cdPos + 20, true);
    const nameLen = view.getUint16(cdPos + 28, true);
    const extraLen = view.getUint16(cdPos + 30, true);
    const commentLen = view.getUint16(cdPos + 32, true);
    const localHeaderOffset = view.getUint32(cdPos + 42, true);

    const entryName = decoder.decode(
      zipBytes.subarray(cdPos + 46, Math.min(zipBytes.byteLength, cdPos + 46 + nameLen)),
    );
    cdPos += 46 + nameLen + extraLen + commentLen;

    const lower = entryName.toLowerCase();
    if (
      lower.endsWith('/') ||
      lower.includes('__macosx') ||
      baseName(lower).startsWith('.') ||
      (!lower.endsWith('.csv') && !lower.endsWith('.tcx') && !lower.endsWith('.fit') && !lower.endsWith('.gz'))
    ) {
      continue;
    }

    if (localHeaderOffset + 30 > zipBytes.byteLength) continue;
    if (view.getUint32(localHeaderOffset, true) !== 0x04034b50) continue;

    const lfNameLen = view.getUint16(localHeaderOffset + 26, true);
    const lfExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + lfNameLen + lfExtraLen;
    if (dataStart + compSize > zipBytes.byteLength) continue;

    const rawSlice = zipBytes.subarray(dataStart, dataStart + compSize);
    let fileBytes: Uint8Array | null = null;
    if (method === 0) {
      fileBytes = rawSlice;
    } else if (method === 8) {
      fileBytes = await inflateRawDeflate(rawSlice);
    }

    if (!fileBytes) continue;

    if (lower.endsWith('.gz') && typeof DecompressionStream !== 'undefined') {
      try {
        const ds = new DecompressionStream('gzip');
        const writer = ds.writable.getWriter();
        const copy = new Uint8Array(fileBytes.byteLength);
        copy.set(fileBytes);
        void writer.write(copy).then(() => writer.close());
        fileBytes = new Uint8Array(await new Response(ds.readable).arrayBuffer());
        results.push({ name: entryName.replace(/\.gz$/i, ''), bytes: fileBytes });
      } catch {
        // Skip corrupt .gz entry
      }
    } else {
      results.push({ name: entryName, bytes: fileBytes });
    }
  }

  return results;
}

function baseName(filePath: string): string {
  const parts = filePath.split(/[\\/]/);
  return parts[parts.length - 1] || filePath;
}

/** Parse one or more Hevy .csv, COROS .tcx / .fit, or .zip archives into deduplicated Workouts. */
export async function parseWorkoutHistoryFiles(
  inputs: WorkoutImportFileInput[],
): Promise<WorkoutHistoryImportResult> {
  const expanded: WorkoutImportFileInput[] = [];
  for (const item of inputs) {
    const lower = item.name.toLowerCase();
    if (lower.endsWith('.zip')) {
      const unpacked = await unpackWorkoutZipEntries(item.bytes);
      expanded.push(...unpacked);
    } else if (lower.endsWith('.gz') && typeof DecompressionStream !== 'undefined') {
      const ds = new DecompressionStream('gzip');
      const writer = ds.writable.getWriter();
      const copy = new Uint8Array(item.bytes.byteLength);
      copy.set(item.bytes);
      void writer.write(copy).then(() => writer.close());
      const gunzipped = new Uint8Array(await new Response(ds.readable).arrayBuffer());
      expanded.push({ name: item.name.replace(/\.gz$/i, ''), bytes: gunzipped });
    } else {
      expanded.push(item);
    }
  }

  const decoder = new TextDecoder('utf-8');
  const rawWorkouts: Workout[] = [];
  let processedFiles = 0;

  for (const file of expanded) {
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.fit')) {
      const parsed = parseFitWorkouts(file.bytes);
      if (parsed.length > 0) processedFiles += 1;
      rawWorkouts.push(...parsed);
    } else if (lower.endsWith('.tcx')) {
      const parsed = parseTcxWorkouts(decoder.decode(file.bytes));
      if (parsed.length > 0) processedFiles += 1;
      rawWorkouts.push(...parsed);
    } else if (lower.endsWith('.csv')) {
      const parsed = parseCsvWorkouts(decoder.decode(file.bytes));
      if (parsed.length > 0) processedFiles += 1;
      rawWorkouts.push(...parsed);
    }
  }

  const workouts = deduplicateWorkouts(rawWorkouts);
  let hevyCount = 0;
  let corosCount = 0;
  let otherCount = 0;
  let minDateKey: string | null = null;
  let maxDateKey: string | null = null;

  for (const w of workouts) {
    if (w.sourcePackage === 'com.hevy') hevyCount += 1;
    else if (w.sourcePackage === 'com.yf.smart.coros') corosCount += 1;
    else otherCount += 1;

    if (!minDateKey || w.dateKey < minDateKey) minDateKey = w.dateKey;
    if (!maxDateKey || w.dateKey > maxDateKey) maxDateKey = w.dateKey;
  }

  return {
    workouts,
    hevyCount,
    corosCount,
    otherCount,
    minDateKey,
    maxDateKey,
    processedFiles,
  };
}

export async function parseBrowserWorkoutHistoryFiles(
  files: FileList | File[],
): Promise<WorkoutHistoryImportResult> {
  const list = Array.from(files);
  const inputs: WorkoutImportFileInput[] = await Promise.all(
    list.map(async (f) => ({
      name: f.name,
      bytes: new Uint8Array(await f.arrayBuffer()),
    })),
  );
  return parseWorkoutHistoryFiles(inputs);
}
