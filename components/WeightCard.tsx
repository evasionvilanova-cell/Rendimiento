'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

// Peso de la mañana: se guarda en intervals.icu y pasa solo a la hoja de control.
export default function WeightCard({ initial }: { initial: number | null }) {
  const [v, setV] = useState(initial != null ? String(initial) : '');
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>(initial != null ? 'saved' : 'idle');
  const router = useRouter();
  const kg = Number(v.replace(',', '.'));
  const valid = v.trim() !== '' && kg >= 30 && kg <= 200;

  async function send() {
    setState('saving');
    const res = await fetch('/api/peso', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ weight: kg }) });
    if (res.ok) {
      setState('saved');
      router.refresh();
    } else setState('error');
  }

  return (
    <section className="card stack-sm">
      <div>
        <h3>Peso de hoy</h3>
        <span className="muted small">En ayunas, al levantarte. Se sube solo a la hoja de control.</span>
      </div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <input
          className="hoja-in"
          style={{ flex: 1, fontSize: 18 }}
          type="text"
          inputMode="decimal"
          placeholder="Ej. 71,4"
          aria-label="Peso en kg"
          value={v}
          onChange={(e) => {
            setV(e.target.value);
            setState('idle');
          }}
        />
        <span className="muted">kg</span>
        <button type="button" className="primary" style={{ padding: '0 18px' }} disabled={!valid || state === 'saving'} onClick={send}>
          {state === 'saving' ? 'Enviando…' : state === 'saved' ? 'Enviado ✓' : 'Enviar'}
        </button>
      </div>
      {state === 'error' && <span className="small" style={{ color: '#F87171' }}>No se ha podido guardar. Prueba otra vez.</span>}
    </section>
  );
}
