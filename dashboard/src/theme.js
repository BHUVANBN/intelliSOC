/**
 * Shared display metadata — one place for labels, icons and colours.
 * Colours follow the Yaru (Ubuntu) dark palette with a sage accent.
 */

export const SEVERITY = {
  CRITICAL: { label: 'Critical', color: 'var(--red)' },
  HIGH:     { label: 'High',     color: 'var(--orange)' },
  MEDIUM:   { label: 'Medium',   color: 'var(--yellow)' },
  LOW:      { label: 'Low',      color: 'var(--slate)' },
  BENIGN:   { label: 'Benign',   color: 'var(--green)' },
};

export const SEVERITY_ORDER = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];

export const THREAT = {
  BRUTE_FORCE:      { label: 'Brute Force',       icon: 'key',     color: '#f66151' },
  LATERAL_MOVEMENT: { label: 'Lateral Movement',  icon: 'network', color: '#ffa348' },
  EXFILTRATION:     { label: 'Data Exfiltration', icon: 'upload',  color: '#f6d32d' },
  C2_BEACON:        { label: 'C2 Beacon',         icon: 'beacon',  color: '#99c1f1' },
  BENIGN:           { label: 'Benign',            icon: 'ok',      color: '#8ff0a4' },
};

export const threatMeta = (cls) =>
  THREAT[cls] || { label: String(cls || 'Unknown').replace(/_/g, ' '), icon: 'warning', color: 'var(--fg-dim)' };

export const MITRE = {
  'T1110.001': { tactic: 'Credential Access', name: 'Brute Force: Password Guessing' },
  'T1110.004': { tactic: 'Credential Access', name: 'Brute Force: Credential Stuffing' },
  'T1021.002': { tactic: 'Lateral Movement',  name: 'Remote Services: SMB/Admin Shares' },
  'T1046':     { tactic: 'Discovery',         name: 'Network Service Discovery' },
  'T1048.003': { tactic: 'Exfiltration',      name: 'Exfiltration Over Alternative Protocol' },
  'T1071.001': { tactic: 'Command and Control', name: 'Application Layer Protocol: Web' },
  'T1571':     { tactic: 'Command and Control', name: 'Non-Standard Port' },
  'T1057':     { tactic: 'Discovery',         name: 'Process Discovery' },
};

export const mitreUrl = (id) => `https://attack.mitre.org/techniques/${String(id).replace('.', '/')}/`;

/** Simulation scenario → icon */
export const SIM_ICON = {
  brute_force: 'key',
  c2_beacon: 'beacon',
  lateral_movement: 'network',
  data_exfiltration: 'upload',
  false_positive: 'ok',
  demo: 'play',
};

/** Strip "ThreatClass." style prefixes defensively */
export const plain = (v) => String(v ?? '').split('.').pop();
