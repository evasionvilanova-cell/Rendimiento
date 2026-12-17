import { NextResponse } from 'next/server';
import { isAuthed } from '@/lib/auth';
import { sendWeights } from '@/lib/pesosheet';
import { hasApiKey } from '@/lib/intervals';
import { addDays, shortDate } from '@/lib/dates';
import { header, markSent, saveHoja, type HojaRow, type HojaWeek } from '@/lib/hoja';
import { buildXlsx, xlsxName } from '@/lib/hoja-xlsx';
import { mailReady, sendToCoach } from '@/lib/mail';

export const runtime = 'nodejs';
const ISO = /^\d{4}-\d{2}-\d{2}$/;

// Envía a Bernat la hoja de la semana tal como está en pantalla
export async function POST(req: Request) {
  if (!(await isAuthed())) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  const { monday, rows, message } = (await req.json()) as { monday: string; rows: HojaRow[]; message?: string };
  if (!ISO.test(monday) || !Array.isArray(rows) || rows.length !== 7) return NextResponse.json({ error: 'Datos no válidos' }, { status: 400 });
  if (!mailReady()) return NextResponse.json({ error: 'Falta configurar el correo en Vercel.' }, { status: 400 });

  const week: HojaWeek = { monday, sunday: addDays(monday, 6), ...header(monday), rows, demo: false, edited: true };
  try {
    const file = await buildXlsx(week);
    const extra = String(message || '').trim().slice(0, 2000);
    await sendToCoach({
      subject: `Hoja de control · semana del ${shortDate(monday)} al ${shortDate(week.sunday)}`,
      text: `Hola Bernat,\n\nTe envío la hoja de control de la semana del ${shortDate(monday)} al ${shortDate(week.sunday)}.${extra ? `\n\n${extra}` : ''}\n\nGracias,\nTon`,
      filename: xlsxName(week),
      file,
    });
    await sendWeights(rows.filter((r) => r.peso != null && Number(r.peso) > 0).map((r) => ({ fecha: r.date, peso: Number(r.peso) }))).catch(() => null);
    if (hasApiKey()) {
      await saveHoja(monday, rows).catch(() => {});
      await markSent(monday).catch(() => {});
    }
    return NextResponse.json({ ok: true, sentAt: new Date().toISOString() });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
