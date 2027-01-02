import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import API from '../api/axios';
import Icon from '../components/Icon';

const PRIORITY_CLASS = { High: 'priority-high', Medium: 'priority-medium', Low: 'priority-low' };
const STATUS_CLASS = { New: 'status-new', 'In Discussion': 'status-discussion', Quoted: 'status-quoted', Closed: 'status-closed', Dropped: 'status-dropped' };

export default function ClientProfile() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    API.get(`/api/clients/${id}/enquiries`).then(response => setData(response.data)).catch(() => setError('Could not load client profile.'));
  }, [id]);

  if (error) return <div className="alert alert-danger">{error}</div>;
  if (!data) return <div className="crm-card"><div className="crm-card-body" role="status">Loading client profile…</div></div>;

  const { client, enquiries } = data;
  const total = enquiries.length;
  const closed = enquiries.filter(item => item.status === 'Closed').length;
  const dropped = enquiries.filter(item => item.status === 'Dropped').length;
  const highCount = enquiries.filter(item => item.priority === 'High').length;
  const categories = enquiries.reduce((result, item) => ({ ...result, [item.category]: (result[item.category] || 0) + 1 }), {});
  const topCategory = Object.entries(categories).sort((a, b) => b[1] - a[1])[0]?.[0] || '—';
  const conversionRate = total ? Math.round((closed / total) * 100) : 0;
  const behaviourTag = highCount >= 2 ? 'Frequently urgent' : dropped > total / 2 ? 'High drop rate' : conversionRate > 60 ? 'High conversion' : total >= 5 ? 'Frequent client' : 'Regular client';

  return (
    <div className="client-profile-page">
      <div className="page-heading"><div><div className="page-eyebrow">Client directory</div><h1>Client profile</h1><p>Relationship details and enquiry activity.</p></div><button className="crm-btn secondary" onClick={() => navigate('/clients')}>← Back to clients</button></div>
      <section className="crm-card client-overview-card"><div className="client-profile-head"><div className="client-profile-avatar">{(client.name || 'C').slice(0, 1).toUpperCase()}</div><div className="client-identity"><h2 className="client-profile-name">{client.name}</h2><div className="client-company">{client.company || 'Individual client'}</div><span className="crm-badge status-new">{behaviourTag}</span></div><div className="client-contact"><div><Icon name="mail" size={15}/><span>{client.email}</span></div>{client.phone && <div><Icon name="phone" size={15}/><span>{client.phone}</span></div>}</div></div>
        <div className="profile-stats"><div className="profile-stat"><span>Total enquiries</span><strong>{total}</strong></div><div className="profile-stat"><span>Closed deals</span><strong>{closed}</strong></div><div className="profile-stat"><span>Urgent requests</span><strong>{highCount}</strong></div><div className="profile-stat"><span>Conversion rate</span><strong>{conversionRate}%</strong></div><div className="profile-stat"><span>Most requested</span><strong className="profile-stat-category">{topCategory}</strong></div></div>
        <div className="client-meta"><span><strong>Client ID</strong> #{client.id}</span><span><strong>Joined</strong> {client.created_at || '—'}</span><span><strong>Dropped</strong> {dropped}</span></div>
      </section>

      <section className="crm-card client-history-card"><div className="crm-card-head"><div><h2>Enquiry history</h2><p>All requests from {client.name}</p></div><span className="crm-badge status-new">{total} total</span></div>
        {!enquiries.length ? <div className="empty-state"><strong>No enquiries yet</strong><span>This client’s requests will appear here.</span></div> : <div className="table-responsive"><table className="crm-table"><thead><tr><th>Enquiry</th><th>Description</th><th>Category</th><th>Priority</th><th>Status</th><th>Created</th><th/></tr></thead><tbody>{enquiries.map(item => <tr key={item.id}><td><span className="crm-id">#{item.id}</span></td><td className="summary-cell">{item.ai_summary || (item.description || '').slice(0, 80) || '—'}</td><td>{item.category || 'General'}</td><td><span className={`crm-badge ${PRIORITY_CLASS[item.priority] || 'priority-low'}`}>{item.priority || '—'}</span></td><td><span className={`crm-badge ${STATUS_CLASS[item.status] || 'status-new'}`}>{item.status || '—'}</span></td><td>{item.created_at || '—'}</td><td><Link className="row-action" to={`/edit/${item.id}`} aria-label={`Open enquiry ${item.id}`}><Icon name="chevron" size={15}/></Link></td></tr>)}</tbody></table></div>}
      </section>
    </div>
  );
}
