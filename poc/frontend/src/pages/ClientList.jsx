import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import API from '../api/axios';
import Icon from '../components/Icon';

export default function ClientList() {
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    API.get('/api/clients').then(response => setClients(response.data)).catch(() => setError('Could not load clients. Please try again.')).finally(() => setLoading(false));
  }, []);

  return (
    <div className="clients-page">
      <div className="page-heading"><div><div className="page-eyebrow">Relationships</div><h1>Clients</h1><p>Customer profiles and their enquiry history.</p></div><div className="client-total"><span className="client-total-icon"><Icon name="users" size={18}/></span><span><strong>{clients.length}</strong><small>clients</small></span></div></div>
      <section className="crm-card"><div className="crm-card-head"><div><h2>All clients</h2><p>Clients are added when they register or submit an enquiry.</p></div></div>
        {error && <div className="alert alert-danger mx-3 mt-3 mb-0">{error}</div>}
        {loading ? <div className="empty-state" role="status"><span>Loading clients…</span></div> : <div className="table-responsive"><table className="crm-table"><thead><tr><th>Client</th><th>Email</th><th>Phone</th><th>Company</th><th>Enquiries</th><th>Joined</th><th/></tr></thead><tbody>
          {!clients.length ? <tr><td colSpan="7"><div className="empty-state"><strong>No clients yet</strong><span>Clients appear here when they register or submit through chat or email.</span></div></td></tr> : clients.map(client => <tr key={client.id}>
            <td><div className="client-count"><span className="client-avatar">{(client.name || 'C').slice(0, 1).toUpperCase()}</span><span><span className="crm-name">{client.name}</span><span className="crm-sub">Client #{client.id}</span></span></div></td>
            <td>{client.email}</td><td>{client.phone || '—'}</td><td>{client.company || '—'}</td>
            <td><span className="count-chip">{client.enquiry_count || 0}</span></td><td>{client.created_at || '—'}</td>
            <td><button className="crm-btn secondary compact" onClick={() => navigate(`/clients/${client.id}`)}>View history <Icon name="arrow" size={13}/></button></td>
          </tr>)}
        </tbody></table></div>}
      </section>
    </div>
  );
}
