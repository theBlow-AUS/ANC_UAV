import React from "react";

export function CrewBeacon() {
  return (
    <main className="cb-specimen" aria-label="ANC UAV Crew Beacon logo concept">
      <style>{`
        .cb-specimen {
          --cb-ink: #11120f;
          --cb-amber: #ffb400;
          --cb-paper: #f5f2e8;
          --cb-muted: #77766e;
          box-sizing: border-box;
          width: 100%;
          max-width: 430px;
          height: 620px;
          margin: 0 auto;
          overflow: hidden;
          padding: 23px 27px 20px;
          color: var(--cb-ink);
          background:
            radial-gradient(ellipse at 50% 36%, rgba(255,180,0,.09), transparent 38%),
            var(--cb-paper);
          font-family: "Avenir Next", Avenir, "Segoe UI", sans-serif;
          position: relative;
          display: flex;
          flex-direction: column;
        }
        .cb-specimen, .cb-specimen * { box-sizing: border-box; }
        .cb-grain {
          position: absolute; inset: 0; pointer-events: none; opacity: .19;
          background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 180 180' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.86' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.12'/%3E%3C/svg%3E");
          mix-blend-mode: multiply;
        }
        .cb-top, .cb-main, .cb-wordmark, .cb-samples, .cb-footer { position: relative; z-index: 1; }
        .cb-top {
          display: flex; align-items: center; justify-content: space-between;
          padding-bottom: 13px; border-bottom: 1px solid rgba(17,18,15,.2);
        }
        .cb-overline, .cb-index, .cb-mini-label, .cb-footer {
          font-family: "SFMono-Regular", Consolas, "Liberation Mono", monospace;
          text-transform: uppercase; letter-spacing: .11em;
        }
        .cb-overline { font-size: 9px; font-weight: 700; }
        .cb-index { font-size: 9px; color: #5e5c53; }
        .cb-main {
          min-height: 267px;
          display: flex; flex-direction: column; align-items: center;
          justify-content: center; padding-top: 7px;
        }
        .cb-icon {
          width: 172px; height: 172px; border-radius: 38px;
          background: var(--cb-ink);
          box-shadow: 0 14px 28px rgba(17,18,15,.16), 0 2px 0 rgba(17,18,15,.28);
          display: grid; place-items: center;
          transform: translateY(-2px);
        }
        .cb-icon svg { width: 100%; height: 100%; display: block; }
        .cb-icon-caption {
          margin-top: 15px; display: flex; align-items: center; gap: 8px;
          font: 9px "SFMono-Regular", Consolas, monospace;
          color: #6c6a61; letter-spacing: .1em; text-transform: uppercase;
        }
        .cb-caption-rule { width: 19px; height: 1px; background: var(--cb-amber); }
        .cb-wordmark {
          display: flex; justify-content: space-between; align-items: flex-end;
          padding: 5px 0 17px; border-bottom: 1px solid rgba(17,18,15,.2);
        }
        .cb-name { font-size: 28px; line-height: .95; font-weight: 800; letter-spacing: -.055em; }
        .cb-name span { color: #77746b; font-weight: 500; }
        .cb-expanded {
          margin-top: 8px; font: 8px "SFMono-Regular", Consolas, monospace;
          letter-spacing: .12em; color: #66645b; text-transform: uppercase;
        }
        .cb-lockup-tag {
          text-align: right; font: 8px/1.55 "SFMono-Regular", Consolas, monospace;
          color: #5c5a51; text-transform: uppercase; letter-spacing: .07em;
        }
        .cb-samples {
          display: grid; grid-template-columns: 1fr 1fr; gap: 12px;
          padding-top: 14px;
        }
        .cb-sample {
          min-height: 83px; border: 1px solid rgba(17,18,15,.18);
          display: flex; align-items: center; gap: 12px; padding: 10px 11px;
          background: rgba(255,255,255,.22);
        }
        .cb-sample-dark { background: var(--cb-ink); border-color: var(--cb-ink); }
        .cb-mini-icon {
          width: 47px; height: 47px; flex: 0 0 auto;
          border-radius: 12px; overflow: hidden;
        }
        .cb-mini-icon svg { display: block; width: 100%; height: 100%; }
        .cb-mini-label { font-size: 8px; line-height: 1.55; color: #65635a; }
        .cb-sample-dark .cb-mini-label { color: #c6c2b6; }
        .cb-mini-label strong {
          display: block; color: var(--cb-ink); font-size: 8px; font-weight: 700;
        }
        .cb-sample-dark .cb-mini-label strong { color: var(--cb-paper); }
        .cb-footer {
          margin-top: auto; padding-top: 13px; display: flex;
          justify-content: space-between; align-items: center;
          border-top: 1px solid rgba(17,18,15,.2); color: #6d6a61;
          font-size: 7px;
        }
        .cb-footer b { color: var(--cb-ink); font-weight: 700; }
        @media (max-width: 360px) {
          .cb-specimen { padding-left: 18px; padding-right: 18px; }
          .cb-icon { width: 154px; height: 154px; }
          .cb-name { font-size: 25px; }
          .cb-samples { gap: 8px; }
          .cb-sample { gap: 8px; padding: 8px; }
        }
      `}</style>
      <div className="cb-grain" />

      <header className="cb-top">
        <div className="cb-overline">Aviate · Navigate · Communicate</div>
        <div className="cb-index">Field mark / 02</div>
      </header>

      <section className="cb-main" aria-label="Primary app icon">
        <div className="cb-icon">
          <BeaconMark variant="primary" />
        </div>
        <div className="cb-icon-caption">
          <span className="cb-caption-rule" />
          Crew Beacon · operational link
          <span className="cb-caption-rule" />
        </div>
      </section>

      <section className="cb-wordmark" aria-label="Brand wordmark">
        <div>
          <div className="cb-name">ANC <span>UAV</span></div>
          <div className="cb-expanded">Aviate. Navigate. Communicate.</div>
        </div>
        <div className="cb-lockup-tag">Crew to aircraft<br />One clear link</div>
      </section>

      <section className="cb-samples" aria-label="Logo size and monochrome samples">
        <div className="cb-sample">
          <div className="cb-mini-icon"><BeaconMark variant="small" /></div>
          <div className="cb-mini-label"><strong>Home screen</strong>40 px · full color</div>
        </div>
        <div className="cb-sample cb-sample-dark">
          <div className="cb-mini-icon"><BeaconMark variant="mono" /></div>
          <div className="cb-mini-label"><strong>Single ink</strong>Reproduction mark</div>
        </div>
      </section>

      <footer className="cb-footer">
        <span><b>02 · Crew Beacon</b> / concept study</span>
        <span>Field-ready by design</span>
      </footer>
    </main>
  );
}

function BeaconMark({ variant }: { variant: "primary" | "small" | "mono" }) {
  const isMono = variant === "mono";
  const amber = isMono ? "#f5f2e8" : "#ffb400";
  const cream = isMono ? "#f5f2e8" : "#f5f2e8";
  const scale = variant === "primary" ? 1 : 1;
  return (
    <svg
      viewBox="0 0 160 160"
      role="img"
      aria-label="Quadcopter linked by a directional radio signal to its crew"
      xmlns="http://www.w3.org/2000/svg"
    >
      <g transform={`scale(${scale})`}>
        {/* A purposeful, asymmetric radio path connects airframe to ground crew. */}
        <path d="M61 84 Q80 101 99 84" fill="none" stroke={amber} strokeWidth="3.2" strokeLinecap="round" />
        <path d="M51 82 Q80 110 109 82" fill="none" stroke={amber} strokeWidth="2.5" strokeLinecap="round" opacity=".78" />
        <path d="M41 79 Q80 119 119 79" fill="none" stroke={amber} strokeWidth="2" strokeLinecap="round" opacity=".52" />
        {/* Northward cue: a compact vector arrow, not a compass or alert glyph. */}
        <path d="M80 93 L80 116 M75.5 111 L80 116 L84.5 111" fill="none" stroke={cream} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        {/* Ground crew receiver: head + shoulders, deliberately abstract. */}
        <circle cx="80" cy="128" r="3.3" fill={amber} />
        <path d="M72.5 140 Q73 132.5 80 132.5 Q87 132.5 87.5 140" fill="none" stroke={amber} strokeWidth="3" strokeLinecap="round" />
        <path d="M76 140 H84" stroke={amber} strokeWidth="2.4" strokeLinecap="round" />
        {/* Four-rotor aircraft, top view; unequal arm angles give it a forward heading. */}
        <g stroke={cream} strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M72 47 L54 31 M88 47 L107 30 M72 57 L51 70 M88 57 L108 72" />
        </g>
        <g fill="none" stroke={cream} strokeWidth="3">
          <ellipse cx="49" cy="27" rx="9.5" ry="4.2" transform="rotate(34 49 27)" />
          <ellipse cx="112" cy="26" rx="9.5" ry="4.2" transform="rotate(-35 112 26)" />
          <ellipse cx="46" cy="75" rx="9.5" ry="4.2" transform="rotate(-32 46 75)" />
          <ellipse cx="114" cy="77" rx="9.5" ry="4.2" transform="rotate(34 114 77)" />
        </g>
        <path d="M70 43 Q80 38 90 43 L92 57 Q80 64 68 57 Z" fill={amber} />
        <path d="M76 44 L80 38 L84 44" fill="none" stroke={cream} strokeWidth="2" strokeLinejoin="round" />
        <circle cx="80" cy="52" r="2.2" fill="#11120f" />
        {/* Bright signal origin reads as a radio link, never a warning beacon. */}
        <circle cx="80" cy="66" r="2.2" fill={amber} />
      </g>
    </svg>
  );
}
