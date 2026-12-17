import { NextResponse } from 'next/server';
import { isAuthed } from '@/lib/auth';
import { getWellness, hasApiKey } from '@/lib/intervals';
import { addDays, todayISO } from '@/lib/dates';
import { sendWeights } from '@/lib/pesosheet';
import { savedPesos } from '@/lib/hoja';

// Pasa a la hoja de peso todos los pesos de las últimas semanas que hay en intervals.icu
export async function POST() {
  if (!(await isAuthed())) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  if (!hasApiKey()) return NextResponse.json({ error: 'Sin datos de intervals.icu' }, { status: 400 });
  const today = todayISO();
  const w = await getWellness(addDays(today, -60), today);
  // Pesos de Garmin/la app, y por encima los que escribiste a mano en la hoja de Bernat
  const map: Record<string, number> = {};
  w.forEach((x) => {
    if (x.weight && x.weight > 0) map[x.id] = Math.round(x.weight * 100) / 100;
  });
  Object.assign(map, await savedPesos());
  const pesos = Object.entries(map).sort().map(([fecha, peso]) => ({ fecha, peso }));
  const r = await sendWeights(pesos);
  if (!r) return NextResponse.json({ error: 'La hoja de peso no está conectada (Coach IA → Tu ficha).' }, { status: 400 });
  return NextResponse.json(r, { status: r.ok ? 200 : 502 });
}
