import React, { useMemo, useState } from 'react';
import API from '../api/axios';
import Icon from '../components/Icon';

const EMAIL_REGEX = /^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*\.[a-zA-Z]{2,}$/;

export default function Login({ onLogin }) {
  const [isSignUp, setIsSignUp] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const passwordCriteria = useMemo(() => [
    { id: 'len', label: '8+ characters', met: password.length >= 8 },
    { id: 'upper', label: 'Uppercase letter', met: /[A-Z]/.test(password) },
    { id: 'lower', label: 'Lowercase letter', met: /[a-z]/.test(password) },
    { id: 'num', label: 'One number', met: /[0-9]/.test(password) },
    { id: 'spec', label: 'Special character', met: /[^A-Za-z0-9]/.test(password) },
  ], [password]);
  const metCount = passwordCriteria.filter(item => item.met).length;
  const strength = metCount <= 2 ? { label: 'Weak', color: '#d95d68' }
    : metCount === 3 ? { label: 'Fair', color: '#c98a2c' }
      : metCount === 4 ? { label: 'Good', color: '#6685d5' }
        : { label: 'Strong', color: '#198b69' };

  async function handleLogin(e) {
    e.preventDefault(); setError(''); setLoading(true);
    try {
      const res = await API.post('/api/auth/login', { email: email.trim(), password });
      localStorage.setItem('token', res.data.token);
      localStorage.setItem('user', JSON.stringify(res.data.user));
      onLogin(res.data.user);
    } catch (err) {
      setError(err.response?.data?.error || 'Login failed');
    } finally { setLoading(false); }
  }

  async function handleRegister(e) {
    e.preventDefault(); setError('');
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail)) {
      setError('Please enter a valid email address.'); return;
    }
    if (metCount !== 5) {
      const failed = passwordCriteria.find(item => !item.met);
      setError(`Password must include ${failed?.label.toLowerCase() || 'all required character types'}.`); return;
    }
    setLoading(true);
    try {
      const res = await API.post('/api/auth/register', { name: name.trim(), email: trimmedEmail, password });
      localStorage.setItem('token', res.data.token);
      localStorage.setItem('user', JSON.stringify(res.data.user));
      onLogin(res.data.user);
    } catch (err) {
      setError(err.response?.data?.error || 'Registration failed');
    } finally { setLoading(false); }
  }

  function toggleMode() { setError(''); setIsSignUp(value => !value); }

  return (
    <div className="login-page">
      <section className="login-brand-panel">
        <div className="login-brand-top">
          <div className="login-brand-lockup"><span className="brand-mark"><Icon name="fileCheck" size={20}/></span><span><strong>EnquiryFlow</strong><small>SMART ENQUIRY CRM</small></span></div>
        </div>
        <div className="login-brand-copy">
          <div className="login-kicker">A clearer way to stay connected</div>
          <h1>Every enquiry.<br/>Handled with care.</h1>
          <p>Bring your customer conversations, follow-ups and insights together in one calm, focused workspace.</p>
          <div className="login-points"><span><i>✓</i> AI-assisted insights</span><span><i>✓</i> Customer conversations</span><span><i>✓</i> Follow-ups in view</span></div>
        </div>
        <div className="login-brand-foot">Thoughtful support starts with a better overview.</div>
      </section>

      <section className="login-form-panel">
        <div className="login-form-wrap">
          <div className="login-mobile-brand"><span className="brand-mark"><Icon name="fileCheck" size={18}/></span><strong>EnquiryFlow</strong></div>
          <h2>{isSignUp ? 'Create your account' : 'Welcome back'}</h2>
          <p className="login-subtitle">{isSignUp ? 'Set up your workspace access in a few steps.' : 'Sign in to continue to your workspace.'}</p>

          {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}

          <form onSubmit={isSignUp ? handleRegister : handleLogin}>
            {isSignUp && <div className="mb-3"><label className="form-label" htmlFor="login-name">Full name</label><input id="login-name" className="form-control" value={name} onChange={e => setName(e.target.value)} required autoComplete="name" placeholder="Your name"/></div>}
            <div className="mb-3"><label className="form-label" htmlFor="login-email">Email address</label><input id="login-email" className="form-control" type="email" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="email" placeholder="you@example.com"/></div>
            <div className="mb-2"><label className="form-label" htmlFor="login-password">Password</label><div className="login-input-wrap"><input id="login-password" className="form-control" type={showPassword ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} required autoComplete={isSignUp ? 'new-password' : 'current-password'} placeholder="Enter your password"/><button className="login-show-password" type="button" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? 'Hide' : 'Show'}</button></div></div>
            {isSignUp && password && <div><div className="password-meter"><span style={{ width: `${metCount * 20}%`, background: strength.color }}/></div><div style={{ color: strength.color, fontSize: 9, fontWeight: 700 }}>{strength.label}</div><div className="password-rules">{passwordCriteria.map(item => <span key={item.id} className={item.met ? 'met' : ''}>{item.met ? '✓' : '○'} {item.label}</span>)}</div></div>}
            {!isSignUp && <div className="login-demo"><strong>Admin demo:</strong> admin@portal.com / admin@123</div>}
            <button type="submit" className="btn btn-primary login-submit" disabled={loading}>{loading ? 'Please wait…' : isSignUp ? 'Create account' : 'Sign in'}</button>
          </form>
          <div className="login-switch">{isSignUp ? 'Already have an account?' : 'New to EnquiryFlow?'} <button type="button" onClick={toggleMode}>{isSignUp ? 'Sign in' : 'Create account'}</button></div>
        </div>
      </section>
    </div>
  );
}
