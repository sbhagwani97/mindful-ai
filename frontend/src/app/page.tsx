import React from "react";
import Link from "next/link";
import { BrandMark } from "@/components/AppShell";
import { BreathingInstrument } from "@/components/BreathingInstrument";
import { HorizonCanvas } from "@/components/HorizonCanvas";
import { LandingSwitcher } from "@/components/LandingSwitcher";
import { SeasonToggle } from "@/components/SeasonToggle";

const PRACTICES = [
  {
    name: "Guided meditation",
    detail: "Choose your mood and length; read as it streams or listen hands-free.",
    unit: "3 to 10 min",
  },
  {
    name: "Voice narration",
    detail: "Synthesize calm MP3 audio in six voices and replay any saved session.",
    unit: "Six voices",
  },
  {
    name: "Reflection journal",
    detail: "Multi-turn conversation saved in searchable, user-isolated history.",
    unit: "Threaded",
  },
  {
    name: "Breathing pacer",
    detail: "Four timed cadences with subtle Web Audio chimes that run offline.",
    unit: "Four cadences",
  },
] as const;

export default function HomePage() {
  return (
    <div className="marketing-page">
      <header className="top-bar">
        <div className="container top-bar__inner">
          <Link href="/" className="wordmark">
            <BrandMark />
            <span>Mindful AI</span>
          </Link>

          <nav className="site-nav__links" aria-label="Primary">
            <a href="#practices" className="site-nav__link">
              Practices
            </a>
            <a href="#modes" className="site-nav__link">
              Modes
            </a>
            <Link href="/login" className="site-nav__link">
              Sign in
            </Link>
            <SeasonToggle />
            <Link href="/signup" className="btn btn--app btn--primary">
              Create account
            </Link>
          </nav>
        </div>
      </header>

      <main>
        <section className="hero-stage" aria-labelledby="hero-heading">
          <HorizonCanvas />

          <div className="container hero-stage__grid">
            <div className="hero-stage__copy">
              <h1 id="hero-heading">Quiet practice, every hour.</h1>
              <p className="lead">
                Guided meditations, spoken audio, and paced breathing in one private space.
              </p>
              <div className="hero-stage__actions">
                <Link href="/signup" className="btn btn--hero btn--primary">
                  Create account
                </Link>
                <Link href="/login" className="btn btn--hero hero-stage__secondary">
                  Sign in
                </Link>
              </div>
            </div>

            <BreathingInstrument compact />
          </div>
        </section>

        <section id="practices" className="section">
          <div className="container">
            <div className="section__head">
              <h2>Four quiet instruments</h2>
              <p className="lead">
                Every session stays tied to your account, ready to revisit whenever you return.
              </p>
            </div>

            <div className="practice-rows">
              {PRACTICES.map((item) => (
                <div key={item.name} className="practice-row">
                  <h3>{item.name}</h3>
                  <div className="practice-row__meta">
                    <p>{item.detail}</p>
                    <span className="practice-row__unit">{item.unit}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="modes" className="section--band">
          <div className="container">
            <div className="section__head">
              <h2>Built around how you pause</h2>
              <p className="lead">
                Switch between streamed guidance, written reflection, and timed breathwork.
              </p>
            </div>

            <LandingSwitcher />
          </div>
        </section>

        <section className="statement-band">
          <div className="container statement-band__inner">
            <p className="display-s statement-band__quote">
              Private by default. Your notes, sessions, and audio tracks belong only to your account.
            </p>
            <Link href="/signup" className="btn btn--hero btn--primary">
              Start your practice
            </Link>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container site-footer__inner">
          <span className="wordmark">
            <BrandMark />
            <span>Mindful AI</span>
          </span>
          <div className="site-footer__links">
            <Link href="/login">Sign in</Link>
            <Link href="/signup">Create account</Link>
            <Link href="/breathe">Breathing timer</Link>
            <Link href="/dashboard">Dashboard</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
