import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import API from '../api/axios';
import Icon from '../components/Icon';

const EMPTY = { customer_name: '', phone: '', email: '', source: '', description: '', follow_up_date: '', notes: '' };
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isGibberish(text) {
  if (!text || text.trim().length < 8) return true;
  const lower = text.toLowerCase();
  if (lower.includes('lorem ipsum')) return true;
  const latinWords = ['lorem', 'ipsum', 'dolor', 'sit', 'amet', 'consectetur', 'adipiscing', 'elit', 'sed', 'eiusmod', 'tempor', 'incididunt', 'labore', 'dolore', 'magna', 'aliqua'];
  const words = lower.match(/\b[a-z]{2,}\b/g) || [];
  if (words.filter(word => latinWords.includes(word)).length >= 3) return true;
  if (/(.)\1{4,}/.test(lower) || /\b[bcdfghjklmnpqrstvwxz]{6,}\b/i.test(lower)) return true;
  return words.length >= 4 && new Set(words).size <= 2;
}

function getTodayLocal() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export default function AddEnquiry() {
  const [form, setForm] = useState(EMPTY);
  const [ai, setAi] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const aiTimer = useRef(null);

  function handleChange(event) {
    const { name, value } = event.target;
    if (name === 'phone') {
      setForm(current => ({ ...current, phone: value.replace(/\D/g, '').slice(0, 15) }));
      return;
    }
    setForm(current => ({ ...current, [name]: value }));
    if (name === 'description') {
      clearTimeout(aiTimer.current);
      aiTimer.current = setTimeout(() => liveClassify(value), 500);
    }
  }

  function liveClassify(text) {
    if (text.trim().length < 8) { setAi(null); return; }
    API.post('/api/classify', { text }).then(response => setAi(response.data)).catch(() => {});
  }

  async function handleSubmit(event) {
    event.preventDefault(); setError('');
    if (!form.customer_name.trim()) { setError('Client name is required.'); return; }
    const cleanEmail = form.email.trim();
    if (!cleanEmail) { setError('Email is compulsory.'); return; }
    if (!EMAIL_REGEX.test(cleanEmail)) { setError('Please enter a valid email address.'); return; }
    if (form.phone && (form.phone.length < 10 || form.phone.length > 15)) { setError('Phone number must contain between 10 and 15 digits.'); return; }
    if (!form.description.trim()) { setError('Description is required.'); return; }
    if (isGibberish(form.description)) { setError('Please enter a valid enquiry description.'); return; }
    if (form.follow_up_date && form.follow_up_date < getTodayLocal()) { setError('Follow-up date cannot be in the past.'); return; }
    setLoading(true);
    try {
      await API.post('/api/enquiries', { ...form, email: cleanEmail });
      navigate('/enquiries');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save enquiry. Please check your inputs.');
    } finally { setLoading(false); }
  }

  return (
    <div className="add-enquiry-page">
      <div className="page-heading"><div><div className="page-eyebrow">Customer pipeline</div><h1>New enquiry</h1><p>Capture the request and let AI prepare a first-pass classification.</p></div><button className="crm-btn secondary" onClick={() => navigate('/enquiries')}>Cancel</button></div>
      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      <div className="form-layout">
        <form className="crm-card" onSubmit={handleSubmit}>
          <div className="crm-card-head"><div><h2>Enquiry details</h2><p>Fields marked with * are required.</p></div><span className="form-step">01 <i>/</i> 01</span></div>
          <div className="crm-card-body">
            <h3 className="form-section-title"><span><Icon name="users" size={14}/></span>Customer information</h3>
            <div className="row g-3 mb-4">
              <div className="col-md-6"><label className="form-label" htmlFor="customer-name">Client name *</label><input id="customer-name" name="customer_name" value={form.customer_name} onChange={handleChange} className="form-control" placeholder="e.g. Rahul Sharma" required/></div>
              <div className="col-md-6"><label className="form-label" htmlFor="customer-email">Email address *</label><input id="customer-email" name="email" value={form.email} onChange={handleChange} className="form-control" type="email" placeholder="name@company.com" required/></div>
              <div className="col-md-6"><label className="form-label" htmlFor="customer-phone">Phone number</label><input id="customer-phone" name="phone" value={form.phone} onChange={handleChange} className="form-control" inputMode="numeric" maxLength={15} placeholder="10–15 digits"/><div className="field-hint">Digits only; no letters or symbols.</div></div>
              <div className="col-md-6"><label className="form-label" htmlFor="enquiry-source">Source</label><select id="enquiry-source" name="source" value={form.source} onChange={handleChange} className="form-select"><option value="">Select a source</option><option>Website</option><option>Referral</option><option>Phone Call</option><option>WhatsApp</option><option>Email</option></select></div>
            </div>
            <h3 className="form-section-title"><span><Icon name="inbox" size={14}/></span>Request overview</h3>
            <div className="mb-3"><label className="form-label" htmlFor="enquiry-description">Description *</label><textarea id="enquiry-description" name="description" value={form.description} onChange={handleChange} className="form-control" rows="5" required placeholder="What does the customer need help with?"/><div className="field-hint">AI suggestions update as you type.</div></div>
            <div className="row g-3 mb-4"><div className="col-md-6"><label className="form-label" htmlFor="follow-up-date">Follow-up date</label><input id="follow-up-date" name="follow_up_date" value={form.follow_up_date} onChange={handleChange} className="form-control" type="date" min={getTodayLocal()}/></div><div className="col-md-6"><label className="form-label" htmlFor="initial-notes">Internal notes</label><textarea id="initial-notes" name="notes" value={form.notes} onChange={handleChange} className="form-control" rows="2" placeholder="Add context for your team"/></div></div>
            <div className="form-footer"><span className="field-hint">The enquiry will be added to your pipeline.</span><button type="submit" className="crm-btn" disabled={loading}>{loading ? 'Saving…' : <><Icon name="check" size={15}/> Save enquiry</>}</button></div>
          </div>
        </form>

        <aside className="crm-card ai-panel"><div className="crm-card-head"><div><h2>AI auto-tag</h2><p>Live classification preview</p></div><span className="ai-live"><Icon name="spark" size={12}/> LIVE</span></div><div className="crm-card-body"><div className="ai-panel-banner"><span className="kpi-icon"><Icon name="spark" size={17}/></span><div><strong>Smart suggestions</strong><small>Eva will review the description and suggest a category, priority and summary.</small></div></div>
          {!ai && <div className="ai-empty"><span className="ai-empty-art"><Icon name="spark" size={21}/></span><strong>Waiting for details</strong><p>Start describing the customer’s request to see suggestions here.</p></div>}
          {ai?.is_legitimate === false && <div className="ai-warning"><strong>Content needs a second look</strong><p>{ai.rejection_reason || 'Please describe an actual project or support issue.'}</p></div>}
          {ai && ai.is_legitimate !== false && <div className="ai-suggestions"><div className="suggestion-row"><span>Category</span><strong>{ai.category || 'General'}</strong></div><div className="suggestion-row"><span>Priority</span><span className={`crm-badge ${ai.priority === 'High' ? 'priority-high' : ai.priority === 'Medium' ? 'priority-medium' : 'priority-low'}`}>{ai.priority || 'Medium'}</span></div><div className="suggestion-summary"><span>AI summary</span><p>{ai.ai_summary || 'Summary will appear here.'}</p></div></div>}
        </div></aside>
      </div>
    </div>
  );
}
