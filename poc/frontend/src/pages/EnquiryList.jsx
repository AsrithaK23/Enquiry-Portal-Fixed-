import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import API from '../api/axios';
import Icon from '../components/Icon';

const STATUS_CLASS = { New: 'status-new', 'In Discussion': 'status-discussion', Quoted: 'status-quoted', Closed: 'status-closed', Dropped: 'status-dropped' };
const PRIORITY_CLASS = { High: 'priority-high', Medium: 'priority-medium', Low: 'priority-low' };
const STATUSES = ['', 'New', 'In Discussion', 'Quoted', 'Closed', 'Dropped'];
const CATEGORIES = ['', 'Website', 'Web App', 'Mobile App', 'ERP/CRM', 'Support', 'General'];

export default function EnquiryList() {
  const [enquiries, setEnquiries] = useState([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [category, setCategory] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const fetchData = useCallback(() => {
    setLoading(true); setError('');
    const params = {};
    if (search) params.search = search;
    if (status) params.status = status;
    if (category) params.category = category;
    API.get('/api/enquiries', { params })
      .then(response => setEnquiries(response.data))
      .catch(() => setError('Could not load enquiries. Please try again.'))
      .finally(() => setLoading(false));
  }, [search, status, category]);

  useEffect(() => { fetchData(); }, [fetchData]);

  function deleteEnquiry(id) {
    if (!window.confirm('Delete this enquiry?')) return;
    API.delete(`/api/enquiries/${id}`).then(fetchData).catch(() => setError('Delete failed. Please try again.'));
  }

  function clearFilters() { setSearch(''); setStatus(''); setCategory(''); }

  return (
    <div className="enquiry-page">
      <div className="page-heading"><div><div className="page-eyebrow">Customer pipeline</div><h1>All enquiries</h1><p>Search and manage every customer request in one place.</p></div><div className="heading-actions"><Link to="/add" className="crm-btn"><Icon name="plus" size={15}/> New enquiry</Link></div></div>
      <section className="crm-card">
        <div className="crm-card-head"><div><h2>Enquiry records</h2><p>{enquiries.length} {enquiries.length === 1 ? 'record' : 'records'} in this view</p></div><button className="crm-btn secondary" onClick={fetchData} disabled={loading}><Icon name="refresh" size={14}/> Refresh</button></div>
        <div className="filter-row">
          <div className="search-box"><Icon name="search" size={15}/><input className="form-control" aria-label="Search enquiries" placeholder="Search name, email or enquiry number" value={search} onChange={event => setSearch(event.target.value)}/></div>
          <select className="form-select" aria-label="Filter by status" value={status} onChange={event => setStatus(event.target.value)}>{STATUSES.map(item => <option key={item} value={item}>{item || 'All statuses'}</option>)}</select>
          <select className="form-select" aria-label="Filter by category" value={category} onChange={event => setCategory(event.target.value)}>{CATEGORIES.map(item => <option key={item} value={item}>{item || 'All categories'}</option>)}</select>
          {(search || status || category) && <button className="crm-btn secondary" onClick={clearFilters}>Clear filters</button>}
        </div>
        {error && <div className="alert alert-danger mx-3 mt-3 mb-0">{error}</div>}
        {loading ? <div className="empty-state" role="status"><span>Loading enquiries…</span></div> : <div className="table-responsive"><table className="crm-table"><thead><tr><th>Enquiry</th><th>Customer</th><th>Contact</th><th>Category</th><th>Priority</th><th>Summary</th><th>Status</th><th>Follow-up</th><th>Created</th><th>Actions</th></tr></thead><tbody>
          {enquiries.length === 0 ? <tr><td colSpan="10"><div className="empty-state"><strong>No enquiries found</strong><span>Try another search or clear the active filters.</span></div></td></tr> : enquiries.map(item => <tr key={item.id}>
            <td><span className="crm-id">#{item.id}</span><span className="crm-sub">{item.source || '—'}</span></td>
            <td><span className="crm-name">{item.customer_name}</span><span className="crm-sub">{item.email}</span></td>
            <td>{item.phone || '—'}</td><td>{item.category || 'General'}</td>
            <td><span className={`crm-badge ${PRIORITY_CLASS[item.priority] || 'priority-low'}`}>{item.priority || '—'}</span></td>
            <td className="summary-cell" title={item.ai_summary || ''}>{item.ai_summary ? (item.ai_summary.length > 68 ? `${item.ai_summary.slice(0, 68)}…` : item.ai_summary) : '—'}</td>
            <td><span className={`crm-badge ${STATUS_CLASS[item.status] || 'status-new'}`}>{item.status || '—'}</span></td>
            <td>{item.follow_up_date || '—'}</td><td>{item.created_at || '—'}</td>
            <td><div className="row-actions"><button className="row-action" onClick={() => navigate(`/edit/${item.id}`)} aria-label={`Edit enquiry ${item.id}`} title="Edit"><Icon name="chevron" size={15}/></button><button className="row-action danger" onClick={() => deleteEnquiry(item.id)} aria-label={`Delete enquiry ${item.id}`} title="Delete">×</button></div></td>
          </tr>)}
        </tbody></table></div>}
      </section>
    </div>
  );
}
