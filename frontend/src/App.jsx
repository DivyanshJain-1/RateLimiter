import React, { useState, useEffect, useCallback } from 'react';
import BucketGauge from './BucketGauge.jsx';
import AnalyticsPanel from './AnalyticsPanel.jsx';

const API = '/api';

export default function App() {
  const [links, setLinks] = useState([]);
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [bucket, setBucket] = useState({ remaining: 10, capacity: 10 });
  const [analytics, setAnalytics] = useState(null);
  const [copiedCode, setCopiedCode] = useState('');

  const loadLinks = useCallback(async () => {
    const res = await fetch(`${API}/links`);
    setLinks(await res.json());
  }, []);

  useEffect(() => { loadLinks(); }, [loadLinks]);

  async function createLink(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await fetch(`${API}/links`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ longUrl: url }),
      });

      const remaining = res.headers.get('X-RateLimit-Remaining');
      const capacity = res.headers.get('X-RateLimit-Limit');
      if (remaining !== null) setBucket({ remaining: Number(remaining), capacity: Number(capacity) });

      if (res.status === 429) {
        const body = await res.json();
        setError(`Rate limit hit — bucket empty. Retry in ${Math.ceil(body.retryAfterMs / 1000)}s.`);
        return;
      }
      if (!res.ok) {
        const body = await res.json();
        setError(body.error || 'Something went wrong.');
        return;
      }

      setUrl('');
      await loadLinks();
    } finally {
      setBusy(false);
    }
  }

  async function viewAnalytics(code) {
    const res = await fetch(`${API}/links/${code}/analytics`);
    setAnalytics(await res.json());
  }

  function copyLink(code, shortUrl) {
    navigator.clipboard?.writeText(shortUrl);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(''), 1500);
  }

  return (
    <div style={{ maxWidth: 900, margin: '0 auto', padding: '48px 24px 80px' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 20 }}>
        <div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--teal)', letterSpacing: '0.08em' }}>
            LINKSNAP
          </div>
          <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 34, margin: '6px 0 4px', lineHeight: 1.1 }}>
            Short links,<br />with a bucket that fights back.
          </h1>
          <p style={{ color: 'var(--paper-dim)', maxWidth: 440, fontSize: 14, lineHeight: 1.6 }}>
            Every link creation costs one token from your rate-limit bucket below.
            Try creating 11 links fast.
          </p>
        </div>
        <BucketGauge remaining={bucket.remaining} capacity={bucket.capacity} />
      </header>

      <form onSubmit={createLink} style={{ display: 'flex', gap: 10, marginTop: 32 }}>
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://example.com/a-very-long-url-to-shorten"
          style={inputStyle}
          required
        />
        <button type="submit" disabled={busy} style={submitStyle}>
          {busy ? '...' : 'shorten'}
        </button>
      </form>
      {error && <div style={{ color: 'var(--red)', fontSize: 13, marginTop: 8, fontFamily: 'var(--font-mono)' }}>{error}</div>}

      <div style={{ marginTop: 40 }}>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--paper-dim)', marginBottom: 10 }}>
          your links ({links.length})
        </div>

        {links.length === 0 && (
          <div style={{ color: 'var(--paper-dim)', fontSize: 14, padding: '20px 0' }}>
            No links yet — shorten your first URL above.
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {links.map((l) => {
            const baseUrl = window.location.port === '5173' ? 'http://localhost:4000' : window.location.origin;
            const shortUrl = `${baseUrl}/${l.code}`;
            return (
              <div key={l.id} style={rowStyle}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 14, color: 'var(--amber)' }}>/{l.code}</div>
                  <div style={{ fontSize: 13, color: 'var(--paper-dim)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {l.longUrl}
                  </div>
                </div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--teal)', width: 70, textAlign: 'right' }}>
                  {l.clicks} click{l.clicks === 1 ? '' : 's'}
                </div>
                <button onClick={() => copyLink(l.code, shortUrl)} style={smallBtn}>
                  {copiedCode === l.code ? 'copied' : 'copy'}
                </button>
                <button onClick={() => viewAnalytics(l.code)} style={smallBtnPrimary}>
                  stats
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <AnalyticsPanel data={analytics} onClose={() => setAnalytics(null)} />
    </div>
  );
}

const inputStyle = {
  flex: 1, background: 'var(--ink-raised)', border: '1px solid var(--ink-line)',
  borderRadius: 8, padding: '12px 14px', color: 'var(--paper)', fontSize: 14,
  fontFamily: 'var(--font-mono)',
};

const submitStyle = {
  background: 'var(--amber)', color: 'var(--ink)', border: 'none', borderRadius: 8,
  padding: '0 22px', fontWeight: 700, fontFamily: 'var(--font-display)', fontSize: 14,
  cursor: 'pointer',
};

const rowStyle = {
  display: 'flex', alignItems: 'center', gap: 14, padding: '12px 14px',
  border: '1px solid var(--ink-line)', borderRadius: 10, background: 'var(--ink-raised)',
};

const smallBtn = {
  background: 'none', border: '1px solid var(--ink-line)', color: 'var(--paper-dim)',
  borderRadius: 6, padding: '6px 12px', fontSize: 12, cursor: 'pointer', fontFamily: 'var(--font-mono)',
};

const smallBtnPrimary = {
  ...smallBtn, color: 'var(--ink)', background: 'var(--teal)', border: 'none', fontWeight: 600,
};
