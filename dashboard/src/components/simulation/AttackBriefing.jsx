import Icon from '../Icon'
import { SIM_ICON } from '../../theme'

const ATTACK_BRIEFINGS = {
  brute_force: {
    title: 'Brute Force Attack',
    icon: '🔐',
    tagline: 'Credential Stuffing via Distributed Authentication Hammering',
    story: [
      'Scanning target subnet for open port 22/tcp (SSH)...',
      'Port identification complete. Service banner: OpenSSH 8.9p1.',
      'Initializing high-velocity authentication dictionary attack.',
      'Source node detected hammering with 20 attempts/sec.',
      'Log analysis: Multiple "Authentication Failure" events per ms.',
      'Monitoring for "Successful Login" marker in noisy log stream.',
      'Detection Objective: Identify pattern before first successful entry.',
    ],
    timeline: [
      { phase: 'RECON',   duration: '0–12s',  desc: 'Active port scanning & banner grab', color: '#007AFF' },
      { phase: 'ATTACK',  duration: '12–50s', desc: '4,000+ failed authentication events', color: '#FF9500' },
      { phase: 'EXPLOIT', duration: '50–55s', desc: 'Successful root access via credential stuffing', color: '#FF3B30' },
      { phase: 'ACCESS',  duration: '55s+',   desc: 'Interactive tty shell initialization', color: '#AF52DE' },
    ],
    checks: ['SSH Monitor: ARMED', 'Fail2Ban: OVERRIDDEN', 'Honeypot: STANDBY']
  },
  c2_beacon: {
    title: 'C2 Beaconing',
    icon: '📡',
    tagline: 'Command & Control Signaling via Encrypted Heartbeats',
    story: [
      'Identifying rhythmic egress HTTPS/443 traffic patterns.',
      'Analyzing packet periodicity: Rests observed at 30.0s exactly.',
      'Deep Packet Inspection: 200-byte encrypted payload detected.',
      'Destination: Malicious C2 control node Identified.',
      'Process lineage analysis: PowerShell spawning network sockets.',
      'Persistence marker: Rootkit established in user-land memory.',
      'Detection Objective: Uncover hidden heartbeats in legitimate traffic.',
    ],
    timeline: [
      { phase: 'INFECTION', duration: '0–10s',   desc: 'Malicious dropper execution via Word macro', color: '#FF3B30' },
      { phase: 'BEACON',    duration: '10–100s',  desc: 'Periodic 30s heartbeat signals', color: '#FF9500' },
      { phase: 'C2 CMD',    duration: '100–120s', desc: 'Encoded command receipt from control node', color: '#AF52DE' },
      { phase: 'ACTION',    duration: '120s+',    desc: 'Automated data collection script launch', color: '#FF2D55' },
    ],
    checks: ['PCAP Engine: ACTIVE', 'Entropy Scan: READY', 'Process Guard: ON']
  },
  lateral_movement: {
    title: 'Lateral Movement',
    icon: '🕸️',
    tagline: 'Internal Network Propagation via Identity Hijack',
    story: [
      'Initial compromise node detected on Workstation-4.',
      'Attempting credential extraction from LSASS process memory.',
      'Accessing NTLM hashes for internal domain users.',
      'Initializing SMB/RPC scanning of adjacent hosts.',
      'WMI remoting detected targeting high-value node: DC-01.',
      'Unauthorized administrative logins detected across subnets.',
      'Detection Objective: Stop the spread before Domain compromise.',
    ],
    timeline: [
      { phase: 'CRED DUMP', duration: '0–20s',  desc: 'SAM/LSASS access for password hashes', color: '#FF3B30' },
      { phase: 'PROPAGATE', duration: '20–50s', desc: 'SMB/WMI lateral spread to Server-02', color: '#FF9500' },
      { phase: 'TARGETING', duration: '50–80s', desc: 'Domain Controller access attempt', color: '#AF52DE' },
      { phase: 'CONTROL',   duration: '80s+',   desc: 'Full Domain Administrative takeover', color: '#FF2D55' },
    ],
    checks: ['AD Audit: ACTIVE', 'RPC Guard: ARMED', 'Event Logs: MONITORING']
  },
  data_exfiltration: {
    title: 'Data Exfiltration',
    icon: '💎',
    tagline: 'Sensitive Asset Extraction via Covert Channels',
    story: [
      'Monitoring for massive internal database query patterns.',
      'Bulk file access detected in "Confidential" directories.',
      'Archive generation identified: staging.tar.gz created.',
      'Initiating outbound transfer to unauthorized external IP.',
      'Analyzing data chunks: HTTPS protocol used for obfuscation.',
      'Alert: Egress traffic exceeds standard 24hr baselines.',
      'Detection Objective: Prevent data loss before staging completes.',
    ],
    timeline: [
      { phase: 'DISCOVERY', duration: '0–20s',  desc: 'Bulk query to customer tables', color: '#007AFF' },
      { phase: 'STAGING',   duration: '20–40s', desc: 'Compression of 150MB sensitive assets', color: '#FF9500' },
      { phase: 'EXFIL',     duration: '40–90s', desc: 'Egress to malicious destination IP', color: '#FF3B30' },
      { phase: 'CLEANUP',   duration: '90s+',   desc: 'Deletion of staging files and event logs', color: '#64D2FF' },
    ],
    checks: ['DLP Engine: ACTIVE', 'Flow Monitor: READY', 'File Sentinel: ON']
  },
  demo: {
    title: 'Multi-Attack Demo',
    icon: '🎬',
    tagline: 'Orchestrated Campaign: Full Attack Chains Matrix',
    story: [
      'Initializing complex multi-vector campaign simulation.',
      'Executing Brute Force (Network) + C2 Beacon (Endpoint).',
      'Injecting legitimate backup noise for correlation noise.',
      'Triggering cross-layer correlation logic in Core Engine.',
      'Evaluating confidence scores for synchronized threat events.',
      'Strategic objective: Verify SOC response under heavy load.',
      'Final Phase: Automated playbook remediation verification.',
    ],
    timeline: [
      { phase: 'CHAIN A', duration: '0–60s',   desc: 'Brute Force + C2 initialization', color: '#FF3B30' },
      { phase: 'CHAIN B', duration: '60–100s', desc: 'Lateral spread & credential stealing', color: '#FF9500' },
      { phase: 'CHAIN C', duration: '100s+',   desc: 'Full exfiltration capture & mitigation', color: '#AF52DE' },
    ],
    checks: ['Global IDS: READY', 'AI Correlator: ACTIVE', 'Demo Mode: ENABLED']
  }
}

/** Pre-flight briefing shown before a simulation starts. */
function AttackBriefing({ attackType, profile, onStart }) {
  const briefing = ATTACK_BRIEFINGS[attackType] || ATTACK_BRIEFINGS.brute_force

  return (
    <div className="clamp fade-in">
      <div style={{ display: 'flex', gap: 18, alignItems: 'center', marginBottom: 28 }}>
        <span className="row-icon" style={{ width: 64, height: 64, borderRadius: 16, background: 'rgba(99,119,105,0.3)', color: 'var(--accent-fg)' }}>
          <Icon name={SIM_ICON[attackType] || 'science'} size={30} />
        </span>
        <div style={{ flex: 1 }}>
          <div className="title-1">{briefing.title}</div>
          <div className="dim" style={{ marginTop: 2 }}>{briefing.tagline}</div>
        </div>
        {profile?.mitre?.id && <span className="tag accent mono">{profile.mitre.id}</span>}
      </div>

      <section className="group">
        <div className="group-header"><div className="heading">What happens</div></div>
        <div className="boxed-list">
          {briefing.story.map((line, i) => (
            <div key={i} className="row" style={{ minHeight: 44 }}>
              <span className="numeric faint" style={{ width: 18, textAlign: 'right' }}>{i + 1}</span>
              <div className="row-text" style={{ fontSize: 13.5 }}>{line}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="group">
        <div className="group-header"><div className="heading">Timeline</div></div>
        <div className="boxed-list">
          {briefing.timeline.map((t, i) => (
            <div key={i} className="row">
              <span className="dot" style={{ background: t.color }} />
              <div className="row-text">
                <div className="row-title">{t.desc}</div>
                <div className="row-subtitle">{t.phase.charAt(0) + t.phase.slice(1).toLowerCase()}</div>
              </div>
              <span className="caption mono">{t.duration}</span>
            </div>
          ))}
        </div>
      </section>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 32 }}>
        {briefing.checks.map((c, i) => <span key={i} className="tag"><Icon name="ok" size={11} />{c}</span>)}
      </div>

      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <button className="btn suggested pill" onClick={onStart}>
          <Icon name="play" size={14} /> Start Simulation
        </button>
      </div>
    </div>
  )
}

export default AttackBriefing
