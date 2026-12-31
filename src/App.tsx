import { Suspense, lazy, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './lib/auth';
import { AppShell, PublicFooter, PublicHeader } from './components/Layout';
import { Spinner } from './components/Brand';

const Landing = lazy(() => import('./pages/Landing'));
const Auth = lazy(() => import('./pages/Auth'));
const Assurance = lazy(() => import('./pages/Assurance'));
const Discover = lazy(() => import('./pages/Discover'));
const PersonaDetail = lazy(() => import('./pages/PersonaDetail'));
const Messages = lazy(() => import('./pages/Messages'));
const Upgrade = lazy(() => import('./pages/Upgrade'));
const Account = lazy(() => import('./pages/Account'));
const Legal = lazy(() => import('./pages/Legal'));
const NotFound = lazy(() => import('./pages/NotFound'));

function PageLoader() {
  return (
    <div className="page-loader" role="status" aria-live="polite">
      <Spinner />
      <span>Loading HeartSync…</span>
    </div>
  );
}

export function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <PublicHeader />
      {children}
      <PublicFooter />
    </>
  );
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <PageLoader />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  return <AppShell>{children}</AppShell>;
}

export function RequireAssurance({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <PageLoader />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  if (!user.ageVerified) {
    return <Navigate to={`/assurance?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  }
  return <AppShell>{children}</AppShell>;
}

export default function App() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/" element={<><PublicHeader /><Landing /><PublicFooter /></>} />
        <Route path="/login" element={<Auth mode="login" />} />
        <Route path="/register" element={<Auth mode="register" />} />
        <Route path="/discover" element={<><PublicHeader /><Discover /><PublicFooter /></>} />
        <Route path="/discover/:slug" element={<RequireAssurance><PersonaDetail /></RequireAssurance>} />
        <Route path="/assurance" element={<RequireAuth><Assurance /></RequireAuth>} />
        <Route path="/messages" element={<RequireAssurance><Messages /></RequireAssurance>} />
        <Route path="/messages/:id" element={<RequireAssurance><Messages /></RequireAssurance>} />
        <Route path="/upgrade" element={<><PublicHeader /><Upgrade /><PublicFooter /></>} />
        <Route path="/account" element={<RequireAuth><Account /></RequireAuth>} />
        <Route path="/safety" element={<PublicLayout><Legal kind="safety" /></PublicLayout>} />
        <Route path="/privacy" element={<PublicLayout><Legal kind="privacy" /></PublicLayout>} />
        <Route path="/terms" element={<PublicLayout><Legal kind="terms" /></PublicLayout>} />
        <Route path="/ai-disclosure" element={<PublicLayout><Legal kind="ai-disclosure" /></PublicLayout>} />
        <Route path="/support" element={<PublicLayout><Legal kind="support" /></PublicLayout>} />
        <Route path="*" element={<PublicLayout><NotFound /></PublicLayout>} />
      </Routes>
    </Suspense>
  );
}
