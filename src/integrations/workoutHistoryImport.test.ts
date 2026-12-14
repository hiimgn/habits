import assert from 'node:assert/strict';
import test from 'node:test';
import zlib from 'node:zlib';
import { reconcileHealthConnectEntries } from './healthConnectEngine';
import {
  parseCsvWorkouts,
  parseFitWorkouts,
  parseTcxWorkouts,
  parseWorkoutHistoryFiles,
} from './workoutHistoryImport';
import type { Habit } from '../types/habit';

function buildMinimalCorosFitFile(params: {
  startUnixSec: number;
  durationSec: number;
  distanceMeters: number;
  caloriesKcal: number;
  sport: number;
}): Uint8Array {
  const FIT_EPOCH_UNIX_SEC = Math.floor(Date.UTC(1989, 11, 31, 0, 0, 0) / 1000);
  const startFit = params.startUnixSec - FIT_EPOCH_UNIX_SEC;
  const endFit = startFit + params.durationSec;

  // Definition message (local 0 -> global 18 = session, 6 fields)
  // Fields: 253 (4B), 2 (4B), 7 (4B), 8 (4B), 9 (4B), 11 (2B), 5 (1B) => 23 bytes data
  const defBytes = [
    0x40, // definition header, local msg 0
    0x00, // reserved
    0x00, // little-endian
    18, 0, // global msg 18 (session)
    7, // 7 fields
    253, 4, 0x86,
    2, 4, 0x86,
    7, 4, 0x86,
    8, 4, 0x86,
    9, 4, 0x86,
    11, 2, 0x84,
    5, 1, 0x00,
  ];

  const dataBuf = new ArrayBuffer(1 + 23);
  const dv = new DataView(dataBuf);
  dv.setUint8(0, 0x00); // data header, local msg 0
  dv.setUint32(1, endFit, true);
  dv.setUint32(5, startFit, true);
  dv.setUint32(9, params.durationSec * 1000, true);
  dv.setUint32(13, params.durationSec * 1000, true);
  dv.setUint32(17, Math.round(params.distanceMeters * 100), true);
  dv.setUint16(21, params.caloriesKcal, true);
  dv.setUint8(23, params.sport);

  const payloadLen = defBytes.length + dataBuf.byteLength;
  const out = new Uint8Array(14 + payloadLen + 2);
  const hv = new DataView(out.buffer);
  hv.setUint8(0, 14); // 14-byte header
  hv.setUint8(1, 0x20);
  hv.setUint16(2, 2100, true);
  hv.setUint32(4, payloadLen, true);
  out[8] = '.'.charCodeAt(0);
  out[9] = 'F'.charCodeAt(0);
  out[10] = 'I'.charCodeAt(0);
  out[11] = 'T'.charCodeAt(0);
  out.set(defBytes, 14);
  out.set(new Uint8Array(dataBuf), 14 + defBytes.length);
  return out;
}

function buildSingleEntryZip(entryName: string, rawContent: Uint8Array): Uint8Array {
  const nameBytes = new TextEncoder().encode(entryName);
  const compressed = zlib.deflateRawSync(rawContent);

  const localHeaderLen = 30 + nameBytes.length;
  const cdLen = 46 + nameBytes.length;
  const eocdLen = 22;
  const out = new Uint8Array(localHeaderLen + compressed.length + cdLen + eocdLen);
  const dv = new DataView(out.buffer);

  // Local file header
  dv.setUint32(0, 0x04034b50, true);
  dv.setUint16(4, 20, true);
  dv.setUint16(8, 8, true); // method 8 = deflate
  dv.setUint32(18, compressed.length, true);
  dv.setUint32(22, rawContent.length, true);
  dv.setUint16(26, nameBytes.length, true);
  out.set(nameBytes, 30);
  out.set(compressed, localHeaderLen);

  // Central directory
  const cdOffset = localHeaderLen + compressed.length;
  dv.setUint32(cdOffset, 0x02014b50, true);
  dv.setUint16(cdOffset + 4, 20, true);
  dv.setUint16(cdOffset + 6, 20, true);
  dv.setUint16(cdOffset + 10, 8, true);
  dv.setUint32(cdOffset + 20, compressed.length, true);
  dv.setUint32(cdOffset + 24, rawContent.length, true);
  dv.setUint16(cdOffset + 28, nameBytes.length, true);
  dv.setUint32(cdOffset + 42, 0, true);
  out.set(nameBytes, cdOffset + 46);

  // EOCD
  const eocdOffset = cdOffset + cdLen;
  dv.setUint32(eocdOffset, 0x06054b50, true);
  dv.setUint16(eocdOffset + 8, 1, true);
  dv.setUint16(eocdOffset + 10, 1, true);
  dv.setUint32(eocdOffset + 12, cdLen, true);
  dv.setUint32(eocdOffset + 16, cdOffset, true);
  return out;
}

test('parseCsvWorkouts groups multi-set Hevy CSV rows into unique strength sessions', () => {
  const hevyCsv = [
    '"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"',
    '"Ngày Kéo","19 Oct 2026, 17:30","19 Oct 2026, 18:25","","Deadlift","","",0,"normal",120,5,,,8',
    '"Ngày Kéo","19 Oct 2026, 17:30","19 Oct 2026, 18:25","","Pull Up","","",1,"normal",0,10,,,9',
    '"Ngày Chân","21 Oct 2026, 18:00","21 Oct 2026, 19:05","Tập nặng, nghỉ 3 phút","Squat","","",0,"normal",100,6,,,8.5',
  ].join('\n');

  const workouts = parseCsvWorkouts(hevyCsv);
  assert.equal(workouts.length, 2);
  assert.equal(workouts[0].title, 'Ngày Kéo');
  assert.equal(workouts[0].durationSeconds, 55 * 60);
  assert.equal(workouts[0].sourcePackage, 'com.hevy');
  assert.equal(workouts[0].sportType, 'strength');
  assert.equal(workouts[1].title, 'Ngày Chân');
  assert.equal(workouts[1].durationSeconds, 65 * 60);
});

test('parseTcxWorkouts, parseFitWorkouts, and .zip archive import COROS workouts and reconcile into yearly habit history', async () => {
  const tcxXml = `<?xml version="1.0" encoding="UTF-8"?>
  <TrainingCenterDatabase>
    <Activities>
      <Activity Sport="Running">
        <Id>2026-08-15T06:00:00Z</Id>
        <Lap StartTime="2026-08-15T06:00:00Z">
          <TotalTimeSeconds>1920</TotalTimeSeconds>
          <DistanceMeters>5420</DistanceMeters>
          <Calories>380</Calories>
        </Lap>
      </Activity>
    </Activities>
  </TrainingCenterDatabase>`;

  const tcxWorkouts = parseTcxWorkouts(tcxXml);
  assert.equal(tcxWorkouts.length, 1);
  assert.equal(tcxWorkouts[0].sportType, 'running');
  assert.equal(tcxWorkouts[0].distanceMeters, 5420);
  assert.equal(tcxWorkouts[0].durationSeconds, 1920);

  const fitBytes = buildMinimalCorosFitFile({
    startUnixSec: Math.floor(new Date('2026-09-10T10:00:00Z').getTime() / 1000),
    durationSec: 2400,
    distanceMeters: 7150,
    caloriesKcal: 490,
    sport: 1, // running
  });
  const fitWorkouts = parseFitWorkouts(fitBytes);
  assert.equal(fitWorkouts.length, 1);
  assert.equal(fitWorkouts[0].sportType, 'running');
  assert.equal(fitWorkouts[0].distanceMeters, 7150);
  assert.equal(fitWorkouts[0].caloriesKcal, 490);

  const zipBytes = buildSingleEntryZip('coros_export/run_2026_09_10.fit', fitBytes);
  const hevyBytes = new TextEncoder().encode(
    [
      '"title","start_time","end_time","exercise_title","set_index"',
      '"Push","10 Sep 2026, 18:00","10 Sep 2026, 18:50","Bench Press",0',
    ].join('\n'),
  );

  const imported = await parseWorkoutHistoryFiles([
    { name: 'coros_activities.zip', bytes: zipBytes },
    { name: 'workout_data.csv', bytes: hevyBytes },
  ]);
  assert.equal(imported.workouts.length, 2);
  assert.equal(imported.corosCount, 1);
  assert.equal(imported.hevyCount, 1);

  const exerciseHabit: Habit = {
    id: 'h-ex',
    name: 'Tập thể dục',
    type: 'count',
    section: 'daily',
    target: 1,
    unit: 'lần',
    weeklyDays: [0, 1, 2, 3, 4, 5, 6],
    quitStartedAt: null,
    healthAutoSource: 'workout_any',
    sortOrder: 0,
    archived: false,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    deletedAt: null,
  };

  const reconciled = reconcileHealthConnectEntries({
    habits: [exerciseHabit],
    existingEntries: [],
    data: { workouts: imported.workouts, daily: [], sleep: [], stress: [] },
    nowIso: '2026-12-14T07:00:00.000Z',
    lang: 'vi',
  });
  assert.equal(reconciled.entriesToUpsert.length, 1); // Both were on 2026-09-10 -> combined note!
  assert.ok(reconciled.entriesToUpsert[0].note.includes('COROS'));
  assert.ok(reconciled.entriesToUpsert[0].note.includes('Hevy'));
});
