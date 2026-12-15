'use client';
import { useState } from 'react';
import { CLASSES } from '../lib/subjects';

export default function InquiryForm() {
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setStatus('');
    setError('');
    const form = new FormData(e.target);
    const payload = {
      name: form.get('name'),
      phone: form.get('phone'),
      email: form.get('email'),
      classInterest: form.get('classInterest'),
      message: form.get('message'),
    };
    try {
      const res = await fetch('/api/inquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not send');
      setStatus('Message received. The office will contact you during school hours.');
      e.target.reset();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="form" onSubmit={onSubmit}>
      <label>Guardian / student name
        <input name="name" required placeholder="Full name" />
      </label>
      <label>Phone
        <input name="phone" required placeholder="03xx xxxxxxx" />
      </label>
      <label>Email (optional)
        <input name="email" type="email" placeholder="name@email.com" />
      </label>
      <label>Class of interest
        <select name="classInterest" defaultValue="VI-A">
          {CLASSES.map((c) => <option key={c}>{c}</option>)}
        </select>
      </label>
      <label>Message
        <textarea name="message" required placeholder="Admission, leaving certificate, or a question for the office." />
      </label>
      {status && <div className="ok-msg">{status}</div>}
      {error && <div className="err-msg">{error}</div>}
      <button className="btn btn-dark" disabled={busy} type="submit">{busy ? 'Sending…' : 'Send to the office'}</button>
    </form>
  );
}
