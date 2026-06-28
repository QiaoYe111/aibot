// Dify API 配置
// 注意：API Key 暴露在前端仅适用于演示/测试场景
// 生产环境应通过后端代理转发请求，避免泄露密钥
export const DIFY_CONFIG = {
  // 开发环境通过 Vite 代理避免 CORS；生产环境应使用后端代理
  baseURL: '/dify-api',
  apiKey: 'app-Bx2Q7ta6tlKZ6FVxKYpFJ0fi',
  // 默认用户标识（实际场景应使用真实用户ID）
  defaultUser: 'user-web-demo',
}
