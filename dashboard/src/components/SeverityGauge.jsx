import React from 'react';
import { SEVERITY, SEVERITY_ORDER, plain } from '../theme';

/** Simple horizontal breakdown of incidents by severity. */
export default function SeverityGauge({ incidents }) {
  const counts = Object.fromEntries(SEVERITY_ORDER.map(s => [s, 0]));
  incidents.forEach(i => {
    const s = plain(i.severity);
    if (s in counts) counts[s] += 1;
  });
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  return (
    <div className="boxed-list">
      <div style={{ display: 'flex', height: 8, margin: '16px 16px 4px', borderRadius: 8, overflow: 'hidden', background: 'rgba(255,255,255,0.08)' }}>
        {total > 0 && SEVERITY_ORDER.map(s => counts[s] > 0 && (
          <div key={s} title={`${SEVERITY[s].label}: ${counts[s]}`}
               style={{ width: `${(counts[s] / total) * 100}%`, background: SEVERITY[s].color }} />
        ))}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', padding: '8px 16px 14px', gap: '6px 28px' }}>
        {SEVERITY_ORDER.map(s => (
          <div key={s} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
            <span className="dot" style={{ background: SEVERITY[s].color }} />
            <span className="dim">{SEVERITY[s].label}</span>
            <span className="numeric" style={{ fontWeight: 700 }}>{counts[s]}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
