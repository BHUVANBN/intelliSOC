import React from 'react';
import Icon from './Icon';
import IncidentCard from './IncidentCard';
import { plain } from '../theme';

export default function IncidentFeed({ incidents, fetchPlaybook, removeIncident, filter }) {
  const shown = filter === 'ALL'
    ? incidents
    : incidents.filter(i => plain(i.severity) === filter);

  if (shown.length === 0) {
    return (
      <div className="boxed-list">
        <div className="status-page" style={{ padding: '48px 24px' }}>
          <Icon name="shield" size={56} />
          <div className="title-4" style={{ color: 'var(--fg)' }}>
            {filter === 'ALL' ? 'No threats detected' : 'Nothing at this severity'}
          </div>
          <div style={{ fontSize: 13 }}>The sensors are watching your network and endpoints.</div>
        </div>
      </div>
    );
  }

  return (
    <div className="boxed-list">
      {shown.map(inc => (
        <IncidentCard key={inc.incident_id} incident={inc} fetchPlaybook={fetchPlaybook} removeIncident={removeIncident} />
      ))}
    </div>
  );
}
