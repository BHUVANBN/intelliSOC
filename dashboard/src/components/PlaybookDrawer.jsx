import React, { useEffect, useState } from 'react';
import Icon from './Icon';
import { api } from '../services/api';
import { plain, threatMeta } from '../theme';

const PHASE_ICON = {
  Contain: 'stop', Isolate: 'stop', Investigate: 'search', Eradicate: 'clear',
  Harden: 'shield', Hunt: 'search', Report: 'info',
};

function CodeBlock({ code }) {
  const [copied, setCopied] = useState(false);
  const copy = async (e) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch { /* clipboard unavailable */ }
  };
  return (
    <div className="code-wrap">
      <pre className="code" style={{ paddingRight: 44 }}>{code}</pre>
      <button className="btn flat icon-only small" onClick={copy} title="Copy" aria-label="Copy command">
        <Icon name={copied ? 'check' : 'copy'} size={14} />
      </button>
    </div>
  );
}

export default function PlaybookDrawer({ playbook, incident, removeIncident, onClose }) {
  const [done, setDone] = useState(new Set());
  const [result, setResult] = useState(null);
  const [executing, setExecuting] = useState(false);

  // Close on Escape
  useEffect(() => {
    const onKey = e => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const steps = playbook.steps || [];
  const stepKey = (s, i) => s.step ?? i;
  const toggle = n => setDone(prev => {
    const s = new Set(prev);
    s.has(n) ? s.delete(n) : s.add(n);
    return s;
  });
  const progress = Math.round((done.size / Math.max(steps.length, 1)) * 100);

  const executeMitigation = async () => {
    setExecuting(true);
    try {
      // The server rebuilds and runs its own vetted script for this incident ID.
      const data = await api.mitigate(playbook.generated_for);
      setResult(data);
      // As before: threat contained → dismiss the incident after a short pause
      if (data.status === 'success') {
        setTimeout(() => {
          if (incident?.incident_id) removeIncident(incident.incident_id);
          onClose();
        }, 3000);
      }
    } catch (e) {
      setResult({ status: 'error', message: `Request failed (${e.message})` });
    }
    setExecuting(false);
  };

  const resolve = () => {
    if (incident?.incident_id) removeIncident(incident.incident_id);
    onClose();
  };

  const cls = plain(playbook.threat_class || incident?.threat_class);
  const meta = threatMeta(cls);
  const ok = result?.status === 'success';

  return (
    <>
      <div className="scrim" onClick={onClose} />
      <aside className="sheet" role="dialog" aria-modal="true" aria-label="Response playbook">
        <header className="sheet-header">
          <span className="row-icon" style={{ width: 28, height: 28, color: meta.color, background: `color-mix(in srgb, ${meta.color} 15%, transparent)` }}>
            <Icon name={meta.icon} size={14} />
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="heading" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{playbook.title}</div>
          </div>
          {playbook.llm_generated && <span className="tag accent">AI generated</span>}
          <button className="btn flat circular" onClick={onClose} aria-label="Close">
            <Icon name="close" size={16} />
          </button>
        </header>

        <div className="sheet-body">
          {playbook.human_analysis && (
            <div className="banner" style={{ marginBottom: 24 }}>
              <Icon name="info" size={16} />
              <div>
                {playbook.human_analysis}
                <div className="dim" style={{ marginTop: 8, fontSize: 12.5 }}>
                  Strategy: {plain(incident?.severity) === 'CRITICAL' ? 'immediate containment' : 'observe and investigate'}
                </div>
              </div>
            </div>
          )}

          {/* Steps */}
          {steps.length > 0 && (
            <section className="group">
              <div className="group-header">
                <div className="heading">Response steps</div>
                <span className="caption numeric">{done.size} of {steps.length} done</span>
              </div>
              <div className="progress" style={{ marginBottom: 12 }}>
                <div style={{ width: `${progress}%`, background: progress === 100 ? 'var(--green)' : undefined }} />
              </div>
              <div className="boxed-list">
                {steps.map((step, i) => {
                  const k = stepKey(step, i);
                  const isDone = done.has(k);
                  const title = step.action || (typeof step === 'string' ? step : '');
                  return (
                    <div key={k} className="row" style={{ alignItems: 'flex-start', paddingTop: 14, paddingBottom: 14 }}>
                      <button className={`check ${isDone ? 'checked' : ''}`} onClick={() => toggle(k)}
                              aria-label={isDone ? 'Mark step not done' : 'Mark step done'} aria-pressed={isDone}>
                        {isDone && <Icon name="check" size={12} />}
                      </button>
                      <div className="row-text" style={{ opacity: isDone ? 0.55 : 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2 }}>
                          {step.phase && (
                            <span className="tag"><Icon name={PHASE_ICON[step.phase] || 'run'} size={11} />{step.phase}</span>
                          )}
                          {step.urgency && <span className="tag">{step.urgency}</span>}
                        </div>
                        <div style={{ fontWeight: 600, margin: '4px 0', textDecoration: isDone ? 'line-through' : 'none' }}>{title}</div>
                        {step.description && <div className="dim" style={{ fontSize: 13, marginBottom: step.command ? 10 : 0 }}>{step.description}</div>}
                        {step.command && <CodeBlock code={step.command} />}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Automated mitigation */}
          {playbook.mitigation?.script && (
            <section className="group">
              <div className="group-header">
                <div>
                  <div className="heading">Automated mitigation</div>
                  <div className="group-desc">Review the script. It runs inside the monitored host.</div>
                </div>
                <span className="tag" style={{ color: playbook.mitigation.risk === 'HIGH' ? 'var(--red)' : 'var(--orange)' }}>
                  Risk: {String(playbook.mitigation.risk || 'medium').toLowerCase()}
                </span>
              </div>

              <pre className="code" style={{ marginBottom: 12 }}>{playbook.mitigation.script}</pre>

              {(executing || result) && (
                <div className="code fade-in" style={{ marginBottom: 12, borderColor: result ? (ok ? 'var(--green-bg)' : 'var(--red-bg)') : undefined }}>
                  {executing
                    ? <span className="pulse">Running mitigation…</span>
                    : <>
                        <div style={{ color: ok ? 'var(--green)' : 'var(--red)', marginBottom: 6 }}>
                          {ok ? '✓ ' : '✕ '}{result.message || result.detail || (ok ? 'Done' : 'Failed')}
                        {ok && <span className="dim"> · Threat contained, dismissing incident…</span>}
                        </div>
                        <span className="dim">{result.output || result.detail || 'No output.'}</span>
                      </>}
                </div>
              )}

              {!ok && (
                <button className="btn destructive" onClick={executeMitigation} disabled={executing}>
                  <Icon name="play" size={14} />
                  {result ? 'Retry Mitigation' : 'Run Mitigation'}
                </button>
              )}
            </section>
          )}
        </div>

        <footer className="sheet-footer">
          <button className="btn flat" onClick={resolve} style={{ marginRight: 'auto' }} title="Remove this incident from the feed">
            Dismiss as False Positive
          </button>
          <button className="btn" onClick={onClose}>Close</button>
          <button className="btn suggested" onClick={resolve} disabled={!(ok || progress === 100)}
                  title="Available once all steps are done or the mitigation succeeded">
            Mark Resolved
          </button>
        </footer>
      </aside>
    </>
  );
}
