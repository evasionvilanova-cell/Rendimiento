import { NextResponse } from 'next/server';
import { isAuthed } from '@/lib/auth';
import { hasApiKey, putWellness } from '@/lib/intervals';
import { todayISO } from '@/lib/dates';
import { setSavedPeso } from '@/lib/hoja';
import { sendWeights } from '@/lib/pesosheet';

// Guarda el peso de hoy en intervals.icu. La hoja de control lo lee de ahí.
export async function POST(req: Request) {
  if (!(await isAuthed())) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  const { weight } = (await req.json()) as { weight: number };
  const kg = Math.round(Number(weight) * 100) / 100;
  if (!(kg >= 30 && kg <= 200)) return NextResponse.json({ error: 'Peso no válido' }, { status: 400 });
  if (!hasApiKey()) return NextResponse.json({ ok: true, demo: true });
  try {
    const today = todayISO();
    await putWellness(today, { weight: kg });
    await setSavedPeso(today, kg); // por si ya habías guardado cambios a mano en la hoja de esta semana
    // También a la hoja de Google del seguimiento de peso, si está conectada
    const sheet = await sendWeights([{ fecha: today, peso: kg }]);
    return NextResponse.json({ ok: true, sheet });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
