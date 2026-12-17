import Link from 'next/link';
import { requireAuth } from '@/lib/auth';
import { loadData, nextRace } from '@/lib/data';
import TabBar from '@/components/TabBar';
import RaceCard from '@/components/RaceCard';
import { computeToday, fmtH, fmtSigned } from '@/lib/scores';
import { computeAlerts } from '@/lib/alerts';
import { getPautiaToday, MEALS } from '@/lib/pautia';
import { hm, longDate, shortDate } from '@/lib/dates';
import Ring from '@/components/Ring';
import CheckIn from '@/components/CheckIn';
import WeightCard from '@/components/WeightCard';
import { sheetUrl } from '@/lib/pesosheet';
import { LineChart } from '@/components/Charts';

export const dynamic = 'force-dynamic';

const TAG = { verde: 'HOY: APRIETA', amarillo: 'HOY: MANTÉN', rojo: 'HOY: AFLOJA' } as const;
const TAGCOLOR = { verde: '#4ADE80', amarillo: '#F5B83D', rojo: '#F87171' } as const;

export default async function Hoy() {
  await requireAuth();
  const data = await loadData();
  const hasSheet = Boolean(await sheetUrl());
  const menu = await getPautiaToday(data);
  const t = computeToday(data.wellness, data.activities, data.today);
  const w = data.wellness[data.wellness.length - 1];
  const name = process.env.ATHLETE_NAME || 'Xavi';
  const race = nextRace(data);
  const lastAct = data.activities[0];
  const alerts = computeAlerts(data.wellness);

  const hrv14 = data.wellness.slice(-14).map((x) => (x.hrv ? x.hrv : null));
  const hrvVals = hrv14.filter((v): v is number => v != null);
  const lo = Math.min(...hrvVals, t.hrvRange?.[0] ?? 999) - 5;
  const hi = Math.max(...hrvVals, t.hrvRange?.[1] ?? 0) + 5;

  const plan = data.planned[0];
  const planTss = data.planned.reduce((s, p) => s + (p.icu_training_load || 0), 0);
  const suggestion =
    t.status === 'rojo'
      ? 'Sugerencia: cámbialo por un rodaje suave de 45–60 min en Z1–Z2, o descansa.'
      : t.status === 'amarillo'
        ? 'Sugerencia: hazlo, pero si el pulso sube más de lo normal para esos vatios, recorta el último bloque.'
        : t.status === 'verde'
          ? 'Sugerencia: adelante, hoy puedes apretar en los bloques de calidad.'
          : null;
  const dayType = planTss >= 120 ? 'duro' : planTss >= 60 ? 'medio' : planTss > 0 ? 'suave' : data.planned.length ? 'de entreno' : 'de descanso';

  const initial: Record<string, number> = {};
  (['soreness', 'fatigue', 'stress', 'motivation'] as const).forEach((k) => {
    const v = w[k];
    if (v && v >= 1 && v <= 4) initial[k] = 5 - v;
  });

  return (
    <main className="phone">
      <div className="header">
        <div className="stack-sm" style={{ gap: 4 }}>
          <span className="muted" style={{ fontSize: 13 }}>{longDate(data.today)}</span>
          <h1>Buenos días, {name}</h1>
        </div>
        <Link href="/tendencias" className="avatar" aria-label="Ver tendencias">{name.charAt(0)}</Link>
      </div>

      {data.demo && (
        <div className="banner">
          {data.error ? `No se ha podido leer intervals.icu (${data.error}). ` : ''}Estás viendo datos de ejemplo. Añade tu clave de intervals.icu en Vercel para ver los tuyos.
        </div>
      )}

      {alerts.map((a, i) => (
        <div key={i} role="status" className="card stack-sm" style={{ borderColor: a.level === 'rojo' ? '#7A2E2E' : '#6B5520', background: a.level === 'rojo' ? '#2B1616' : '#2A2414' }}>
          <span style={{ fontWeight: 700, color: a.level === 'rojo' ? '#F87171' : '#F5B83D' }}>⚠ {a.title}</span>
          <span style={{ fontSize: 14, lineHeight: 1.45 }}>{a.text}</span>
        </div>
      ))}

      <section className="card rings">
        <Ring value={t.recovery} label="Recuperación" sub="HRV + pulso reposo" />
        <Ring value={t.sleep} label="Sueño" sub="horas + calidad" />
        <Ring value={t.readiness} label="Listo para entrenar" sub="todo + carga + sensaciones" />
        <Ring value={t.strain} max={21} display={t.strain.toLocaleString('es-ES')} unit="de 21" color="#60A5FA" label="Esfuerzo de hoy" sub={`objetivo hoy: ${t.strainTarget}`} />
      </section>

      <section className={'verdict ' + (t.status || 'nodata')}>
        {t.status && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="lights" aria-hidden="true">
              <span style={{ background: t.status === 'rojo' ? '#F87171' : '#4A2A2A' }} />
              <span style={{ background: t.status === 'amarillo' ? '#F5B83D' : '#3A3220' }} />
              <span style={{ background: t.status === 'verde' ? '#4ADE80' : '#22392A' }} />
            </div>
            <span className="tag" style={{ color: TAGCOLOR[t.status] }}>{TAG[t.status]}</span>
          </div>
        )}
        <h2>{t.headline}</h2>
        <p>{t.summary}</p>
        <div className="stack-sm" style={{ paddingTop: 4 }}>
          <span className="small" style={{ fontWeight: 600, color: '#BFB79F', letterSpacing: '.06em' }}>POR QUÉ</span>
          {t.reasons.map((r, i) => (
            <div key={i} className="reason">
              <span className={'dot-' + r.tone} aria-hidden="true">●</span>
              <span>{r.text}</span>
            </div>
          ))}
        </div>
      </section>

      <div className="tiles">
        <div className="card tile">
          <span className="small muted">HRV (noche)</span>
          <span className="v">{t.hrv ?? '—'} <small>ms</small></span>
          <span className="small" style={{ color: t.hrvVsMean != null && t.hrvVsMean < 0 ? '#F87171' : '#4ADE80' }}>
            {t.hrvVsMean != null ? `${t.hrvVsMean < 0 ? '↓' : '↑'} ${Math.abs(t.hrvVsMean)} ms vs tu media` : 'sin referencia aún'}
          </span>
        </div>
        <div className="card tile">
          <span className="small muted">Sueño</span>
          <span className="v">{t.sleepSecs ? fmtH(t.sleepSecs).replace(' min', '') : '—'}</span>
          <span className="small muted">{t.sleepScore ? `Nota ${t.sleepScore} / 100` : 'sin nota'}</span>
        </div>
        <div className="card tile">
          <span className="small muted">Pulso en reposo</span>
          <span className="v">{t.rhr ?? '—'} <small>ppm</small></span>
          <span className="small muted">{t.rhrMean ? `tu media ${t.rhrMean}` : ''}</span>
        </div>
        <div className="card tile">
          <span className="small muted">Forma (TSB)</span>
          <span className="v">{t.tsb != null ? fmtSigned(t.tsb) : '—'}</span>
          <span className="small muted">Fitness {t.ctl ?? '—'} · Fatiga {t.atl ?? '—'}</span>
        </div>
      </div>

      <section className="card stack-sm">
        <div className="row">
          <h3>HRV · últimos 14 días</h3>
          <span className="small muted">▬ tu rango normal</span>
        </div>
        <LineChart
          label="HRV de los últimos 14 días comparado con tu rango normal"
          height={120}
          min={lo}
          max={hi}
          band={t.hrvRange ? [{ from: t.hrvRange[0], to: t.hrvRange[1], color: '#C8F25A' }] : []}
          series={[{ values: hrv14, color: '#C8F25A' }]}
        />
        <div className="axis"><span>{shortDate(data.wellness[Math.max(0, data.wellness.length - 14)].id)}</span><span>hoy</span></div>
      </section>

      <CheckIn initial={initial} initialNotes={w.comments || ''} />
      <WeightCard initial={w.weight ?? null} sheet={hasSheet} />

      <section className="card stack-sm">
        <div className="row">
          <h3>Entreno de hoy</h3>
          {planTss > 0 && <span className="small muted">TSS previsto {Math.round(planTss)}</span>}
        </div>
        {plan ? (
          <>
            <span className="display" style={{ fontSize: 19, fontWeight: 600 }}>{plan.name}{plan.moving_time ? ` · ${hm(plan.moving_time)}` : ''}</span>
            {plan.description && <span style={{ fontSize: 14, color: '#C3C7CE', whiteSpace: 'pre-line' }}>{plan.description.split('\n').slice(0, 3).join('\n')}</span>}
            {suggestion && <div className="hint">{suggestion}</div>}
          </>
        ) : (
          <span style={{ fontSize: 14, color: '#C3C7CE' }}>No tienes entreno planificado en intervals.icu para hoy.</span>
        )}
      </section>

      <section className="card stack-sm">
        <div className="row">
          <h3>Nutrición de hoy</h3>
          {menu?.tipo && <span className="small" style={{ color: '#C8F25A' }}>{menu.tipo.nombre}</span>}
        </div>
        {menu ? (
          <>
            {MEALS.filter(([k]) => menu.comidas[k]).map(([k, l]) => {
              const c = menu.comidas[k];
              return (
                <div key={k} style={{ display: 'flex', flexDirection: 'column', gap: 2, borderTop: '1px solid #262A31', paddingTop: 8 }}>
                  <span className="small muted">{l}</span>
                  <span style={{ fontSize: 14 }}>{c.nombre}</span>
                  {c.macros && <span className="small muted">P {Math.round(c.macros.p || 0)} · HC {Math.round(c.macros.h || 0)} · G {Math.round(c.macros.g || 0)} g</span>}
                </div>
              );
            })}
            {!Object.keys(menu.comidas).length && <span style={{ fontSize: 14, color: '#C3C7CE' }}>Aún no hay menú para hoy en Pautia.</span>}
            {menu.elegido ? (
              <span className="small muted">Esta semana no está generada en Pautia: tipo de día elegido según tu entreno. {menu.elegido}</span>
            ) : (
              menu.tipo && planTss > 0 && <span className="small muted">Tu entreno de hoy: {dayType} ({Math.round(planTss)} TSS). Comprueba que el tipo de día de Pautia encaja.</span>
            )}
            <a href={menu.enlace} style={{ fontSize: 14, fontWeight: 600 }}>Abrir en Pautia (alternativas y recetas) →</a>
          </>
        ) : (
          <>
            <span style={{ fontSize: 14, color: '#C3C7CE' }}>Día {dayType} según tu entreno. Sigue la pauta de tu nutricionista.</span>
            <Link href="/ficha" style={{ fontSize: 14, fontWeight: 600 }}>Conectar con Pautia →</Link>
          </>
        )}
      </section>

      {lastAct && !data.demo && (
        <Link href={`/entreno/${lastAct.id}`} className="card stack-sm" style={{ textDecoration: 'none', color: 'inherit' }}>
          <div className="row"><h3>Último entreno</h3><span className="small" style={{ color: '#C8F25A' }}>Ver análisis →</span></div>
          <span style={{ fontSize: 15 }}>{lastAct.name || lastAct.type} · {hm(lastAct.moving_time)}{lastAct.icu_training_load ? ` · ${lastAct.icu_training_load} TSS` : ''}</span>
        </Link>
      )}

      {race && <RaceCard data={data} race={race} />}

      <TabBar active="/" />
    </main>
  );
}
