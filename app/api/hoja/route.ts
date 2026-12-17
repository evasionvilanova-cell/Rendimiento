import { NextResponse } from 'next/server';
import { isAuthed } from '@/lib/auth';
import { sendWeights } from '@/lib/pesosheet';
import { hasApiKey } from '@/lib/intervals';
import { resetHoja, saveHoja, type HojaRow } from '@/lib/hoja';

const ISO = /^\d{4}-\d{2}-\d{2}$/;

// Guarda los cambios que haces a mano en la hoja de una semana
export async function POST(req: Request) {
  if (!(await isAuthed())) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  const { monday, rows } = (await req.json()) as { monday: string; rows: HojaRow[] };
  if (!ISO.test(monday) || !Array.isArray(rows) || rows.length !== 7) return NextResponse.json({ error: 'Datos no válidos' }, { status: 400 });
  if (!hasApiKey()) return NextResponse.json({ ok: true, demo: true });
  try {
    await saveHoja(monday, rows.map((r) => ({ ...r, obs: String(r.obs || '').slice(0, 1000) })));
    // Los pesos de la hoja de Bernat también van a la hoja de peso
    const sheet = await sendWeights(rows.filter((r) => r.peso != null && Number(r.peso) > 0).map((r) => ({ fecha: r.date, peso: Number(r.peso) })));
    return NextResponse.json({ ok: true, sheet });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}

// Vuelve a los datos automáticos de Garmin
export async function DELETE(req: Request) {
  if (!(await isAuthed())) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  const monday = new URL(req.url).searchParams.get('w') || '';
  if (!ISO.test(monday)) return NextResponse.json({ error: 'Semana no válida' }, { status: 400 });
  if (hasApiKey()) await resetHoja(monday);
  return NextResponse.json({ ok: true });
}
