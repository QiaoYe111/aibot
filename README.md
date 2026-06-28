# 🤖 Dify Chatbot - AI 聊天机器人

基于 [Dify API](https://docs.dify.ai/) 构建的 React 聊天机器人 Web 应用。支持流式对话、多会话管理、消息反馈等完整功能。

## ✨ 功能特性

- 💬 **流式对话** — SSE 实时流式响应，打字机逐字输出效果
- 🗂️ **会话管理** — 多会话切换、新建、删除，历史记录持久化
- 📜 **历史记录** — 加载历史消息，无缝继续之前的对话
- 👍 **消息反馈** — 对 AI 回复点赞/点踩，支持取消反馈
- ⏹️ **停止生成** — 随时中断 AI 响应，支持 AbortController + Stop API
- 📝 **Markdown 渲染** — 支持代码块、表格、列表、链接等富文本
- 🧪 **测试面板** — 内置功能测试面板，一键验证所有 API 接口

## 🛠️ 技术栈

| 技术 | 版本 | 用途 |
|------|------|------|
| React | 18.3 | UI 框架 |
| TypeScript | 5.6 | 类型安全 |
| Vite | 5.4 | 构建 + 开发服务器 + API 代理 |
| react-markdown | 9.0 | Markdown 渲染 |
| remark-gfm | 4.0 | GitHub 风格 Markdown |

## 🚀 快速开始

### 环境要求

- Node.js >= 18
- npm >= 9

### 安装与运行

```bash
# 1. 安装依赖
npm install

# 2. 启动开发服务器
npm run dev

# 3. 构建生产版本
npm run build

# 4. 预览生产构建
npm run preview
```

启动开发服务器后访问 → http://localhost:5173

## ⚙️ 配置说明

API 配置位于 `src/config.ts`：

```typescript
export const DIFY_CONFIG = {
  baseURL: '/dify-api',  // 开发环境通过 Vite 代理
  apiKey: 'app-Bx2Q7ta6tlKZ6FVxKYpFJ0fi',
  defaultUser: 'user-web-demo',
}
```

开发环境通过 Vite 代理（`vite.config.ts`）将 `/dify-api` 转发到 `https://api.dify.ai/v1`，避免浏览器 CORS 问题：

```typescript
server: {
  proxy: {
    '/dify-api': {
      target: 'https://api.dify.ai/v1',
      changeOrigin: true,
      rewrite: (path) => path.replace(/^\/dify-api/, ''),
    },
  },
}
```

## 📁 项目结构

```
.
├── public/
│   └── favicon.svg          # 网站图标
├── src/
│   ├── api/
│   │   └── dify.ts          # Dify API 服务层（封装所有接口）
│   ├── components/
│   │   └── TestPanel.tsx    # 内置功能测试面板组件
│   ├── styles/
│   │   └── global.css       # 全局样式
│   ├── config.ts            # API 配置
│   ├── types.ts             # TypeScript 类型定义
│   ├── App.tsx              # 主应用（聊天 UI + 逻辑）
│   └── main.tsx             # 应用入口
├── index.html               # HTML 模板
├── package.json             # 依赖与脚本
├── tsconfig.json            # TypeScript 配置
├── vite.config.ts           # Vite 配置（含代理）
└── README.md
```

## 📡 API 接口

本项目接入了以下 Dify API 接口：

| 接口 | 方法 | 说明 |
|------|------|------|
| `/chat-messages` | POST | 发送消息（支持 blocking / streaming 模式） |
| `/conversations` | GET | 获取会话列表 |
| `/messages` | GET | 获取会话历史消息 |
| `/conversations/:id` | DELETE | 删除指定会话 |
| `/messages/:id/feedbacks` | POST | 消息反馈（点赞/点踩/取消） |
| `/messages/:id/suggested` | GET | 获取建议后续问题 |
| `/chat-messages/:task_id/stop` | POST | 停止流式生成 |

## 🧪 测试

### 内置测试面板

页面右下角内置了功能测试面板，支持逐项测试或一键运行全部测试：

- ✅ 阻塞模式发送消息
- ✅ 流式模式发送消息（SSE）
- ✅ 获取会话列表
- ✅ 获取历史消息
- ✅ 消息反馈（点赞/点踩）
- ✅ 建议问题获取
- ✅ 删除会话

### 流式响应说明

本项目对接的 Dify 应用为 **Chatflow（工作流）** 类型，SSE 事件流包含：

1. `workflow_started` — 工作流开始
2. `node_started` / `node_finished` — 各节点执行（知识检索、LLM 等）
3. `message` — AI 回复文本块
4. `message_end` — 消息结束（含 metadata）
5. `workflow_finished` — 工作流结束

前端代码已正确解析 `message` 和 `message_end` 事件来渲染打字机效果。

## 🎨 功能预览

- **欢迎页**：展示快捷提问建议，点击即可填充输入框
- **侧边栏**：会话列表管理，支持新建、切换、删除
- **聊天区**：用户/AI 消息气泡区分，AI 消息支持 Markdown 渲染
- **输入框**：自适应高度，Enter 发送，Shift+Enter 换行
- **消息操作**：点赞、点踩、获取建议问题
- **流式输出**：实时打字机效果，可随时停止

## ⚠️ 安全提示

> API Key 暴露在前端代码中仅适用于演示/测试场景。
> 生产环境应通过后端代理转发请求，避免泄露密钥。

## 📄 License

MIT
