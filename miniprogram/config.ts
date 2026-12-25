/**
 * 小程序运行配置（需对接项集中在此文件）
 *
 * 默认采用「零成本纯离线展示模式」：
 * - 不需要部署云服务器或购买域名即可完整体验全部 4 个历史关卡、自由发报、
 *   中文四码查译、25 篇红色通信史料馆、本地智能教官点评与离线史料检索问答。
 *
 * 如课堂演示或联调时希望接入后端 FastAPI（在线 LLM 诊断 + SSE 流式史料问答）：
 * 1. 将 `API_BASE_URL` 改为后端地址（例如局域网/隧道地址或 HTTPS 域名，末尾不加斜杠）
 * 2. 将 `ENABLE_REMOTE_API` 设为 `true`
 * 3. 若后端超时或离线，客户端仍会自动无感降级到本地离线引擎
 */
export const APP_CONFIG = {
  /** 后端服务基地址，留空则完全走本地离线引擎（零成本模式） */
  API_BASE_URL: '',

  /** 是否启用远端 FastAPI 接口（仅在 API_BASE_URL 非空时生效） */
  ENABLE_REMOTE_API: false,

  /** 普通 REST 请求超时时间（毫秒） */
  REQUEST_TIMEOUT_MS: 8000,

  /** SSE 流式对话超时时间（毫秒） */
  STREAM_TIMEOUT_MS: 25000,
};

export function isRemoteApiEnabled(): boolean {
  return APP_CONFIG.ENABLE_REMOTE_API && APP_CONFIG.API_BASE_URL.trim().length > 0;
}

export function buildApiUrl(path: string): string {
  const base = APP_CONFIG.API_BASE_URL.replace(/\/+$/, '');
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${base}${normalizedPath}`;
}
