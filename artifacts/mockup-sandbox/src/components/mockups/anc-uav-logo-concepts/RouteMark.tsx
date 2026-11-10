import React from "react";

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
        .rm-mini.light { background: var(--rm-paper); }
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
        <svg className="rm-icon" viewBox="0 0 200 200" role="img" aria-label="A UAV following a plotted route toward a waypoint">
          <rect x="5" y="5" width="190" height="190" rx="39" fill="#FFB400" />
          <rect x="11" y="11" width="178" height="178" rx="34" fill="#11120F" />
          <path d="M30 136H48L60 124H76" fill="none" stroke="#F4F1E8" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" opacity=".42" />
          <path d="M48 136L63 121" fill="none" stroke="#FFB400" strokeWidth="3.2" strokeLinecap="round" strokeDasharray="1 7" />
          <circle cx="43" cy="141" r="6" fill="#11120F" stroke="#F4F1E8" strokeWidth="2" />
          <circle cx="43" cy="141" r="1.7" fill="#F4F1E8" />
          <path d="M89 72L113 49L135 49" fill="none" stroke="#FFB400" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="143" cy="49" r="8" fill="#FFB400" />
          <circle cx="143" cy="49" r="2.3" fill="#11120F" />
          <path d="M111 51L117 44M111 51L118 56" fill="none" stroke="#FFB400" strokeWidth="2" strokeLinecap="round" />

          {/* Map-like route line turns into an aircraft's forward axis. */}
          <path d="M43 141L70 114L82 102L98 86" fill="none" stroke="#FFB400" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="70" cy="114" r="3.6" fill="#11120F" stroke="#FFB400" strokeWidth="2" />
          <circle cx="82" cy="102" r="2" fill="#FFB400" />
          <path d="M98 86L108 75" fill="none" stroke="#FFB400" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="1 6" />

          {/* Purpose-built top-down quad: broad shoulders, protected rotor hubs, clear nose. */}
          <path d="M99 78L111 91L130 101L124 107L108 102L106 121L100 130L94 121L92 102L76 107L70 101L89 91Z"
            fill="#F4F1E8" stroke="#11120F" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M99 78L99 94" stroke="#FFB400" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M82 101L69 92M116 101L129 92M94 117L82 126M106 117L118 126"
            fill="none" stroke="#F4F1E8" strokeWidth="3" strokeLinecap="round" />
          <circle cx="66" cy="89" r="8" fill="#11120F" stroke="#F4F1E8" strokeWidth="2" />
          <circle cx="132" cy="89" r="8" fill="#11120F" stroke="#F4F1E8" strokeWidth="2" />
          <circle cx="79" cy="129" r="7" fill="#11120F" stroke="#F4F1E8" strokeWidth="2" />
          <circle cx="121" cy="129" r="7" fill="#11120F" stroke="#F4F1E8" strokeWidth="2" />
          <path d="M147 116Q153 121 147 126M153 111Q163 121 153 131" fill="none" stroke="#FFB400" strokeWidth="1.8" strokeLinecap="round" opacity=".92" />
          <circle cx="143" cy="121" r="2" fill="#FFB400" />
          <path d="M48 156H152" stroke="#F4F1E8" strokeWidth="1" opacity=".13" />
          <text x="100" y="170" textAnchor="middle" fill="#A9A79D" fontSize="7" fontWeight="700" letterSpacing="2">TRACK / ORIENT / CONNECT</text>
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
            <svg width="31" height="31" viewBox="0 0 48 48" aria-hidden="true">
              <rect width="48" height="48" rx="11" fill="#11120F" />
              <path d="M8 36L16 28L21 23L28 16L35 10" fill="none" stroke="#FFB400" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="8" cy="36" r="2.3" fill="#11120F" stroke="#F4F1E8" strokeWidth="1.5" />
              <circle cx="37" cy="9" r="3" fill="#FFB400" />
              <path d="M28 14L31 20L36 23L34 25L29 24L28 30L26 33L24 30L23 24L18 25L16 23L21 20L24 14Z" fill="#F4F1E8" />
              <path d="M37 29Q41 32 37 35" fill="none" stroke="#FFB400" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </div>
          <div><div className="rm-sample-title">Home-screen size</div><div className="rm-sample-note">Route + aircraft silhouette</div></div>
        </div>
        <div className="rm-sample">
          <div className="rm-mini mono">
            <svg width="30" height="30" viewBox="0 0 48 48" aria-hidden="true">
              <path d="M8 36L16 28L21 23L28 16L35 10" fill="none" stroke="#F4F1E8" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="8" cy="36" r="2.3" fill="#282923" stroke="#F4F1E8" strokeWidth="1.5" />
              <circle cx="37" cy="9" r="3" fill="#F4F1E8" />
              <path d="M28 14L31 20L36 23L34 25L29 24L28 30L26 33L24 30L23 24L18 25L16 23L21 20L24 14Z" fill="#F4F1E8" />
              <path d="M37 29Q41 32 37 35" fill="none" stroke="#F4F1E8" strokeWidth="1.4" strokeLinecap="round" />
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
