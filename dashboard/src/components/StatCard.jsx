import React from 'react';
import Icon from './Icon';

export default function StatCard({ label, value, icon, color }) {
  return (
    <div className="stat">
      <span className="stat-label">
        {icon && <Icon name={icon} size={14} style={{ color: color || 'var(--fg-dim)' }} />}
        {label}
      </span>
      <span className="stat-value" style={color ? { color } : undefined}>{value}</span>
    </div>
  );
}
