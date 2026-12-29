import { useRef, useState } from 'react';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { STORE_NAME } from '../config';
import { Wordmark } from '../components/Navbar';
import { gsap, useGSAP, reducedMotion } from '../lib/motion';
import { useAuth } from '../context/AuthContext';



const READOUT = [
  ['Catalog', 'Laptops, phones, audio, wearables and more'],
  ['Specs', 'Shown up front on every product'],
  ['Compare', 'Up to 3 products, spec by spec'],
  ['Checkout', 'Saved address, receipt straight away'],
  ['Sessions', 'Signed in for 30 minutes at a time'],
];

export default function AuthPage() {
  const { login, error } = useAuth();
  const [busy, setBusy] = useState(false);
  const [startError, setStartError] = useState('');

  const start = async () => {
    setBusy(true);
    setStartError('');
    try {
      await login();   // goes to Choreo's sign-in page
    } catch {
      setStartError('The sign-in page could not be opened. Try again.');
      setBusy(false);
    }
  };
  const panel = useRef(null);

  useGSAP(
    () => {
      if (reducedMotion()) return;
      const tl = gsap.timeline({ delay: 0.15 });
      tl.from('.auth__mark', { yPercent: 40, opacity: 0, duration: 0.8, ease: 'power4.out' })
        .fromTo('.auth__scan', { top: '0%', opacity: 1 }, { top: '100%', duration: 1.6, ease: 'power1.inOut' }, 0.2)
        .to('.auth__scan', { opacity: 0, duration: 0.3 }, 1.6);
      gsap.utils.toArray('.auth__val', panel.current).forEach((el, i) => {
        tl.fromTo(el, { opacity: 0.3 }, { opacity: 1, duration: 0.8, scrambleText: { text: el.dataset.text, chars: '01<>/#=', speed: 0.6 } }, 0.35 + i * 0.16);
      });
    },
    { scope: panel }
  );

  return (
    <div className="auth">
      <section className="auth__brand" ref={panel} aria-hidden>
        <span className="auth__scan" />
        <div className="auth__top"><Wordmark /></div>
        <div>
          <p className="auth__mark">Tech, chosen by the spec sheet.</p>
          <dl className="auth__readout">
            {READOUT.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd className="auth__val" data-text={v}>{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="auth__panel">
        <div className="auth__card">
          <div className="auth__mobilebrand"><Wordmark /></div>
          <h1>Welcome</h1>
          <p className="muted">Sign in to shop {STORE_NAME}, see your cart and track orders.</p>
          {(startError || error) && <div className="alert alert--error" role="alert">{startError || error}</div>}
          <button className="btn btn--primary btn--block btn--lg" onClick={start} disabled={busy}>
            {busy && <Loader2 size={16} className="spin" />} Sign in or create an account
          </button>
        </div>
      </section>
    </div>
  );
}
