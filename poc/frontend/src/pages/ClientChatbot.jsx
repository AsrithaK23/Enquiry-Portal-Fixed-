import React, { useCallback, useEffect, useRef, useState } from 'react';
import API from '../api/axios';
import Icon from '../components/Icon';

const STATUS_CLASS = { New: 'status-new', 'In Discussion': 'status-discussion', Quoted: 'status-quoted', Closed: 'status-closed', Dropped: 'status-dropped' };
const PRIORITY_CLASS = { High: 'priority-high', Medium: 'priority-medium', Low: 'priority-low' };
const SUPPORT_EMAIL = 'nas4.crm@gmail.com';

export default function ClientChatbot({ user }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [sessionId, setSessionId] = useState(null);
  const [state, setState] = useState('identify');
  const [context, setContext] = useState({});
  const [loading, setLoading] = useState(false);
  const [started, setStarted] = useState(false);
  const [myEnquiries, setMyEnquiries] = useState(null);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages, loading]);

  const loadMyEnquiries = useCallback(() => {
    if (!user?.client_id) { setMyEnquiries([]); return; }
    API.get(`/api/clients/${user.client_id}/enquiries`).then(response => setMyEnquiries(response.data.enquiries || [])).catch(() => setMyEnquiries([]));
  }, [user]);
  useEffect(() => { loadMyEnquiries(); }, [loadMyEnquiries]);

  function now() { return new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }); }

  async function startChat() {
    setLoading(true);
    try {
      const response = await API.post('/api/chat/start', { client_id: user.client_id, user_name: user.name });
      setSessionId(response.data.session_id); setState(response.data.state); setContext(response.data.context || {});
      setMessages([{ sender: 'bot', message: response.data.message, time: now() }]); setStarted(true);
      setTimeout(() => inputRef.current?.focus(), 50);
    } catch {
      setMessages([{ sender: 'bot', message: 'Could not connect right now. Please try again in a moment.', time: now() }]); setStarted(true);
    } finally { setLoading(false); }
  }

  async function sendMessage(event) {
    event?.preventDefault();
    if (!input.trim() || loading) return;
    const userText = input.trim(); setInput('');
    setMessages(current => [...current, { sender: 'user', message: userText, time: now() }]); setLoading(true);
    try {
      const response = await API.post('/api/chat/message', { session_id: sessionId, message: userText, state, context });
      setState(response.data.state); setContext(response.data.context || {});
      setMessages(current => [...current, { sender: 'bot', message: response.data.message, time: now() }]);
      if (response.data.enquiry_id) loadMyEnquiries();
    } catch { setMessages(current => [...current, { sender: 'bot', message: 'Something went wrong on my end. Please try again in a moment.', time: now() }]); }
    finally { setLoading(false); }
  }

  const quickReplies = {
    returning: ['Raise a new enquiry', 'Check status'],
    confirm: ['yes', 'no'],
    done: ['Raise another enquiry', 'Check status'],
  };

  async function submitDirect(text) {
    if (loading) return;
    setMessages(current => [...current, { sender: 'user', message: text, time: now() }]); setLoading(true);
    try {
      const response = await API.post('/api/chat/message', { session_id: sessionId, message: text, state, context });
      setState(response.data.state); setContext(response.data.context || {});
      setMessages(current => [...current, { sender: 'bot', message: response.data.message, time: now() }]);
      if (response.data.enquiry_id) loadMyEnquiries();
    } catch { setMessages(current => [...current, { sender: 'bot', message: 'Something went wrong. Please try again.', time: now() }]); }
    finally { setLoading(false); }
  }

  function formatText(text) {
    return (text || '').split('\n').map((line, lineIndex) => <div key={lineIndex}>{line.split('**').map((part, index) => index % 2 ? <strong key={index}>{part}</strong> : part)}</div>);
  }

  function renderMessage(message, index) {
    const isBot = message.sender === 'bot';
    return <div key={`${index}-${message.time}`} className={`chat-message ${isBot ? 'bot' : 'user'}`} role="listitem">{isBot && <span className="chat-mini-avatar">E</span>}<div className="chat-bubble">{formatText(message.message)}<span className="chat-time">{message.time}</span></div></div>;
  }

  const suggestions = quickReplies[state] || ['Raise a new enquiry', 'Check status'];

  return (
    <div className="chat-page">
      <div className="page-heading"><div><div className="page-eyebrow">Customer support</div><h1>Eva AI support</h1><p>Get help, raise a request or check on an existing enquiry.</p></div><span className="chat-page-status"><Icon name="check" size={14}/> Support available</span></div>
      <div className="chat-layout">
        <section className="chat-card" aria-label="Conversation with Eva">
          <header className="chat-head"><div className="eva-avatar">E</div><div className="chat-head-copy"><strong>Eva</strong><span>{loading ? 'Eva is typing…' : 'Online · Enquiry Portal assistant'}</span></div><span className="chat-head-tag">AI SUPPORT</span></header>
          <div className="chat-messages" role="list" aria-live="polite">
            {!started ? <div className="chat-welcome"><div className="eva-avatar"><Icon name="spark" size={19}/></div><h2>Hi {user.name?.split(' ')[0] || 'there'}, I’m Eva.</h2><p>I can help you raise a new enquiry or find an update on a request you’ve already sent.</p><button className="crm-btn" onClick={startChat} disabled={loading}>{loading ? 'Connecting…' : 'Start a conversation'}</button></div> : <>{messages.map(renderMessage)}{loading && <div className="chat-message bot"><span className="chat-mini-avatar">E</span><div className="chat-bubble"><span className="typing-indicator" aria-label="Eva is typing"><i/><i/><i/></span></div></div>}<div ref={bottomRef}/></>}
          </div>
          {started && <div className="chat-quick" aria-label="Suggested actions">{suggestions.map(reply => <button key={reply} onClick={() => submitDirect(reply)} disabled={loading}>{reply}</button>)}</div>}
          {started && <form className="chat-compose" onSubmit={sendMessage}><input ref={inputRef} value={input} onChange={event => setInput(event.target.value)} placeholder={state === 'done' ? 'Type “menu” for options…' : 'Write a message…'} disabled={loading} aria-label="Message Eva"/><button className="chat-send" type="submit" disabled={loading || !input.trim()} aria-label="Send message"><Icon name="send" size={17}/></button></form>}
        </section>

        <aside className="chat-aside">
          <section className="crm-card my-enquiries-card"><div className="crm-card-head"><div><h2>My enquiries</h2><p>Your recent requests and status</p></div><button className="row-action" onClick={loadMyEnquiries} aria-label="Refresh enquiries" title="Refresh"><Icon name="refresh" size={14}/></button></div><div className="my-enquiries-body">
            {myEnquiries === null && <div className="empty-state"><span>Loading your enquiries…</span></div>}
            {myEnquiries?.length === 0 && <div className="empty-state"><strong>No enquiries yet</strong><span>Start a conversation with Eva to create your first request.</span></div>}
            {myEnquiries?.map(enquiry => <article className="my-enquiry" key={enquiry.id}><div className="enquiry-card-top"><span className="crm-id">#{enquiry.id} · {enquiry.category}</span><span className={`crm-badge ${STATUS_CLASS[enquiry.status] || 'status-new'}`}>{enquiry.status}</span></div><p>{enquiry.ai_summary || (enquiry.description || '').slice(0, 100)}</p><div className="enquiry-card-foot"><span className={`crm-badge ${PRIORITY_CLASS[enquiry.priority] || 'priority-low'}`}>{enquiry.priority || '—'}</span><span>{enquiry.created_at || '—'}</span></div>{enquiry.follow_up_date && <div className="enquiry-follow-up"><Icon name="calendar" size={12}/> Follow-up {enquiry.follow_up_date}</div>}{enquiry.notes && <div className="client-note"><strong>Team note</strong> {enquiry.notes}</div>}</article>)}
          </div></section>
          <div className="email-preference"><strong>Prefer email?</strong><br/>Write to <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>. Incoming emails are added to your enquiry list.</div>
        </aside>
      </div>
    </div>
  );
}
