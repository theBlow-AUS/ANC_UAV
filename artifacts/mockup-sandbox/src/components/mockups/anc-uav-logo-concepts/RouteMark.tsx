import React from "react";

type MarkProps = { monochrome?: boolean };

const AustraliaRouteAircraft = ({ monochrome = false }: MarkProps) => {
  const ink = "#11120F";
  const cream = "#F4F1E8";
  const amber = monochrome ? cream : "#FFB400";
  const mapFill = monochrome ? cream : amber;
  const mapOpacity = monochrome ? 0.025 : 0.045;
  const drone = cream;

  const Propeller = ({ x, y, angle }: { x: number; y: number; angle: number }) => (
    <g transform={`translate(${x} ${y}) rotate(${angle})`}>
      <path d="M-15 -2 Q-10 -3 -2 -1 L-1 1 Q-8 1 -15 2Z M2 -1 Q10 -3 15 -2 L15 2 Q8 1 2 1Z" fill={drone} />
    </g>
  );

  return (
    <g>
      <g fill={amber}>
        <path d="M100 22 L106 34 L100 31 L94 34 Z" />
        <path d="M178 100 L166 106 L169 100 L166 94 Z" />
        <path d="M100 178 L94 166 L100 169 L106 166 Z" />
        <path d="M22 100 L34 94 L31 100 L34 106 Z" />
      </g>
      {/* Natural Earth mainland + Tasmania, projected to retain geographic aspect ratio. */}
      <path
        d="M146.5 149.3L148.5 149.5L148.7 153.8L147.3 158L146.1 157L143.9 159.5L141.2 159.2L136.8 150.6L136.9 148.9L142.2 150.5Z"
        fill={mapFill} fillOpacity={mapOpacity} stroke={amber} strokeOpacity=".78" strokeWidth="1.65" strokeLinejoin="round"
      />
      <path
        d="M76.1 118.3L69.8 121L68 124.3L55.7 124.6L49.6 128.6L45 128.4L39.8 125.4L39.8 123.4L42 122L41.9 116.1L40.2 112.5L39.8 108.3L34.2 96.3L35.7 97.8L34.6 94.5L37.2 96.9L34.4 90L36.9 80.5L37.1 83.3L38.5 80.8L45.3 76.7L47.7 76.9L53.6 74L58.8 73L63.3 67.7L63.6 64.3L65.9 61.2L67.2 64.3L68.6 63.6L67.5 61.9L68.5 60.1L69.9 60.9L70.3 58.2L74.6 53.4L76 53.8L76.1 52.9L79.1 51.9L83.3 55.7L87.5 56L86.8 54L89.8 50.2L89.3 49.3L90.7 47.2L92.7 46L97.1 45.7L97.1 43.9L94.7 42.7L96.4 42.2L106 46.2L109.9 44.8L111.4 46.6L109.3 50L108.2 50.1L108.6 51.5L106.7 56.1L122.1 65.9L124.3 64.7L125.6 61.2L127 56.3L126.9 46.8L129.6 40.5L134.2 54.5L136.3 53.1L139 56.1L139.3 60.8L142.3 70.4L150.3 75.6L149.9 76.5L153 82.6L154.3 81.8L155.7 83.4L156.5 82.9L157 86.7L163.4 93.2L164.3 96.1L164.2 100.4L165.8 103.5L163.5 116.2L162.1 119.5L159.7 121.3L155.2 130.8L154.1 137.1L152.2 138.3L148.5 138.5L142.1 142.9L137.3 140.7L137.9 138.8L133.2 142.1L123.5 139.2L121.4 137L120 132.4L118.4 131L115.3 130.5L116.3 128.8L115.5 126.1L113.9 128.6L111 129.3L114.5 123.4L114.2 120.8L109.5 125.1L108.3 127.9L105.7 126.4L105.8 124.5L102.1 120.6L102.7 119.7L93 115.7L87.2 116L79.2 118.5Z"
        fill={mapFill} fillOpacity={mapOpacity} stroke={amber} strokeOpacity=".78" strokeWidth="1.65" strokeLinejoin="round"
      />

      {/* Plotted leg and next waypoint sit behind the aircraft. */}
      <path d="M43 141L57 128L74 115L88 99L96 84" fill="none" stroke={amber} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="1 5" />
      <circle cx="43" cy="141" r="4.5" fill={ink} stroke={amber} strokeWidth="1.8" />
      <circle cx="43" cy="141" r="1.3" fill={amber} />
      <path d="M105 70L122 59L140 49" fill="none" stroke={amber} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="145" cy="46" r="5.8" fill={amber} />
      <circle cx="145" cy="46" r="1.7" fill={ink} />

      {/* Four long two-blade rotors, extended arms and distinct motor pods. */}
      <Propeller x={67} y={73} angle={-24} />
      <Propeller x={133} y={73} angle={24} />
      <Propeller x={67} y={119} angle={24} />
      <Propeller x={133} y={119} angle={-24} />
      <path d="M85 83L69 73M115 83L131 73M85 99L69 118M115 99L131 118" fill="none" stroke={ink} strokeWidth="8" strokeLinecap="round" />
      <path d="M85 83L69 73M115 83L131 73M85 99L69 118M115 99L131 118" fill="none" stroke={drone} strokeWidth="4.8" strokeLinecap="round" />
      <g fill={ink} stroke={drone} strokeWidth="2">
        <circle cx="67" cy="73" r="6.3" /><circle cx="133" cy="73" r="6.3" />
        <circle cx="67" cy="119" r="6.3" /><circle cx="133" cy="119" r="6.3" />
      </g>
      <g fill={amber}>
        <circle cx="67" cy="73" r="1.8" /><circle cx="133" cy="73" r="1.8" />
        <circle cx="67" cy="119" r="1.8" /><circle cx="133" cy="119" r="1.8" />
      </g>

      {/* Broad angular enterprise fuselage, front sensor and compact gear. */}
      <path d="M100 64L109 71L116 83L115 98L109 108L100 113L91 108L85 98L84 83L91 71Z"
        fill={drone} stroke={ink} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M100 67L100 79M92 77L100 74L108 77" fill="none" stroke={amber} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M87 97L82 110L82 120M113 97L118 110L118 120M82 120L93 120M107 120L118 120"
        fill="none" stroke={ink} strokeWidth="4.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M87 97L82 110L82 120M113 97L118 110L118 120M82 120L93 120M107 120L118 120"
        fill="none" stroke={drone} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M94 109L94 115M106 109L106 115" stroke={ink} strokeWidth="2.4" strokeLinecap="round" />
      <rect x="93" y="114" width="14" height="12" rx="2.2" fill={drone} stroke={ink} strokeWidth="1.8" />
      <circle cx="100" cy="121" r="3.1" fill={ink} />
      <circle cx="100" cy="121" r="1.3" fill={amber} />

      {/* Quiet crew-radio cue, not an alert or beacon. */}
      <path d="M151 94Q157 100 151 106M156 90Q166 100 156 110" fill="none" stroke={amber} strokeWidth="1.7" strokeLinecap="round" />
      <text x="100" y="145" textAnchor="middle" fill={amber} fontSize="7" fontWeight="800" letterSpacing="1.4">A.N.C</text>
    </g>
  );
};

const RouteMark = () => {
  return (
    <main className="route-mark-specimen">
      <style>{`
        .route-mark-specimen {
          --rm-ink: #11120f;
          --rm-paper: #f4f1e8;
          --rm-amber: #ffb400;
          --rm-muted: #a9a79d;
          box-sizing: border-box;
          width: 100%;
          height: 100%;
          min-height: 620px;
          padding: 27px 29px 24px;
          overflow: hidden;
          color: var(--rm-paper);
          background:
            radial-gradient(ellipse at 85% 4%, rgba(255,180,0,.09), transparent 34%),
            var(--rm-ink);
          font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
          position: relative;
          isolation: isolate;
        }
        .route-mark-specimen *, .route-mark-specimen *::before, .route-mark-specimen *::after { box-sizing: border-box; }
        .route-mark-specimen::after {
          content: "";
          position: absolute;
          inset: 0;
          z-index: -1;
          pointer-events: none;
          opacity: .14;
          background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 180 180' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.13'/%3E%3C/svg%3E");
        }
        .rm-topline {
          display: flex; align-items: center; justify-content: space-between;
          color: var(--rm-muted); font-size: 10px; font-weight: 700;
          letter-spacing: .17em; text-transform: uppercase;
        }
        .rm-index { color: var(--rm-amber); }
        .rm-rule { height: 1px; margin-top: 13px; background: rgba(244,241,232,.17); }
        .rm-core {
          display: flex; flex-direction: column; align-items: center;
          padding-top: 20px;
        }
        .rm-icon {
          width: 176px; height: 176px; display: block;
          filter: drop-shadow(0 16px 24px rgba(0,0,0,.28));
        }
        .rm-wordmark { margin-top: 17px; text-align: center; }
        .rm-name {
          color: var(--rm-paper); font-size: 18px; font-weight: 760;
          letter-spacing: .035em; line-height: 1;
        }
        .rm-name span { color: var(--rm-amber); }
        .rm-descriptor {
          margin-top: 9px; color: var(--rm-muted); font-size: 9px;
          font-weight: 650; letter-spacing: .19em; text-transform: uppercase;
        }
        .rm-thesis {
          width: 100%; display: flex; justify-content: center; gap: 9px;
          align-items: center; margin-top: 15px; color: #d1cec3;
          font-family: ui-serif, Georgia, serif; font-size: 13px; font-style: italic;
        }
        .rm-thesis::before, .rm-thesis::after { content: ""; width: 19px; height: 1px; background: rgba(255,180,0,.56); }
        .rm-bottom {
          display: grid; grid-template-columns: 1fr 1fr; gap: 13px;
          margin-top: 19px; padding-top: 14px;
          border-top: 1px solid rgba(244,241,232,.17);
        }
        .rm-sample {
          display: flex; align-items: center; gap: 10px; min-width: 0;
        }
        .rm-mini {
          width: 43px; height: 43px; flex: 0 0 43px; border-radius: 11px;
          display: grid; place-items: center;
        }
        .rm-mini.light { background: var(--rm-ink); border: 1px solid rgba(255,180,0,.4); }
        .rm-mini.mono { background: #282923; border: 1px solid rgba(244,241,232,.18); }
        .rm-sample-title {
          color: var(--rm-paper); font-size: 9px; font-weight: 750;
          letter-spacing: .12em; text-transform: uppercase;
        }
        .rm-sample-note { margin-top: 4px; color: var(--rm-muted); font-size: 9px; }
        .rm-footer {
          display: flex; justify-content: space-between; align-items: center;
          margin-top: 15px; color: #7e7d74; font-size: 8px;
          font-weight: 650; letter-spacing: .14em; text-transform: uppercase;
        }
        .rm-footer-mark { color: var(--rm-amber); }
        @media (max-width: 380px) {
          .route-mark-specimen { padding-left: 21px; padding-right: 21px; }
          .rm-icon { width: 162px; height: 162px; }
        }
      `}</style>

      <div className="rm-topline">
        <span>ANC UAV / Identity study</span>
        <span className="rm-index">03 · Route Mark</span>
      </div>
      <div className="rm-rule" />

      <section className="rm-core" aria-label="Route Mark logo concept">
        <svg className="rm-icon" viewBox="0 0 200 200" role="img" aria-label="An enterprise quadcopter over Australia with cardinal compass arrows, an A.N.C label and a plotted route">
          <rect x="5" y="5" width="190" height="190" rx="39" fill="#FFB400" />
          <rect x="11" y="11" width="178" height="178" rx="34" fill="#11120F" />
          <AustraliaRouteAircraft />
        </svg>

        <div className="rm-wordmark">
          <div className="rm-name">Aviate<span>.</span>Navigate<span>.</span>Communicate</div>
          <div className="rm-descriptor">Field reference · RPAS operations</div>
        </div>
        <div className="rm-thesis">Know where you are. Know what’s next.</div>
      </section>

      <section className="rm-bottom" aria-label="Logo size and monochrome samples">
        <div className="rm-sample">
          <div className="rm-mini light">
            <svg width="39" height="39" viewBox="0 0 200 200" aria-hidden="true">
              <rect x="5" y="5" width="190" height="190" rx="39" fill="#FFB400" />
              <rect x="11" y="11" width="178" height="178" rx="34" fill="#11120F" />
              <AustraliaRouteAircraft />
            </svg>
          </div>
          <div><div className="rm-sample-title">Home-screen size</div><div className="rm-sample-note">Australia + enterprise quad</div></div>
        </div>
        <div className="rm-sample">
          <div className="rm-mini mono">
            <svg width="39" height="39" viewBox="0 0 200 200" aria-hidden="true">
              <rect x="5" y="5" width="190" height="190" rx="39" fill="#F4F1E8" />
              <rect x="11" y="11" width="178" height="178" rx="34" fill="#11120F" />
              <AustraliaRouteAircraft monochrome />
            </svg>
          </div>
          <div><div className="rm-sample-title">Single-colour</div><div className="rm-sample-note">Still reads in field print</div></div>
        </div>
      </section>
      <footer className="rm-footer">
        <span>Independent crew tool</span>
        <span className="rm-footer-mark">Offline by design · 03</span>
      </footer>
    </main>
  );
};

export { RouteMark };
