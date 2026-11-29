/* eslint-disable @next/next/no-img-element */
import type { Metadata } from 'next';
import { ConsultationForm } from '../../components/Membership';
import { basePath } from '../../components/content';
import './contact.css';

export const metadata: Metadata = {
  title: 'Liên hệ BFit',
  description: 'Gửi câu hỏi hoặc lời nhắn cho đội ngũ BFit và chọn phương thức liên hệ phù hợp với bạn.',
  ...(process.env.NEXT_PUBLIC_SITE_URL ? { alternates: { canonical: `${basePath}/lien-he/` } } : {}),
};

export default function ContactPage() {
  return <div className="contact-page">
    <header className="contact-shell contact-header">
      <a href={`${basePath}/`} className="wordmark contact-brand" aria-label="BFit, về trang chủ">
        <img src={`${basePath}/brand.svg`} width="30" height="24" alt="" /><span>BFIT</span>
      </a>
      <a href={`${basePath}/`} className="contact-back"><span aria-hidden="true">←</span> Trang chủ</a>
    </header>
    <main className="contact-shell contact-layout" id="main">
      <section className="contact-intro" aria-labelledby="contact-title">
        <h1 id="contact-title"><span>Liên hệ</span>{' '}<span>với BFit.</span></h1>
        <p>Chia sẻ câu hỏi của bạn và chọn cách để BFit phản hồi.</p>
        <div className="contact-art" aria-hidden="true">
          <img src={`${basePath}/hero-sculpture.webp`} width="1200" height="935" alt="" decoding="async" />
        </div>
      </section>
      <section className="contact-card" aria-labelledby="message-title">
        <h2 id="message-title">Gửi lời nhắn</h2>
        <ConsultationForm contactPage />
      </section>
    </main>
  </div>;
}
