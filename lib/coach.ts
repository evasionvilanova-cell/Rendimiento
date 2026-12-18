import { loadData } from './data';
import { coachContext } from './summary';
import { COACH_KNOWLEDGE } from './coach-knowledge';
import { getProfile, profileText } from './profile';
import { getPautiaToday, pautiaText } from './pautia';

export type ChatMsg = { role: 'user' | 'assistant'; content: string };

const MODEL = process.env.COACH_MODEL || 'claude-sonnet-5-5';

export function hasCoach() {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.GEMINI_API_KEY);
}

/** Gemini (Google AI Studio) tiene un nivel gratuito con límites de peticiones. */
// Cada modelo de Google tiene su propio límite gratis: se van probando por orden y,
// si uno se ha quedado sin preguntas, se salta durante un rato para no perder tiempo.
export const GEMINI_MODELS = [
  'gemini-flash-latest',
  'gemini-3.8-flash',
  'gemini-3.7-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash',
  'gemini-flash-lite-latest',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemma-4-31b-it',
  'gemma-4-26b-a4b-it',
];
const exhausted = new Map<string, number>(); // modelo → hasta cuándo saltarlo

async function askGemini(system: string, messages: ChatMsg[], maxTokens = 1500) {
  const preferred = process.env.GEMINI_MODEL;
  const models = [...new Set([...(preferred ? [preferred] : []), ...GEMINI_MODELS])].filter((m) => (exhausted.get(m) || 0) < Date.now());
  const contents = messages.slice(-10).map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }));
  // Gemma no admite instrucciones de sistema: se ponen al principio del primer mensaje
  const bodyFor = (model: string) =>
    JSON.stringify(
      model.startsWith('gemma')
        ? { contents: contents.map((c, i) => (i === 0 ? { ...c, parts: [{ text: system + '\n\n=== PREGUNTA ===\n' + c.parts[0].text }] } : c)), generationConfig: { maxOutputTokens: maxTokens } }
        : { systemInstruction: { parts: [{ text: system }] }, contents, generationConfig: { maxOutputTokens: maxTokens } },
    );
  let limited = false;
  let busy = false;
  for (const model of models) {
    let res: Response;
    try {
      res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY as string, 'content-type': 'application/json' },
        body: bodyFor(model),
        cache: 'no-store',
      });
    } catch {
      continue;
    }
    if (res.ok) {
      const json = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
      const text = (json.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
      if (text) return text;
      continue;
    }
    if (res.status === 429) {
      limited = true;
      exhausted.set(model, Date.now() + 10 * 60 * 1000); // sin preguntas: saltarlo 10 minutos
    } else if (res.status === 503 || res.status === 500) {
      busy = true;
    } else {
      exhausted.set(model, Date.now() + 60 * 60 * 1000); // no existe o no está disponible: saltarlo 1 hora
    }
  }
  if (limited && !busy) throw new Error('Se han acabado las preguntas gratis de Google por ahora. Se renuevan cada día a las 9 de la mañana; mientras, prueba en unos minutos.');
  throw new Error('La IA de Google está saturada ahora mismo. Vuelve a preguntar en un minuto.');
}

/** Pregunta al entrenador IA con tus datos de intervals.icu como contexto. */
export async function askCoach(messages: ChatMsg[], workoutId?: string): Promise<string> {
  if (!hasCoach()) return 'El entrenador IA aún no está activado: falta añadir GEMINI_API_KEY (gratis) o ANTHROPIC_API_KEY en Vercel.';
  const [data, profile] = await Promise.all([loadData(), getProfile()]);
  const menu = await getPautiaToday(data);
  let workoutTxt = '';
  if (workoutId) {
    const { loadWorkout, describeWorkout } = await import('./analyze');
    const w = await loadWorkout(workoutId);
    workoutTxt = describeWorkout(w.act, w.plan);
  }
  const system = [
    `Eres el entrenador personal de ${process.env.ATHLETE_NAME || 'Xavi'}, ciclista y corredor que también entrena a otros atletas, así que puedes usar términos técnicos (TSS, CTL, ATL, TSB, FTP, HRV, zonas).`,
    'Respondes en español, de forma directa y práctica, en pocas frases o una lista corta. Basa tus consejos en sus datos reales, que tienes abajo, y di qué dato te lleva a cada conclusión.',
    'No inventes datos que no aparecen. Si falta información, dilo. Si describe dolor fuerte, síntomas de enfermedad o algo médico, recomiéndale consultar a un profesional sanitario.',
    'Sobre nutrición, da orientación general y recuérdale seguir la pauta de su nutricionista.',
    COACH_KNOWLEDGE,
    '',
    '=== CREAR ENTRENOS EN SU CALENDARIO ===',
    'Si te pide que le pongas, programes o crees un entreno (o un plan de varios días), descríbelo brevemente y añade AL FINAL un bloque por cada sesión, exactamente así (JSON en una línea):',
    '```entreno',
    '{"date":"YYYY-MM-DD","type":"VirtualRide|Ride|Run|Swim|WeightTraining|Other","name":"Título corto","description":"Calentamiento\\n- 15m 55-65%\\n\\nSerie 3x\\n- 12m 88-93%\\n- 5m 55%\\n\\nVuelta a la calma\\n- 10m 55%"}',
    '```',
    'La description usa el formato de intervals.icu (una línea por paso: duración e intensidad en % FTP, zonas Z2, "Z2 HR" o ritmo "4:30/km Pace"; repeticiones con una línea "Título Nx"). Él verá un botón para añadirlo; no digas que ya está creado. No añadas bloques si no te lo pide.',
    '',
    '=== SU FICHA DE ATLETA ===',
    profileText(profile),
    '',
    ...(workoutTxt
      ? ['=== ESTA CONVERSACIÓN ES SOBRE ESTE ENTRENO CONCRETO ===', 'Céntrate en esta sesión (cómo fue, series, pulso, vatios, ritmo, qué mejorar, cómo recuperar). Usa el resto de sus datos solo como contexto.', workoutTxt, '']
      : []),
    '=== MENÚ DE HOY (PAUTIA, según su nutricionista) ===',
    pautiaText(menu),
    '',
    '=== SUS DATOS ===',
    coachContext(data),
  ].join('\n');

  return aiGenerate(system, messages);
}

/** Llama a la IA configurada (Claude si hay ANTHROPIC_API_KEY, si no Gemini gratis). */
export async function aiGenerate(system: string, messages: ChatMsg[], maxTokens = 1000): Promise<string> {
  if (!hasCoach()) throw new Error('Falta GEMINI_API_KEY o ANTHROPIC_API_KEY en Vercel.');
  if (!process.env.ANTHROPIC_API_KEY) return askGemini(system, messages, Math.max(maxTokens, 1500));

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': process.env.ANTHROPIC_API_KEY as string,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({ model: MODEL, max_tokens: maxTokens, system, messages: messages.slice(-12) }),
    cache: 'no-store',
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`La IA respondió ${res.status}: ${txt.slice(0, 200)}`);
  }
  const json = (await res.json()) as { content?: { type: string; text?: string }[] };
  return (json.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n').trim() || 'No he podido generar una respuesta.';
}
