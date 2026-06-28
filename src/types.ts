export interface Conversation {
  id: string;
  name: string;
  inputs: Record<string, unknown>;
  status: string;
  created_at: number;
  updated_at: number;
}

export interface MessageFile {
  type: string;
  url: string;
  related_id?: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  query: string;
  answer: string;
  created_at: number;
  feedback?: {
    rating: 'like' | 'dislike' | null;
    content?: string;
  };
  message_files?: MessageFile[];
}

// SSE 流式事件中的消息片段
export interface StreamEvent {
  event: string;
  task_id?: string;
  message_id?: string;
  conversation_id?: string;
  answer?: string;
  id?: string;
  query?: string;
  created_at?: number;
  message_files?: MessageFile[];
  metadata?: Record<string, unknown>;
  error?: string;
  status?: string;
}

// 发送消息请求参数
export interface SendMessageParams {
  query: string;
  user: string;
  inputs?: Record<string, unknown>;
  conversation_id?: string;
  response_mode: 'streaming' | 'blocking';
  files?: Array<{
    type: string;
    transfer_method: string;
    url?: string;
    upload_file_id?: string;
  }>;
  auto_generate_name?: boolean;
}
