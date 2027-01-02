import React, { useState } from 'react';
import API from '../api/axios';
import Icon from '../components/Icon';

const PRIORITY_CLASS = { High: 'priority-high', Medium: 'priority-medium', Low: 'priority-low' };
const REPLY_LABEL = { auto_sent: 'Auto-sent', pending_manual: 'Needs review', send_failed: 'Send failed' };

export default function Automation() {
  const [limit, setLimit] = useState(10);
  const [markSeen, setMarkSeen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [error, setError] = useState('');

  async function syncEmail() {
    setLoading(true); setError(''); setResult(null);
    try {
      const response = await API.post('/api/automation/email/sync', { limit: Number(limit), mark_seen: markSeen });
      setResult(response.data);
      setDrafts(Object.fromEntries((response.data.imported || []).map(item => [item.id, item.suggested_response || ''])));
    } catch (err) { setError(err.response?.data?.error || 'Email sync failed. Please try again.'); }
    finally { setLoading(false); }
  }

  async function sendManualReply(item) {
    setError('');
    try {
      const response = await API.post(`/api/automation/enquiries/${item.id}/reply`, { body: drafts[item.id] || '', send: true });
      setResult(previous => ({ ...previous, imported: previous.imported.map(current => current.id === item.id ? response.data : current) }));
    } catch (err) { setError(err.response?.data?.error || 'Manual reply failed.'); }
  }

  const imported = result?.imported || [];

  return (
    <div className="automation-page">
      <div className="automation-hero"><h1>Email automation</h1><p>Bring new customer emails into your enquiry pipeline and review reply drafts from one place.</p></div>
      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      <section className="crm-card automation-settings"><div className="crm-card-head"><div><h2>Inbox sync</h2><p>Choose how many unread messages to check and whether to mark processed messages as read.</p></div><span className="automation-icon"><Icon name="mail" size={17}/></span></div><div className="crm-card-body"><div className="automation-controls"><div><label className="form-label" htmlFor="email-limit">Unread email limit</label><input id="email-limit" type="number" min="1" max="50" className="form-control" value={limit} onChange={event => setLimit(event.target.value)}/></div><label className="checkbox-card" htmlFor="markSeen"><input id="markSeen" type="checkbox" checked={markSeen} onChange={event => setMarkSeen(event.target.checked)}/><span><strong>Mark imported emails as read</strong><small>Only after the enquiry is saved</small></span></label><button className="crm-btn" onClick={syncEmail} disabled={loading}><Icon name={loading ? 'refresh' : 'mail'} size={15}/>{loading ? 'Syncing inbox…' : 'Sync unread email'}</button></div></div></section>

      {result && <section className="crm-card sync-results"><div className="crm-card-head"><div><h2>Sync results</h2><p>Review imported enquiries and reply status.</p></div><div className="sync-result"><span className="result-pill"><strong>{result.synced ?? result.imported_count ?? 0}</strong> imported</span><span className="result-pill"><strong>{result.skipped ?? result.skipped_count ?? 0}</strong> duplicates</span>{(result.failed ?? result.failed_count ?? 0) > 0 && <span className="result-pill result-failed"><strong>{result.failed ?? result.failed_count}</strong> failed</span>}</div></div>
        {!imported.length ? <div className="empty-state"><span>No new unread emails were imported.</span></div> : <div className="automation-results-list">{imported.map(item => <article className="automation-result" key={item.id}>
          <div className="automation-result-head"><div className="client-count"><span className="client-avatar"><Icon name="mail" size={15}/></span><span><span className="crm-name">{item.customer_name}</span><span className="crm-sub">{item.email} · Enquiry #{item.id}</span></span></div><span className={`crm-badge ${item.reply_status === 'auto_sent' ? 'status-closed' : item.reply_status === 'send_failed' ? 'status-dropped' : 'status-discussion'}`}>{REPLY_LABEL[item.reply_status] || item.reply_status || 'Unknown'}</span></div>
          <div className="automation-result-meta"><span><b>Subject</b> {item.inbound_subject || '(no subject)'}</span><span><b>Category</b> {item.category || 'General'}</span><span><b>Priority</b> <i className={`crm-badge ${PRIORITY_CLASS[item.priority] || 'priority-low'}`}>{item.priority || '—'}</i></span></div>
          {item.ai_summary && <p className="automation-summary">{item.ai_summary}</p>}
          {item.reply_status !== 'auto_sent' && <div className="draft-editor"><label className="form-label" htmlFor={`draft-${item.id}`}>Reply draft</label><textarea id={`draft-${item.id}`} className="form-control" rows="4" value={drafts[item.id] ?? item.suggested_response ?? ''} onChange={event => setDrafts(current => ({ ...current, [item.id]: event.target.value }))}/><div className="draft-actions"><span className="field-hint">Review the draft before sending.</span><button className="crm-btn secondary compact" onClick={() => sendManualReply(item)}><Icon name="send" size={14}/> Save &amp; send</button></div></div>}
        </article>)}</div>}
      </section>}
    </div>
  );
}
