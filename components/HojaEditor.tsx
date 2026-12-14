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

export default function HojaEditor({ week, mail }: { week: HojaWeek; mail: string | null }) {
  const [sentAt, setSentAt] = useState<string | null>(week.sentAt || null);
  const [confirm, setConfirm] = useState(false);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState<'idle' | 'sending' | 'error'>('idle');
  const [sendErr, setSendErr] = useState('');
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

  async function send() {
    setSending('sending');
    const res = await fetch('/api/hoja/enviar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ monday: week.monday, rows, message: note }) });
    const j = await res.json().catch(() => ({}));
    if (res.ok) {
      setSentAt(j.sentAt);
      setConfirm(false);
      setNote('');
      setDirty(false);
      setSending('idle');
    } else {
      setSending('error');
      setSendErr(j.error || 'No se ha podido enviar.');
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
        <h3>Enviar a Bernat</h3>
        {!mail ? (
          <span className="small muted">Para enviarla desde aquí falta configurar tu correo en Vercel. Mientras, descárgala y adjúntala tú.</span>
        ) : !confirm ? (
          <>
            {sentAt && <span className="small" style={{ color: '#4ADE80' }}>✓ Enviada el {new Date(sentAt).toLocaleString('es-ES', { weekday: 'long', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>}
            <button type="button" className="primary" onClick={() => { setConfirm(true); setSending('idle'); }}>
              {sentAt ? 'Volver a enviar' : 'Enviar la hoja a Bernat'}
            </button>
          </>
        ) : (
          <>
            <span style={{ fontSize: 14 }}>Se enviará el Excel de esta semana a <b>{mail}</b> desde tu Gmail.</span>
            <textarea className="hoja-in" rows={2} placeholder="Mensaje para Bernat (opcional)" value={note} onChange={(e) => setNote(e.target.value)} />
            <button type="button" className="primary" onClick={send} disabled={sending === 'sending'}>
              {sending === 'sending' ? 'Enviando…' : 'Sí, enviar'}
            </button>
            <button type="button" className="pill" onClick={() => setConfirm(false)} disabled={sending === 'sending'}>Cancelar</button>
            {sending === 'error' && <span className="small" style={{ color: '#F87171' }}>{sendErr}</span>}
          </>
        )}
      </section>

      <section className="card stack-sm">
        <button type="button" className="pill" onClick={download} disabled={state === 'downloading'}>
          {state === 'downloading' ? 'Creando el Excel…' : 'Descargar el Excel'}
        </button>
        <button type="button" className="pill" onClick={save} disabled={!dirty || state === 'saving'}>
          {state === 'saving' ? 'Guardando…' : state === 'saved' ? 'Guardado ✓' : 'Guardar cambios'}
        </button>
        {week.edited && (
          <button type="button" className="pill" onClick={reset}>Volver a los datos del Garmin</button>
        )}
        {state === 'error' && <span className="small" style={{ color: '#F87171' }}>{msg}</span>}
        <span className="small muted">El Excel es el mismo de Bernat, con sus medias y totales.</span>
      </section>
    </>
  );
}
