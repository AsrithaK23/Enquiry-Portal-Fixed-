import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import API from '../api/axios';
import Icon from '../components/Icon';

const STATUS = [
  { key: 'New', source: 'new', color: '#7e68dc', className: 'status-new' },
  { key: 'In Discussion', source: 'in_discussion', color: '#e6aa55', className: 'status-discussion' },
  { key: 'Quoted', source: 'quoted', color: '#6494dc', className: 'status-quoted' },
  { key: 'Closed', source: 'closed', color: '#4aa88b', className: 'status-closed' },
  { key: 'Dropped', source: 'dropped', color: '#dc7887', className: 'status-dropped' },
];
const PRIORITIES = [
  { label: 'High', color: '#dc7887', className: 'priority-high' },
  { label: 'Medium', color: '#e2aa59', className: 'priority-medium' },
  { label: 'Low', color: '#52a98d', className: 'priority-low' },
];
const CATEGORY_COLORS = ['#7967d9', '#df7fa5', '#e2b153', '#57a991', '#638fda', '#a580d4', '#da8871'];

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    API.get('/api/dashboard')
      .then(response => setData(response.data))
      .catch(() => setError('The dashboard could not load. Check your connection and try again.'));
  }, []);

  if (error) return <div className="alert alert-danger">{error}</div>;
  if (!data) return <div className="crm-card"><div className="crm-card-body" role="status">Loading your dashboard…</div></div>;

  const total = Number(data.total) || 0;
  const statusData = STATUS.map(item => ({ ...item, count: Number(data[item.source]) || 0 }));
  const statusGradient = [];
  let angle = 0;
  statusData.forEach(item => {
    const nextAngle = angle + (total ? (item.count / total) * 360 : 0);
    statusGradient.push(`${item.color} ${angle}deg ${nextAngle}deg`);
    angle = nextAngle;
  });
  const closedRate = total ? Math.round(((Number(data.closed) || 0) / total) * 100) : 0;
  const categories = Object.entries(data.by_category || {}).sort((a, b) => b[1] - a[1]);
  const priorities = PRIORITIES.map(item => ({ ...item, count: Number(data.by_priority?.[item.label]) || 0 }));
  const kpis = [
    { label: 'Total enquiries', value: total, note: 'Across your full pipeline', icon: 'inbox', color: 'violet' },
    { label: 'New intake', value: data.new || 0, note: 'Ready for first review', icon: 'spark', color: 'pink' },
    { label: 'In discussion', value: data.in_discussion || 0, note: 'Active conversations', icon: 'message', color: 'gold' },
    { label: 'Closed / won', value: data.closed || 0, note: `${closedRate}% of all enquiries`, icon: 'check', color: 'mint' },
  ];
  const recent = data.recent || [];

  return (
    <div className="dashboard-page">
      <div className="dashboard-welcome">
        <div><div className="page-eyebrow">Your workspace, at a glance</div><h1>Dashboard</h1><p>See what needs attention and keep every customer conversation moving.</p></div>
        <div className="heading-actions"><Link className="crm-btn secondary" to="/enquiries">Explore enquiries <Icon name="arrow" size={14}/></Link><Link className="crm-btn" to="/add"><Icon name="plus" size={15}/> Create enquiry</Link></div>
      </div>

      <section className="dashboard-overview-grid" aria-label="Enquiry overview">
        <div className="dashboard-kpis">{kpis.map(item => <article className={`kpi-card kpi-${item.color}`} key={item.label}><div className="kpi-top"><span>{item.label}</span><span className="kpi-icon"><Icon name={item.icon} size={17}/></span></div><div className="kpi-value">{item.value}</div><div className="kpi-note">{item.note}</div></article>)}</div>
        <article className="crm-card pipeline-card"><div className="crm-card-head"><div><h2>Pipeline breakdown</h2><p>Enquiry status distribution</p></div><span className="pipeline-total"><strong>{total}</strong><small>total</small></span></div><div className="pipeline-content"><div className="pipeline-donut" style={{ background: total ? `conic-gradient(${statusGradient.join(', ')})` : 'conic-gradient(#eeeaf9 0deg 360deg)' }}><div className="pipeline-donut-hole"><strong>{closedRate}%</strong><span>closed</span></div></div><div className="pipeline-legend">{statusData.map(item => <div className="pipeline-legend-row" key={item.key}><span><i style={{ background: item.color }}/> {item.key}</span><strong>{item.count}</strong></div>)}</div></div></article>
      </section>

      <section className="dashboard-middle-grid">
        <article className="crm-card recent-section">
          <div className="crm-card-head">
            <div><h2>Recent enquiries</h2><p>Latest requests from your customers</p></div>
            <Link className="crm-btn secondary compact" to="/enquiries">View all <Icon name="arrow" size={13}/></Link>
          </div>
          <div className="table-responsive">
            <table className="crm-table">
              <thead><tr><th>Customer</th><th>Service</th><th>Priority</th><th>Pipeline status</th><th>Received</th><th></th></tr></thead>
              <tbody>
                {recent.map(item => (
                  <tr key={item.id}>
                    <td><div className="table-person"><span className="client-avatar">{(item.customer_name || 'C').slice(0, 1).toUpperCase()}</span><span><span className="crm-name">{item.customer_name}</span><span className="crm-sub">#{item.id} ? {item.email}</span></span></div></td>
                    <td>{item.category || 'General'}</td>
                    <td><span className={`crm-badge ${PRIORITIES.find(priority => priority.label === item.priority)?.className || 'priority-low'}`}>{item.priority || '?'}</span></td>
                    <td><span className={`crm-badge ${STATUS.find(status => status.key === item.status)?.className || 'status-new'}`}>{item.status || '?'}</span></td>
                    <td>{item.created_at || '?'}</td>
                    <td><Link className="row-action" to={`/edit/${item.id}`} aria-label={`Open enquiry ${item.id}`}><Icon name="chevron" size={15}/></Link></td>
                  </tr>
                ))}
                {!recent.length && <tr><td colSpan="6"><div className="empty-state"><strong>No recent enquiries</strong><span>New customer requests will appear here.</span></div></td></tr>}
              </tbody>
            </table>
          </div>
        </article>

        <article className="crm-card support-inbox-card"><div className="crm-card-head"><div><h2>Support inbox</h2><p>Recent customer conversations</p></div><span className="support-inbox-icon"><Icon name="message" size={15}/></span></div><div className="support-list">{!recent.length ? <div className="empty-state"><strong>Inbox is clear</strong><span>Incoming enquiries will show up here.</span></div> : recent.slice(0, 4).map(item => <Link className="support-list-item" to={`/edit/${item.id}`} key={item.id}><span className="support-person-avatar">{(item.customer_name || 'C').slice(0, 1).toUpperCase()}</span><span className="support-list-copy"><strong>{item.customer_name}</strong><small>{item.ai_summary || item.description || item.inbound_subject || 'Customer enquiry'}</small></span><span className="support-message-action">Open</span></Link>)}</div><Link to="/enquiries" className="support-inbox-footer">View all conversations <Icon name="arrow" size={13}/></Link></article>
      </section>

      <section className="dashboard-bottom-grid">
        <article className="crm-card analytics-card"><div className="crm-card-head"><div><h2>Enquiries by service area</h2><p>Category mix from all recorded enquiries</p></div><span className="analytics-total">{categories.length} categories</span></div><div className="analytics-body">{categories.length ? <div className="category-list">{categories.map(([category, count], index) => { const percent = total ? Math.round((count / total) * 100) : 0; return <div className="category-analytics-row" key={category}><div className="category-label"><span className="category-dot" style={{ background: CATEGORY_COLORS[index % CATEGORY_COLORS.length] }}/><span>{category || 'Uncategorized'}</span><strong>{count}<small>{percent}%</small></strong></div><div className="meter-track"><div className="meter-fill" style={{ width: `${percent}%`, background: CATEGORY_COLORS[index % CATEGORY_COLORS.length] }}/></div></div>; })}</div> : <div className="empty-state"><strong>No category data yet</strong><span>Category totals appear as enquiries are recorded.</span></div>}</div></article>

        <article className="crm-card priority-card"><div className="crm-card-head"><div><h2>Priority overview</h2><p>Requests needing different levels of attention</p></div><span className="priority-card-mark"><Icon name="filter" size={15}/></span></div><div className="priority-card-body">{priorities.map(item => { const percent = total ? Math.round((item.count / total) * 100) : 0; return <div className="priority-analytics-row" key={item.label}><div className="priority-row-label"><span><i style={{ background: item.color }}/> {item.label} priority</span><strong>{item.count}</strong></div><div className="priority-track"><span style={{ width: `${percent}%`, background: item.color }}/></div></div>; })}<div className="follow-up-callout"><span className="follow-up-icon"><Icon name="calendar" size={16}/></span><span><strong>{data.pending_followup || 0} follow-ups due</strong><small>{Number(data.pending_followup) ? 'These enquiries need your attention.' : 'You’re all caught up for now.'}</small></span><Link to="/enquiries" aria-label="Review follow-ups"><Icon name="arrow" size={14}/></Link></div><div className="email-summary-row"><span className="email-summary-icon"><Icon name="mail" size={15}/></span><span><strong>Email automation</strong><small>{data.emails_synced || 0} messages processed · {data.emails_today || 0} today</small></span><Link to="/automation">Open inbox</Link></div></div></article>
      </section>
    </div>
  );
}
