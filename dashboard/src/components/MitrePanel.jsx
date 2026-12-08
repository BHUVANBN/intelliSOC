import React from 'react';
import Icon from './Icon';
import { MITRE, mitreUrl, plain } from '../theme';

export default function MitrePanel({ incidents }) {
  const counts = {};
  incidents.forEach(i => {
    if (i.mitre_id && plain(i.threat_class) !== 'BENIGN') {
      counts[i.mitre_id] = (counts[i.mitre_id] || 0) + 1;
    }
  });
  const techs = Object.entries(counts).sort(([, a], [, b]) => b - a);
  const max = Math.max(...techs.map(([, n]) => n), 1);

  if (!techs.length) {
    return (
      <div className="boxed-list">
        <div className="status-page">
          <Icon name="grid" size={56} />
          <div className="title-4" style={{ color: 'var(--fg)' }}>No techniques observed</div>
          <div style={{ fontSize: 13 }}>Detected incidents are mapped to MITRE ATT&CK techniques here.</div>
        </div>
      </div>
    );
  }

  return (
    <div className="boxed-list">
      {techs.map(([id, n]) => {
        const m = MITRE[id] || { tactic: 'Unknown tactic', name: id };
        return (
          <a key={id} href={mitreUrl(id)} target="_blank" rel="noreferrer"
             className="row activatable" style={{ color: 'inherit', textDecoration: 'none' }}>
            <span className="mono" style={{ width: 84, color: 'var(--accent-fg)', fontSize: 13 }}>{id}</span>
            <div className="row-text">
              <div className="row-title">{m.name}</div>
              <div className="row-subtitle">{m.tactic}</div>
            </div>
            <div className="row-suffix">
              <div className="progress" style={{ width: 96 }}><div style={{ width: `${(n / max) * 100}%` }} /></div>
              <span className="numeric" style={{ width: 28, textAlign: 'right', fontWeight: 700 }}>{n}</span>
              <Icon name="external" size={14} className="faint" />
            </div>
          </a>
        );
      })}
    </div>
  );
}
