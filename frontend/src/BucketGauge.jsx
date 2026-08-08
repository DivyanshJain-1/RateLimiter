import React from 'react';

/**
 * Renders the server's real X-RateLimit-* headers as a literal "bucket"
 * of tokens. This isn't decorative — it's a direct visualization of the
 * TokenBucketLimiter state in rateLimiter.js. Watch it drain as you
 * create links fast, and refill a tick every ~6s (10 tokens / 60s).
 */
export default function BucketGauge({ remaining, capacity }) {
  const pct = capacity ? Math.max(0, Math.min(1, remaining / capacity)) : 1;
  const low = pct <= 0.2;

  const dots = Array.from({ length: capacity || 10 }, (_, i) => i < remaining);

  return (
    <div style={{
      border: '1px solid var(--ink-line)',
      borderRadius: 10,
      padding: '14px 16px',
      background: 'var(--ink-raised)',
      minWidth: 220,
    }}>
      <div style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'baseline',
        fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '0.06em',
        color: 'var(--paper-dim)', textTransform: 'uppercase', marginBottom: 8,
      }}>
        <span>your bucket</span>
        <span style={{ color: low ? 'var(--red)' : 'var(--amber)' }}>
          {remaining ?? capacity ?? 10}/{capacity ?? 10}
        </span>
      </div>
      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
        {dots.map((filled, i) => (
          <span
            key={i}
            style={{
              width: 12, height: 12, borderRadius: 3,
              background: filled ? (low ? 'var(--red)' : 'var(--amber)') : 'var(--ink-line)',
              transition: 'background 300ms ease',
            }}
          />
        ))}
      </div>
      <div style={{ fontSize: 11, color: 'var(--paper-dim)', marginTop: 10, lineHeight: 1.5 }}>
        Refills at 10 tokens/min. Creating a link costs 1 token — this is the
        live state of the token-bucket limiter on the server.
      </div>
    </div>
  );
}
