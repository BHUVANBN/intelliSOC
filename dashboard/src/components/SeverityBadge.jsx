import React from 'react';
import Icon from './Icon';
import { SEVERITY, plain, threatMeta } from '../theme';

/** Coloured pill showing an incident severity. */
export function SeverityBadge({ severity }) {
  const key = plain(severity);
  const s = SEVERITY[key] || SEVERITY.LOW;
  return (
    <span
      className="badge-sev"
      style={{ color: s.color, background: `color-mix(in srgb, ${s.color} 16%, transparent)` }}
    >
      <span className="dot" style={{ width: 6, height: 6, background: s.color }} />
      {s.label}
    </span>
  );
}

/** Rounded square with the threat-class symbolic icon. */
export function ThreatIcon({ threatClass, size = 32 }) {
  const m = threatMeta(plain(threatClass));
  return (
    <span
      className="row-icon"
      style={{
        width: size, height: size,
        color: m.color,
        background: `color-mix(in srgb, ${m.color} 15%, transparent)`,
      }}
    >
      <Icon name={m.icon} size={Math.round(size / 2)} />
    </span>
  );
}

export default SeverityBadge;
