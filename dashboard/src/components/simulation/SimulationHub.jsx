import { useState, useEffect, useCallback } from 'react'
import { api } from '../../services/api'
import Icon from '../Icon'
import { SIM_ICON } from '../../theme'

const SEV_COLOR = { Critical: 'var(--red)', High: 'var(--orange)', Medium: 'var(--yellow)', Low: 'var(--slate)' }

function SimulationHub({ onStartSimulation }) {
  const [profiles, setProfiles] = useState([])
  const [state, setState] = useState('loading') // loading | ready | error

  const load = useCallback(async () => {
    setState('loading')
    try {
      const data = await api.getSimulationProfiles()
      setProfiles(data.profiles || [])
      setState('ready')
    } catch {
      setState('error')
    }
  }, [])

  useEffect(() => { load() }, [load])

  return (
    <div className="clamp fade-in">
      <div style={{ marginBottom: 28 }}>
        <div className="title-1">Simulation Lab</div>
        <div className="dim" style={{ marginTop: 4 }}>
          Replay synthetic attacks through the detection pipeline. Each scenario maps to MITRE ATT&CK techniques.
        </div>
      </div>

      <section className="group">
        <div className="boxed-list">
          <div className="row" style={{ minHeight: 72 }}>
            <span className="row-icon" style={{ width: 40, height: 40, background: 'rgba(99,119,105,0.35)', color: 'var(--accent-fg)' }}>
              <Icon name="play" size={18} />
            </span>
            <div className="row-text">
              <div className="row-title">Full attack lifecycle</div>
              <div className="row-subtitle">Brute force, then C2 beaconing, then data exfiltration, back to back.</div>
            </div>
            <button className="btn suggested" onClick={() => onStartSimulation('demo')}>Run Demo</button>
          </div>
        </div>
      </section>

      <section className="group">
        <div className="group-header"><div className="heading">Scenarios</div></div>

        {state === 'loading' && (
          <div className="boxed-list"><div className="row dim pulse">Loading scenarios…</div></div>
        )}

        {state === 'error' && (
          <div className="boxed-list">
            <div className="row">
              <Icon name="warning" size={16} style={{ color: 'var(--orange)' }} />
              <div className="row-text">
                <div className="row-title">Couldn't reach the detection API</div>
                <div className="row-subtitle">Check that the user container is running.</div>
              </div>
              <button className="btn" onClick={load}>Retry</button>
            </div>
          </div>
        )}

        {state === 'ready' && (
          <div className="boxed-list">
            {profiles.map(p => (
              <div key={p.id} className="row" style={{ alignItems: 'flex-start', paddingTop: 14, paddingBottom: 14 }}>
                <span className="row-icon" style={{ background: 'rgba(255,255,255,0.07)' }}>
                  <Icon name={SIM_ICON[p.id] || 'science'} size={16} />
                </span>
                <div className="row-text">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span className="row-title">{p.name}</span>
                    {p.mitre?.id && <span className="tag mono">{p.mitre.id}</span>}
                    {p.severity && (
                      <span className="tag" style={{ color: SEV_COLOR[p.severity] || 'var(--fg-dim)' }}>{p.severity}</span>
                    )}
                  </div>
                  <div className="dim" style={{ fontSize: 13, marginTop: 4, lineHeight: 1.5 }}>{p.description}</div>
                  {p.indicators?.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                      {p.indicators.slice(0, 3).map((ind, i) => (
                        <span key={i} className="tag"><Icon name="search" size={11} />{ind}</span>
                      ))}
                    </div>
                  )}
                </div>
                <button className="btn" onClick={() => onStartSimulation(p.id)} style={{ marginTop: 2 }}>
                  <Icon name="play" size={12} /> Start
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

export default SimulationHub
