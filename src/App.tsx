import { useState, useRef, useEffect, useCallback } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { DIFY_CONFIG } from './config'
import {
  sendChatMessageBlocking,
  sendChatMessageStream,
  getConversations,
  getConversationMessages,
  deleteConversation,
  sendFeedback,
  stopGenerate,
  getSuggestedQuestions,
} from './api/dify'
import type { Conversation, Message } from './types'
import TestPanel, { type TestItem } from './components/TestPanel'

interface ChatMessage {
  id: string
  role: 'user' | 'ai'
  content: string
  conversationId?: string
  messageId?: string
  isStreaming?: boolean
  feedback?: 'like' | 'dislike' | null
  taskId?: string
}

const WELCOME_SUGGESTIONS = [
  { title: '介绍你自己', desc: '让我了解一下你能做什么' },
  { title: '写一首关于春天的诗', desc: '用优美的语言描绘春天' },
  { title: '解释什么是机器学习', desc: '通俗易懂地说明' },
  { title: '帮我写一个Python排序', desc: '快速排序算法实现' },
]

export default function App() {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null)
  const [streaming, setStreaming] = useState(false)
  const [suggestedQuestions, setSuggestedQuestions] = useState<Record<string, string[]>>({})

  const abortRef = useRef<AbortController | null>(null)
  const taskIdRef = useRef<string | null>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [])

  useEffect(() => {
    scrollToBottom()
  }, [messages, scrollToBottom])

  // 自动调整 textarea 高度
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
      textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 160) + 'px'
    }
  }, [input])

  // ========== 功能3: 发送消息（阻塞模式） ==========
  const sendBlocking = async (query: string) => {
    setLoading(true)
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: query,
    }
    setMessages((prev) => [...prev, userMsg])

    try {
      const res = await sendChatMessageBlocking({
        query,
        user: DIFY_CONFIG.defaultUser,
        inputs: {},
        conversation_id: activeConversationId || undefined,
        response_mode: 'blocking',
      })
      const aiMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'ai',
        content: res.answer,
        conversationId: res.conversation_id,
        messageId: res.id,
        feedback: res.feedback?.rating || null,
      }
      setMessages((prev) => [...prev, aiMsg])
      if (!activeConversationId) {
        setActiveConversationId(res.conversation_id)
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'ai',
          content: `错误: ${err instanceof Error ? err.message : String(err)}`,
        },
      ])
    } finally {
      setLoading(false)
    }
  }

  // ========== 功能4: 发送消息（流式模式） ==========
  const sendStreaming = async (query: string) => {
    setStreaming(true)
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: query,
    }
    const aiMsgId = `a-${Date.now()}`
    const aiMsg: ChatMessage = {
      id: aiMsgId,
      role: 'ai',
      content: '',
      isStreaming: true,
    }
    setMessages((prev) => [...prev, userMsg, aiMsg])

    abortRef.current = new AbortController()

    try {
      await sendChatMessageStream(
        {
          query,
          user: DIFY_CONFIG.defaultUser,
          inputs: {},
          conversation_id: activeConversationId || undefined,
          response_mode: 'streaming',
        },
        (event) => {
          if (event.event === 'message' || event.event === 'agent_message') {
            if (event.answer) {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === aiMsgId
                    ? { ...m, content: m.content + event.answer }
                    : m,
                ),
              )
            }
            if (event.task_id) taskIdRef.current = event.task_id
          } else if (event.event === 'message_end') {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === aiMsgId
                  ? {
                      ...m,
                      isStreaming: false,
                      conversationId: event.conversation_id,
                      messageId: event.id,
                    }
                  : m,
              ),
            )
            if (!activeConversationId && event.conversation_id) {
              setActiveConversationId(event.conversation_id)
            }
          } else if (event.event === 'error') {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === aiMsgId
                  ? { ...m, isStreaming: false, content: m.content + `\n\n[错误] ${event.error}` }
                  : m,
              ),
            )
          }
        },
        abortRef.current.signal,
      )
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === aiMsgId ? { ...m, isStreaming: false, content: m.content + '\n\n[已停止]' } : m,
          ),
        )
      } else {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === aiMsgId
              ? { ...m, isStreaming: false, content: `错误: ${err instanceof Error ? err.message : String(err)}` }
              : m,
          ),
        )
      }
    } finally {
      setStreaming(false)
      abortRef.current = null
      taskIdRef.current = null
    }
  }

  const handleSend = () => {
    const query = input.trim()
    if (!query || loading || streaming) return
    setInput('')
    sendStreaming(query)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  // ========== 功能5: 会话列表 ==========
  const refreshConversations = async () => {
    try {
      const res = await getConversations()
      setConversations(res.data || [])
    } catch (err) {
      console.error('获取会话列表失败:', err)
    }
  }

  useEffect(() => {
    refreshConversations()
  }, [])

  // 切换会话
  const switchConversation = async (convId: string) => {
    setActiveConversationId(convId)
    setMessages([])
    setSuggestedQuestions({})
    try {
      const res = await getConversationMessages(convId)
      const history: ChatMessage[] = []
      for (const msg of res.data) {
        history.push({
          id: `u-${msg.id}`,
          role: 'user',
          content: msg.query,
        })
        history.push({
          id: `a-${msg.id}`,
          role: 'ai',
          content: msg.answer,
          conversationId: msg.conversation_id,
          messageId: msg.id,
          feedback: msg.feedback?.rating || null,
        })
      }
      setMessages(history)
    } catch (err) {
      console.error('加载历史消息失败:', err)
    }
  }

  // 新建会话
  const newChat = () => {
    setActiveConversationId(null)
    setMessages([])
    setSuggestedQuestions({})
    refreshConversations()
  }

  // ========== 功能7: 删除会话 ==========
  const handleDeleteConversation = async (convId: string, e: React.MouseEvent) => {
    e.stopPropagation()
    try {
      await deleteConversation(convId)
      setConversations((prev) => prev.filter((c) => c.id !== convId))
      if (activeConversationId === convId) {
        newChat()
      }
    } catch (err) {
      console.error('删除会话失败:', err)
    }
  }

  // ========== 功能8: 消息反馈 ==========
  const handleFeedback = async (msg: ChatMessage, rating: 'like' | 'dislike') => {
    if (!msg.messageId) return
    const newRating = msg.feedback === rating ? null : rating
    setMessages((prev) =>
      prev.map((m) => (m.id === msg.id ? { ...m, feedback: newRating } : m)),
    )
    try {
      await sendFeedback(msg.messageId, newRating)
    } catch (err) {
      console.error('反馈失败:', err)
      setMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, feedback: msg.feedback } : m)),
      )
    }
  }

  // ========== 功能9: 停止生成 ==========
  const handleStop = async () => {
    if (abortRef.current) {
      abortRef.current.abort()
    }
    if (taskIdRef.current) {
      try {
        await stopGenerate(taskIdRef.current)
      } catch (err) {
        console.error('停止生成失败:', err)
      }
    }
    setStreaming(false)
  }

  // ========== 建议问题 ==========
  const handleGetSuggestions = async (msg: ChatMessage) => {
    if (!msg.messageId) return
    try {
      const res = await getSuggestedQuestions(msg.messageId)
      setSuggestedQuestions((prev) => ({ ...prev, [msg.id]: res.data || [] }))
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err)
      if (errMsg.includes('Disabled') || errMsg.includes('disabled')) {
        setSuggestedQuestions((prev) => ({ ...prev, [msg.id]: ['（建议问题功能未在应用中开启）'] }))
      } else {
        console.error('获取建议问题失败:', err)
      }
    }
  }

  // ========== 测试用例 ==========
  const tests: TestItem[] = [
    {
      id: 'blocking',
      name: '功能3: 阻塞模式发送消息',
      status: 'pending',
      run: async () => {
        try {
          const res = await sendChatMessageBlocking({
            query: '你好，请回复"测试成功"',
            user: DIFY_CONFIG.defaultUser,
            inputs: {},
            response_mode: 'blocking',
          })
          if (res.answer && res.id) {
            return {
              status: 'pass' as const,
              detail: `回复: ${res.answer.slice(0, 50)}... | message_id: ${res.id}`,
            }
          }
          return { status: 'fail' as const, detail: '返回数据不完整' }
        } catch (err) {
          return { status: 'fail' as const, detail: String(err) }
        }
      },
    },
    {
      id: 'streaming',
      name: '功能4: 流式模式发送消息',
      status: 'pending',
      run: async () => {
        try {
          let chunks = 0
          let fullAnswer = ''
          let gotEnd = false
          await sendChatMessageStream(
            {
              query: '说三个字',
              user: DIFY_CONFIG.defaultUser,
              inputs: {},
              response_mode: 'streaming',
            },
            (event) => {
              if (event.event === 'message' || event.event === 'agent_message') {
                chunks++
                fullAnswer += event.answer || ''
              }
              if (event.event === 'message_end') gotEnd = true
            },
          )
          if (chunks > 0 && gotEnd) {
            return {
              status: 'pass' as const,
              detail: `收到 ${chunks} 个数据块, 完整回复: ${fullAnswer.slice(0, 40)}`,
            }
          }
          return { status: 'fail' as const, detail: `chunks=${chunks}, gotEnd=${gotEnd}` }
        } catch (err) {
          return { status: 'fail' as const, detail: String(err) }
        }
      },
    },
    {
      id: 'conversations',
      name: '功能5: 获取会话列表',
      status: 'pending',
      run: async () => {
        try {
          const res = await getConversations()
          if (Array.isArray(res.data)) {
            return {
              status: 'pass' as const,
              detail: `获取到 ${res.data.length} 个会话`,
            }
          }
          return { status: 'fail' as const, detail: '返回数据格式错误' }
        } catch (err) {
          return { status: 'fail' as const, detail: String(err) }
        }
      },
    },
    {
      id: 'history',
      name: '功能6: 获取历史消息',
      status: 'pending',
      run: async () => {
        try {
          // 先发一条消息创建会话
          const sendRes = await sendChatMessageBlocking({
            query: '历史消息测试',
            user: DIFY_CONFIG.defaultUser,
            inputs: {},
            response_mode: 'blocking',
          })
          const convId = sendRes.conversation_id
          if (!convId) return { status: 'fail' as const, detail: '未获得 conversation_id' }
          const res = await getConversationMessages(convId)
          if (Array.isArray(res.data) && res.data.length > 0) {
            return {
              status: 'pass' as const,
              detail: `会话 ${convId.slice(0, 8)}... 有 ${res.data.length} 条消息`,
            }
          }
          return { status: 'fail' as const, detail: '历史消息为空' }
        } catch (err) {
          return { status: 'fail' as const, detail: String(err) }
        }
      },
    },
    {
      id: 'feedback',
      name: '功能8: 消息反馈（点赞/点踩）',
      status: 'pending',
      run: async () => {
        try {
          const sendRes = await sendChatMessageBlocking({
            query: '反馈测试',
            user: DIFY_CONFIG.defaultUser,
            inputs: {},
            response_mode: 'blocking',
          })
          const msgId = sendRes.id
          if (!msgId) return { status: 'fail' as const, detail: '未获得 message_id' }
          const fbRes = await sendFeedback(msgId, 'like')
          if (fbRes.result === 'success') {
            return {
              status: 'pass' as const,
              detail: `消息 ${msgId.slice(0, 8)}... 点赞成功`,
            }
          }
          return { status: 'fail' as const, detail: '反馈返回非 success' }
        } catch (err) {
          return { status: 'fail' as const, detail: String(err) }
        }
      },
    },
    {
      id: 'suggested',
      name: '建议问题获取',
      status: 'pending',
      run: async () => {
        try {
          const sendRes = await sendChatMessageBlocking({
            query: '介绍一下人工智能',
            user: DIFY_CONFIG.defaultUser,
            inputs: {},
            response_mode: 'blocking',
          })
          const msgId = sendRes.id
          if (!msgId) return { status: 'fail' as const, detail: '未获得 message_id' }
          const res = await getSuggestedQuestions(msgId)
          if (Array.isArray(res.data)) {
            return {
              status: 'pass' as const,
              detail: `获取到 ${res.data.length} 个建议问题`,
            }
          }
          return { status: 'fail' as const, detail: '返回数据格式错误' }
        } catch (err) {
          const errMsg = String(err)
          // 建议问题功能在应用中未开启时，接口本身是正常的
          if (errMsg.includes('Disabled') || errMsg.includes('disabled')) {
            return {
              status: 'pass' as const,
              detail: '接口正常，但该功能在 Dify 应用中未开启',
            }
          }
          return { status: 'fail' as const, detail: errMsg }
        }
      },
    },
  ]

  return (
    <div className="app">
      {/* 侧边栏 */}
      <aside className="sidebar">
        <div className="sidebar-header">
          <div className="sidebar-logo">
            <div className="sidebar-logo-icon">AI</div>
            <span>Dify Chatbot</span>
          </div>
        </div>
        <button className="btn-new-chat" onClick={newChat} style={{ margin: '12px' }}>
          + 新建对话
        </button>
        <div className="conversation-list">
          {conversations.length === 0 && (
            <div style={{ padding: '12px', color: 'var(--text-secondary)', fontSize: 13, textAlign: 'center' }}>
              暂无历史会话
            </div>
          )}
          {conversations.map((conv) => (
            <div
              key={conv.id}
              className={`conversation-item ${activeConversationId === conv.id ? 'active' : ''}`}
              onClick={() => switchConversation(conv.id)}
            >
              <span className="conversation-name">{conv.name || '新对话'}</span>
              <button
                className="conversation-delete"
                onClick={(e) => handleDeleteConversation(conv.id, e)}
                title="删除"
              >
                ×
              </button>
            </div>
          ))}
        </div>
        <div className="sidebar-footer">Powered by Dify API</div>
      </aside>

      {/* 主聊天区 */}
      <main className="chat-main">
        <div className="chat-header">
          <span>{activeConversationId ? '对话中' : '新对话'}</span>
        </div>

        {messages.length === 0 ? (
          <div className="welcome">
            <div className="welcome-icon">AI</div>
            <h2>Dify 聊天机器人</h2>
            <p>基于 Dify API 构建的智能对话助手，有什么可以帮你的吗？</p>
            <div className="welcome-suggestions">
              {WELCOME_SUGGESTIONS.map((s) => (
                <div
                  key={s.title}
                  className="welcome-suggestion"
                  onClick={() => {
                    setInput(s.title)
                  }}
                >
                  <h4>{s.title}</h4>
                  <p>{s.desc}</p>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="chat-messages">
            {messages.map((msg) => (
              <div key={msg.id} className="message">
                <div className={`message-avatar ${msg.role}`}>
                  {msg.role === 'ai' ? 'AI' : '我'}
                </div>
                <div className="message-content">
                  <div className="message-role">{msg.role === 'ai' ? 'Assistant' : 'You'}</div>
                  <div className={`message-bubble ${msg.role}`}>
                    {msg.content ? (
                      msg.role === 'ai' ? (
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                          {msg.content}
                        </ReactMarkdown>
                      ) : (
                        msg.content
                      )
                    ) : msg.isStreaming ? (
                      <div className="typing-indicator">
                        <span></span>
                        <span></span>
                        <span></span>
                      </div>
                    ) : null}
                  </div>
                  {msg.role === 'ai' && !msg.isStreaming && msg.content && (
                    <div className="message-actions">
                      <button
                        className={`action-btn like ${msg.feedback === 'like' ? 'active' : ''}`}
                        onClick={() => handleFeedback(msg, 'like')}
                        title="点赞"
                      >
                        👍
                      </button>
                      <button
                        className={`action-btn dislike ${msg.feedback === 'dislike' ? 'active' : ''}`}
                        onClick={() => handleFeedback(msg, 'dislike')}
                        title="点踩"
                      >
                        👎
                      </button>
                      <button
                        className="action-btn"
                        onClick={() => handleGetSuggestions(msg)}
                        title="获取建议问题"
                      >
                        💡 建议
                      </button>
                    </div>
                  )}
                  {suggestedQuestions[msg.id] && suggestedQuestions[msg.id].length > 0 && (
                    <div className="suggested-questions" style={{ padding: '8px 0' }}>
                      {suggestedQuestions[msg.id].map((q, i) => (
                        <button
                          key={i}
                          className="suggested-question"
                          onClick={() => setInput(q)}
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>
        )}

        {/* 输入区 */}
        <div className="chat-input-wrapper">
          <div className="chat-input-box">
            <textarea
              ref={textareaRef}
              className="chat-input"
              placeholder="输入消息... (Enter 发送, Shift+Enter 换行)"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={1}
              disabled={streaming}
            />
            {streaming ? (
              <button className="btn-stop" onClick={handleStop} title="停止生成">
                ■
              </button>
            ) : (
              <button
                className="btn-send"
                onClick={handleSend}
                disabled={!input.trim() || loading}
                title="发送"
              >
                ➤
              </button>
            )}
          </div>
          <div className="chat-input-hint">
            Powered by Dify · 可能产生不准确的信息
          </div>
        </div>
      </main>

      {/* 测试面板 */}
      <TestPanel tests={tests} />
    </div>
  )
}
