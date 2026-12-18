import { getProfile } from './profile';
import type { AppData } from './data';
import { hm } from './dates';

export type PautiaDay = {
  fecha: string;
  menu: string;
  tipo: { id: string; nombre: string } | null;
  entreno: string;
  comidas: Record<string, { nombre: string; ingredientes: string[]; macros: { p?: number; h?: number; g?: number; kcal?: number } | null }>;
  generado: boolean;
  enlace: string;
  tipos?: { id: string; nombre: string; descripcion?: string; comidas: PautiaDay['comidas'] }[];
  elegido?: string; // por qué se ha elegido este tipo de día (cuando lo elige Rendimiento)
};

export const MEALS: [string, string][] = [
  ['desayuno', 'Desayuno'],
  ['media', 'Media mañana'],
  ['comida', 'Comida'],
  ['merienda', 'Merienda'],
  ['cena', 'Cena'],
];

/** Lee el menú de hoy de Pautia con el enlace privado guardado en tu ficha. */
export async function getPautiaToday(data?: AppData): Promise<PautiaDay | null> {
  const d = await fetchPautia();
  if (!d || !data || (d.tipo && Object.keys(d.comidas).length) || !d.tipos?.length) return d;
  // La semana no está hecha en Pautia: se elige el tipo de día según el entreno de hoy
  const pick = await chooseTipo(d, data);
  const t = d.tipos.find((x) => x.id === pick.id) || d.tipos[0];
  return { ...d, tipo: { id: t.id, nombre: t.nombre }, comidas: t.comidas, elegido: pick.why };
}


// Elige el tipo de día de la pauta según el entreno, sin gastar preguntas de la IA:
// se puntúa cada tipo por palabras clave (gym, rodaje, Z2, recovery…) y por la duración.
async function chooseTipo(d: PautiaDay, data: AppData): Promise<{ id: string; why: string }> {
  const today = data.today;
  const plan = data.planned.map((e) => ({ name: `${e.name || ''} ${e.type || ''} ${e.description || ''}`, secs: e.moving_time || 0 }));
  const done = data.activities.filter((a) => a.start_date_local.slice(0, 10) === today).map((a) => ({ name: `${a.name || ''} ${a.type || ''}`, secs: a.moving_time || 0 }));
  const all = [...plan, ...done];
  const text = all.map((x) => x.name).join(' ').toLowerCase();
  const gym = /gym|fuerza|for[çc]a|musculaci|weight|strength|gimn/.test(text);
  const endurance = all.filter((x) => !/gym|fuerza|for[çc]a|musculaci|weight|strength|gimn/i.test(x.name));
  const hours = Math.max(0, ...endurance.map((x) => x.secs / 3600));
  const ride = /ride|bici|rodillo|ciclis|z2|rodaje|bike/.test(text);
  const tipos = d.tipos || [];
  const score = (n: string) => {
    const t = n.toLowerCase();
    let s = 0;
    const tGym = /gym|fuerza|for[çc]a/.test(t);
    const tRide = /rodaje|bici|z2|ride|rodillo/.test(t);
    const tRec = /recovery|recup|creuat|cruzado|descanso|suave/.test(t);
    if (!all.length) return tRec ? 10 : 0;
    if (gym && tGym) s += 5;
    if (gym && !tGym) s -= 3;
    if (!gym && tGym) s -= 5;
    if (gym && /sin bici|sense bici/.test(t)) s += endurance.length && ride ? -4 : 4;
    if (gym && tRide && endurance.length && ride) s += 4;
    // Tramos de horas en el nombre, p. ej. "Z2 2 h - 2 h 30" o "Z2 2 h 30 - 3 h 30"
    const nums = [...t.matchAll(/(\d+)\s*h(?:\s*(\d+))?/g)].map((m) => Number(m[1]) + (m[2] ? Number(m[2]) / 60 : 0));
    if (nums.length >= 2 && endurance.length) s += hours >= nums[0] - 0.25 && hours <= nums[1] + 0.25 ? 6 : -2;
    if (tRec && !gym) s += hours < 1.75 ? 5 : -3;
    return s;
  };
  if (!tipos.length) return { id: '', why: '' };
  const best = [...tipos].sort((a, b) => score(b.nombre) - score(a.nombre))[0];
  const why = all.length ? `Según tu entreno de hoy (${all.map((x) => x.name.split(' ').slice(0, 4).join(' ')).join(' + ')}${hours ? `, ${hm(Math.round(hours * 3600))}` : ''}).` : 'Hoy no tienes entreno: día suave.';
  return { id: best.id, why };
}

async function fetchPautia(): Promise<PautiaDay | null> {
  const p = await getProfile();
  const link = p.pautia?.trim();
  if (!link || !/^https:\/\/[^\s]+\/api\/hoy\?id=[A-Za-z0-9]+&k=[A-Za-z0-9]+$/.test(link)) return null;
  try {
    const res = await fetch(link, { cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as PautiaDay;
  } catch {
    return null;
  }
}

export function pautiaText(d: PautiaDay | null) {
  if (!d) return 'Sin menú de Pautia conectado.';
  const meals = MEALS.filter(([k]) => d.comidas[k]).map(([k, l]) => {
    const c = d.comidas[k];
    const m = c.macros ? ` (P ${c.macros.p ?? '-'} · HC ${c.macros.h ?? '-'} · G ${c.macros.g ?? '-'} g)` : '';
    return `${l}: ${c.nombre}${m}`;
  });
  return `Tipo de día según la pauta del nutricionista: ${d.tipo?.nombre || 'sin asignar'}${d.elegido ? ` (elegido por la app según el entreno: ${d.elegido})` : ''}${d.entreno ? ` (entreno anotado: ${d.entreno})` : ''}.\n${meals.join('\n') || 'Sin comidas para hoy.'}`;
}
