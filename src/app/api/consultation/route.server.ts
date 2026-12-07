import nodemailer from 'nodemailer';
import { consultationLimits, consultationPhonePattern } from '../../../lib/consultation-fields';
import { formatMembershipPrice, getMembershipPlan } from '../../../lib/membership-plans';

export const runtime = 'nodejs';
export const maxDuration = 30;

const maxBodyBytes = 8192;
const phonePattern = new RegExp(`^${consultationPhonePattern}$`);
const emailPattern = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

function isEmail(address: string) {
  return address.length <= 254 && address.indexOf('@') <= 64 && emailPattern.test(address);
}

async function readSubmission(request: Request): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) return null;

  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let body = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBodyBytes) {
        await reader.cancel();
        return null;
      }
      body += decoder.decode(value, { stream: true });
    }
    return JSON.parse(body + decoder.decode());
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

function validateSubmission(value: unknown) {
  if (!value || typeof value !== 'object') return null;

  const { name, channel, contact, goal = '', consent, website = '', membershipPlan } = value as Record<string, unknown>;
  const plan = getMembershipPlan(membershipPlan);
  if (membershipPlan !== undefined && !plan) return null;
  if (website !== '' || consent !== true || (channel !== 'email' && channel !== 'phone')) return null;
  if (typeof name !== 'string' || name.length > consultationLimits.name || /[\r\n\0]/.test(name)) return null;
  if (typeof contact !== 'string' || contact.length > consultationLimits.contact) return null;
  if (typeof goal !== 'string' || goal.length > consultationLimits.goal) return null;

  const trimmedName = name.trim();
  const trimmedContact = contact.trim();
  if (!trimmedName || !(channel === 'email' ? isEmail(trimmedContact) : phonePattern.test(trimmedContact))) return null;

  return { name: trimmedName, channel, contact: trimmedContact, goal: goal.trim(), plan };
}

export async function POST(request: Request) {
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return Response.json({ ok: false }, { status: 415 });
  }

  const submission = validateSubmission(await readSubmission(request));
  if (!submission) return Response.json({ ok: false }, { status: 400 });

  const from = process.env.SMTP_USER?.trim();
  const password = process.env.SMTP_APP_PASSWORD?.replace(/\s/g, '');
  const to = process.env.CONTACT_TO_EMAIL?.trim();
  if (!from || !isEmail(from) || !password || !to || !isEmail(to)) {
    console.error('BFit consultation email configuration is missing or invalid.');
    return Response.json({ ok: false }, { status: 503 });
  }

  const { name, channel, contact, goal, plan } = submission;
  const byEmail = channel === 'email';
  try {
    const mailer = nodemailer.createTransport({
      service: 'gmail',
      auth: { user: from, pass: password },
      dnsTimeout: 5000,
      connectionTimeout: 8000,
      greetingTimeout: 5000,
      socketTimeout: 8000,
    });
    const result = await mailer.sendMail({
      from: { name: 'BFit', address: from },
      to: { name: '', address: to },
      subject: '[BFit] Đăng ký tư vấn mới',
      replyTo: byEmail ? { name: '', address: contact } : undefined,
      text: [
        `Họ và tên: ${name}`,
        `${byEmail ? 'Địa chỉ email' : 'Số điện thoại'}: ${contact}`,
        `Phương thức liên hệ: ${byEmail ? 'Email' : 'Điện thoại'}`,
        ...(plan ? [`Gói thành viên: ${plan.label} · ${formatMembershipPrice(plan.price)}/${plan.period}`] : []),
        ...(plan?.monthlyEquivalent != null ? [`Tương đương ${formatMembershipPrice(plan.monthlyEquivalent)}/tháng`] : []),
        'Đồng ý để BFit xử lý thông tin: Có',
        '',
        'Nội dung lời nhắn:',
        goal || 'Không có',
      ].join('\n'),
    });
    if (result.accepted.length > 0) return Response.json({ ok: true });
  } catch {
    console.error('BFit consultation email could not be sent.');
    return Response.json({ ok: false }, { status: 502 });
  }

  console.error('BFit consultation email recipient was not accepted.');
  return Response.json({ ok: false }, { status: 502 });
}
