import { isAuthed } from '@/lib/auth';
import { addDays } from '@/lib/dates';
import { header, loadHoja, mondayOf, type HojaRow, type HojaWeek } from '@/lib/hoja';
import { buildXlsx, xlsxName } from '@/lib/hoja-xlsx';

export const runtime = 'nodejs';
const ISO = /^\d{4}-\d{2}-\d{2}$/;

function file(week: HojaWeek, buf: Buffer) {
  return new Response(new Uint8Array(buf), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="hoja.xlsx"; filename*=UTF-8''${encodeURIComponent(xlsxName(week))}`,
      'Cache-Control': 'no-store',
    },
  });
}

// GET /api/hoja/xlsx?w=YYYY-MM-DD → Excel de esa semana con lo guardado
export async function GET(req: Request) {
  if (!(await isAuthed())) return new Response('No autorizado', { status: 401 });
  const w = new URL(req.url).searchParams.get('w') || '';
  if (!ISO.test(w)) return new Response('Semana no válida', { status: 400 });
  const week = await loadHoja(mondayOf(w));
  return file(week, await buildXlsx(week));
}

// POST { monday, rows } → Excel con lo que tienes en pantalla (aunque no lo hayas guardado)
export async function POST(req: Request) {
  if (!(await isAuthed())) return new Response('No autorizado', { status: 401 });
  const { monday, rows } = (await req.json()) as { monday: string; rows: HojaRow[] };
  if (!ISO.test(monday) || !Array.isArray(rows) || rows.length !== 7) return new Response('Datos no válidos', { status: 400 });
  const week: HojaWeek = { monday, sunday: addDays(monday, 6), ...header(monday), rows, demo: false, edited: true };
  return file(week, await buildXlsx(week));
}
