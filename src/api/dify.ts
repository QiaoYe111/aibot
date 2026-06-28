import { DIFY_CONFIG } from '../config'
import type {
  Conversation,
  Message,
  SendMessageParams,
  StreamEvent,
} from '../types'

const headers = () => ({
  Authorization: `Bearer ${DIFY_CONFIG.apiKey}`,
  'Content-Type': 'application/json',
})

/**
 * 发送聊天消息（阻塞模式）
 */
export async function sendChatMessageBlocking(
  params: SendMessageParams,
): Promise<Message> {
  const res = await fetch(`${DIFY_CONFIG.baseURL}/chat-messages`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ ...params, response_mode: 'blocking' }),
  })
  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`发送消息失败 (${res.status}): ${errText}`)
  }
  return res.json()
}

/**
 * 发送聊天消息（流式模式）— 通过 SSE 逐块回调
 * onEvent: 每收到一个 SSE 事件时触发
 */
export async function sendChatMessageStream(
  params: SendMessageParams,
  onEvent: (event: StreamEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const res = await fetch(`${DIFY_CONFIG.baseURL}/chat-messages`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ ...params, response_mode: 'streaming' }),
    signal,
  })

  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`发送消息失败 (${res.status}): ${errText}`)
  }

  const reader = res.body!.getReader()
  const decoder = new TextDecoder('utf-8')
  let buffer = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })

    // SSE 事件以空行分隔
    const blocks = buffer.split('\n\n')
    buffer = blocks.pop() || ''

    for (const block of blocks) {
      const event = parseSSEBlock(block)
      if (event) onEvent(event)
    }
  }
  // 处理缓冲区剩余
  if (buffer.trim()) {
    const event = parseSSEBlock(buffer)
    if (event) onEvent(event)
  }
}

function parseSSEBlock(block: string): StreamEvent | null {
  const lines = block.split('\n')
  let dataStr = ''
  for (const line of lines) {
    const trimmed = line.trim()
    if (trimmed.startsWith('data:')) {
      dataStr += trimmed.slice(5).trim()
    }
  }
  if (!dataStr) return null
  try {
    return JSON.parse(dataStr) as StreamEvent
  } catch {
    return null
  }
}

/**
 * 获取会话列表
 */
export async function getConversations(
  user: string = DIFY_CONFIG.defaultUser,
  lastId?: string,
  limit: number = 20,
): Promise<{ data: Conversation[]; has_more: boolean; limit: number }> {
  const params = new URLSearchParams({ user, limit: String(limit) })
  if (lastId) params.set('last_id', lastId)
  const res = await fetch(
    `${DIFY_CONFIG.baseURL}/conversations?${params.toString()}`,
    { method: 'GET', headers: headers() },
  )
  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`获取会话列表失败 (${res.status}): ${errText}`)
  }
  return res.json()
}

/**
 * 获取会话历史消息
 */
export async function getConversationMessages(
  conversationId: string,
  user: string = DIFY_CONFIG.defaultUser,
  firstId?: string,
  limit: number = 20,
): Promise<{
  data: Message[]
  has_more: boolean
  limit: number
}> {
  const params = new URLSearchParams({
    user,
    conversation_id: conversationId,
    limit: String(limit),
  })
  if (firstId) params.set('first_id', firstId)
  const res = await fetch(
    `${DIFY_CONFIG.baseURL}/messages?${params.toString()}`,
    { method: 'GET', headers: headers() },
  )
  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`获取历史消息失败 (${res.status}): ${errText}`)
  }
  return res.json()
}

/**
 * 删除会话
 */
export async function deleteConversation(
  conversationId: string,
  user: string = DIFY_CONFIG.defaultUser,
): Promise<{ result: string }> {
  const res = await fetch(
    `${DIFY_CONFIG.baseURL}/conversations/${conversationId}`,
    {
      method: 'DELETE',
      headers: headers(),
      body: JSON.stringify({ user }),
    },
  )
  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`删除会话失败 (${res.status}): ${errText}`)
  }
  const text = await res.text()
  if (!text) return { result: 'success' }
  return JSON.parse(text)
}

/**
 * 消息反馈（点赞/点踩/取消）
 */
export async function sendFeedback(
  messageId: string,
  rating: 'like' | 'dislike' | null,
  user: string = DIFY_CONFIG.defaultUser,
  content?: string,
): Promise<{ result: string }> {
  const res = await fetch(
    `${DIFY_CONFIG.baseURL}/messages/${messageId}/feedbacks`,
    {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({ rating, user, content }),
    },
  )
  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`反馈失败 (${res.status}): ${errText}`)
  }
  return res.json()
}

/**
 * 停止生成
 */
export async function stopGenerate(
  taskId: string,
  user: string = DIFY_CONFIG.defaultUser,
): Promise<{ result: string }> {
  const res = await fetch(
    `${DIFY_CONFIG.baseURL}/chat-messages/${taskId}/stop`,
    {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({ user }),
    },
  )
  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`停止生成失败 (${res.status}): ${errText}`)
  }
  const text = await res.text()
  if (!text) return { result: 'success' }
  return JSON.parse(text)
}

/**
 * 获取建议问题
 */
export async function getSuggestedQuestions(
  messageId: string,
  user: string = DIFY_CONFIG.defaultUser,
): Promise<{ data: string[] }> {
  const params = new URLSearchParams({ user })
  const res = await fetch(
    `${DIFY_CONFIG.baseURL}/messages/${messageId}/suggested?${params.toString()}`,
    { method: 'GET', headers: headers() },
  )
  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`获取建议问题失败 (${res.status}): ${errText}`)
  }
  return res.json()
}
