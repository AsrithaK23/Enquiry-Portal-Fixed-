import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import API from '../api/axios';
import ActivityLog from '../components/ActivityLog';
import Icon from '../components/Icon';

const PRIORITY_CLASS = { High: 'priority-high', Medium: 'priority-medium', Low: 'priority-low' };
const STATUS_CLASS = { New: 'status-new', 'In Discussion': 'status-discussion', Quoted: 'status-quoted', Closed: 'status-closed', Dropped: 'status-dropped' };
const STATUSES = ['New', 'In Discussion', 'Quoted', 'Closed', 'Dropped'];

function getTodayLocal() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export default function EditEnquiry() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [enq, setEnq] = useState(null);
  const [form, setForm] = useState({ status: '', follow_up_date: '', notes: '' });
  const [saved, setSaved] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [formError, setFormError] = useState('');
  const [genSum, setGenSum] = useState('');
  const [sumLoading, setSumLoading] = useState(false);

  useEffect(() => {
    API.get(`/api/enquiries/${id}`).then(response => {
      setEnq(response.data);
      setForm({ status: response.data.status, follow_up_date: response.data.follow_up_date, notes: response.data.notes });
    }).catch(() => setLoadError('Could not load enquiry.'));
  }, [id]);

  function handleChange(event) { const { name, value } = event.target; setForm(current => ({ ...current, [name]: value })); }

  async function handleUpdate(event) {
    event.preventDefault(); setFormError('');
    if (form.follow_up_date && form.follow_up_date < getTodayLocal()) { setFormError('Follow-up date cannot be in the past.'); return; }
    try {
      const response = await API.put(`/api/enquiries/${id}`, form);
      setEnq(response.data); setSaved(true); setTimeout(() => setSaved(false), 2000);
    } catch (err) { setFormError(err.response?.data?.error || 'Update failed.'); }
  }

  async function generateSummary() {
    setSumLoading(true);
    try {
      const response = await API.post(`/api/enquiries/${id}/summarise`);
      setGenSum(response.data.ai_summary);
      const refreshed = await API.get(`/api/enquiries/${id}`);
      setEnq(refreshed.data);
    } catch { setGenSum('Failed to generate summary.'); }
    finally { setSumLoading(false); }
  }

  if (loadError) return <div className="alert alert-danger">{loadError}</div>;
  if (!enq) return <div className="crm-card"><div className="crm-card-body" role="status">Loading enquiry…</div></div>;

  return (
    <div className="edit-enquiry-page">
      <div className="page-heading"><div><div className="page-eyebrow">Customer pipeline / enquiry #{enq.id}</div><h1>Enquiry details</h1><p>Review customer context, update progress and keep the team aligned.</p></div><div className="heading-actions"><Link className="crm-btn secondary" to="/enquiries">Back to enquiries</Link><span className={`crm-badge ${STATUS_CLASS[enq.status] || 'status-new'}`}>{enq.status}</span></div></div>
      <div className="edit-grid">
        <div className="edit-main-column">
          <section className="crm-card"><div className="crm-card-head"><div><h2>Customer information</h2><p>Request #{enq.id} · Created {enq.created_at || '—'}</p></div>{enq.client_id && <Link className="crm-btn secondary compact" to={`/clients/${enq.client_id}`}>Client profile <Icon name="arrow" size={13}/></Link>}</div><div className="crm-card-body"><div className="enquiry-info-grid"><div><span>Customer</span><strong>{enq.customer_name}</strong></div><div><span>Email</span><strong>{enq.email || '—'}</strong></div><div><span>Phone</span><strong>{enq.phone || '—'}</strong></div><div><span>Source</span><strong>{enq.source || '—'}</strong></div><div><span>Category</span><strong>{enq.category || 'General'}</strong></div><div><span>Priority</span><strong><span className={`crm-badge ${PRIORITY_CLASS[enq.priority] || 'priority-low'}`}>{enq.priority || '—'}</span></strong></div></div></div></section>
          <section className="crm-card"><div className="crm-card-head"><div><h2>Request description</h2><p>Customer-provided details</p></div></div><div className="crm-card-body"><p className="enquiry-description">{enq.description || 'No description provided.'}</p></div></section>
          <section className="crm-card"><div className="crm-card-head"><div><h2>AI summary</h2><p>Quick context for your next response</p></div><span className="kpi-icon"><Icon name="spark" size={15}/></span></div><div className="crm-card-body"><p className="ai-summary-copy">{genSum || enq.ai_summary || 'No summary available yet.'}</p><button className="crm-btn secondary" onClick={generateSummary} disabled={sumLoading}>{sumLoading ? 'Generating…' : <><Icon name="refresh" size={14}/> Regenerate summary</>}</button></div></section>
          <section className="crm-card"><div className="crm-card-head"><div><h2>Activity timeline</h2><p>Updates and customer touchpoints</p></div></div><div className="crm-card-body"><ActivityLog logs={enq.logs}/></div></section>
        </div>
        <aside className="crm-card edit-update-card"><div className="crm-card-head"><div><h2>Update enquiry</h2><p>Keep the pipeline current</p></div></div><div className="crm-card-body">
          {saved && <div className="alert alert-success py-2">Changes saved.</div>}{formError && <div className="alert alert-danger py-2">{formError}</div>}
          <form onSubmit={handleUpdate}><div className="mb-3"><label className="form-label" htmlFor="edit-status">Status</label><select id="edit-status" name="status" value={form.status} onChange={handleChange} className="form-select">{STATUSES.map(status => <option key={status}>{status}</option>)}</select></div><div className="mb-3"><label className="form-label" htmlFor="edit-follow-up">Next follow-up</label><input id="edit-follow-up" name="follow_up_date" value={form.follow_up_date} onChange={handleChange} className="form-control" type="date" min={getTodayLocal()}/></div><div className="mb-3"><label className="form-label" htmlFor="edit-notes">Internal notes</label><textarea id="edit-notes" name="notes" value={form.notes} onChange={handleChange} className="form-control" rows="6" placeholder="Meeting notes, next steps or quote context"/></div><div className="update-meta"><span>Last updated</span><strong>{enq.updated_at || '—'}</strong></div><button type="submit" className="crm-btn w-100"><Icon name="check" size={15}/> Save changes</button></form>
        </div></aside>
      </div>
    </div>
  );
}
