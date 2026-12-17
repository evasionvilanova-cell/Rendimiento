'use client';

import { useState } from 'react';

// Pasa de golpe a la hoja de peso todos los pesos que ya hay en la app
export default function SyncPeso() {
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch('/api/peso/sincronizar', { method: 'POST' });
      const j = await res.json();
      if (!res.ok || !j.ok) throw new Error(j.error || 'Error');
      setMsg(`✓ ${j.hechos.length} días apuntados en la hoja${j.faltan?.length ? ` · ${j.faltan.length} fuera de la hoja (fechas que no tiene)` : ''}.`);
    } catch (e) {
      setMsg('No se ha podido: ' + (e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="card stack-sm">
      <h3>Hoja de peso</h3>
      <span style={{ fontSize: 14, color: '#C3C7CE' }}>Cada peso que apuntas en Hoy se escribe solo en su fila. Si faltan días, pásalos todos de golpe:</span>
      <button type="button" className="primary" disabled={busy} onClick={run}>{busy ? 'Pasando…' : 'Pasar los pesos que falten'}</button>
      {msg && <span className="small" style={{ color: msg.startsWith('✓') ? '#4ADE80' : '#F87171' }}>{msg}</span>}
    </section>
  );
}
