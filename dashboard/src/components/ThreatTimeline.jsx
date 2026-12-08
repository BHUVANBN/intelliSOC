import React, { useMemo } from 'react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { format, subMinutes, startOfMinute } from 'date-fns';
import { THREAT, plain } from '../theme';

const CLASSES = ['BRUTE_FORCE', 'LATERAL_MOVEMENT', 'EXFILTRATION', 'C2_BEACON'];

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const rows = payload.filter(p => p.value > 0);
  return (
    <div style={{ background: '#474747', borderRadius: 8, padding: '8px 12px', fontSize: 12.5, boxShadow: '0 4px 16px rgba(0,0,0,0.4)' }}>
      <div style={{ fontWeight: 700, marginBottom: rows.length ? 4 : 0 }}>{label}</div>
      {rows.length === 0 && <div className="dim">No incidents</div>}
      {rows.map(p => (
        <div key={p.dataKey} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="dot" style={{ background: p.color }} />
          <span className="dim">{THREAT[p.dataKey].label}</span>
          <span style={{ marginLeft: 'auto', paddingLeft: 12, fontWeight: 700 }}>{p.value}</span>
        </div>
      ))}
    </div>
  );
}

export default function ThreatTimeline({ incidents }) {
  const data = useMemo(() => {
    const now = new Date();
    const buckets = {};
    for (let i = 14; i >= 0; i--) {
      const key = format(startOfMinute(subMinutes(now, i)), 'HH:mm');
      buckets[key] = { time: key, ...Object.fromEntries(CLASSES.map(c => [c, 0])) };
    }
    incidents.forEach(inc => {
      try {
        const k = format(startOfMinute(new Date(inc.timestamp)), 'HH:mm');
        const cls = plain(inc.threat_class);
        if (buckets[k] && cls in buckets[k]) buckets[k][cls] += 1;
      } catch { /* bad timestamp */ }
    });
    return Object.values(buckets);
  }, [incidents]);

  const totals = CLASSES.map(c => [c, data.reduce((n, b) => n + b[c], 0)]);

  return (
    <div className="boxed-list" style={{ padding: '18px 14px 10px 0' }}>
      <ResponsiveContainer width="100%" height={300}>
        <AreaChart data={data} margin={{ top: 6, right: 8, left: -8, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.07)" />
          <XAxis dataKey="time" tick={{ fill: 'rgba(255,255,255,0.45)', fontSize: 11 }} tickLine={false} axisLine={false} />
          <YAxis allowDecimals={false} tick={{ fill: 'rgba(255,255,255,0.45)', fontSize: 11 }} tickLine={false} axisLine={false} width={40} />
          <Tooltip content={<ChartTooltip />} cursor={{ stroke: 'rgba(255,255,255,0.2)' }} />
          {CLASSES.map(c => (
            <Area key={c} type="monotone" dataKey={c} stroke={THREAT[c].color} strokeWidth={2}
                  fill={THREAT[c].color} fillOpacity={0.12} dot={false} activeDot={{ r: 3 }} isAnimationActive={false} />
          ))}
        </AreaChart>
      </ResponsiveContainer>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 20px', padding: '10px 20px 4px', fontSize: 12.5 }}>
        {totals.map(([c, n]) => (
          <span key={c} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span className="dot" style={{ background: THREAT[c].color }} />
            <span className="dim">{THREAT[c].label}</span>
            <span className="numeric" style={{ fontWeight: 700 }}>{n}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
