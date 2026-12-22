import { useState } from 'react';
import { decryptLetter } from '../lib/decryptLetter';
import './PasswordBox.css';

export function PasswordBox({ onSuccess }) {
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState(false);
  const [shake, setShake] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting || !password) return;

    setError(false);
    setSubmitting(true);
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}letter.enc.json`);
      if (!response.ok) throw new Error('Encrypted letter could not be loaded.');
      const text = await decryptLetter(await response.json(), password);
      onSuccess(text);
    } catch {
      setError(true);
      setShake((value) => value + 1);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="password-box" onSubmit={handleSubmit}>
      <div className={`password-input-row ${error ? 'password-input-shake' : ''}`} key={shake}>
        <input
          aria-label="Password"
          autoCapitalize="none"
          autoComplete="current-password"
          autoCorrect="off"
          name="password"
          onChange={(event) => {
            setPassword(event.target.value);
            setError(false);
          }}
          placeholder="Type the password"
          spellCheck="false"
          type={visible ? 'text' : 'password'}
          value={password}
        />
        <button
          aria-label={visible ? 'Hide password' : 'Show password'}
          className="password-visibility-button"
          onClick={() => setVisible((value) => !value)}
          type="button"
        >
          {visible ? 'Hide' : 'Show'}
        </button>
        <button aria-label="Submit password" className="password-submit-button" disabled={submitting} type="submit">
          →
        </button>
      </div>
      {error && <p className="password-error" role="alert">Not quite, try again</p>}
    </form>
  );
}
