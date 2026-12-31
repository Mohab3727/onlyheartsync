import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type Persona } from '../lib/api';
import { AIBadge } from '../components/Brand';
import { IconCheck, IconHeart, IconLock, IconMessage, IconShield, IconSpark } from '../components/Layout';

export default function Landing() {
  const [showcase, setShowcase] = useState<Persona[]>([]);

  useEffect(() => {
    let alive = true;
    api<{ profiles: Persona[] }>('/api/profiles')
      .then((r) => {
        if (!alive) return;
        const picks = [0, 25, 12, 38].map((i) => r.profiles[i]).filter(Boolean);
        setShowcase(picks);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  return (
    <>
      {/* ── Hero ── */}
      <section className="hero">
        <div className="container hero-grid">
          <div className="hero-copy">
            <span className="eyebrow hero-eyebrow">Adults-only AI companions · 18+</span>
            <h1>Meet someone <em>unforgettable</em>…<br />even if she's made of ideas.</h1>
            <p className="hero-lede">
              HeartSync is a premium social club for grown-ups: 50 distinct AI personalities from America and Europe,
              each with her own voice, story and way of listening. Every character is openly AI — so the connection
              is honest and the conversation is yours.
            </p>
            <div className="hero-ctas">
              <Link to="/register" className="btn btn-gold btn-lg">Create your free account</Link>
              <Link to="/discover" className="btn btn-light btn-lg">Browse the 50 personalities</Link>
            </div>
            <div className="hero-trust">
              <span><IconCheck size={15} /> 25 American + 25 European personalities</span>
              <span><IconCheck size={15} /> Document-assisted age assurance</span>
              <span><IconCheck size={15} /> Clear AI disclosure on every profile</span>
            </div>
          </div>

          <div className="hero-showcase" aria-hidden={showcase.length === 0}>
            <img className="hero-seal" src="/brand/heartsync-logo.jpeg" alt="" width={96} height={96} />
            {showcase.length === 0
              ? [0, 1, 2, 3].map((i) => (
                <div className="hero-card" key={i}>
                  <div className="skeleton" style={{ width: '100%', height: '100%', borderRadius: 0 }} />
                </div>
              ))
              : showcase.map((p) => (
                <div className="hero-card" key={p.slug}>
                  <img src={p.gallery[0]} alt="" loading="eager" decoding="async" width={360} height={440} />
                  <div className="hero-card-tag">
                    <span className="hero-card-name">{p.name}, {p.age}</span>
                    <AIBadge subtle />
                  </div>
                </div>
              ))}
          </div>
        </div>
      </section>

      {/* ── Pillars ── */}
      <section className="section">
        <div className="container">
          <div className="section-head">
            <span className="eyebrow">The HeartSync difference</span>
            <h2>Designed like a private club, built to feel honest.</h2>
            <p>No fake photos of real people. No hidden bots. Just carefully written personalities who remember what you told them and always stay in character.</p>
          </div>
          <div className="pillars">
            <div className="pillar">
              <div className="pillar-icon"><IconHeart size={22} /></div>
              <h3>50 written characters</h3>
              <p>Each personality was authored with her own biography, quirks, humour and conversation rhythm — from a Brooklyn photographer to a Lisbon oceanographer.</p>
            </div>
            <div className="pillar">
              <div className="pillar-icon"><IconMessage size={22} /></div>
              <h3>Conversations that remember</h3>
              <p>Detail memory keeps track of your name, favourite things and what you were talking about last time, so you never have to start from zero.</p>
            </div>
            <div className="pillar">
              <div className="pillar-icon"><IconShield size={22} /></div>
              <h3>Transparent by design</h3>
              <p>Every profile, message and page repeat the same fact: this is an AI-generated character, not a real person. Trust is part of the experience.</p>
            </div>
          </div>
        </div>
      </section>

      {/* ── Regions ── */}
      <section className="section section-cream">
        <div className="container">
          <div className="section-head">
            <span className="eyebrow">Two worlds, one club</span>
            <h2>American sparkle or European elegance?</h2>
            <p>Browse by region to meet personalities grouped by the culture that shaped them.</p>
          </div>
          <div className="region-row">
            <Link to="/discover?region=us" className="region-panel us">
              <span className="region-flag">🇺🇸</span>
              <h3>The American Collection</h3>
              <p>From New York penthouses to Malibu sunsets and Austin honky-tonks — outspoken, warm and quick to laugh.</p>
              <div className="region-count">25<small>AI profiles</small></div>
            </Link>
            <Link to="/discover?region=eu" className="region-panel eu">
              <span className="region-flag">🇪🇺</span>
              <h3>The European Collection</h3>
              <p>Parisian ateliers, Italian coastlines, Berlin nights and Nordic calm — poetic, sharp and full of atmosphere.</p>
              <div className="region-count">25<small>AI profiles</small></div>
            </Link>
          </div>
        </div>
      </section>

      {/* ── How it works ── */}
      <section className="section">
        <div className="container">
          <div className="section-head">
            <span className="eyebrow">How HeartSync works</span>
            <h2>Three steps to your first conversation.</h2>
          </div>
          <div className="steps">
            <div className="step">
              <div className="step-num">01</div>
              <h3>Create your account</h3>
              <p>Join with an email address and confirm you are 18 or older. Then complete a quick document-assisted age assurance check.</p>
            </div>
            <div className="step">
              <div className="step-num">02</div>
              <h3>Discover your favourites</h3>
              <p>Filter the 50 AI personalities by region, vibe or interest, search by name or city, and open full profiles.</p>
            </div>
            <div className="step">
              <div className="step-num">03</div>
              <h3>Start talking</h3>
              <p>Open a private conversation with any character. She remembers your details and always tells you she is AI.</p>
            </div>
          </div>
        </div>
      </section>

      {/* ── Safety band ── */}
      <section className="section" style={{ paddingTop: 0 }}>
        <div className="container">
          <div className="safety-band">
            <div>
              <span className="eyebrow" style={{ color: 'var(--gold)' }}>Adults only · 18+</span>
              <h2>Built for grown-ups, protected for everyone.</h2>
              <p>
                HeartSync is intended for adults. Age confirmation alone is never treated as proof — access to profiles and chat
                unlocks only after document-assisted age assurance. You can block any character and report anything that feels deceptive.
              </p>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 20 }}>
                <Link to="/safety" className="btn btn-gold">Read the safety center</Link>
                <Link to="/ai-disclosure" className="btn btn-light">AI disclosure</Link>
              </div>
            </div>
            <ul className="safety-list">
              <li><IconLock size={16} /> <span>Document-assisted age assurance before profiles and chat unlock</span></li>
              <li><IconCheck size={16} /> <span>Identity documents are checked locally and never uploaded or stored</span></li>
              <li><IconShield size={16} /> <span>One-tap block and confidential reporting on every profile and chat</span></li>
              <li><IconSpark size={16} /> <span>No impersonation of real people — every character is disclosed AI</span></li>
            </ul>
          </div>
        </div>
      </section>
    </>
  );
}
