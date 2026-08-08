import React from 'react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, BarChart, Bar, CartesianGrid } from 'recharts';

export default function AnalyticsPanel({ data, onClose }) {
  if (!data) return null;
  const { link, total, clicksByDay, byBrowser, byReferrer } = data;

  return (
    <div style={{
      border: '1px solid var(--ink-line)', borderRadius: 12, padding: 24,
      background: 'var(--ink-raised)', marginTop: 16,
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--teal)' }}>/{link.code}</div>
          <div style={{ color: 'var(--paper-dim)', fontSize: 13, marginTop: 2 }}>{link.longUrl}</div>
        </div>
        <button onClick={onClose} style={closeBtn}>close</button>
      </div>

      <div style={{ fontFamily: 'var(--font-display)', fontSize: 36, fontWeight: 700, marginTop: 16 }}>
        {total} <span style={{ fontSize: 14, fontWeight: 400, color: 'var(--paper-dim)', fontFamily: 'var(--font-body)' }}>total clicks</span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: 20, marginTop: 20 }}>
        <div>
          <div style={sectionLabel}>clicks over time</div>
          <ResponsiveContainer width="100%" height={180}>
            <LineChart data={clicksByDay}>
              <CartesianGrid stroke="var(--ink-line)" vertical={false} />
              <XAxis dataKey="day" stroke="var(--paper-dim)" fontSize={11} tickLine={false} />
              <YAxis stroke="var(--paper-dim)" fontSize={11} allowDecimals={false} tickLine={false} width={24} />
              <Tooltip contentStyle={tooltipStyle} />
              <Line type="monotone" dataKey="count" stroke="var(--amber)" strokeWidth={2} dot={{ r: 3, fill: 'var(--amber)' }} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div>
          <div style={sectionLabel}>top referrers</div>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={byReferrer} layout="vertical" margin={{ left: 8 }}>
              <XAxis type="number" hide />
              <YAxis dataKey="referrer" type="category" stroke="var(--paper-dim)" fontSize={11} width={80} tickLine={false} />
              <Tooltip contentStyle={tooltipStyle} />
              <Bar dataKey="count" fill="var(--teal)" radius={[0, 4, 4, 0]} barSize={14} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

const closeBtn = {
  background: 'none', border: '1px solid var(--ink-line)', color: 'var(--paper-dim)',
  borderRadius: 6, padding: '4px 10px', fontSize: 12, cursor: 'pointer', fontFamily: 'var(--font-mono)',
};

const sectionLabel = {
  fontFamily: 'var(--font-mono)', fontSize: 11, textTransform: 'uppercase',
  letterSpacing: '0.06em', color: 'var(--paper-dim)', marginBottom: 8,
};

const tooltipStyle = {
  background: 'var(--ink)', border: '1px solid var(--ink-line)', borderRadius: 8,
  fontSize: 12, fontFamily: 'var(--font-mono)',
};
