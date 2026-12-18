import { NextResponse } from 'next/server';
import { isAuthed } from '@/lib/auth';

// Diagnóstico: prueba cada modelo de Google con una pregunta mínima y devuelve qué responde
export async function GET() {
  if (!(await isAuthed())) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return NextResponse.json({ gemini: 'sin clave', anthropic: Boolean(process.env.ANTHROPIC_API_KEY) });
  const models = ['gemini-flash-latest', 'gemini-2.5-flash', 'gemini-flash-lite-latest', 'gemini-2.5-flash-lite', 'gemma-3-27b-it', 'gemma-3-12b-it'];
  const out: Record<string, string> = {};
  for (const m of models) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
        method: 'POST',
        headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'Di solo: ok' }] }], generationConfig: { maxOutputTokens: 20 } }),
        cache: 'no-store',
      });
      out[m] = r.ok ? 'ok' : `${r.status} ${(await r.text()).replace(/\s+/g, ' ').slice(0, 160)}`;
    } catch (e) {
      out[m] = 'error de red: ' + (e as Error).message;
    }
  }
  // Modelos disponibles para esta clave
  try {
    const l = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': key }, cache: 'no-store' });
    const j = (await l.json()) as { models?: { name: string; supportedGenerationMethods?: string[] }[] };
    out['_disponibles'] = (j.models || []).filter((m) => m.supportedGenerationMethods?.includes('generateContent')).map((m) => m.name.replace('models/', '')).join(', ');
  } catch {}
  return NextResponse.json(out);
}
