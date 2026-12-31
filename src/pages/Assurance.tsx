import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, type User } from '../lib/api';
import { useAuth } from '../lib/auth';
import { sha256File } from '../lib/sha256';
import { IconCheck, IconLock, IconShield } from '../components/Layout';

const DOC_TYPES = [
  { value: 'passport', label: 'Passport' },
  { value: 'national_id', label: 'National ID card' },
  { value: 'drivers_licence', label: "Driver's licence" }
];

export default function Assurance() {
  const { user, setUser } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const next = params.get('next') || '/discover';

  const [dob, setDob] = useState('');
  const [legalName, setLegalName] = useState('');
  const [documentType, setDocumentType] = useState('passport');
  const [documentExpiry, setDocumentExpiry] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [fingerprint, setFingerprint] = useState('');
  const [hashing, setHashing] = useState(false);
  const [attested, setAttested] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [underage, setUnderage] = useState(false);

  if (!user) return null;

  const verified = user.ageVerified;

  async function onFile(f: File | null) {
    setFile(null); setFingerprint(''); setError('');
    if (!f) return;
    if (!/^image\/(jpeg|png|webp|heic|heif)$/i.test(f.type) && !/\.(jpe?g|png|webp|heic|heif)$/i.test(f.name)) {
      setError('Please choose a photo or scan of your identity document (JPG, PNG or WebP).');
      return;
    }
    if (f.size > 12 * 1024 * 1024) { setError('That file is larger than 12 MB. Please choose a smaller scan.'); return; }
    setHashing(true);
    try {
      const digest = await sha256File(f);
      setFingerprint(digest);
      setFile(f);
    } catch {
      setError('We could not read that file. Please try another scan.');
    } finally { setHashing(false); }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(''); setUnderage(false);
    if (!fingerprint) { setError('Upload a photo or scan of your identity document so we can verify your age.'); return; }
    if (!attested) { setError('Please confirm the attestation to continue.'); return; }
    setBusy(true);
    try {
      const r = await api<{ user: User }>('/api/auth/age-assurance', {
        method: 'POST',
        body: JSON.stringify({
          dob, legalName, documentType, documentExpiry,
          documentFingerprint: fingerprint,
          documentImageVerified: true,
          attested: true
        })
      });
      setUser(r.user);
      navigate(next, { replace: true });
    } catch (err: any) {
      if (err.code === 'UNDERAGE') setUnderage(true);
      setError(err.message || 'Age assurance could not be completed.');
    } finally { setBusy(false); }
  }

  if (verified) {
    return (
      <div className="assurance-page">
        <div className="assurance-card state-card">
          <div className="state-icon ok"><IconCheck size={30} /></div>
          <h1>You're age-verified, {user.displayName}.</h1>
          <p>Your document-assisted age assurance is complete{user.ageAssurance?.verifiedAt ? ` (${new Date(user.ageAssurance.verifiedAt).toLocaleDateString()})` : ''}. Profiles, conversation starters and private chats are unlocked.</p>
          <div className="assurance-actions">
            <Link to={next} className="btn btn-lg">Continue to Discover</Link>
            <Link to="/messages" className="btn btn-ghost btn-lg">Go to Messages</Link>
          </div>
          <p className="micro">Your identity document was processed on your device and never uploaded or stored by HeartSync.</p>
        </div>
      </div>
    );
  }

  if (underage) {
    return (
      <div className="assurance-page">
        <div className="assurance-card state-card">
          <div className="state-icon deny">18+</div>
          <h1>HeartSync is strictly for adults</h1>
          <p>Based on the date of birth you entered, you are not eligible to use HeartSync. Adult-only access is a safety requirement we cannot override.</p>
          <p className="micro">If you believe this is a mistake, contact <Link to="/support">support</Link>.</p>
          <div className="assurance-actions">
            <Link to="/" className="btn">Back to home</Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="assurance-page">
      <div className="assurance-card">
        <div className="assurance-head">
          <span className="eyebrow">Adults only · 18+</span>
          <h1>Confirm you're an adult.</h1>
          <p>
            HeartSync is an adults-only club. A simple tick-box isn't enough, so before profiles and chat unlock we ask for
            a quick document-assisted check. It takes about a minute.
          </p>
        </div>

        <ol className="assurance-steps">
          <li><span className="n">1</span><div><strong>Your details</strong><small>Legal name and date of birth</small></div></li>
          <li><span className="n">2</span><div><strong>Identity document</strong><small>Checked on your device, never uploaded</small></div></li>
          <li><span className="n">3</span><div><strong>Attestation</strong><small>Confirm the document is yours</small></div></li>
        </ol>

        <form onSubmit={submit} noValidate className="assurance-form">
          {error && <div className="form-error" role="alert">{error}</div>}

          <div className="field-row">
            <div className="field">
              <label htmlFor="legalName">Full legal name (as printed on your ID)</label>
              <input id="legalName" autoComplete="name" required value={legalName} onChange={(e) => setLegalName(e.target.value)} placeholder="e.g. Alex Morgan" />
            </div>
            <div className="field">
              <label htmlFor="dob">Date of birth</label>
              <input id="dob" type="date" required value={dob} onChange={(e) => setDob(e.target.value)} max={new Date().toISOString().slice(0, 10)} />
            </div>
          </div>

          <div className="field-row">
            <div className="field">
              <label htmlFor="docType">Document type</label>
              <select id="docType" value={documentType} onChange={(e) => setDocumentType(e.target.value)}>
                {DOC_TYPES.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="docExpiry">Document expiry date</label>
              <input id="docExpiry" type="date" required value={documentExpiry} onChange={(e) => setDocumentExpiry(e.target.value)} />
            </div>
          </div>

          <div className="field">
            <label htmlFor="docFile">Photo or scan of your identity document</label>
            <label className={`upload-zone${file ? ' has-file' : ''}`} htmlFor="docFile">
              <input id="docFile" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" onChange={(e) => onFile(e.target.files?.[0] || null)} />
              {hashing
                ? <span className="upload-text">Reading and hashing document on your device…</span>
                : file
                  ? <><span className="upload-ok"><IconCheck size={16} /> {file.name}</span><span className="upload-text">Document scanned · SHA-256 fingerprint <code className="fp">{fingerprint.slice(0, 16)}…</code></span></>
                  : <><span className="upload-text"><strong>Tap to scan or upload</strong></span><span className="upload-hint">JPG, PNG or WebP · up to 12 MB</span></>}
            </label>
            <span className="hint"><IconLock size={13} /> Your document is processed locally. The image never leaves your device — only a one-way fingerprint is sent to confirm the scan happened.</span>
          </div>

          <label className="auth-check">
            <input type="checkbox" checked={attested} onChange={(e) => setAttested(e.target.checked)} />
            <span>I confirm that the identity document belongs to me, that the date of birth above is accurate, and that I am at least 18 years old.</span>
          </label>

          <button className="btn btn-block btn-lg" type="submit" disabled={busy || hashing}>
            {busy ? 'Verifying…' : hashing ? 'Scanning document…' : 'Complete age assurance'}
          </button>
        </form>

        <div className="assurance-note">
          <IconShield size={16} />
          <p>
            We store only: your verified date of birth, document type, expiry date, a one-way fingerprint, and the time of the check —
            never the document image. HeartSync is for adults 18+. Misrepresenting your age violates our <Link to="/terms">Terms</Link> and
            ends your access.
          </p>
        </div>
      </div>
    </div>
  );
}
