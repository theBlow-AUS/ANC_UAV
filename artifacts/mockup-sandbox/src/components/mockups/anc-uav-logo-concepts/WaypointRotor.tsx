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
        .wr-sample-icon { width: 46px; height: 46px; align-self: center; }
        .wr-sample-icon svg { display: block; width: 100%; height: 100%; }
        .wr-sample-dark { background: var(--wr-ink); border-color: var(--wr-ink); }
        .wr-sample-dark .wr-sample-label { color: rgba(244,241,231,.58); }
        .wr-mono { width: 46px; height: 46px; align-self: center; color: var(--wr-ink); }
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
  const mapFill = isHero ? "#e6a300" : isMono ? "#d8d3c5" : "#29271f";
  const mapLine = isHero ? "#10110e" : isMono ? "#10110e" : "#a9832b";
  const detail = isHero ? "#f4f1e7" : isMono ? "#f4f1e7" : "#10110e";
  return (
    <svg viewBox="0 0 200 200" role="img" aria-label="Enterprise quadcopter over Australia with cardinal compass arrows and an A.N.C label below the Great Australian Bight">
      <path d="M100 5 L190 52 L190 148 L100 195 L10 148 L10 52 Z" fill={bg} />
      <path d="M100 16 L178 57 L178 143 L100 184 L22 143 L22 57 Z" fill="none" stroke={ink} strokeWidth="2" opacity=".65" />
      <g fill={ink}>
        <path d="M100 22 L106 34 L100 31 L94 34 Z" />
        <path d="M178 100 L166 106 L169 100 L166 94 Z" />
        <path d="M100 178 L94 166 L100 169 L106 166 Z" />
        <path d="M22 100 L34 94 L31 100 L34 106 Z" />
      </g>

      <g fill={mapFill} stroke={mapLine} strokeWidth="1.35" strokeLinejoin="round" opacity=".98">
        <path d="M146.7,148.3 L148.7,148.5 L148.9,152.9 L147.8,154.2 L147.4,157.1 L146.3,156.1 L144,158.7 L141.3,158.4 L139.3,155.2 L138.9,152.8 L137,149.6 L137,147.9 L142.4,149.5 Z" />
        <path d="M76,116.7 L69.7,119.4 L67.9,122.8 L63,123.2 L60.1,122.6 L55.5,123.1 L53.6,125.1 L52.6,124.9 L49.4,127.1 L44.8,127 L39.5,123.9 L39.6,121.8 L41.2,121.3 L41.8,120.5 L41.7,114.4 L40,110.7 L39.6,106.5 L38.2,103 L36.7,101.6 L36.3,98.7 L34,94.2 L35.4,95.8 L34.3,92.4 L36.9,94.9 L36.9,93 L34.2,87.8 L35.7,82.9 L35.3,80.8 L36.7,78.1 L36.9,80.9 L38.3,78.4 L45.1,74.2 L47.5,74.4 L52,72.6 L53.4,71.5 L55.2,71.6 L58.7,70.5 L63.2,65 L63.4,61.6 L65.7,58.4 L67.1,61.6 L68.5,60.9 L67.3,59.1 L68.4,57.3 L69.8,58.1 L70.2,55.3 L72.8,52.1 L74.5,51.4 L74.5,50.4 L76,50.8 L76,49.9 L79,48.9 L83.3,52.8 L87.4,53.1 L86.7,51.1 L88.3,48.2 L89.8,47.2 L89.3,46.3 L90.7,44.2 L92.7,42.9 L94.4,43.3 L97.1,42.6 L97.1,40.7 L94.7,39.5 L96.4,39 L100.3,41.4 L103.1,42.4 L104,42 L106.1,43.1 L110,41.7 L111.5,43.5 L109.4,47 L108.2,47.1 L108.6,48.6 L106.5,52.2 L106.7,53.2 L111.8,56.5 L115.9,59.9 L118.6,60.8 L119.1,62 L122.2,63.2 L124.3,62 L125.7,58.4 L127.1,53.4 L126.5,48.5 L127.5,44.9 L127,43.7 L128.5,38.7 L129.7,37.3 L130.9,41.4 L131.7,41.9 L131.8,43.4 L133,45.3 L133.2,48.7 L134.3,51.6 L136.5,50.2 L139.1,53.2 L138.8,54.8 L139.5,58 L140,59.8 L140.8,60.3 L141.7,63.4 L141.4,65.3 L142.4,67.8 L150.5,73.1 L150.1,74 L152,76.3 L153.2,80.3 L154.5,79.5 L155.9,81.1 L156.7,80.5 L157.2,84.4 L163.7,91.1 L164.6,94 L164.4,98.4 L166,101.5 L163.8,114.5 L162.3,117.9 L159.9,119.7 L155.4,129.4 L154.3,135.8 L152.4,137.1 L148.7,137.2 L145.7,138.8 L142.2,141.8 L137.5,139.5 L138,137.6 L136.2,138.3 L133.3,140.9 L123.6,138 L121.5,135.8 L120.1,131.1 L118.5,129.6 L115.3,129.2 L116.4,127.4 L115.6,124.6 L114,127.2 L111.1,127.9 L112.8,125.8 L113.3,123.7 L114.6,121.9 L114.3,119.2 L111.6,122.3 L109.6,123.6 L108.3,126.5 L105.8,125 L105.9,123 L102.1,119 L102.7,118.1 L98.5,115.9 L96.2,115.8 L93,114 L87.1,114.3 L79.2,116.9 Z" />
      </g>

      <g fill="none" stroke={ink} strokeLinecap="round" strokeLinejoin="round">
        <path d="M83 80 L59 67 M117 80 L141 67 M83 101 L59 132 M117 101 L141 132" strokeWidth="10" />
        <path d="M83 80 L59 67 M117 80 L141 67 M83 101 L59 132 M117 101 L141 132" stroke={detail} strokeWidth="2" />
      </g>

      <g fill="none" stroke={ink} strokeWidth="4" strokeLinecap="round">
        <path d="M42 59 Q59 54 76 59 M42 71 Q59 76 76 71" />
        <path d="M124 59 Q141 54 158 59 M124 71 Q141 76 158 71" />
        <path d="M42 130 Q59 125 76 130 M42 142 Q59 147 76 142" />
        <path d="M124 130 Q141 125 158 130 M124 142 Q141 147 158 142" />
      </g>

      <g fill={bg} stroke={ink} strokeWidth="3">
        <circle cx="59" cy="65" r="8" />
        <circle cx="141" cy="65" r="8" />
        <circle cx="59" cy="136" r="8" />
        <circle cx="141" cy="136" r="8" />
      </g>
      <g fill={ink}>
        <circle cx="59" cy="65" r="2.5" />
        <circle cx="141" cy="65" r="2.5" />
        <circle cx="59" cy="136" r="2.5" />
        <circle cx="141" cy="136" r="2.5" />
      </g>

      <path d="M78 70 L122 70 L130 83 L119 106 L111 114 L89 114 L81 106 L70 83 Z" fill={ink} />
      <path d="M88 75 L100 65 L112 75 L117 84 L83 84 Z" fill={ink} />
      <path d="M92 75 L100 68 L108 75" fill="none" stroke={detail} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

      <g fill="none" stroke={detail} strokeWidth="3" strokeLinecap="round">
        <path d="M78 96 L72 104 L72 119 L79 124" />
        <path d="M122 96 L128 104 L128 119 L121 124" />
        <path d="M71 123 H83 M117 123 H129" strokeWidth="4" />
      </g>

      <path d="M88 109 L112 109 L109 118 L106 121 L94 121 L91 118 Z" fill={bg} stroke={ink} strokeWidth="2.5" />
      <path d="M94 121 L94 126 L106 126 L106 121" fill={ink} />
      <rect x="93" y="126" width="14" height="12" rx="2" fill={ink} />
      <circle cx="100" cy="132" r="3.2" fill={detail} />
      <circle cx="100" cy="132" r="1.4" fill={ink} />
      <text x="100" y="148" textAnchor="middle" fill={ink} fontSize="7" fontWeight="800" letterSpacing="1.4">A.N.C</text>
    </svg>
  );
}
