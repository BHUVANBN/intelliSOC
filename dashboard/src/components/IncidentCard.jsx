import React, { useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import Icon from './Icon';
import { SeverityBadge, ThreatIcon } from './SeverityBadge';
import PlaybookDrawer from './PlaybookDrawer';
import { plain, threatMeta, mitreUrl } from '../theme';

/** One incident — an expandable row inside the feed's boxed list. */
export default function IncidentCard({ incident, fetchPlaybook, removeIncident }) {
  const [expanded, setExpanded] = useState(false);
  const [playbook, setPlaybook] = useState(null);
  const [loadingPb, setLoadingPb] = useState(false);
  const [pbError, setPbError] = useState(false);

  const cls = plain(incident.threat_class);
  const sev = plain(incident.severity);
  const meta = threatMeta(cls);

  const age = (() => {
    try { return formatDistanceToNow(new Date(incident.timestamp), { addSuffix: true }); }
    catch { return ''; }
  })();

  const openPlaybook = async (e) => {
    e.stopPropagation();
    setLoadingPb(true);
    setPbError(false);
    const pb = await fetchPlaybook(incident.incident_id);
    setLoadingPb(false);
    if (pb) setPlaybook(pb); else setPbError(true);
  };

  const route = `${incident.src_ip || '—'} → ${incident.dst_ip || '—'}${incident.dst_port ? `:${incident.dst_port}` : ''}`;
  const shap = Object.entries(incident.shap_features || {}).slice(0, 5);
  const maxShap = Math.max(...shap.map(([, v]) => Math.abs(v)), 0.0001);

  return (
    <>
      <div
        className="row activatable"
        onClick={() => setExpanded(x => !x)}
        role="button"
        tabIndex={0}
        aria-expanded={expanded}
        onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setExpanded(x => !x))}
      >
        <ThreatIcon threatClass={cls} />
        <div className="row-text">
          <div className="row-title">{meta.label}</div>
          <div className="row-subtitle mono">{route}</div>
        </div>
        <div className="row-suffix">
          {incident.suppression_count > 0 && (
            <span className="tag" title="Duplicate detections merged into this incident">
              ×{incident.suppression_count + 1}
            </span>
          )}
          <span className="caption numeric" title="Model confidence" style={{ width: 34, textAlign: 'right' }}>
            {Math.round((incident.confidence || 0) * 100)}%
          </span>
          <SeverityBadge severity={sev} />
          <span className="caption" style={{ minWidth: 92, textAlign: 'right' }}>{age}</span>
          <Icon name="next" size={14} className={`chevron ${expanded ? 'open' : ''}`} />
        </div>
      </div>

      {expanded && (
        <div className="row-expanded fade-in">
          {incident.explanation && <p style={{ marginTop: 10, lineHeight: 1.6 }}>{incident.explanation}</p>}

          <dl className="props">
            <dt>Confidence</dt><dd className="numeric">{Math.round((incident.confidence || 0) * 100)}%</dd>
            {incident.mitre_id && (<><dt>MITRE ATT&CK</dt>
              <dd><a href={mitreUrl(incident.mitre_id)} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()}>{incident.mitre_id}</a></dd></>)}
            <dt>Rule</dt><dd>{incident.rule_name?.replace(/_/g, ' ') || '—'}</dd>
            <dt>Layer</dt><dd style={{ textTransform: 'capitalize' }}>{incident.layer || '—'}</dd>
            {incident.protocol && (<><dt>Protocol</dt><dd>{incident.protocol}</dd></>)}
            {incident.process_name && (<><dt>Process</dt><dd className="mono">{incident.process_name}{incident.pid ? ` (${incident.pid})` : ''}</dd></>)}
            {incident.user && (<><dt>User</dt><dd>{incident.user}</dd></>)}
            <dt>Time</dt><dd>{new Date(incident.timestamp).toLocaleString()}</dd>
          </dl>

          {shap.length > 0 && (
            <div style={{ marginBottom: 16 }}>
              <div className="caption" style={{ marginBottom: 8 }}>Why the model flagged this (SHAP)</div>
              {shap.map(([feat, val]) => (
                <div key={feat} style={{ display: 'grid', gridTemplateColumns: '150px 1fr 60px', gap: 10, alignItems: 'center', fontSize: 12.5, marginBottom: 5 }}>
                  <span className="dim" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{feat.replace(/_/g, ' ')}</span>
                  <div className="progress" style={{ height: 5 }}>
                    <div style={{ width: `${(Math.abs(val) / maxShap) * 100}%`, background: val > 0 ? 'var(--red)' : 'var(--green)' }} />
                  </div>
                  <span className="mono numeric dim" style={{ textAlign: 'right' }}>{val > 0 ? '+' : ''}{val.toFixed(2)}</span>
                </div>
              ))}
            </div>
          )}

          {sev !== 'BENIGN' && (
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <button className="btn suggested" onClick={openPlaybook} disabled={loadingPb}>
                <Icon name="run" size={14} />
                {loadingPb ? 'Loading…' : 'Response Playbook'}
              </button>
              {pbError && <span className="caption" style={{ color: 'var(--red)' }}>Couldn't load the playbook.</span>}
            </div>
          )}
        </div>
      )}

      {playbook && (
        <PlaybookDrawer
          playbook={playbook}
          incident={incident}
          removeIncident={removeIncident}
          onClose={() => setPlaybook(null)}
        />
      )}
    </>
  );
}
