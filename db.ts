import * as SQLite from 'expo-sqlite';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { analyze, P } from './geo';

const db = SQLite.openDatabaseSync('stride.db');
db.execSync(`PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS runs(id INTEGER PRIMARY KEY, start INTEGER, end INTEGER, pausedMs INTEGER DEFAULT 0, pausedAt INTEGER, seg INTEGER DEFAULT 0, dist REAL DEFAULT 0, ms INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS points(run INTEGER, lat REAL, lon REAL, t INTEGER, acc REAL, seg INTEGER);
CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY, v TEXT);`);

export type Run = { id: number; start: number; end: number | null; pausedMs: number; pausedAt: number | null; seg: number; dist: number; ms: number };
export const active = () => db.getFirstSync<Run>('SELECT * FROM runs WHERE end IS NULL');
export const history = () => db.getAllSync<Run>('SELECT * FROM runs WHERE end IS NOT NULL ORDER BY start DESC');
export const points = (id: number) => db.getAllSync<P>('SELECT * FROM points WHERE run=? ORDER BY t', id);
export const get = (k: string, d: string) => db.getFirstSync<{ v: string }>('SELECT v FROM settings WHERE k=?', k)?.v ?? d;
export const set = (k: string, v: string) => db.runSync('INSERT OR REPLACE INTO settings VALUES(?,?)', k, v);
export const elapsed = (r: Run) => (r.pausedAt ?? Date.now()) - r.start - r.pausedMs;

const TASK = 'stride-gps';
TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
  const r = active();
  if (error || !r || r.pausedAt) return;
  for (const l of data.locations)
    if (l.timestamp >= r.start)
      db.runSync('INSERT INTO points VALUES(?,?,?,?,?,?)', r.id, l.coords.latitude, l.coords.longitude, l.timestamp, l.coords.accuracy ?? 999, r.seg);
});

export async function track() {
  if (await Location.hasStartedLocationUpdatesAsync(TASK)) return;
  await Location.startLocationUpdatesAsync(TASK, {
    accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 0,
    foregroundService: { notificationTitle: 'STRIDE', notificationBody: 'Corrida em andamento', notificationColor: '#090E19' },
  });
}
async function untrack() {
  if (await Location.hasStartedLocationUpdatesAsync(TASK)) await Location.stopLocationUpdatesAsync(TASK);
}
export async function start() {
  if (!(await Location.requestForegroundPermissionsAsync()).granted) throw new Error('Permita a localização precisa nas configurações do Android.');
  if (!(await Location.hasServicesEnabledAsync())) throw new Error('Ative o GPS do aparelho.');
  db.runSync('INSERT INTO runs(start) VALUES(?)', Date.now());
  try { await track(); } catch (e) { db.runSync('DELETE FROM runs WHERE end IS NULL'); throw e; }
}
export function toggle(r: Run) {
  if (r.pausedAt) db.runSync('UPDATE runs SET pausedMs=pausedMs+?, pausedAt=NULL, seg=seg+1 WHERE id=?', Date.now() - r.pausedAt, r.id);
  else db.runSync('UPDATE runs SET pausedAt=? WHERE id=?', Date.now(), r.id);
}
export async function finish(r: Run) {
  db.runSync('UPDATE runs SET end=?, dist=?, ms=? WHERE id=?', Date.now(), analyze(points(r.id)).dist, elapsed(r), r.id);
  await untrack();
}
