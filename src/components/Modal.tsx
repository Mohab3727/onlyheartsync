import { useEffect, useRef, useState, type ReactNode } from 'react';
import { api } from '../lib/api';

/* ── Generic accessible dialog ── */
export function Modal({ title, subtitle, onClose, children }: {
  title: string; subtitle?: string; onClose: () => void; children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    ref.current?.querySelector<HTMLElement>('button, input, select, textarea, a')?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <button className="icon-btn modal-close" aria-label="Close" onClick={onClose}>✕</button>
        <h3>{title}</h3>
        {subtitle && <p className="modal-sub">{subtitle}</p>}
        {children}
      </div>
    </div>
  );
}

const REASONS: { value: string; label: string }[] = [
  { value: 'impersonation', label: 'Impersonation — claims to be a real person' },
  { value: 'deceptive_identity', label: 'Deceptive or misleading profile' },
  { value: 'harassment', label: 'Harassment or abuse' },
  { value: 'age_safety', label: 'Underage or age-safety concern' },
  { value: 'inappropriate_content', label: 'Inappropriate content' },
  { value: 'other', label: 'Something else' }
];

export function ReportDialog({ slug, personaName, conversationId, onClose, onReported }: {
  slug: string; personaName: string; conversationId?: string | null;
  onClose: () => void; onReported?: (ref: string) => void;
}) {
  const [category, setCategory] = useState('deceptive_identity');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<{ reference: string; status: string } | null>(null);

  async function submit() {
    setBusy(true); setError('');
    try {
      const r = await api<{ ok: boolean; report: { reference: string; status: string } }>('/api/reports', {
        method: 'POST',
        body: JSON.stringify({ slug, category, details, conversationId: conversationId || undefined })
      });
      setDone(r.report);
      onReported?.(r.report.reference);
    } catch (e: any) {
      setError(e.message || 'Report could not be sent.');
    } finally { setBusy(false); }
  }

  if (done) {
    return (
      <Modal title="Report received" onClose={onClose}>
        <div className="form-success">
          Thank you. Your report about <strong>{personaName}</strong> was recorded with reference <strong>#{done.reference}</strong>.
        </div>
        <p className="muted" style={{ fontSize: '0.86rem', lineHeight: 1.6 }}>
          Reports go to the HeartSync trust &amp; safety queue. AI characters that imitate real people are corrected or removed when our checks confirm the issue.
        </p>
        <div className="modal-actions">
          <button className="btn" onClick={onClose}>Close</button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title={`Report ${personaName}`} subtitle="Let us know what is wrong. Reports are confidential." onClose={onClose}>
      {error && <div className="form-error">{error}</div>}
      <div className="field">
        <label htmlFor="report-reason">Reason</label>
        <select id="report-reason" value={category} onChange={(e) => setCategory(e.target.value)}>
          {REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor="report-details">Details <span className="muted">(optional)</span></label>
        <textarea id="report-details" rows={4} maxLength={1000} value={details} onChange={(e) => setDetails(e.target.value)}
          placeholder="Tell us what happened or what feels deceptive…" />
        <span className="hint">All HeartSync characters are AI. Report anything that suggests a real person is being impersonated.</span>
      </div>
      <div className="modal-actions">
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn" onClick={submit} disabled={busy}>{busy ? 'Sending…' : 'Submit report'}</button>
      </div>
    </Modal>
  );
}

export function ConfirmDialog({ title, message, confirmLabel, danger, onConfirm, onClose }: {
  title: string; message: string; confirmLabel: string; danger?: boolean;
  onConfirm: () => Promise<void> | void; onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <Modal title={title} onClose={onClose}>
      {error && <div className="form-error">{error}</div>}
      <p style={{ fontSize: '0.9rem', color: 'var(--ink-soft)', lineHeight: 1.6 }}>{message}</p>
      <div className="modal-actions">
        <button className="btn btn-ghost" onClick={onClose} disabled={busy}>Cancel</button>
        <button className={`btn${danger ? ' btn-danger' : ''}`} disabled={busy} onClick={async () => {
          setBusy(true); setError('');
          try { await onConfirm(); onClose(); } catch (e: any) { setError(e.message || 'Action failed.'); setBusy(false); }
        }}>{busy ? 'Please wait…' : confirmLabel}</button>
      </div>
    </Modal>
  );
}
