export function WaypointRotor() {
  return (
    <main className="wr-specimen">
      <style>{`
        .wr-specimen {
          --wr-ink: #10110e;
          --wr-paper: #f4f1e7;
          --wr-cream: #e5e0d2;
          --wr-amber: #ffb400;
          --wr-muted: #77766d;
          box-sizing: border-box;
          width: 100%;
          min-height: 620px;
          padding: 22px 24px 20px;
          overflow: hidden;
          color: var(--wr-ink);
          background:
            radial-gradient(ellipse at 82% 0%, rgba(255, 180, 0, .11), transparent 38%),
            var(--wr-paper);
          font-family: "DM Sans", "Avenir Next", sans-serif;
          position: relative;
        }
        .wr-specimen *, .wr-specimen *::before, .wr-specimen *::after { box-sizing: border-box; }
        .wr-specimen::after {
          content: "";
          position: absolute;
          inset: 0;
          pointer-events: none;
          opacity: .13;
          background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 180 180' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.18'/%3E%3C/svg%3E");
          mix-blend-mode: multiply;
        }
        .wr-inner { width: min(100%, 382px); margin: 0 auto; position: relative; z-index: 1; }
        .wr-topline { display: flex; justify-content: space-between; align-items: center; padding-bottom: 12px; border-bottom: 1px solid rgba(16,17,14,.2); }
        .wr-kicker, .wr-index, .wr-micro, .wr-sample-label { font-family: "Space Mono", monospace; text-transform: uppercase; letter-spacing: .12em; }
        .wr-kicker { font-size: 9px; font-weight: 700; }
        .wr-index { font-size: 9px; color: #716f64; }
        .wr-title { margin: 16px 0 13px; font-family: "Space Mono", monospace; font-size: 11px; line-height: 1.35; letter-spacing: .03em; font-weight: 700; }
        .wr-hero {
          height: 276px;
          border-radius: 4px;
          color: var(--wr-paper);
          background: var(--wr-ink);
          display: flex;
          align-items: center;
          justify-content: center;
          position: relative;
          overflow: hidden;
        }
        .wr-hero::before, .wr-hero::after { content: ""; position: absolute; background: rgba(244,241,231,.09); }
        .wr-hero::before { width: 1px; height: 100%; left: 50%; top: 0; }
        .wr-hero::after { height: 1px; width: 100%; left: 0; top: 50%; }
        .wr-icon-wrap { width: 206px; height: 206px; position: relative; z-index: 1; filter: drop-shadow(0 8px 12px rgba(0,0,0,.2)); }
        .wr-icon-wrap svg { display: block; width: 100%; height: 100%; }
        .wr-scale { position: absolute; font-family: "Space Mono", monospace; font-size: 8px; letter-spacing: .12em; color: rgba(244,241,231,.5); }
        .wr-scale-top { top: 14px; left: 16px; }
        .wr-scale-bottom { bottom: 13px; right: 16px; }
        .wr-brand { display: flex; align-items: center; gap: 14px; padding: 17px 1px 15px; border-bottom: 1px solid rgba(16,17,14,.2); }
        .wr-mini-mark { width: 37px; height: 37px; flex: none; }
        .wr-mini-mark svg { width: 100%; height: 100%; display: block; }
        .wr-wordmark { min-width: 0; }
        .wr-name { font-size: 17px; line-height: 1.05; font-weight: 800; letter-spacing: -.055em; }
        .wr-name span { color: #a26c00; }
        .wr-subtitle { margin-top: 5px; font-family: "Space Mono", monospace; font-size: 8px; letter-spacing: .16em; color: #64635c; }
        .wr-bottom { padding-top: 14px; display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
        .wr-sample { min-height: 90px; padding: 10px 11px; border: 1px solid rgba(16,17,14,.2); background: rgba(255,255,255,.22); display: flex; flex-direction: column; justify-content: space-between; }
        .wr-sample-label { font-size: 7px; color: #706e64; }
        .wr-sample-icon { width: 38px; height: 38px; align-self: center; }
        .wr-sample-icon svg { display: block; width: 100%; height: 100%; }
        .wr-sample-dark { background: var(--wr-ink); border-color: var(--wr-ink); }
        .wr-sample-dark .wr-sample-label { color: rgba(244,241,231,.58); }
        .wr-mono { width: 38px; height: 38px; align-self: center; color: var(--wr-ink); }
        .wr-mono svg { width: 100%; height: 100%; display: block; }
        .wr-footer { display: flex; justify-content: space-between; align-items: center; padding-top: 13px; }
        .wr-note { font-size: 9px; color: #5d5c54; letter-spacing: .01em; }
        .wr-signal { display: flex; align-items: center; gap: 5px; font-family: "Space Mono", monospace; font-size: 7px; letter-spacing: .11em; color: #66645b; }
        .wr-signal i { display: block; width: 6px; height: 6px; border-radius: 50%; background: var(--wr-amber); }
        @media (max-width: 380px) {
          .wr-specimen { padding: 18px 17px; }
          .wr-hero { height: 250px; }
          .wr-icon-wrap { width: 188px; height: 188px; }
          .wr-name { font-size: 15px; }
        }
      `}</style>
      <div className="wr-inner">
        <div className="wr-topline">
          <span className="wr-kicker">ANC UAV / Identity studies</span>
          <span className="wr-index">Field series · 01</span>
        </div>
        <h1 className="wr-title">01 · Waypoint Rotor</h1>

        <section className="wr-hero" aria-label="Waypoint Rotor primary app icon">
          <span className="wr-scale wr-scale-top">TOP VIEW / 01</span>
          <span className="wr-scale wr-scale-bottom">HDG → TRACK</span>
          <div className="wr-icon-wrap">
            <RotorMark variant="hero" />
          </div>
        </section>

        <section className="wr-brand" aria-label="ANC UAV wordmark">
          <div className="wr-mini-mark"><RotorMark variant="mini" /></div>
          <div className="wr-wordmark">
            <div className="wr-name">Aviate<span>.</span>Navigate<span>.</span><br />Communicate</div>
            <div className="wr-subtitle">UAV FIELD REFERENCE · OFFLINE FIRST</div>
          </div>
        </section>

        <section className="wr-bottom" aria-label="Small and monochrome logo samples">
          <div className="wr-sample">
            <span className="wr-sample-label">Home screen / 60 px</span>
            <div className="wr-sample-icon"><RotorMark variant="small" /></div>
          </div>
          <div className="wr-sample wr-sample-dark">
            <span className="wr-sample-label">Single ink / reverse</span>
            <div className="wr-mono"><RotorMark variant="mono" /></div>
          </div>
        </section>
        <footer className="wr-footer">
          <span className="wr-note">Aviation first. Heading held.</span>
          <span className="wr-signal"><i /> FIELD-READY / NEUTRAL</span>
        </footer>
      </div>
    </main>
  );
}

function RotorMark({ variant }: { variant: "hero" | "mini" | "small" | "mono" }) {
  const isHero = variant === "hero";
  const isMono = variant === "mono";
  const bg = isHero ? "#ffb400" : isMono ? "#f4f1e7" : "#10110e";
  const ink = isHero ? "#10110e" : isMono ? "#10110e" : "#ffb400";
  const accent = isHero ? "#f4f1e7" : isMono ? "#10110e" : "#f4f1e7";
  return (
    <svg viewBox="0 0 200 200" role="img" aria-label="Top-down multirotor with a forward heading pointer">
      <path d="M100 5 L190 52 L190 148 L100 195 L10 148 L10 52 Z" fill={bg} />
      <path d="M100 16 L178 57 L178 143 L100 184 L22 143 L22 57 Z" fill="none" stroke={ink} strokeWidth="2" opacity=".65" />
      <path d="M100 17 L100 37" stroke={ink} strokeWidth="3" strokeLinecap="square" />
      <path d="M100 17 L91 31 L109 31 Z" fill={ink} />
      <path d="M100 39 L100 57" stroke={ink} strokeWidth="2" opacity=".7" />
      <path d="M100 144 L100 164" stroke={ink} strokeWidth="2" opacity=".7" />
      <path d="M54 100 L146 100" stroke={ink} strokeWidth="2" opacity=".48" />
      <path d="M66 66 L134 134 M134 66 L66 134" stroke={ink} strokeWidth="12" strokeLinecap="round" />
      <path d="M66 66 L134 134 M134 66 L66 134" stroke={bg} strokeWidth="3" strokeLinecap="round" />
      <g fill={bg} stroke={ink} strokeWidth="3">
        <rect x="51" y="47" width="30" height="30" rx="9" />
        <rect x="119" y="47" width="30" height="30" rx="9" />
        <rect x="51" y="123" width="30" height="30" rx="9" />
        <rect x="119" y="123" width="30" height="30" rx="9" />
      </g>
      <g fill="none" stroke={ink} strokeWidth="2">
        <ellipse cx="66" cy="62" rx="13" ry="5" />
        <ellipse cx="134" cy="62" rx="13" ry="5" />
        <ellipse cx="66" cy="138" rx="13" ry="5" />
        <ellipse cx="134" cy="138" rx="13" ry="5" />
      </g>
      <path d="M100 56 L124 94 L115 111 L100 120 L85 111 L76 94 Z" fill={ink} />
      <path d="M100 61 L100 101" stroke={accent} strokeWidth="3" strokeLinecap="round" />
      <path d="M94 101 L100 109 L106 101" fill="none" stroke={accent} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="100" cy="125" r="5" fill={ink} />
      <path d="M92 132 Q100 139 108 132" fill="none" stroke={ink} strokeWidth="2" strokeLinecap="round" />
      {isHero && (
        <>
          <path d="M48 100 H60 M140 100 H152 M100 42 V50" stroke={ink} strokeWidth="2" />
          <path d="M150 66 Q160 70 163 80 M50 66 Q40 70 37 80" fill="none" stroke={ink} strokeWidth="2" strokeLinecap="round" />
        </>
      )}
      {variant === "small" && <path d="M100 75 Q112 69 122 76" fill="none" stroke={accent} strokeWidth="3" strokeLinecap="round" />}
    </svg>
  );
}
