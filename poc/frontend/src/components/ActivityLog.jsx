import React from 'react';

export default function ActivityLog({ logs = [] }) {
  if (!logs.length) return <div className="empty-state compact-empty"><strong>No activity yet</strong><span>Updates for this enquiry will appear here.</span></div>;

  return <ul className="activity-list">{logs.map(log => <li key={log.id}><time>{log.created_at}</time><span>{log.action}</span></li>)}</ul>;
}
