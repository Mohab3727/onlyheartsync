import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Logo } from './Brand';
import { useAuth } from '../lib/auth';
import { api } from '../lib/api';

/* ── Inline icons (stroke style, inherit currentColor) ── */
const I = (d: string) => (props: { size?: number }) => (
  <svg width={props.size || 18} height={props.size || 18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);
export const IconHeart = I('M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z');
export const IconSearch = I('M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zm10 2-4.35-4.35');
export const IconMessage = I('M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z');
export const IconSpark = I('M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z');
export const IconCrown = I('M3 8l4 4 5-7 5 7 4-4v11H3z');
export const IconUser = I('M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z');
export const IconSend = I('M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z');
export const IconShield = I('M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z');
export const IconFlag = I('M4 22V4m0 0h13l-2 4 2 4H4');
export const IconBan = I('M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM4.9 4.9l14.2 14.2');
export const IconBack = I('M15 18l-6-6 6-6');
export const IconCheck = I('M20 6L9 17l-5-5');
export const IconLock = I('M17 11H7a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2zM8 11V7a4 4 0 0 1 8 0v4');
export const IconArrow = I('M5 12h14M13 6l6 6-6 6');
export const IconUpload = I('M12 16V4m0 0L7 9m5-5l5 5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3');
export const IconTrash = I('M3 6h18M8 6V4h8v2m-9 0v14a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V6');
export const IconMenu = I('M3 6h18M3 12h18M3 18h18');
export const IconClose = I('M18 6L6 18M6 6l12 12');
export const IconMapPin = I('M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12zm0-9a3 3 0 1 0 0-6 3 3 0 0 0 0 6z');
export const IconInfo = I('M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 16v-5M12 8h.01');
export const IconMore = I('M12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM19 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM5 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2z');
export const IconOut = I('M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9');
export const IconClock = I('M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2');

/* ── Public header ── */
export function PublicHeader() {
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => { setOpen(false); }, [loc.pathname]);
  const { user } = useAuth();
  return (
    <header className="site-header">
      <div className="container site-header-inner">
        <Logo size={42} tagline />
        <nav className="nav-links" aria-label="Primary">
          <Link to="/" className={`nav-link${loc.pathname === '/' ? ' active' : ''}`}>Home</Link>
          <Link to="/discover" className={`nav-link${loc.pathname.startsWith('/discover') ? ' active' : ''}`}>Discover</Link>
          <Link to="/safety" className={`nav-link${loc.pathname === '/safety' ? ' active' : ''}`}>Safety</Link>
          <Link to="/upgrade" className={`nav-link${loc.pathname === '/upgrade' ? ' active' : ''}`}>Upgrade</Link>
        </nav>
        <div className="nav-actions" style={{ marginLeft: 'auto' }}>
          {user ? (
            <Link to="/messages" className="btn btn-sm">Open Messages</Link>
          ) : (
            <>
              <Link to="/login" className="nav-link nav-desktop-only">Sign in</Link>
              <Link to="/register" className="btn btn-sm">Join free</Link>
            </>
          )}
          <button className="icon-btn mobile-menu-btn" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(v => !v)}>
            {open ? <IconClose /> : <IconMenu />}
          </button>
        </div>
      </div>
      {open && (
        <div className="mobile-drawer">
          <Link to="/">Home</Link>
          <Link to="/discover">Discover</Link>
          <Link to="/safety">Safety &amp; AI disclosure</Link>
          <Link to="/upgrade">Upgrade</Link>
          <div className="drawer-footer">
            {user ? <Link to="/messages" className="btn btn-block">Open Messages</Link> : (
              <>
                <Link to="/register" className="btn btn-block">Join free</Link>
                <Link to="/login" className="btn btn-outline btn-block">Sign in</Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

/* ── Authenticated app header + mobile tab bar ── */
export function AppShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  useEffect(() => { setOpen(false); }, [loc.pathname]);

  useEffect(() => {
    if (!user?.ageVerified) return;
    let alive = true;
    const load = async () => {
      try {
        const r = await api<{ conversations: { unread: number }[] }>('/api/conversations');
        if (alive) setUnread(r.conversations.reduce((a, c) => a + (c.unread || 0), 0));
      } catch { /* ignore */ }
    };
    load();
    const t = setInterval(load, 30000);
    return () => { alive = false; clearInterval(t); };
  }, [user?.ageVerified, loc.pathname]);

  if (!user) return <>{children}</>;
  const nav = [
    { to: '/discover', label: 'Discover', icon: <IconHeart size={20} /> },
    { to: '/messages', label: 'Messages', icon: <IconMessage size={20} /> },
    { to: '/upgrade', label: 'Upgrade', icon: <IconCrown size={20} /> },
    { to: '/account', label: 'Profile', icon: <IconUser size={20} /> }
  ];
  const initial = (user.displayName || user.email || 'H').slice(0, 1).toUpperCase();
  return (
    <>
      <header className="site-header">
        <div className="container site-header-inner">
          <Logo size={42} tagline />
          <nav className="nav-links" aria-label="Primary">
            {nav.map(n => (
              <NavLink key={n.to} to={n.to} className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
                {n.label === 'Upgrade' ? <IconCrown size={15} /> : null}
                {n.label}
                {n.label === 'Messages' && unread > 0 && <span className="nav-badge">{unread > 9 ? '9+' : unread}</span>}
              </NavLink>
            ))}
          </nav>
          <div className="nav-actions" style={{ marginLeft: 'auto' }}>
            <span className={`plan-chip plan-${user.plan}`} title="Current membership">{user.plan}</span>
            <Link to="/account" className="nav-avatar nav-desktop-only">
              <span className="nav-avatar-dot">{initial}</span>
              <span>{user.displayName}</span>
            </Link>
            <button className="btn btn-ghost btn-sm nav-desktop-only" onClick={() => { logout(); }}>Sign out</button>
            <button className="icon-btn mobile-menu-btn" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(v => !v)}>
              {open ? <IconClose /> : <IconMenu />}
            </button>
          </div>
        </div>
        {open && (
          <div className="mobile-drawer">
            {nav.map(n => (
              <NavLink key={n.to} to={n.to} className={({ isActive }) => isActive ? 'active' : ''}>
                <span>{n.label}{n.label === 'Messages' && unread > 0 ? ` (${unread})` : ''}</span>
                {n.icon}
              </NavLink>
            ))}
            <Link to="/safety">Safety &amp; AI disclosure</Link>
            <div className="drawer-footer">
              <div className="muted" style={{ fontSize: '0.8rem', textAlign: 'center' }}>Signed in as {user.email} · {user.plan} plan</div>
              <button className="btn btn-outline btn-block" onClick={() => logout()}>Sign out</button>
            </div>
          </div>
        )}
      </header>
      <main className="app-main">{children}</main>
      <nav className="tabbar" aria-label="Sections">
        {nav.map(n => (
          <NavLink key={n.to} to={n.to} className={({ isActive }) => isActive ? 'active' : ''}>
            {n.icon}
            <span>{n.label}</span>
            {n.label === 'Messages' && unread > 0 && <span className="tab-badge">{unread > 9 ? '9+' : unread}</span>}
          </NavLink>
        ))}
      </nav>
    </>
  );
}

export function PublicFooter() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div className="footer-brand">
            <Logo size={46} light tagline />
            <p>HeartSync is an adults-only social discovery experience featuring 50 fictional, transparently disclosed AI companions. Every profile is AI-generated — no real people are represented.</p>
          </div>
          <div className="footer-col">
            <h4>Explore</h4>
            <Link to="/discover">Discover profiles</Link>
            <Link to="/discover?region=us">American personalities</Link>
            <Link to="/discover?region=eu">European personalities</Link>
            <Link to="/upgrade">Upgrade</Link>
          </div>
          <div className="footer-col">
            <h4>Safety</h4>
            <Link to="/safety">Safety center</Link>
            <Link to="/privacy">Privacy policy</Link>
            <Link to="/terms">Terms of service</Link>
            <Link to="/ai-disclosure">AI disclosure</Link>
          </div>
          <div className="footer-col">
            <h4>Account</h4>
            <Link to="/login">Sign in</Link>
            <Link to="/register">Create account</Link>
            <Link to="/account">Account settings</Link>
            <Link to="/support">Support</Link>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} HeartSync. All rights reserved. 18+ only.</span>
          <span className="footer-disclosure">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l2.2 5.6L20 9.8l-4.6 3.4L16.6 19 12 15.9 7.4 19l1.2-5.8L4 9.8l5.8-2.2L12 2z" /></svg>
            Every character on HeartSync is AI-generated, not a real person.
          </span>
        </div>
      </div>
    </footer>
  );
}
