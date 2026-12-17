import { NextResponse } from 'next/server';
import { isAuthed } from '@/lib/auth';
import { getWellness, hasApiKey } from '@/lib/intervals';
import { addDays, todayISO } from '@/lib/dates';
import { sendWeights } from '@/lib/pesosheet';

// Pasa a la hoja de peso todos los pesos de las últimas semanas que hay en intervals.icu
export async function POST() {
  if (!(await isAuthed())) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  if (!hasApiKey()) return NextResponse.json({ error: 'Sin datos de intervals.icu' }, { status: 400 });
  const today = todayISO();
  const w = await getWellness(addDays(today, -60), today);
  const pesos = w.filter((x) => x.weight && x.weight > 0).map((x) => ({ fecha: x.id, peso: Math.round((x.weight as number) * 100) / 100 }));
  const r = await sendWeights(pesos);
  if (!r) return NextResponse.json({ error: 'La hoja de peso no está conectada (Coach IA → Tu ficha).' }, { status: 400 });
  return NextResponse.json(r, { status: r.ok ? 200 : 502 });
}
