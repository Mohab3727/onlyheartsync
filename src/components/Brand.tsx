import { Link } from 'react-router-dom';

export function Logo({ size = 44, withText = true, tagline = false, to = '/', light = false }: {
  size?: number; withText?: boolean; tagline?: boolean; to?: string; light?: boolean;
}) {
  return (
    <Link to={to} className="brand" aria-label="HeartSync home">
      <img
        src="/brand/heartsync-logo.jpeg"
        alt="HeartSync logo"
        width={size}
        height={size}
        className="brand-logo"
        style={{ width: size, height: size }}
      />
      {withText && (
        <span className={`brand-text${light ? ' brand-text-light' : ''}`}>
          <span className="brand-wordmark">Heart<span>Sync</span></span>
          {tagline && <span className="brand-tagline">AI companions for grown-ups</span>}
        </span>
      )}
    </Link>
  );
}

export function AIBadge({ label = 'AI character', subtle = false }: { label?: string; subtle?: boolean }) {
  return (
    <span className={`ai-badge${subtle ? ' ai-badge-subtle' : ''}`} title="This profile is a fictional AI-generated character, not a real person">
      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M12 2l2.2 5.6L20 9.8l-4.6 3.4L16.6 19 12 15.9 7.4 19l1.2-5.8L4 9.8l5.8-2.2L12 2z" fill="currentColor" />
      </svg>
      {label}
    </span>
  );
}

export function Spinner({ small = false }: { small?: boolean }) {
  return <span className={`spinner${small ? ' spinner-sm' : ''}`} aria-label="Loading" role="status" />;
}
