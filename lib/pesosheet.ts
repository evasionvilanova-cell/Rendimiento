import { getProfile } from './profile';

// Envía pesos a la hoja de Google del seguimiento de peso (script en scripts/hoja-peso.gs).
export type SheetResult = { ok: boolean; hechos?: string[]; faltan?: string[]; ultimoDia?: string | null; error?: string };

const VALID = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/;

export async function sheetUrl() {
  const p = await getProfile();
  const u = (p.pesoSheet || '').trim();
  return VALID.test(u) ? u : null;
}

export async function sendWeights(pesos: { fecha: string; peso: number }[]): Promise<SheetResult | null> {
  const url = await sheetUrl();
  if (!url || !pesos.length) return null;
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ pesos }), cache: 'no-store', redirect: 'follow' });
    const txt = await res.text();
    return JSON.parse(txt) as SheetResult;
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
