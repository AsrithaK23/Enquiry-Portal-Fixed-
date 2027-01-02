import React, { useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, NavLink, useLocation } from 'react-router-dom';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import EnquiryList from './pages/EnquiryList';
import AddEnquiry from './pages/AddEnquiry';
import EditEnquiry from './pages/EditEnquiry';
import ClientChatbot from './pages/ClientChatbot';
import ClientList from './pages/ClientList';
import ClientProfile from './pages/ClientProfile';
import Automation from './pages/Automation';
import API from './api/axios';
import Icon from './components/Icon';

API.interceptors.request.use(cfg => {
  const token = localStorage.getItem('token');
  if (token) cfg.headers['Authorization'] = `Bearer ${token}`;
  return cfg;
});

export default function App() {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('user');
    return saved ? JSON.parse(saved) : null;
  });

  function handleLogin(nextUser) { setUser(nextUser); }
  function handleLogout() {
    API.post('/api/auth/logout').catch(() => {});
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
  }

  if (!user) return <Login onLogin={handleLogin}/>;

  return (
    <BrowserRouter>
      <AppShell user={user} onLogout={handleLogout}>
        <Routes>
          {user.role === 'admin' ? (
            <>
              <Route path="/" element={<Navigate to="/dashboard"/>}/>
              <Route path="/dashboard" element={<Dashboard/>}/>
              <Route path="/enquiries" element={<EnquiryList/>}/>
              <Route path="/add" element={<AddEnquiry/>}/>
              <Route path="/edit/:id" element={<EditEnquiry/>}/>
              <Route path="/clients" element={<ClientList/>}/>
              <Route path="/clients/:id" element={<ClientProfile/>}/>
              <Route path="/automation" element={<Automation/>}/>
              <Route path="*" element={<Navigate to="/dashboard"/>}/>
            </>
          ) : (
            <>
              <Route path="/" element={<Navigate to="/chat"/>}/>
              <Route path="/chat" element={<ClientChatbot user={user}/>}/>
              <Route path="*" element={<Navigate to="/chat"/>}/>
            </>
          )}
        </Routes>
      </AppShell>
    </BrowserRouter>
  );
}

function AppShell({ user, onLogout, children }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const { pathname } = useLocation();
  const isAdmin = user.role === 'admin';
  const links = isAdmin ? [
    { to: '/dashboard', label: 'Overview', icon: 'grid' },
    { to: '/enquiries', label: 'Enquiries', icon: 'inbox' },
    { to: '/clients', label: 'Clients', icon: 'users' },
    { to: '/add', label: 'New enquiry', icon: 'plus' },
    { to: '/automation', label: 'Email automation', icon: 'mail' },
  ] : [
    { to: '/chat', label: 'Eva AI support', icon: 'message' },
  ];
  const current = links.find(link => pathname === link.to)?.label
    || (pathname.startsWith('/edit/') ? 'Enquiry details' : pathname.startsWith('/clients/') ? 'Client profile' : 'Workspace');

  return (
    <div className="app-shell">
      {menuOpen && <button className="sidebar-scrim" aria-label="Close navigation" onClick={() => setMenuOpen(false)}/>}
      <aside className={`app-sidebar ${menuOpen ? 'is-open' : ''}`}>
        <NavLink className="brand-lockup" to={isAdmin ? '/dashboard' : '/chat'} onClick={() => setMenuOpen(false)}>
          <span className="brand-mark"><Icon name="fileCheck" size={21}/></span>
          <span><strong>EnquiryFlow</strong><small>SMART CRM</small></span>
        </NavLink>
        <div className="sidebar-label">WORKSPACE</div>
        <nav className="sidebar-nav" aria-label="Main navigation">
          {links.map(link => (
            <NavLink key={link.to} to={link.to} end className={({ isActive }) => `side-link ${isActive ? 'active' : ''}`} onClick={() => setMenuOpen(false)}>
              <Icon name={link.icon} size={18}/><span>{link.label}</span>
              {link.to === '/add' && <span className="side-shortcut">+</span>}
            </NavLink>
          ))}
        </nav>
        {isAdmin && (
          <div className="sidebar-tip">
            <span className="tip-icon"><Icon name="spark" size={16}/></span>
            <strong>AI is on your side</strong>
            <p>Every enquiry is classified and summarised automatically.</p>
          </div>
        )}
        <div className="sidebar-user">
          <div className="avatar avatar-sidebar">{(user.name || 'U').slice(0, 1).toUpperCase()}</div>
          <div className="sidebar-user-copy"><strong>{user.name}</strong><span>{isAdmin ? 'Administrator' : 'Client account'}</span></div>
          <button className="icon-button sidebar-logout" onClick={onLogout} aria-label="Log out" title="Log out"><Icon name="logout" size={18}/></button>
        </div>
      </aside>

      <div className="app-main">
        <header className="topbar">
          <button className="icon-button mobile-menu" onClick={() => setMenuOpen(true)} aria-label="Open navigation"><Icon name="menu" size={21}/></button>
          <div className="topbar-context"><span>Workspace</span><b>/</b><strong>{current}</strong></div>
          <div className="topbar-right">
            <div className="topbar-divider"/>
            <div className="topbar-profile"><div className="avatar">{(user.name || 'U').slice(0, 1).toUpperCase()}</div><span>{user.name}</span></div>
            <button className="logout-button" onClick={onLogout}><Icon name="logout" size={16}/> <span>Log out</span></button>
          </div>
        </header>
        <main className="app-content">{children}</main>
      </div>
    </div>
  );
}
