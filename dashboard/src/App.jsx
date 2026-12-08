import React, { useMemo, useState, useEffect } from 'react';
import { useAlertStream } from './hooks/useAlertStream';
import Icon from './components/Icon';
import IncidentFeed from './components/IncidentFeed';
import ThreatTimeline from './components/ThreatTimeline';
import SeverityGauge from './components/SeverityGauge';
import MitrePanel from './components/MitrePanel';
import StatCard from './components/StatCard';
import SimulationHub from './components/simulation/SimulationHub';
import AttackDashboard from './components/simulation/AttackDashboard';
import { connectSimulation } from './services/simulationStream';
import { SEVERITY, SEVERITY_ORDER, THREAT, plain } from './theme';

const API = process.env.REACT_APP_API_URL || 'http://localhost:8001';

const PAGES = [
  { id: 'incidents', label: 'Incidents',    icon: 'shield', title: 'Incidents' },
  { id: 'timeline',  label: 'Timeline',     icon: 'clock',  title: 'Timeline', sub: 'Last 15 minutes' },
  { id: 'mitre',     label: 'MITRE ATT&CK', icon: 'grid',   title: 'MITRE ATT&CK', sub: 'Observed techniques' },
  { id: 'simulate',  label: 'Simulation',   icon: 'science', title: 'Simulation Lab' },
];

export default function App() {
  const { incidents, connected, eventsPerSec, fetchPlaybook, clearIncidents, removeIncident, toast } = useAlertStream();

  const [page, setPage] = useState('incidents');
  const [filter, setFilter] = useState('ALL');
  const [sim, setSim] = useState({ view: 'hub', attackType: null });

  useEffect(() => { connectSimulation(); }, []);

  // Model status (replaces the old "Diagnostic Health" panel)
  const [health, setHealth] = useState(null);
  useEffect(() => {
    const load = () => fetch(`${API}/health`).then(r => r.json()).then(setHealth).catch(() => setHealth(null));
    load();
    const id = setInterval(load, 15000);
    return () => clearInterval(id);
  }, []);

  const counts = useMemo(() => {
    const bySev = {};
    const byClass = {};
    const classes = new Set();
    incidents.forEach(i => {
      const s = plain(i.severity);
      bySev[s] = (bySev[s] || 0) + 1;
      const c = plain(i.threat_class);
      if (c && c !== 'BENIGN') { classes.add(c); byClass[c] = (byClass[c] || 0) + 1; }
    });
    return { bySev, byClass, classes: classes.size };
  }, [incidents]);

  const current = PAGES.find(p => p.id === page);

  return (
    <div className="app">
      {/* ── Sidebar ─────────────────────────────────────────── */}
      <aside className="sidebar">
        <div className="sidebar-header">
          <Icon name="shield" size={20} />
          <span>intelli-SOC</span>
        </div>

        <nav className="nav" aria-label="Sections">
          {PAGES.map(p => (
            <button key={p.id} className={`nav-row ${page === p.id ? 'active' : ''}`}
                    onClick={() => setPage(p.id)} aria-current={page === p.id ? 'page' : undefined}
                    title={p.label}>
              <Icon name={p.icon} size={16} />
              <span>{p.label}</span>
              {p.id === 'incidents' && incidents.length > 0 && <span className="count">{incidents.length}</span>}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <span className="status-line">
            <span className="dot" style={{ background: connected ? 'var(--green-bg)' : 'var(--red-bg)' }} />
            {connected ? 'Connected' : 'Disconnected'}
          </span>
          <span className="status-line numeric">
            <Icon name="chart" size={12} /> {eventsPerSec} events/s
          </span>
          {health && (
            <span className="status-line" title="Network model: XGBoost + rules when trained, rules only otherwise">
              <Icon name="run" size={12} /> {health.model_loaded ? 'ML + rules (hybrid)' : 'Rules only (no network model)'}
            </span>
          )}
          <a href={`${API}/docs`} target="_blank" rel="noreferrer" className="status-line">
            <Icon name="help" size={12} /> API documentation
          </a>
        </div>
      </aside>

      {/* ── Main ────────────────────────────────────────────── */}
      <div className="main">
        <header className="headerbar">
          <span className="headerbar-title">{current.title}</span>
          {current.sub && <span className="headerbar-sub">{current.sub}</span>}

          <div className="headerbar-end">
            {page === 'incidents' && (
              <>
                <div className="linked" role="group" aria-label="Filter by severity">
                  {['ALL', ...SEVERITY_ORDER].map(f => (
                    <button key={f} className={`btn small ${filter === f ? 'active' : ''}`}
                            onClick={() => setFilter(f)} aria-pressed={filter === f}>
                      {f === 'ALL' ? 'All' : SEVERITY[f].label}
                    </button>
                  ))}
                </div>
                <button className="btn flat icon-only" onClick={clearIncidents} title="Clear the feed" aria-label="Clear the feed"
                        disabled={incidents.length === 0}>
                  <Icon name="clear" size={16} />
                </button>
              </>
            )}
            {page === 'simulate' && sim.view !== 'hub' && (
              <button className="btn flat" onClick={() => setSim({ view: 'hub', attackType: null })}>
                <Icon name="back" size={14} /> All Scenarios
              </button>
            )}
          </div>
        </header>

        <main className="content">
          {page === 'incidents' && (
            <div className="clamp">
              <div className="stats">
                <StatCard label="Total incidents" value={incidents.length} icon="shield" />
                <StatCard label="Critical" value={counts.bySev.CRITICAL || 0} icon="warning" color={counts.bySev.CRITICAL ? 'var(--red)' : undefined} />
                <StatCard label="High" value={counts.bySev.HIGH || 0} icon="shield-warn" color={counts.bySev.HIGH ? 'var(--orange)' : undefined} />
                <StatCard label="Threat classes" value={counts.classes} icon="grid" />
              </div>

              <section className="group">
                <div className="group-header"><div className="heading">Severity</div></div>
                <SeverityGauge incidents={incidents} />
              </section>

              <section className="group">
                <div className="group-header"><div className="heading">Threat types</div></div>
                <div className="boxed-list">
                  {Object.keys(counts.byClass).length === 0 ? (
                    <div className="row dim">No threats yet.</div>
                  ) : Object.entries(counts.byClass).sort(([, a], [, b]) => b - a).map(([cls, n]) => {
                    const m = THREAT[cls] || { label: cls, icon: 'warning', color: 'var(--fg-dim)' };
                    const total = Object.values(counts.byClass).reduce((a, b) => a + b, 0);
                    return (
                      <div key={cls} className="row" style={{ minHeight: 46 }}>
                        <Icon name={m.icon} size={16} style={{ color: m.color }} />
                        <div className="row-text">{m.label}</div>
                        <div className="progress" style={{ width: 160 }}>
                          <div style={{ width: `${(n / total) * 100}%`, background: m.color }} />
                        </div>
                        <span className="numeric" style={{ width: 28, textAlign: 'right', fontWeight: 700 }}>{n}</span>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="group">
                <div className="group-header">
                  <div className="heading">Live feed</div>
                  {!connected && <span className="caption">Reconnecting…</span>}
                </div>
                <IncidentFeed incidents={incidents} fetchPlaybook={fetchPlaybook} removeIncident={removeIncident} filter={filter} />
              </section>
            </div>
          )}

          {page === 'timeline' && (
            <div className="clamp">
              <ThreatTimeline incidents={incidents} />
            </div>
          )}

          {page === 'mitre' && (
            <div className="clamp">
              <MitrePanel incidents={incidents} />
            </div>
          )}

          {page === 'simulate' && (
            sim.view === 'hub'
              ? <SimulationHub onStartSimulation={type => setSim({ view: 'run', attackType: type })} />
              : <AttackDashboard key={sim.attackType} attackType={sim.attackType}
                                 onBack={() => setSim({ view: 'hub', attackType: null })} />
          )}
        </main>
      </div>

      {toast && (
        <div className="toast" role="status">
          <Icon name="warning" size={16} style={{ color: 'var(--red)' }} />
          <span><strong>{toast.title}</strong>{toast.msg ? ` from ${toast.msg}` : ''}</span>
          <button className="btn flat small" onClick={() => setPage('incidents')}>View</button>
        </div>
      )}
    </div>
  );
}
