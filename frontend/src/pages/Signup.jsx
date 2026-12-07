// Signup.jsx
import './Signup.css';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

export default function Signup() {
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const [acceptedTC, setAcceptedTC] = useState(false);    // <-- kontrollált checkbox
  const [showTerms, setShowTerms] = useState(false);       // <-- modál nyit/zár

  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');

    if (!acceptedTC) {
      setError('Please accept the terms & conditions.');
      return;
    }

    setIsSubmitting(true);
    try {
      const resp = await fetch('/api/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, username, password })
      });

      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setError(data.message || 'Signup failed.');
        setIsSubmitting(false);
        return;
      }

      setNotice("We've sent you an activation e-mail, please check your inbox.");
      setPassword('');
      setIsSubmitting(false);
    } catch {
      setError('Network error.');
      setIsSubmitting(false);
    }
  };

 return (
    <div className="signup-wrapper">
      <h2 className="signup-title">CREATE YOUR<br/>ACCOUNT</h2>

      {notice && <div className="signup-notice">{notice}</div>}
      {error && <div className="signup-error">{error}</div>}

      <form className="signup-form" onSubmit={handleSubmit}>
        <input type="email" placeholder="e-mail" required value={email} onChange={e => setEmail(e.target.value)} />
        <input type="text" placeholder="username" required value={username} onChange={e => setUsername(e.target.value)} />

        <input type="password" placeholder="password" required value={password} onChange={e => setPassword(e.target.value)} />

        {/* Terms sor – a link most a közös “linklike” stílust kapja */}
        <label className="terms-label">
          <input
            type="checkbox"
            checked={acceptedTC}
            onChange={(e) => setAcceptedTC(e.target.checked)}
          />
          <span>
            I accept the{' '}
            <button type="button" className="linklike" onClick={() => setShowTerms(true)}>
              terms & conditions
            </button>
          </span>
        </label>

        <button type="submit" className="btn btn-red form-btn" disabled={isSubmitting}>
          {isSubmitting ? '…' : 'SIGN UP'}
        </button>
      </form>

      {showTerms && (
        <div className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Terms & Conditions"
          onClick={() => setShowTerms(false)}
        >
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <button
              className="modal-close"
              aria-label="Close terms and conditions"
              onClick={() => setShowTerms(false)}
            >
              ×
            </button>

            <h3 className="modal-title">Terms &amp; Conditions</h3>

            <ol className="terms-list">
              <li><strong>Purpose.</strong> This web application is a university thesis project intended for non-commercial use.</li>
              <li><strong>Accounts.</strong> You agree to provide accurate information and to keep your credentials secure.</li>
              <li><strong>Content.</strong> You retain rights to your creations. Using the app grants us a limited license to process content so features can work (saving, rendering, exporting).</li>
              <li><strong>Acceptable Use.</strong> Don’t upload unlawful, harmful or infringing material. Respect others’ rights.</li>
              <li><strong>Emails.</strong> We may send transactional messages (verification, password reset).</li>
              <li><strong>Disclaimer.</strong> Provided “as is”, without warranties; data loss or downtime may occur.</li>
              <li><strong>Changes.</strong> These terms may evolve during the thesis; continued use implies acceptance.</li>
              <li><strong>Contact.</strong> Questions? Contact the author of the thesis.</li>
            </ol>

            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-yellow"
                onClick={() => { setAcceptedTC(true); setShowTerms(false); }}
              >
                I agree
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
