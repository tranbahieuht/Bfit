/* eslint-disable @next/next/no-img-element */
import { basePath, benefits, contactHref, conversation, principles, steps } from '../components/content';
import { Journey } from '../components/Journey';
import { genesisBootstrap } from '../experience/genesis';
import { FooterControls } from '../components/Membership';
import { formatMembershipPrice, membershipPlans } from '../lib/membership-plans';

const image = (file: string) => `${basePath}/${file}`;

export default function Home() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: genesisBootstrap }} />
      <a className="skip" data-genesis-block href="#main">Chuyển đến nội dung</a>
      <Journey />
      <main id="main" data-genesis-block tabIndex={-1}>
        <section id="origin" className="chapter origin" aria-labelledby="origin-title">
          <div className="chapter-panel hero-panel">
            <div className="hero-plate" aria-hidden="true">
              <img className="logo-still" src={image('hero-sculpture.webp')} width="1200" height="935" alt="" fetchPriority="high" />
            </div>
            <div className="hero-copy">
              <div className="hero-signature">
                <h1 id="origin-title" className="hero-title" lang="en">BFIT</h1>
                <p className="hero-tagline" lang="en">The Evolution of Living.</p>
              </div>
              <a href="#body" className="scroll-prompt"><span className="scroll-prompt-face">Khám phá BFit</span></a>
            </div>
          </div>
        </section>
        {principles.map(({ id, label, title, subtitle, copy, keywords }) => (
          <section id={id} key={id} className={`chapter principle ${id}`} aria-labelledby={`${id}-title`}>
            <div className="chapter-panel">
              {id === 'body' ? <div className="container body-layout">
                <div className="body-heading">
                  <p className="kicker">{label}</p>
                  <h2 id="body-title" lang="en">Body</h2>
                  <p className="body-subtitle" lang="en">{subtitle}</p>
                </div>
                <div className="body-story">
                  <div className="prose">{copy.map((line) => <p key={line}>{line}</p>)}</div>
                  <ul className="keywords" aria-label={`Các khía cạnh của ${label.toLowerCase()}`}>{keywords.map((word) => <li key={word}>{word}</li>)}</ul>
                </div>
                <img className="body-still" src={image('cgi/universe/body.webp')} alt="" loading="lazy" decoding="async" />
              </div> : <div className="container chapter-layout">
                <div className="editorial">
                  <p className="kicker"><span className="signal" />{label}</p>
                  <div className="type-mask"><h2 className="display" id={`${id}-title`} lang="en">{title}</h2></div>
                  <p className="subtitle" lang="en">{subtitle}</p>
                  <div className="prose">{copy.map((line) => <p key={line}>{line}</p>)}</div>
                  <ul className="keywords" aria-label={`Các khía cạnh của ${label.toLowerCase()}`}>{keywords.map((word) => <li key={word}>{word}</li>)}</ul>
                </div>
                <div className="chapter-art" aria-hidden="true"><img src={image(`cgi/universe/${id}.webp`)} alt="" loading="lazy" decoding="async" /></div>
              </div>}
            </div>
          </section>
        ))}
        <section id="bana" className="chapter bana" aria-labelledby="bana-title">
          <div className="chapter-panel">
            <img className="bana-still" src={image('cgi/universe/bana.webp')} alt="" loading="lazy" decoding="async" />
            <div className="container bana-layout">
              <div className="editorial">
                <p className="kicker"><span className="signal" /> Trí tuệ cá nhân</p>
                <div className="type-mask"><h2 className="display" id="bana-title" lang="en">Meet <br /><span className="bana-name">BANA.</span></h2></div>
                <p className="subtitle" lang="en">Intelligence that understands your life.</p>
                <p className="byline">Phát triển bởi Banana Group</p>
                <div className="prose"><p>Một trí tuệ hiểu bạn, ghi nhớ những điều quan trọng và thích nghi với cuộc sống của bạn.</p><p>BANA giúp bạn biến những dự định tốt đẹp thành những thay đổi thực tế.</p></div>
                <ul className="keywords" aria-label="Vai trò của BANA"><li>Bạn đồng hành</li><li>Hỗ trợ thói quen</li><li>Trợ lý lối sống</li></ul>
              </div>
              <figure className="conversation">
                <figcaption>Hội thoại minh họa</figcaption>
                <ol>{conversation.map(([speaker, message]) => <li key={message}><span>{speaker}</span><p>{message}</p></li>)}</ol>
              </figure>
            </div>
          </div>
        </section>
        <section id="experience" className="chapter experience" aria-labelledby="experience-title">
          <div className="chapter-panel">
            <div className="container experience-layout">
              <div className="editorial">
                <p className="kicker"><span className="signal" /> Trải nghiệm BFit</p>
                <div className="type-mask"><h2 className="display" id="experience-title" lang="en">Your life.<br /><span>Just better.</span></h2></div>
                <div className="prose">
                  <p>Cuộc sống đã đủ phức tạp. Việc sống khỏe không nên như vậy.</p>
                  <p>Bạn chỉ cần chia sẻ về cuộc sống của mình. BFit cùng bạn xây dựng kế hoạch chăm sóc sức khỏe, kết hợp trí tuệ nhân tạo với sự đồng hành của con người.</p>
                </div>
                <ol className="steps">{steps.map(([step, detail], i) => <li key={step}><span className="step-number" aria-hidden="true">0{i + 1}</span><div><h3 lang="en">{step}</h3><p>{detail}</p></div></li>)}</ol>
              </div>
              <div className="film" aria-label="Những khoảnh khắc đời thường">
                <img src={image('work.webp')} alt="Làm việc bên cửa sổ" loading="lazy" decoding="async" />
                <img src={image('food.webp')} alt="Chuẩn bị một bữa ăn tại nhà" loading="lazy" decoding="async" />
                <img src={image('movement.webp')} alt="Vươn người trên thảm tập tại nhà" loading="lazy" decoding="async" />
                <img src={image('rest.webp')} alt="Dành một khoảnh khắc nghỉ ngơi" loading="lazy" decoding="async" />
              </div>
            </div>
          </div>
        </section>
        <section id="return" className="chapter return" aria-labelledby="return-title">
          <div className="chapter-panel">
            <div className="container return-layout">
              <div className="return-plate" aria-hidden="true"><img className="logo-still" src={image('brand.svg')} alt="" /></div>
              <div className="editorial">
                <h2 className="display" id="return-title" lang="en">Everything<br />begins within.</h2>
                <p className="subtitle">Mọi thay đổi đều bắt đầu từ bên trong.</p>
              </div>
            </div>
          </div>
        </section>
        <section id="membership" className="chapter membership" aria-labelledby="membership-title">
          <div className="container membership-layout">
            <div className="membership-intro">
              <p className="kicker"><span className="signal" /> Founding Membership</p>
              <h2 className="display" id="membership-title" lang="en">The First 20.</h2>
              <p className="subtitle">20 thành viên đầu tiên. Một hành trình hướng tới cuộc sống tốt hơn.</p>
              <a className="text-link membership-learn" href="#experience">Tìm hiểu BFit</a>
            </div>
            <div className="membership-offer">
              <ul className="membership-plans" role="list" aria-label="Các gói thành viên">
                {membershipPlans.map((plan) => (
                  <li key={plan.id} className="membership-plan" data-featured={plan.id === '90-days' || undefined}>
                    <div>
                      <h3>{plan.label}</h3>
                      <p className="membership-price"><strong>{formatMembershipPrice(plan.price)}</strong><span> / {plan.period}</span></p>
                      {plan.monthlyEquivalent !== null && <p className="membership-equivalent">Tương đương {formatMembershipPrice(plan.monthlyEquivalent)}/tháng</p>}
                    </div>
                    <a className="membership-plan-link" href={`${contactHref}?plan=${plan.id}`}>
                      Chọn {plan.label.toLowerCase()}<span aria-hidden="true">→</span>
                    </a>
                  </li>
                ))}
              </ul>
              <div className="membership-benefits">
                <h3>Quyền lợi thành viên</h3>
                <ul>{benefits.map((benefit) => <li key={benefit}>{benefit}</li>)}</ul>
              </div>
            </div>
          </div>
          <footer className="container footer">
            <a href="#origin" className="footer-brand"><img src={image('brand.svg')} alt="" width="38" height="30" /><strong>BFIT</strong><span lang="en">The Evolution of Living.</span></a>
            <div className="footer-credits" lang="en"><span>A Banana Group Venture.</span><span>Powered by BANA.</span></div>
            <FooterControls />
          </footer>
        </section>
      </main>
    </>
  );
}
