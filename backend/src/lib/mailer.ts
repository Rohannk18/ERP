import nodemailer from 'nodemailer';
import { config } from '../config';

export const emailConfigured = () => !!config.smtp.host;

export async function sendMail(opts: { to: string; subject: string; text: string; attachments?: { filename: string; content: Buffer }[] }) {
  if (!emailConfigured()) throw new Error('Email is not configured');
  const transport = nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.port === 465,
    auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
  });
  await transport.sendMail({ from: config.smtp.from, ...opts });
}
