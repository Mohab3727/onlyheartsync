import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, formatDay, formatTime, timeAgo, type ConversationSummary, type Message, type Persona } from '../lib/api';
import { AIBadge, Spinner } from '../components/Brand';
import { ConfirmDialog, ReportDialog } from '../components/Modal';
import { IconBack, IconMessage, IconSend, IconShield, IconSpark, IconTrash, IconLock } from '../components/Layout';

type ThreadResponse = {
  conversation: ConversationSummary;
  persona: Persona | null;
  blocked: boolean;
  messages: Message[];
  memory: { name?: string | null; likes?: string[]; topics?: string[] } | null;
  engine: { mode: string; model: string; disclosure: string };
};

export default function Messages() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();

  const [list, setList] = useState<ConversationSummary[] | null>(null);
  const [listError, setListError] = useState('');
  const [thread, setThread] = useState<ThreadResponse | null>(null);
  const [threadLoading, setThreadLoading] = useState(false);
  const [threadError, setThreadError] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [showReport, setShowReport] = useState(false);
  const [showBlock, setShowBlock] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [banner, setBanner] = useState('');

  const scrollRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const starterHandled = useRef<string | null>(null);

  const loadList = useCallback(() => {
    setListError('');
    api<{ conversations: ConversationSummary[] }>('/api/conversations')
      .then((r) => setList(r.conversations))
      .catch((e) => { setListError(e.message || 'Conversations could not be loaded.'); setList([]); });
  }, []);

  useEffect(() => { loadList(); }, [loadList]);

  // Load the active thread
  useEffect(() => {
    if (!id) { setThread(null); setMessages([]); return; }
    let alive = true;
    setThreadLoading(true); setThreadError(''); setSendError(''); setBanner('');
    api<ThreadResponse>(`/api/conversations/${id}`)
      .then((r) => {
        if (!alive) return;
        setThread(r); setMessages(r.messages); setBlocked(r.blocked);
        setList((prev) => (prev ? prev.map((c) => (c.id === id ? { ...c, unread: 0 } : c)) : prev));
      })
      .catch((e) => {
        if (!alive) return;
        setThreadError(e.message || 'This conversation could not be opened.');
        if (e.status === 404) loadList();
      })
      .finally(() => { if (alive) setThreadLoading(false); });
    return () => { alive = false; };
  }, [id, loadList]);

  const scrollToBottom = useCallback((smooth = true) => {
    endRef.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'end' });
  }, []);

  useEffect(() => { scrollToBottom(false); }, [id]);
  useEffect(() => { scrollToBottom(); }, [messages.length, sending, scrollToBottom]);

  const persona = thread?.persona || null;

  const send = useCallback(async (text: string) => {
    const content = text.trim();
    if (!content || !id || sending || blocked) return;
    setSendError(''); setBanner('');
    const temp: Message = { id: `tmp-${Date.now()}`, role: 'user', content, createdAt: new Date().toISOString() };
    setMessages((m) => [...m, temp]);
    setDraft('');
    setSending(true);
    try {
      const r = await api<{ userMessage: Message; assistantMessage: Message; engine: ThreadResponse['engine']; usage: { count: number; limit: number | null } }>(`/api/conversations/${id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ content })
      });
      setMessages((m) => [...m.filter((x) => x.id !== temp.id), r.userMessage, r.assistantMessage]);
      setList((prev) => (prev ? prev.map((c) => c.id === id
        ? { ...c, updatedAt: r.assistantMessage.createdAt, messageCount: c.messageCount + 2, unread: 0, lastMessage: { role: 'assistant', content: r.assistantMessage.content, createdAt: r.assistantMessage.createdAt } }
        : c) : prev));
      if (r.usage?.limit != null) {
        const left = Math.max(0, r.usage.limit - r.usage.count);
        if (left <= 5) setBanner(`You have ${left} message${left === 1 ? '' : 's'} left today on your current plan.`);
      }
    } catch (e: any) {
      setMessages((m) => m.filter((x) => x.id !== temp.id));
      setDraft(content);
      if (e.code === 'PLAN_LIMIT') setSendError(`${e.message}`);
      else if (e.code === 'BLOCKED') { setBlocked(true); setSendError('This character is blocked. Unblock in your account to continue.'); }
      else setSendError(e.message || 'Your message could not be sent. Please try again.');
    } finally { setSending(false); inputRef.current?.focus(); }
  }, [id, sending, blocked]);

  // Auto-send a conversation starter handed over from the profile page.
  useEffect(() => {
    const starter = params.get('starter');
    if (!starter || !id || !thread || threadLoading || sending) return;
    if (starterHandled.current === `${id}:${starter}`) return;
    if (messages.length > 0) { setParams(new URLSearchParams(), { replace: true }); return; }
    starterHandled.current = `${id}:${starter}`;
    setParams(new URLSearchParams(), { replace: true });
    if (!blocked) send(starter);
  }, [params, id, thread, threadLoading, messages.length, blocked, send, setParams, sending]);

  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(draft); }
  }

  async function blockCharacter(next: boolean) {
    if (!persona) return;
    try {
      const r = await api<{ blocked: boolean }>(`/api/profiles/${persona.slug}/block`, { method: next ? 'POST' : 'DELETE' });
      setBlocked(r.blocked);
      setList((prev) => prev?.map((c) => (c.id === id ? { ...c, blocked: r.blocked } : c)) || prev);
      setBanner(r.blocked ? `${persona.name} is blocked. You can unblock her any time from here or your account.` : `${persona.name} is unblocked.`);
    } catch (e: any) { setSendError(e.message || 'That action could not be completed.'); }
  }

  async function deleteThread() {
    if (!id) return;
    await api(`/api/conversations/${id}`, { method: 'DELETE' });
    setMessages([]);
    navigate('/messages');
    loadList();
  }

  // Group messages by day for date dividers
  const grouped = useMemo(() => {
    const out: { day: string; items: Message[] }[] = [];
    for (const m of messages) {
      const day = formatDay(m.createdAt);
      const last = out[out.length - 1];
      if (last && last.day === day) last.items.push(m); else out.push({ day, items: [m] });
    }
    return out;
  }, [messages]);

  return (
    <div className={`messages-page${id ? ' has-thread' : ''}`}>
      {/* Conversation list */}
      <aside className="conv-sidebar" aria-label="Conversations">
        <div className="conv-sidebar-head">
          <div>
            <span className="eyebrow">Messages</span>
            <h2>Your conversations</h2>
          </div>
          <Link to="/discover" className="icon-btn" aria-label="Find a new character to chat with" title="Find someone new">
            <span style={{ fontSize: 20, lineHeight: 1 }}>+</span>
          </Link>
        </div>

        {list === null && (
          <div className="conv-list-loading" role="status"><Spinner small /> <span>Loading…</span></div>
        )}
        {listError && <div className="form-error" role="alert">{listError}</div>}
        {list && list.length === 0 && (
          <div className="conv-empty">
            <div className="empty-icon">♡</div>
            <h3>No conversations yet</h3>
            <p>Pick one of the 50 AI personalities and say hello — she replies right away.</p>
            <Link to="/discover" className="btn btn-sm">Discover personalities</Link>
          </div>
        )}
        {list && list.length > 0 && (
          <ul className="conv-list">
            {list.map((c) => {
              const p = c.persona;
              if (!p) return null;
              return (
                <li key={c.id}>
                  <Link to={`/messages/${c.id}`} className={`conv-item${id === c.id ? ' active' : ''}${c.blocked ? ' is-blocked' : ''}`}>
                    <img src={p.avatarUrl} alt="" width={50} height={50} loading="lazy" />
                    <div className="conv-item-body">
                      <div className="conv-item-top">
                        <strong>{p.name}</strong>
                        <span className="conv-time">{timeAgo(c.updatedAt)}</span>
                      </div>
                      <div className="conv-snippet">
                        {c.blocked ? <em>Blocked</em> : c.lastMessage
                          ? <>{c.lastMessage.role === 'assistant' ? '' : 'You: '}{c.lastMessage.content}</>
                          : <em>Say hello to {p.name}…</em>}
                      </div>
                    </div>
                    <span className="conv-ai" title="AI character">AI</span>
                    {c.unread > 0 && id !== c.id && <span className="conv-unread">{c.unread}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        <div className="conv-sidebar-foot">
          <IconLock size={13} /> <span>All characters are AI. Conversations are private to your account.</span>
        </div>
      </aside>

      {/* Chat panel */}
      <section className="chat-panel" aria-label="Conversation">
        {!id && (
          <div className="chat-placeholder">
            <div className="chat-placeholder-art">
              <IconMessage size={34} />
            </div>
            <h2>Select a conversation</h2>
            <p>Choose a chat on the left, or <Link to="/discover">find a new AI personality</Link> to start talking.</p>
          </div>
        )}

        {id && threadLoading && (
          <div className="chat-placeholder" role="status"><Spinner /><span>Opening conversation…</span></div>
        )}

        {id && threadError && (
          <div className="chat-placeholder" role="alert">
            <h2>Conversation unavailable</h2>
            <p>{threadError}</p>
            <Link to="/messages" className="btn">Back to all conversations</Link>
          </div>
        )}

        {id && !threadLoading && !threadError && thread && persona && (
          <>
            <header className="chat-head">
              <button className="icon-btn chat-back" aria-label="Back to conversations" onClick={() => navigate('/messages')}><IconBack size={20} /></button>
              <Link to={`/discover/${persona.slug}`} className="chat-ident" title={`View ${persona.name}'s profile`}>
                <img src={persona.avatarUrl} alt="" width={44} height={44} />
                <div>
                  <div className="chat-name-row">
                    <strong>{persona.name}</strong>
                    <span className="chat-age">{persona.age}</span>
                    <AIBadge subtle />
                  </div>
                  <div className="chat-sub">
                    <span className={`presence-dot${sending ? ' typing' : ''}`} />
                    {sending ? `${persona.name} is typing…` : `${persona.city}, ${persona.country} · AI character`}
                  </div>
                </div>
              </Link>
              <div className="chat-head-actions">
                <button className="icon-btn" title="Report this character" aria-label="Report this character" onClick={() => setShowReport(true)}><IconShield size={18} /></button>
                <button className="icon-btn" title={blocked ? 'Unblock this character' : 'Block this character'} aria-label={blocked ? 'Unblock this character' : 'Block this character'} onClick={() => setShowBlock(true)}><IconLock size={18} /></button>
                <button className="icon-btn" title="Delete conversation" aria-label="Delete conversation" onClick={() => setShowDelete(true)}><IconTrash size={18} /></button>
              </div>
            </header>

            <div className="chat-disclosure">
              <IconSpark size={14} />
              <span>{persona.name} is an <strong>AI-generated character</strong>, not a real person. Replies are generated by AI. This conversation stays in your account.</span>
            </div>

            {banner && <div className="chat-banner" role="status">{banner}</div>}
            {blocked && (
              <div className="chat-banner danger" role="status">
                You blocked {persona.name}. Chatting is disabled until you unblock her.
                <button className="link-btn" onClick={() => blockCharacter(false)}>Unblock</button>
              </div>
            )}

            <div className="chat-scroll" ref={scrollRef} aria-live="polite">
              {messages.length === 0 && !sending && (
                <div className="chat-welcome">
                  <img src={persona.gallery?.[0] || persona.avatarUrl} alt="" width={92} height={104} />
                  <h3>Meet {persona.name}</h3>
                  <p>{persona.tagline}</p>
                  {!blocked && persona.starters && persona.starters.length > 0 && (
                    <div className="chat-starters">
                      <span className="chat-starters-label">Start with a suggestion</span>
                      {persona.starters.map((s) => (
                        <button key={s} className="starter starter-sm" onClick={() => send(s)} disabled={sending}>
                          <span>{s}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {grouped.map((g) => (
                <div key={g.day} className="chat-day">
                  <div className="day-divider"><span>{g.day}</span></div>
                  {g.items.map((m) => (
                    <div key={m.id} className={`msg-row ${m.role}`}>
                      {m.role === 'assistant' && <img className="msg-avatar" src={persona.avatarUrl} alt="" width={30} height={30} />}
                      <div className="msg-col">
                        <div className="msg-bubble">
                          {m.content.split(/\n+/).map((line, i) => <p key={i}>{line}</p>)}
                        </div>
                        <div className="msg-meta">
                          {m.role === 'assistant' && <span className="msg-ai">AI</span>}
                          <time dateTime={m.createdAt}>{formatTime(m.createdAt)}</time>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ))}

              {sending && (
                <div className="msg-row assistant" aria-label={`${persona.name} is typing`}>
                  <img className="msg-avatar" src={persona.avatarUrl} alt="" width={30} height={30} />
                  <div className="msg-col">
                    <div className="msg-bubble typing-bubble"><span /><span /><span /></div>
                    <div className="msg-meta"><span>{persona.name} is typing…</span></div>
                  </div>
                </div>
              )}
              <div ref={endRef} />
            </div>

            {sendError && (
              <div className="chat-error" role="alert">
                <span>{sendError}</span>
                {sendError.toLowerCase().includes('upgrade') && <Link to="/upgrade" className="btn btn-sm">See plans</Link>}
                <button className="clear-btn" aria-label="Dismiss" onClick={() => setSendError('')}>✕</button>
              </div>
            )}

            <div className="chat-composer">
              <textarea
                ref={inputRef}
                rows={1}
                value={draft}
                maxLength={1200}
                disabled={blocked || sending}
                placeholder={blocked ? 'Unblock this character to send messages' : `Message ${persona.name}…`}
                aria-label={`Message ${persona.name}`}
                onChange={(e) => { setDraft(e.target.value); e.target.style.height = 'auto'; e.target.style.height = Math.min(e.target.scrollHeight, 140) + 'px'; }}
                onKeyDown={onKey}
              />
              <button className="send-btn" aria-label="Send message" disabled={!draft.trim() || sending || blocked} onClick={() => send(draft)}>
                {sending ? <Spinner small /> : <IconSend size={19} />}
              </button>
            </div>
            <div className="chat-composer-note">
              <span>Enter to send · Shift + Enter for a new line</span>
              <span>{draft.length}/1200</span>
            </div>
          </>
        )}
      </section>

      {showReport && persona && (
        <ReportDialog slug={persona.slug} personaName={persona.name} conversationId={id} onClose={() => setShowReport(false)} onReported={(ref) => setBanner(`Report sent — reference #${ref}. Our safety team will review it.`)} />
      )}
      {showBlock && persona && (
        <ConfirmDialog
          title={blocked ? `Unblock ${persona.name}?` : `Block ${persona.name}?`}
          message={blocked ? 'Unblocking lets you message her again and restores the conversation.' : `Blocking stops ${persona.name} from messaging you and marks this conversation as blocked. You can unblock any time.`}
          confirmLabel={blocked ? 'Unblock' : 'Block'}
          danger={!blocked}
          onConfirm={() => blockCharacter(!blocked)}
          onClose={() => setShowBlock(false)}
        />
      )}
      {showDelete && persona && (
        <ConfirmDialog
          title="Delete this conversation?"
          message={`This permanently removes your conversation with ${persona.name}, including the details she remembers about you. This cannot be undone.`}
          confirmLabel="Delete conversation"
          danger
          onConfirm={deleteThread}
          onClose={() => setShowDelete(false)}
        />
      )}
    </div>
  );
}
