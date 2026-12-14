'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { HojaRow, HojaWeek } from '@/lib/hoja';

const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

const toHM = (s: number | null) => (s ? `${Math.floor(s / 3600)}:${String(Math.round((s % 3600) / 60)).padStart(2, '0')}` : '');
function fromHM(v: string): number | null {
  const m = v.trim().match(/^(\d{1,2})(?:[:h.,'](\d{1,2}))?/);
  if (!m) return null;
  return Number(m[1]) * 3600 + Number(m[2] || 0) * 60 || null;
}
const num = (v: string): number | null => {
  const n = Number(v.replace(',', '.'));
  return v.trim() === '' || Number.isNaN(n) ? null : n;
};

const FIELDS: { k: keyof HojaRow; label: string; step?: string }[] = [
  { k: 'fc', label: 'Fc reposo' },
  { k: 'peso', label: 'Peso', step: '0.1' },
  { k: 'km', label: 'Km', step: '0.01' },
  { k: 'fcMax', label: 'Fc máx' },
  { k: 'fcMed', label: 'Fc med' },
  { k: 'wm', label: 'WM (NP)' },
  { k: 'tss', label: 'TSS' },
];

export default function HojaEditor({ week }: { week: HojaWeek }) {
  const [rows, setRows] = useState<HojaRow[]>(week.rows);
  const [times, setTimes] = useState(week.rows.map((r) => toHM(r.secs)));
  const [dirty, setDirty] = useState(false);
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'downloading' | 'error'>('idle');
  const [msg, setMsg] = useState('');
  const router = useRouter();

  const update = (i: number, patch: Partial<HojaRow>) => {
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
    setDirty(true);
    setState('idle');
  };

  async function save() {
    setState('saving');
    const res = await fetch('/api/hoja', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ monday: week.monday, rows }) });
    if (res.ok) {
      setDirty(false);
      setState('saved');
      router.refresh();
    } else {
      setState('error');
      setMsg('No se ha podido guardar.');
    }
  }

  async function download() {
    setState('downloading');
    try {
      const res = await fetch('/api/hoja/xlsx', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ monday: week.monday, rows }) });
      if (!res.ok) throw new Error(await res.text());
      const blob = await res.blob();
      const cd = res.headers.get('Content-Disposition') || '';
      const name = decodeURIComponent(cd.match(/filename\*=UTF-8''([^;]+)/)?.[1] || 'Hoja de control.xlsx');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      if (dirty) await save();
      else setState('idle');
    } catch {
      setState('error');
      setMsg('No se ha podido crear el Excel.');
    }
  }

  async function reset() {
    await fetch(`/api/hoja?w=${week.monday}`, { method: 'DELETE' });
    router.refresh();
    location.reload();
  }

  const totalSecs = rows.reduce((s, r) => s + (r.secs || 0), 0);
  const totalKm = rows.reduce((s, r) => s + (r.km || 0), 0);
  const totalTss = rows.reduce((s, r) => s + (r.tss || 0), 0);

  return (
    <>
      <div className="tiles">
        <div className="card tile"><span className="small muted">Horas</span><span className="v">{toHM(totalSecs) || '0:00'}</span></div>
        <div className="card tile"><span className="small muted">Km · TSS</span><span className="v">{Math.round(totalKm)} · {Math.round(totalTss)}</span></div>
      </div>

      {rows.map((r, i) => (
        <section key={r.date} className="card stack-sm">
          <div className="row">
            <h3>{DIAS[i]} {Number(r.date.slice(8, 10))}</h3>
            <label className="small muted" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              Tiempo
              <input
                className="hoja-in"
                style={{ width: 70 }}
                inputMode="numeric"
                placeholder="h:mm"
                value={times[i]}
                onChange={(e) => {
                  const v = e.target.value;
                  setTimes((t) => t.map((x, j) => (j === i ? v : x)));
                  update(i, { secs: fromHM(v) });
                }}
              />
            </label>
          </div>
          <div className="hoja-grid">
            {FIELDS.map((f) => (
              <label key={f.k} className="stack-sm" style={{ gap: 2 }}>
                <span className="small muted">{f.label}</span>
                <input
                  className="hoja-in"
                  type="number"
                  inputMode="decimal"
                  step={f.step || '1'}
                  value={(r[f.k] as number | null) ?? ''}
                  onChange={(e) => update(i, { [f.k]: num(e.target.value) } as Partial<HojaRow>)}
                />
              </label>
            ))}
          </div>
          <label className="stack-sm" style={{ gap: 2 }}>
            <span className="small muted">Observaciones (recorrido, clima, sensaciones…)</span>
            <textarea className="hoja-in" rows={3} value={r.obs} onChange={(e) => update(i, { obs: e.target.value })} />
          </label>
        </section>
      ))}

      <section className="card stack-sm">
        <button type="button" className="primary" onClick={download} disabled={state === 'downloading'}>
          {state === 'downloading' ? 'Creando el Excel…' : 'Descargar Excel para Bernat'}
        </button>
        <button type="button" className="pill" onClick={save} disabled={!dirty || state === 'saving'}>
          {state === 'saving' ? 'Guardando…' : state === 'saved' ? 'Guardado ✓' : 'Guardar cambios'}
        </button>
        {week.edited && (
          <button type="button" className="pill" onClick={reset}>Volver a los datos del Garmin</button>
        )}
        {state === 'error' && <span className="small" style={{ color: '#F87171' }}>{msg}</span>}
        <span className="small muted">El Excel es el mismo de Bernat, con sus medias y totales. Adjúntalo en tu respuesta a su correo.</span>
      </section>
    </>
  );
}
