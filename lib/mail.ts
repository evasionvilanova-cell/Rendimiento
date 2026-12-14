import nodemailer from 'nodemailer';

// Envía correos desde tu propio Gmail (aparecen en "Enviados" como si los mandaras tú).
// Variables en Vercel: GMAIL_USER (tu correo), GMAIL_APP_PASSWORD (contraseña de aplicación de Google)
// y COACH_EMAIL (el correo de Bernat).

export function mailReady() {
  return Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD && process.env.COACH_EMAIL);
}

export function coachEmail() {
  return process.env.COACH_EMAIL || '';
}

export async function sendToCoach(opts: { subject: string; text: string; filename: string; file: Buffer }) {
  if (!mailReady()) throw new Error('Falta configurar el correo (GMAIL_USER, GMAIL_APP_PASSWORD y COACH_EMAIL en Vercel)');
  const user = process.env.GMAIL_USER as string;
  const transport = nodemailer.createTransport({
    service: 'gmail',
    auth: { user, pass: (process.env.GMAIL_APP_PASSWORD as string).replace(/\s+/g, '') },
  });
  await transport.sendMail({
    from: user,
    to: coachEmail(),
    subject: opts.subject,
    text: opts.text,
    attachments: [{ filename: opts.filename, content: opts.file }],
  });
}
