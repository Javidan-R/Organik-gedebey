'use client'

import { adminFetch } from '@/lib/fetch-admin';
import { useState, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  MessageSquare,
  Send,
  Phone,
  Clock,
  User,
  Mail,
  Check,
  CheckCheck,
  Archive,
  Sparkles,
  Users,
  Search,
  RotateCcw,
  ChevronLeft,
} from 'lucide-react'

interface ChatSession {
  id: string
  sessionId: string
  customerName: string | null
  customerEmail: string | null
  customerPhone: string | null
  status: string
  lastMessageAt: string
  messageCount: number
}

interface ChatMessage {
  id: string
  text: string
  isCustomer: boolean
  isAdmin: boolean
  createdAt: string
  isRead: boolean
}

export default function AdminChatPage() {
  const [sessions, setSessions] = useState<ChatSession[]>([])
  const [selectedSession, setSelectedSession] = useState<ChatSession | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [newMessage, setNewMessage] = useState('')
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'active' | 'closed' | 'all'>('active')
  const [toggling, setToggling] = useState(false)
  const selectedId = useRef<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    void fetchSessions();
    const timer = setInterval(() => {
      void fetchSessions();
      if (selectedId.current) void fetchMessages(selectedId.current);
    }, 12_000);
    return () => clearInterval(timer);
  }, [statusFilter]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  async function fetchSessions() {
    try {
      const data = await adminFetch<{ sessions: ChatSession[] }>(`/api/admin/chat?status=${statusFilter}&limit=100`);
      setSessions(data.sessions);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Söhbətlər yüklənmədi');
    } finally {
      setLoading(false);
    }
  }

  async function fetchMessages(sessionId: string) {
    try {
      const data = await adminFetch<{ messages: ChatMessage[] }>(`/api/admin/chat/${sessionId}`);
      if (selectedId.current === sessionId) setMessages(data.messages);
    } catch (error) {
      if (selectedId.current === sessionId) setError(error instanceof Error ? error.message : 'Mesajlar yüklənmədi');
    }
  }

  function handleSessionSelect(session: ChatSession) {
    selectedId.current = session.sessionId;
    setSelectedSession(session);
    setMessages([]);
    setError('');
    void fetchMessages(session.sessionId);
  }

  async function handleSendMessage() {
    const text = newMessage.trim();
    if (!text || !selectedSession || sending) return;
    const id = selectedSession.sessionId;
    setSending(true);
    setError('');
    try {
      const data = await adminFetch<{ message: ChatMessage }>(`/api/admin/chat/${id}`, { method: 'POST', body: { text } });
      if (selectedId.current === id) {
        setNewMessage(current => current.trim() === text ? '' : current);
        setMessages(current => current.some(message => message.id === data.message.id) ? current : [...current, data.message]);
      }
      void fetchSessions();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Mesaj göndərilmədi');
    } finally {
      setSending(false);
    }
  }

  async function handleToggleStatus() {
    if (!selectedSession || toggling) return;
    const next = selectedSession.status === 'closed' ? 'active' : 'closed';
    setToggling(true);
    setError('');
    try {
      await adminFetch(`/api/admin/chat/${selectedSession.sessionId}`, { method: 'PATCH', body: { status: next } });
      setSelectedSession(current => current ? { ...current, status: next } : current);
      void fetchSessions();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Söhbət statusu dəyişmədi');
    } finally {
      setToggling(false);
    }
  }

  const formatTime = (dateString: string) => {
    const date = new Date(dateString)
    const now = new Date()
    const diffMs = now.getTime() - date.getTime()
    const diffMins = Math.floor(diffMs / 60000)
    const diffHours = Math.floor(diffMs / 3600000)

    if (diffMins < 1) return 'İndi'
    if (diffMins < 60) return `${diffMins} dəq əvvəl`
    if (diffHours < 24) return `${diffHours} saat əvvəl`
    return date.toLocaleDateString('az-AZ', { day: 'numeric', month: 'short' })
  }

  const filteredSessions = sessions.filter((session) =>
    session.customerName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    session.customerEmail?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    session.customerPhone?.includes(searchQuery)
  )

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 p-3 sm:p-6">
      {error && <p role="alert" className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-gradient-to-br from-emerald-500 to-green-600 rounded-2xl flex items-center justify-center shadow-lg">
                <MessageSquare className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-slate-800">Dəstək Chatı</h1>
                <p className="text-slate-500">Müştəri mesajlarını idarə edin</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Axtar..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10 pr-4 py-2 border border-ui-line rounded-xl text-sm focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/10 w-full sm:w-56"
                />
              </div>
            </div>
          </div>
        </motion.div>

        {/* Main Content */}
        <div className="chat-workspace grid grid-cols-1 lg:grid-cols-3 gap-6" data-chat-open={Boolean(selectedSession)}>
          {/* Sessions List */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            className="chat-session-pane bg-ui-surface rounded-ui-lg shadow-xl border border-ui-line overflow-hidden"
          >
            <div className="p-4 border-b border-slate-100 bg-gradient-to-r from-slate-50 to-white">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-semibold text-slate-800 flex items-center gap-2">
                  <Users className="w-4 h-4 text-emerald-600" />
                  Sessiyalar
                </h2>
                <div className="flex rounded-xl bg-slate-100 p-1 text-xs font-semibold" role="tablist" aria-label="Söhbət statusu">
                  {([['active', 'Aktiv'], ['closed', 'Bağlı'], ['all', 'Hamısı']] as const).map(([value, label]) => (
                    <button key={value} type="button" role="tab" aria-selected={statusFilter === value}
                      onClick={() => setStatusFilter(value)}
                      className={`rounded-lg px-2.5 py-1 transition-colors ${statusFilter === value ? 'bg-ui-surface text-emerald-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="chat-session-list h-[calc(100vh-300px)] overflow-y-auto">
              {loading ? (
                <div className="p-8 text-center text-slate-400">
                  <div className="animate-spin w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full mx-auto mb-3" />
                  Yüklənir...
                </div>
              ) : filteredSessions.length === 0 ? (
                <div className="p-8 text-center text-slate-400">
                  <MessageSquare className="w-12 h-12 mx-auto mb-3 opacity-50" />
                  <p className="text-sm">
                  {statusFilter === 'closed' ? 'Bağlı sessiya yoxdur' : 'Bu statusda sessiya yoxdur'}
                </p>
                </div>
              ) : (
                filteredSessions.map((session) => (
                  <motion.button
                    key={session.sessionId}
                    onClick={() => handleSessionSelect(session)}
                    whileHover={{ x: 4 }}
                    className={`w-full p-4 border-b border-slate-50 text-left transition-all ${
                      selectedSession?.sessionId === session.sessionId
                        ? 'bg-emerald-50 border-l-4 border-l-emerald-500'
                        : 'hover:bg-slate-50 border-l-4 border-l-transparent'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <User className="w-4 h-4 text-slate-400" />
                          <span className="font-medium text-slate-800 text-sm truncate">
                            {session.customerName || 'Anonim'}
                          </span>
                        </div>
                        {session.customerEmail && (
                          <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
                            <Mail className="w-3 h-3" />
                            <span className="truncate">{session.customerEmail}</span>
                          </div>
                        )}
                        {session.customerPhone && (
                          <div className="flex items-center gap-1.5 text-xs text-slate-500">
                            <Phone className="w-3 h-3" />
                            <span>{session.customerPhone}</span>
                          </div>
                        )}
                      </div>
                      <div className="text-right flex-shrink-0">
                        <div className="text-xs text-slate-400 mb-1">
                          {formatTime(session.lastMessageAt)}
                        </div>
                        <div className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">
                          {session.messageCount}
                        </div>
                      </div>
                    </div>
                  </motion.button>
                ))
              )}
            </div>
          </motion.div>

          {/* Chat Area */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            className="chat-pane lg:col-span-2 bg-ui-surface rounded-ui-lg shadow-xl border border-ui-line overflow-hidden flex flex-col"
          >
            {!selectedSession ? (
              <div className="flex-1 flex items-center justify-center p-12">
                <div className="text-center">
                  <motion.div
                    animate={{
                      rotate: [0, 5, -5, 0],
                    }}
                    transition={{
                      duration: 2,
                      repeat: Infinity,
                      ease: "easeInOut",
                    }}
                    className="w-20 h-20 bg-gradient-to-br from-emerald-100 to-green-100 rounded-3xl flex items-center justify-center mx-auto mb-6"
                  >
                    <Sparkles className="w-10 h-10 text-emerald-600" />
                  </motion.div>
                  <h3 className="text-xl font-semibold text-slate-800 mb-2">
                    Dəstək Chatı
                  </h3>
                  <p className="text-slate-500">
                    Müştəri mesajlarını görmək üçün sessiya seçin
                  </p>
                </div>
              </div>
            ) : (
              <>
                {/* Chat Header */}
                <div className="p-4 border-b border-slate-100 bg-gradient-to-r from-slate-50 to-white">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <button type="button" aria-label="Söhbətlərə qayıt" onClick={() => setSelectedSession(null)}
                        className="lg:hidden w-9 h-9 -ml-1 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <div className="w-10 h-10 bg-gradient-to-br from-emerald-500 to-green-600 rounded-xl flex items-center justify-center shrink-0">
                        <User className="w-5 h-5 text-white" />
                      </div>
                      <div>
                        <h3 className="font-semibold text-slate-800">
                          {selectedSession.customerName || 'Anonim'}
                        </h3>
                        <p className="text-xs text-slate-500 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          Son mesaj: {formatTime(selectedSession.lastMessageAt)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {selectedSession.customerPhone && (
                        <a href={`tel:${selectedSession.customerPhone}`} aria-label="Müştəriyə zəng et"
                          className="p-2 hover:bg-slate-100 rounded-lg transition-colors text-slate-500 hover:text-emerald-600">
                          <Phone className="w-4 h-4" />
                        </a>
                      )}
                      <button type="button" disabled={toggling}
                        onClick={handleToggleStatus}
                        title={selectedSession.status === 'closed' ? 'Söhbəti yenidən aç' : 'Söhbəti bağla'}
                        aria-label={selectedSession.status === 'closed' ? 'Söhbəti yenidən aç' : 'Söhbəti bağla'}
                        className="p-2 hover:bg-slate-100 rounded-lg transition-colors text-slate-500 hover:text-emerald-600 disabled:opacity-50">
                        {selectedSession.status === 'closed' ? <RotateCcw className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Messages */}
                <div className="flex-1 overflow-y-auto p-3 sm:p-6 space-y-4 bg-gradient-to-b from-slate-50 to-white">
                  <AnimatePresence initial={false}>
                    {messages.map((message) => (
                      <motion.div
                        key={message.id}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className={`flex ${
                          message.isCustomer ? 'justify-start' : 'justify-end'
                        }`}
                      >
                        <div
                          className={`max-w-[75%] ${
                            message.isCustomer
                              ? 'bg-white text-slate-800 rounded-3xl rounded-bl-xl shadow-md border border-slate-100'
                              : 'bg-gradient-to-br from-emerald-500 to-green-600 text-white rounded-3xl rounded-br-xl shadow-lg'
                          }`}
                        >
                          <p className="px-5 py-3 text-sm leading-relaxed whitespace-pre-wrap break-words">
                            {message.text}
                          </p>
                          <div
                            className={`flex items-center gap-1.5 px-4 pb-2 text-[11px] ${
                              message.isCustomer ? 'text-slate-400' : 'text-white/80 justify-end'
                            }`}
                          >
                            <Clock className="w-3 h-3" />
                            {formatTime(message.createdAt)}
                            {!message.isCustomer && (
                              message.isRead ? (
                                <CheckCheck className="w-3 h-3" />
                              ) : (
                                <Check className="w-3 h-3" />
                              )
                            )}
                          </div>
                        </div>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                  <div ref={messagesEndRef} />
                </div>

                {/* Input */}
                <div className="p-3 sm:p-4 border-t border-ui-line bg-ui-surface">
                  <div className="flex items-end gap-3">
                    <div className="flex-1 relative">
                      <textarea
                        className="w-full resize-none border-2 border-ui-line rounded-ui px-4 py-3 text-sm focus:outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 transition-all duration-200 max-h-32 bg-ui-tint hover:bg-white"
                        placeholder="Mesajınızı yazın..."
                        value={newMessage}
                        onChange={(e) => setNewMessage(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault()
                            handleSendMessage()
                          }
                        }}
                        rows={1}
                      />
                    </div>
                    <motion.button
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={handleSendMessage}
                      disabled={sending || !newMessage.trim()}
                      className="bg-gradient-to-br from-emerald-500 to-green-600 text-white p-3 rounded-2xl disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 shadow-lg hover:shadow-emerald-500/30 flex items-center justify-center"
                    >
                      <Send className="w-5 h-5" />
                    </motion.button>
                  </div>
                  <p className="text-center text-xs text-slate-400 mt-2">
                    Enter ilə göndər • Shift+Enter yeni sətir
                  </p>
                </div>
              </>
            )}
          </motion.div>
        </div>
      </div>
    </div>
  )
}
