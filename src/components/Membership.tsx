'use client';

import { type FormEvent, useEffect, useId, useRef, useState } from 'react';
import { consultationLimits, consultationPhonePattern } from '../lib/consultation-fields';
import { formatMembershipPrice, getMembershipPlan, membershipPlans } from '../lib/membership-plans';
import { basePath } from './content';

const staticExport = process.env.NEXT_PUBLIC_STATIC_EXPORT === '1';
const endpoint = staticExport ? process.env.NEXT_PUBLIC_MEMBERSHIP_ENDPOINT : `${basePath}/api/consultation/`;
const memberUrl = process.env.NEXT_PUBLIC_MEMBER_URL;

function PrivacyCopy({ contactPage = false }: { contactPage?: boolean }) {
  return <div className="privacy-copy">
    <p>BFit dùng thông tin bạn cung cấp để {contactPage ? 'phản hồi yêu cầu của bạn' : 'liên hệ tư vấn về chương trình The First 20'}. Trình duyệt chỉ gửi thông tin khi kênh đăng ký đã mở và bạn chọn gửi yêu cầu.</p>
    <p>Vui lòng tránh nhập hồ sơ y tế, chẩn đoán, thuốc đang dùng hoặc thông tin sức khỏe nhạy cảm. Bạn có thể yêu cầu BFit cập nhật hoặc xóa thông tin qua kênh liên hệ đã dùng để tư vấn.</p>
  </div>;
}

export function ConsultationForm({ contactPage = false }: { contactPage?: boolean }) {
  const formId = useId();
  const request = useRef<AbortController | null>(null);
  const status = useRef<HTMLParagraphElement>(null);
  const [channel, setChannel] = useState('email');
  const [planId, setPlanId] = useState('');
  const [state, setState] = useState<'idle' | 'pending' | 'success' | 'error'>('idle');
  const [showPrivacy, setShowPrivacy] = useState(false);
  const selectedPlan = getMembershipPlan(planId);
  const monthlyEquivalent = selectedPlan?.monthlyEquivalent ?? null;

  useEffect(() => {
    const plan = getMembershipPlan(new URLSearchParams(window.location.search).get('plan'));
    if (plan) setPlanId(plan.id);
  }, []);
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => { if (state === 'success') status.current?.focus(); }, [state]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!endpoint || request.current) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const name = String(values.get('name') ?? '').trim();
    if (!name) {
      const field = form.elements.namedItem('name') as HTMLInputElement;
      field.setCustomValidity('Vui lòng nhập họ và tên.');
      field.reportValidity();
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 30000);
    setState('pending');
    try {
      const result = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name, channel,
          contact: String(values.get('contact') ?? '').trim(),
          goal: String(values.get('goal') ?? '').trim(),
          consent: values.get('consent') === 'on',
          ...(selectedPlan && { membershipPlan: selectedPlan.id }),
          ...(!staticExport && { website: String(values.get('website') ?? '') }),
        }),
        signal: controller.signal,
      });
      if (!result.ok || (await result.json()).ok !== true) throw new Error('Submission was not accepted');
      form.reset();
      setChannel('email');
      setPlanId('');
      setState('success');
    } catch {
      setState('error');
    } finally {
      window.clearTimeout(timeout);
      request.current = null;
    }
  }

  if (state === 'success') return <p className="consultation-success" ref={status} role="status" tabIndex={-1}>
    {contactPage ? 'BFit đã nhận lời nhắn của bạn.' : 'BFit đã nhận yêu cầu tư vấn của bạn.'}
  </p>;

  const availability = !endpoint && <p className="form-notice" id={`${formId}-availability`}>
    {contactPage ? 'Kênh tiếp nhận trực tuyến chưa mở.' : 'Kênh đăng ký trực tuyến chưa mở.'}
  </p>;

  return <form className="consultation-form" onSubmit={submit} aria-describedby={!endpoint ? `${formId}-availability` : undefined}>
    {!contactPage && availability}
    {!staticExport && <div hidden>
      <label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
    </div>}
    <fieldset className="consultation-fields" disabled={state === 'pending'}>
      <label className="consultation-name">Họ và tên
        <input name="name" autoComplete="name" required maxLength={consultationLimits.name} onInput={(event) => event.currentTarget.setCustomValidity('')} />
      </label>
      <label>Phương thức liên hệ
        <select name="channel" value={channel} onChange={(event) => setChannel(event.target.value)}>
          <option value="email">Email</option><option value="phone">Điện thoại</option>
        </select>
      </label>
      <label>{channel === 'email' ? 'Địa chỉ email' : 'Số điện thoại'}
        <input key={channel} name="contact" type={channel === 'email' ? 'email' : 'tel'} autoComplete={channel === 'email' ? 'email' : 'tel'} pattern={channel === 'phone' ? consultationPhonePattern : undefined} required maxLength={consultationLimits.contact} />
      </label>
      <div className="consultation-plan">
        <label>Gói thành viên <span>(tùy chọn)</span>
          <select name="membershipPlan" value={planId} onChange={(event) => setPlanId(event.target.value)} aria-describedby={monthlyEquivalent !== null ? `${formId}-plan-rate` : undefined}>
            <option value="">Chọn gói thành viên</option>
            {membershipPlans.map((plan) => (
              <option key={plan.id} value={plan.id}>{plan.label} · {formatMembershipPrice(plan.price)}</option>
            ))}
          </select>
        </label>
        {monthlyEquivalent !== null && <small id={`${formId}-plan-rate`}>Tương đương {formatMembershipPrice(monthlyEquivalent)}/tháng.</small>}
      </div>
      <label className="consultation-message">{contactPage ? 'Nội dung lời nhắn' : 'Điều bạn muốn cải thiện'} <span>(tùy chọn)</span>
        <textarea name="goal" maxLength={consultationLimits.goal} rows={contactPage ? 3 : 2} aria-describedby={`${formId}-note`} />
        <small id={`${formId}-note`}>Vui lòng tránh nhập thông tin y tế nhạy cảm.</small>
      </label>
      <label className="consent"><input type="checkbox" name="consent" required /><span>Tôi đồng ý để BFit xử lý thông tin cho mục đích {contactPage ? 'phản hồi yêu cầu' : 'tư vấn'}.</span></label>
    </fieldset>
    <button className="text-link consultation-privacy" type="button" aria-expanded={showPrivacy} aria-controls={`${formId}-privacy`} onClick={() => setShowPrivacy(!showPrivacy)}>Chính sách dữ liệu</button>
    <div id={`${formId}-privacy`} hidden={!showPrivacy}><PrivacyCopy contactPage={contactPage} /></div>
    {state === 'error' && <p role="alert" className="form-notice">Chưa xác nhận gửi được yêu cầu. Vui lòng thử lại.</p>}
    <button className="button button-bright form-submit" type="submit" disabled={!endpoint || state === 'pending'}>
      {state === 'pending' ? 'Đang gửi…' : contactPage ? 'Gửi lời nhắn' : 'Gửi yêu cầu'}
    </button>
    {contactPage && availability}
  </form>;
}

export function MemberAccess() {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  if (memberUrl) return <a href={memberUrl} className="member-login">Member Login</a>;
  return <>
    <button type="button" className="member-login" onClick={() => dialog.current?.showModal()}>Member Login</button>
    <dialog className="dialog" ref={dialog} aria-labelledby={title}>
      <button className="dialog-close" type="button" aria-label="Đóng" onClick={() => dialog.current?.close()}>×</button>
      <h2 id={title}>Member Login</h2>
      <p>Cổng thành viên BFit chưa mở.</p>
      <a className="text-link" href="#membership" onClick={() => dialog.current?.close()}>Xem chương trình thành viên</a>
    </dialog>
  </>;
}

export function FooterControls() {
  const dialog = useRef<HTMLDialogElement>(null);
  return <>
    <button className="text-link" type="button" onClick={() => dialog.current?.showModal()}>Chính sách dữ liệu</button>
    <dialog className="dialog" ref={dialog} aria-labelledby="privacy-title">
      <button className="dialog-close" type="button" aria-label="Đóng" onClick={() => dialog.current?.close()}>×</button>
      <h2 id="privacy-title">Chính sách dữ liệu</h2>
      <PrivacyCopy />
    </dialog>
  </>;
}
