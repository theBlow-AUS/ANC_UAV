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
          border-radius: 12px; overflow: hidden; background: var(--cb-ink);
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
  const cream = "#f5f2e8";
  const mapStroke = isMono ? "#f5f2e8" : "#ffb400";
  const mapFill = isMono ? "#f5f2e8" : "#ffb400";
  return (
    <svg
      viewBox="0 0 160 160"
      role="img"
      aria-label="Enterprise quadcopter and crew over Australia, surrounded by cardinal compass arrows, with an A.N.C label below the Great Australian Bight"
      xmlns="http://www.w3.org/2000/svg"
    >
      <g strokeLinejoin="round">
        <g fill={amber}>
          <path d="M80 6 L85 17 L80 14 L75 17 Z" />
          <path d="M154 80 L143 85 L146 80 L143 75 Z" />
          <path d="M80 154 L75 143 L80 146 L85 143 Z" />
          <path d="M6 80 L17 75 L14 80 L17 85 Z" />
        </g>
        {/* Public-domain Australia + Tasmania silhouette, locally embedded. */}
        <path d="M119.1 109.4 L120.8 109.6 L120.9 113.2 L120 114.3 L119.7 116.7 L118.8 115.9 L116.9 118 L116.3 117.8 L114.6 117.7 L112.9 115.1 L112.5 113.1 L110.9 110.5 L111 109.1 L112.8 109.4 L115.5 110.4 L117 110 L119.1 109.4 Z"
          fill={mapFill} fillOpacity={isMono ? ".035" : ".07"} stroke={mapStroke} strokeOpacity={isMono ? ".47" : ".48"} strokeWidth="1.35" />
        <path d="M59.9 83.4 L57 84.9 L54.6 85.6 L54.1 87.2 L53.1 88.4 L50.8 88.5 L49 88.8 L46.6 88.2 L44.6 88.6 L42.7 88.7 L41.1 90.3 L40.3 90.2 L38.9 91 L37.6 92 L35.6 91.9 L33.8 91.9 L30.9 89.9 L29.4 89.4 L29.4 87.6 L30.8 87.2 L31.3 86.5 L31.2 85.4 L31.5 83.3 L31.2 81.5 L29.7 78.5 L29.3 76.7 L29.4 75 L28.3 73 L28.2 72.1 L27 70.9 L26.7 68.6 L25.1 66.2 L24.7 64.9 L25.9 66.2 L25 63.4 L26.4 64.2 L27.2 65.4 L27.1 63.9 L25.8 61.5 L25.5 60.5 L24.9 59.6 L25.2 57.9 L25.7 57.1 L26.1 55.6 L25.8 53.8 L27 51.6 L27.2 53.9 L28.3 51.9 L30.6 50.8 L31.9 49.5 L34 48.4 L35.3 48.2 L36 48.6 L38.2 47.4 L39.8 47.1 L40.3 46.4 L41 46.2 L42.5 46.2 L45.4 45.3 L46.9 44 L47.6 42.4 L49.2 40.8 L49.3 39.6 L49.4 38 L51.3 35.4 L52.5 38 L53.6 37.4 L52.7 36 L53.5 34.5 L54.7 35.2 L55.1 32.9 L56.6 31.4 L57.2 30.2 L58.6 29.7 L58.7 28.8 L59.9 29.2 L59.9 28.4 L61.1 28 L62.4 27.6 L64.5 28.9 L66 30.7 L67.7 30.8 L69.5 31 L68.9 29.4 L70.2 27 L71.4 26.2 L71 25.4 L72.2 23.7 L73.9 22.6 L75.3 23 L77.6 22.4 L77.5 20.8 L75.5 19.8 L77 19.4 L78.8 20.1 L80.3 21.4 L82.6 22.2 L83.4 21.9 L85.1 22.8 L86.7 21.9 L87.7 22.2 L88.3 21.6 L89.6 23.1 L88.9 24.7 L87.8 26 L86.9 26.1 L87.2 27.3 L86.4 28.8 L85.4 30.3 L85.6 31.1 L87.8 32.8 L89.9 33.8 L91.3 34.8 L93.3 36.6 L94.1 36.6 L95.5 37.4 L96 38.3 L98.6 39.4 L100.4 38.3 L100.9 36.7 L101.5 35.4 L101.8 33.7 L102.7 31.3 L102.3 29.8 L102.5 28.9 L102.2 27.2 L102.5 24.9 L103 24.3 L102.6 23.3 L103.3 21.7 L103.8 20 L103.9 19.1 L104.9 18 L105.7 19.5 L105.9 21.4 L106.5 21.8 L106.7 23 L107.7 24.6 L107.9 26.3 L107.8 27.4 L108.8 29.8 L110.5 28.6 L111.4 29.9 L112.7 31.1 L112.5 32.4 L113.1 35 L113.5 36.6 L114.2 36.9 L114.9 39.5 L114.6 41.1 L115.5 43.1 L118.5 44.7 L120.4 46.2 L122.3 47.5 L121.9 48.2 L123.5 50.1 L124.6 53.4 L125.7 52.7 L126.8 54.1 L127.5 53.6 L127.9 56.8 L129.9 58.7 L131.2 59.8 L133.3 62.3 L134.1 64.7 L134.1 66.5 L134 68.3 L135.3 70.9 L135.1 73.6 L134.6 75 L133.9 77.7 L133.9 79.4 L133.4 81.6 L132.2 84.4 L130.2 85.9 L129.1 88.2 L128.2 89.7 L127.4 92.3 L126.4 93.8 L125.7 96.1 L125.3 98.2 L125.4 99.2 L123.9 100.2 L120.8 100.3 L118.3 101.6 L117 102.7 L115.3 104 L113.1 102.7 L111.4 102.2 L111.8 100.6 L110.3 101.2 L107.9 103.4 L105.5 102.5 L104 102.1 L102.4 101.8 L99.7 101 L98 99.1 L97.5 96.8 L96.8 95.3 L95.5 94 L92.8 93.7 L93.7 92.2 L93.1 89.9 L91.7 92 L89.3 92.6 L90.7 90.9 L91.1 89.2 L92.2 87.7 L92 85.4 L89.7 88 L88 89.1 L87 91.5 L84.8 90.2 L84.9 88.6 L83.2 86.4 L81.7 85.3 L82.3 84.6 L78.7 82.7 L76.8 82.7 L74.2 81.2 L69.2 81.5 L65.7 82.6 L62.6 83.6 L59.9 83.4 Z"
          fill={mapFill} fillOpacity={isMono ? ".035" : ".07"} stroke={mapStroke} strokeOpacity={isMono ? ".47" : ".48"} strokeWidth="1.35" />

        {/* Radio reach and crew receiver remain the beacon's supporting idea. */}
        <path d="M61 83 Q80 98 99 83 M52 82 Q80 106 108 82 M44 80 Q80 114 116 80"
          fill="none" stroke={amber} strokeWidth="2.2" strokeLinecap="round" opacity=".8" />
        <path d="M80 91 L80 113 M76 109 L80 113 L84 109" fill="none" stroke={cream} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="80" cy="127" r="3.2" fill={amber} />
        <path d="M72.5 139 Q73 132 80 132 Q87 132 87.5 139 M76 139 H84" fill="none" stroke={amber} strokeWidth="2.8" strokeLinecap="round" />
        <text x="80" y="121" textAnchor="middle" fill={amber} fontSize="5.8" fontWeight="800" letterSpacing=".8">A.N.C</text>

        {/* Rugged enterprise quadcopter in a clear, slightly elevated front view. */}
        <g fill="none" stroke={cream} strokeLinecap="round" strokeLinejoin="round">
          {/* Long motor arms, visibly separated from the central fuselage. */}
          <path d="M70 53 L54 44 L44 42 M91 51 L105 42 L116 39 M69 64 L51 77 L42 78 M91 63 L108 75 L119 72"
            strokeWidth="4.5" />
          {/* Long, two-blade propellers at each motor. */}
          <g strokeWidth="3.1">
            <path d="M39 34 L58 49 M98 49 L120 29 M35 84 L57 71 M103 68 L125 81" />
          </g>
          {/* Compact landing struts and cross-skids. */}
          <path d="M68 65 L64 76 M92 65 L97 76 M60 77 L71 79 M92 79 L101 77" strokeWidth="2.3" />
        </g>
        <g>
          {/* Motor pods and hubs reinforce the four-rotor silhouette. */}
          <circle cx="48.5" cy="40" r="4.3" fill={amber} stroke={cream} strokeWidth="1.3" />
          <circle cx="111" cy="37.5" r="4.3" fill={amber} stroke={cream} strokeWidth="1.3" />
          <circle cx="46.5" cy="77" r="4.3" fill={amber} stroke={cream} strokeWidth="1.3" />
          <circle cx="115" cy="74" r="4.3" fill={amber} stroke={cream} strokeWidth="1.3" />
          {/* Broad angular fuselage, nose presented toward the operating crew. */}
          <path d="M69 47 L79 42 L91 45 L97 55 L93 67 L83 73 L69 67 L64 57 Z"
            fill={cream} stroke={amber} strokeWidth="2" />
          <path d="M72 49 L80 46 L89 48 L93 55 L88 59 L73 57 Z" fill={amber} />
          <path d="M76 60 L90 60 L87 70 L80 73 L73 68 Z" fill="#11120f" />
          {/* Underslung rectangular gimbal payload with visible lens. */}
          <path d="M76 69 L86 69 L88 78 L74 78 Z" fill={cream} stroke={amber} strokeWidth="1.8" />
          <rect x="77" y="73" width="7" height="5" rx="1" fill="#11120f" />
          <circle cx="80.5" cy="75.5" r="1.5" fill={amber} />
        </g>
      </g>
    </svg>
  );
}
