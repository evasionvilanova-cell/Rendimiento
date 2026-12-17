import { getActivities, getWellness, hasApiKey, type Activity, type Wellness } from './intervals';
import { getJSON, putJSON } from './store';
import { addDays, todayISO } from './dates';
import { demoData } from './demo';

// Hoja de control semanal para el entrenador (Bernat).
// Una fila por día, de lunes a domingo, con lo que pide su Excel.

export type HojaRow = {
  date: string;
  fc: number | null; // pulso en reposo
  peso: number | null;
  secs: number | null; // tiempo de entrenamiento
  km: number | null;
  fcMax: number | null;
  fcMed: number | null;
  wm: number | null; // NP (vatios normalizados)
  tss: number | null;
  obs: string;
};

export type HojaWeek = {
  monday: string;
  sunday: string;
  temporada: number;
  mes: string;
  semana: number;
  rows: HojaRow[];
  demo: boolean;
  edited: boolean;
  sentAt?: string | null;
};

// Lo que cambias a mano se guarda en tu intervals.icu (fecha libre 2001-01-05), por semana.
const STORE = '2001-01-05';
type Saved = Record<string, HojaRow[]>;

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

export function mondayOf(iso: string): string {
  const dow = (new Date(iso + 'T12:00:00Z').getUTCDay() + 6) % 7;
  return addDays(iso, -dow);
}

/** Cabecera como la rellena Ton: la temporada empieza en noviembre (nov 2026 = temporada 2027). */
export function header(monday: string) {
  const [y, m, d] = monday.split('-').map(Number);
  return { temporada: m >= 11 ? y + 1 : y, mes: MESES[m - 1], semana: Math.ceil(d / 7) };
}

const round = (n: number, dec = 0) => Math.round(n * 10 ** dec) / 10 ** dec;
const dur = (s: number) => {
  const m = Math.round(s / 60);
  return m >= 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}'` : `${m}'`;
};

function obsFor(acts: Activity[], w?: Wellness): string {
  const parts = acts.map((a) => {
    const bits = [a.name || a.type || 'Entreno', dur(a.moving_time || 0)];
    if (a.distance) bits.push(`${round(a.distance / 1000, 1)} km`);
    if (a.total_elevation_gain) bits.push(`+${Math.round(a.total_elevation_gain)} m`);
    const temp = (a as Activity & { average_temp?: number | null }).average_temp;
    if (temp != null) bits.push(`${Math.round(temp)} ºC`);
    if (a.icu_rpe) bits.push(`RPE ${a.icu_rpe}`);
    return bits.join(' · ');
  });
  // Notas del check-in de la mañana (si no son datos internos de la app)
  const c = w?.comments?.trim();
  if (c && !c.startsWith('{') && !c.startsWith('[')) parts.push(c);
  if (!acts.length && !parts.length) return 'Descanso';
  return parts.join('. ');
}

export function buildRows(monday: string, wellness: Wellness[], activities: Activity[]): HojaRow[] {
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(monday, i);
    const w = wellness.find((x) => x.id === date);
    const acts = activities.filter((a) => a.start_date_local.slice(0, 10) === date && (a.moving_time || 0) > 0);
    const secs = acts.reduce((s, a) => s + (a.moving_time || 0), 0);
    const km = acts.reduce((s, a) => s + (a.distance || 0), 0) / 1000;
    const tss = acts.reduce((s, a) => s + (a.icu_training_load || 0), 0);
    const maxes = acts.map((a) => a.max_heartrate).filter((x): x is number => !!x);
    // Medias ponderadas por tiempo si hay más de un entreno ese día
    const hrActs = acts.filter((a) => a.average_heartrate);
    const hrT = hrActs.reduce((s, a) => s + (a.moving_time || 0), 0);
    const fcMed = hrT ? hrActs.reduce((s, a) => s + (a.average_heartrate || 0) * (a.moving_time || 0), 0) / hrT : null;
    const npActs = acts.filter((a) => a.icu_weighted_avg_watts);
    const npT = npActs.reduce((s, a) => s + (a.moving_time || 0), 0);
    const wm = npT ? Math.pow(npActs.reduce((s, a) => s + Math.pow(a.icu_weighted_avg_watts || 0, 4) * (a.moving_time || 0), 0) / npT, 0.25) : null;
    return {
      date,
      fc: w?.restingHR ?? null,
      peso: w?.weight != null ? round(w.weight, 1) : null,
      secs: secs || null,
      km: km ? round(km, 2) : null,
      fcMax: maxes.length ? Math.max(...maxes) : null,
      fcMed: fcMed != null ? Math.round(fcMed) : null,
      wm: wm != null ? Math.round(wm) : null,
      tss: tss ? Math.round(tss) : null,
      obs: date > todayISO() ? '' : obsFor(acts, w),
    };
  });
}

export async function loadHoja(monday: string): Promise<HojaWeek> {
  const sunday = addDays(monday, 6);
  const h = header(monday);
  if (!hasApiKey()) {
    const d = demoData(todayISO());
    return { monday, sunday, ...h, rows: buildRows(monday, d.wellness, d.activities), demo: true, edited: false };
  }
  const [w, a, saved, sentAt] = await Promise.all([getWellness(monday, sunday), getActivities(monday, sunday), getJSON<Saved>(STORE), getSent(monday)]);
  const rows = buildRows(monday, w, a);
  const prev = saved?.[monday];
  if (prev) {
    // Lo que editaste a mano manda sobre lo automático
    for (const r of rows) {
      const p = prev.find((x) => x.date === r.date);
      if (p) Object.assign(r, p);
    }
  }
  return { monday, sunday, ...h, rows, demo: false, edited: Boolean(prev), sentAt };
}

export async function saveHoja(monday: string, rows: HojaRow[]) {
  const saved = (await getJSON<Saved>(STORE)) || {};
  saved[monday] = rows;
  const keep = Object.keys(saved).sort().slice(-10); // últimas 10 semanas
  await putJSON(STORE, Object.fromEntries(keep.map((k) => [k, saved[k]])));
}

export async function resetHoja(monday: string) {
  const saved = (await getJSON<Saved>(STORE)) || {};
  delete saved[monday];
  await putJSON(STORE, saved);
}

/** Pesos escritos a mano en la hoja de control (fecha → kg). */
export async function savedPesos(): Promise<Record<string, number>> {
  const saved = (await getJSON<Saved>(STORE)) || {};
  const out: Record<string, number> = {};
  Object.values(saved).forEach((rows) => rows.forEach((r) => {
    if (r.peso != null && Number(r.peso) > 0) out[r.date] = Number(r.peso);
  }));
  return out;
}

/** Si la semana tiene cambios guardados a mano, actualiza también ahí el peso del día. */
export async function setSavedPeso(date: string, kg: number) {
  const saved = await getJSON<Saved>(STORE);
  const monday = mondayOf(date);
  const row = saved?.[monday]?.find((r) => r.date === date);
  if (!saved || !row) return;
  row.peso = kg;
  await putJSON(STORE, saved);
}

// Cuándo se envió cada semana a Bernat (fecha libre 2001-01-06)
const SENT = '2001-01-06';
export async function getSent(monday: string): Promise<string | null> {
  return ((await getJSON<Record<string, string>>(SENT)) || {})[monday] || null;
}
export async function markSent(monday: string) {
  const all = (await getJSON<Record<string, string>>(SENT)) || {};
  all[monday] = new Date().toISOString();
  const keep = Object.keys(all).sort().slice(-20);
  await putJSON(SENT, Object.fromEntries(keep.map((k) => [k, all[k]])));
}
