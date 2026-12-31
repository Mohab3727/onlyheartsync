import { Link } from 'react-router-dom';
import { Logo } from '../components/Brand';

export default function NotFound() {
  return (
    <main className="notfound">
      <Logo size={72} />
      <span className="eyebrow">404</span>
      <h1>This page has wandered off.</h1>
      <p>The link may be old, or the page moved. Explore the personalities instead — they're all still here.</p>
      <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
        <Link to="/discover" className="btn btn-lg">Explore Discover</Link>
        <Link to="/" className="btn btn-ghost btn-lg">Back to home</Link>
      </div>
    </main>
  );
}
