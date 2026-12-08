import { useState, useEffect, useRef } from 'react'
import { api } from '../../services/api'
import { subscribeSimulation } from '../../services/simulationStream'
import AttackBriefing from './AttackBriefing'
import { getRandomLog } from './LogGenerator'
import Icon from '../Icon'

const NORMAL_LOG_THRESHOLD = 8

const DEMO_PROFILE = {
  name: 'Full Attack Lifecycle',
  mitre: { id: 'Multi-stage' },
  playbook: [
    { step: 1, action: 'Isolate affected hosts from the network' },
    { step: 2, action: 'Revoke credentials and active sessions' },
    { step: 3, action: 'Block C2 and exfiltration destinations at the perimeter' },
  ],
}

/* ── Gateway → Endpoint → C2 strip ── */
function Topology({ activeLayer, attackStarted }) {
  const node = (key, icon, label) => (
    <div className={`topo-node ${activeLayer === key ? 'active' : ''} ${attackStarted && key === 'network' ? 'hit' : ''}`}>
      <span className="row-icon"><Icon name={icon} size={20} /></span>
      {label}
    </div>
  )
  return (
    <div className="boxed-list topology">
      {node('network', 'wired', 'Gateway')}
      <span className="topo-link" />
      {node('endpoint', 'computer', 'Endpoint')}
      <span className="topo-link" />
      {node('c2', 'server', 'C2')}
    </div>
  )
}

/* ── Finished state ── */
function SimulationSummary({ profile, alerts, logs, onBack }) {
  return (
    <div className="clamp fade-in">
      <div className="status-page" style={{ paddingTop: 24, paddingBottom: 32 }}>
        <Icon name="ok" size={64} style={{ color: 'var(--green)' }} />
        <div className="title-2">Simulation complete</div>
        <div>{profile?.name}. The detection pipeline processed every stage.</div>
      </div>

      <div className="stats" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
        <div className="stat"><span className="stat-label">Events replayed</span><span className="stat-value">{logs.length}</span></div>
        <div className="stat"><span className="stat-label">Alerts raised</span><span className="stat-value" style={{ color: alerts.length ? 'var(--red)' : undefined }}>{alerts.length}</span></div>
      </div>

      <section className="group">
        <div className="group-header"><div className="heading">Alerts</div></div>
        <div className="boxed-list">
          {alerts.length === 0
            ? <div className="row dim">No alerts were raised.</div>
            : alerts.map((a, i) => (
                <div key={i} className="row">
                  <Icon name="warning" size={16} style={{ color: 'var(--red)' }} />
                  <div className="row-text">
                    <div className="row-title">{a.description}</div>
                    <div className="row-subtitle mono">{a.alert_id}</div>
                  </div>
                  <span className="caption numeric">{Math.round((a.confidence || 0) * 100)}%</span>
                </div>
              ))}
        </div>
      </section>

      {profile?.playbook?.length > 0 && (
        <section className="group">
          <div className="group-header"><div className="heading">Recommended response</div></div>
          <div className="boxed-list">
            {profile.playbook.map((s, i) => (
              <div key={i} className="row" style={{ minHeight: 46 }}>
                <span className="numeric faint" style={{ width: 18, textAlign: 'right' }}>{i + 1}</span>
                <div className="row-text">{s.action || s}</div>
                {s.urgency && <span className="tag">{s.urgency}</span>}
              </div>
            ))}
          </div>
        </section>
      )}

      <div style={{ display: 'flex', justifyContent: 'center', marginTop: 8 }}>
        <button className="btn pill" onClick={onBack}><Icon name="back" size={14} /> Back to Scenarios</button>
      </div>
    </div>
  )
}

function AttackDashboard({ attackType, onBack }) {
  const [phase, setPhase] = useState('briefing') // briefing | running
  const [logs, setLogs] = useState([])
  const [alerts, setAlerts] = useState([])
  const [activeLayer, setActiveLayer] = useState('network')
  const [attackStarted, setAttackStarted] = useState(false)
  const [status, setStatus] = useState({ status: 'idle', progress: 0 })
  const [profile, setProfile] = useState(attackType === 'demo' ? DEMO_PROFILE : null)
  const [selectedLog, setSelectedLog] = useState(null)
  const [view, setView] = useState('logs') // logs | alerts
  const [startError, setStartError] = useState(null)

  const logCountRef = useRef(0)
  const logViewRef = useRef(null)

  useEffect(() => {
    if (attackType === 'demo') return
    api.getSimulationProfiles()
      .then(data => setProfile(data.profiles.find(p => p.id === attackType) || null))
      .catch(err => console.error(err))
  }, [attackType])

  useEffect(() => {
    if (phase !== 'running') return
    logCountRef.current = 0
    setLogs([])
    setAlerts([])

    const unsub = subscribeSimulation((msg) => {
      if (msg.type === 'log') {
        logCountRef.current += 1
        const entry = { ...getRandomLog(attackType, logCountRef.current, NORMAL_LOG_THRESHOLD), timestamp: new Date().toISOString() }
        if (logCountRef.current === NORMAL_LOG_THRESHOLD + 1) setAttackStarted(true)
        setActiveLayer(entry.layer || 'network')
        setLogs(prev => [...prev.slice(-300), entry])
      } else if (msg.type === 'alert') {
        setAlerts(prev => [...prev, { ...msg.data, receivedAt: new Date().toISOString() }])
      } else if (msg.type === 'status') {
        setStatus(msg.data)
      }
    })
    return () => { unsub(); logCountRef.current = 0 }
  }, [phase, attackType])

  // Keep the log view pinned to the newest line
  useEffect(() => {
    const el = logViewRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [logs])

  const start = async () => {
    setStartError(null)
    setPhase('running')
    try {
      await api.startSimulation(attackType, 1.5)
    } catch (err) {
      setStartError(err.message.includes('409') ? 'Another simulation is already running.' : `Couldn't start the simulation (${err.message}).`)
    }
  }

  const stop = async () => {
    try { await api.stopSimulation() } catch { /* already stopped */ }
    onBack()
  }

  if (phase === 'briefing') {
    return <AttackBriefing attackType={attackType} profile={profile} onStart={start} />
  }

  if (status.status === 'completed' || status.progress >= 100) {
    return <SimulationSummary profile={profile} alerts={alerts} logs={logs} onBack={onBack} />
  }

  return (
    <div className="clamp wide fade-in">
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 18 }}>
        <div style={{ flex: 1 }}>
          <div className="title-2">{profile?.name || 'Simulation'}</div>
          <div className="caption" style={{ marginTop: 2 }}>
            {status.status === 'paused' ? 'Paused' : <span className="pulse">Running</span>}
            {status.current_attack ? ` · ${status.current_attack}` : ''}
          </div>
        </div>
        <button className="btn destructive" onClick={stop}><Icon name="stop" size={14} /> Stop</button>
      </div>

      {startError && (
        <div className="banner" style={{ marginBottom: 16, background: 'rgba(199,22,43,0.18)' }}>
          <Icon name="warning" size={16} style={{ color: 'var(--red)' }} />
          <div>{startError}</div>
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 22 }}>
        <div className="progress" style={{ flex: 1 }}><div style={{ width: `${status.progress || 0}%` }} /></div>
        <span className="caption numeric" style={{ width: 36, textAlign: 'right' }}>{Math.round(status.progress || 0)}%</span>
      </div>

      <div className="split">
        <div>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12 }}>
            <div className="linked">
              <button className={`btn small ${view === 'logs' ? 'active' : ''}`} onClick={() => setView('logs')}>Logs</button>
              <button className={`btn small ${view === 'alerts' ? 'active' : ''}`} onClick={() => setView('alerts')}>
                Alerts{alerts.length ? ` (${alerts.length})` : ''}
              </button>
            </div>
          </div>

          {view === 'logs' ? (
            <div className="log-view" ref={logViewRef}>
              {logs.length === 0 && <div className="log-line pulse" style={{ cursor: 'default' }}>Waiting for events…</div>}
              {logs.map((log, i) => (
                <div key={i}
                     className={`log-line ${log.logPhase === 'attack' ? 'attack' : ''} ${selectedLog === log ? 'selected' : ''}`}
                     onClick={() => setSelectedLog(log)}>
                  <span className="log-time">{new Date(log.timestamp).toLocaleTimeString()}</span>
                  <span>{log.message}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="boxed-list">
              {alerts.length === 0
                ? <div className="row dim">No alerts yet.</div>
                : alerts.map((a, i) => (
                    <div key={i} className="row">
                      <Icon name="warning" size={16} style={{ color: 'var(--red)' }} />
                      <div className="row-text">
                        <div className="row-title">{a.description}</div>
                        <div className="row-subtitle mono">{a.alert_id}</div>
                      </div>
                      <span className="caption">{new Date(a.receivedAt).toLocaleTimeString()}</span>
                    </div>
                  ))}
            </div>
          )}
        </div>

        <div>
          <Topology activeLayer={activeLayer} attackStarted={attackStarted} />

          <div className="group" style={{ marginTop: 20 }}>
            <div className="group-header"><div className="heading">Event details</div></div>
            <div className="boxed-list" style={{ padding: 16, fontSize: 13 }}>
              {selectedLog ? (
                <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div>
                    <div className="caption" style={{ marginBottom: 4 }}>Analysis</div>
                    <div style={{ lineHeight: 1.55 }}>{selectedLog.explanation}</div>
                  </div>
                  {selectedLog.prevention && (
                    <div>
                      <div className="caption" style={{ marginBottom: 4 }}>Prevention</div>
                      <div style={{ lineHeight: 1.55 }}>{selectedLog.prevention}</div>
                    </div>
                  )}
                  {selectedLog.code && <pre className="code">{selectedLog.code}</pre>}
                </div>
              ) : (
                <div className="dim">Select a log line to see what it means.</div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default AttackDashboard
