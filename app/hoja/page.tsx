import Link from 'next/link';
import { requireAuth } from '@/lib/auth';
import { addDays, shortDate, todayISO } from '@/lib/dates';
import { loadHoja, mondayOf } from '@/lib/hoja';
import TabBar from '@/components/TabBar';
import HojaEditor from '@/components/HojaEditor';
import { coachEmail, mailReady } from '@/lib/mail';

export const dynamic = 'force-dynamic';

export default async function Hoja({ searchParams }: { searchParams: Promise<{ w?: string }> }) {
  await requireAuth();
  const { w } = await searchParams;
  const current = mondayOf(todayISO());
  const monday = mondayOf(w && /^\d{4}-\d{2}-\d{2}$/.test(w) ? w : current);
  let week;
  let error: string | null = null;
  try {
    week = await loadHoja(monday);
  } catch (e) {
    error = (e as Error).message;
  }
  const next = addDays(monday, 7);

  return (
    <main className="phone">
      <div className="header">
        <div className="stack-sm" style={{ gap: 4 }}>
          <span className="muted" style={{ fontSize: 13 }}>Del {shortDate(monday)} al {shortDate(addDays(monday, 6))}</span>
          <h1>Hoja de control</h1>
        </div>
      </div>

      <div className="row">
        <Link href={`/hoja?w=${addDays(monday, -7)}`} className="pill" style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', padding: '0 14px' }}>← Semana anterior</Link>
        {next <= current && <Link href={`/hoja?w=${next}`} className="pill" style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', padding: '0 14px' }}>Siguiente →</Link>}
      </div>

      {error && <div className="banner">No he podido leer intervals.icu: {error}</div>}
      {week?.demo && <div className="banner">Estás viendo datos de ejemplo.</div>}
      {week && (
        <>
          <span className="small muted">
            Temporada {week.temporada} · {week.mes} · semana nº {week.semana}. Se rellena sola con tu Garmin; toca cualquier casilla para cambiarla.
          </span>
          <HojaEditor key={monday} week={week} mail={mailReady() ? coachEmail() : null} />
        </>
      )}

      <TabBar active="/semana" />
    </main>
  );
}
