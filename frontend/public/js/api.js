/**
 * 统一 HTTP API 请求客户端
 *
 * 【教学要点】
 * 不要在每个按钮点击事件里重复写 `fetch`、拼 Header、解析 JSON！
 * 统一封装后：
 * 1. 自动注入 `Authorization: Bearer <token>` 请求头；
 * 2. 统一解包后端的 `{ code, message, data }` 结构；
 * 3. 遇到 401/403/400/404 时抛出包含 HTTP 状态码的 `ApiError`，方便 UI 层精准提示与联调排错。
 */
import { getToken, clearAuthSession } from './auth.js';

// 后端接口基础地址（与 backend/src/config/env.js 端口保持一致）
export const API_BASE_URL = 'http://localhost:3000/api';

export class ApiError extends Error {
  constructor(status, message, payload = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.payload = payload;
  }
}

/**
 * 通用请求函数
 * @param {string} endpoint 例如 '/books' 或 '/auth/login'
 * @param {{ method?: string, body?: object, query?: Record<string, string> }} [options]
 */
export async function request(endpoint, { method = 'GET', body = null, query = null } = {}) {
  const url = new URL(`${API_BASE_URL}${endpoint}`);
  if (query) {
    Object.entries(query).forEach(([key, val]) => {
      if (val !== undefined && val !== null && val !== '') {
        url.searchParams.set(key, String(val));
      }
    });
  }

  const headers = {};
  const token = getToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (body !== null) {
    headers['Content-Type'] = 'application/json';
  }

  let response;
  try {
    response = await fetch(url.toString(), {
      method,
      headers,
      body: body !== null ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(
      0,
      '无法连接到后端服务 (http://localhost:3000)，请确认后端是否已启动或检查跨域配置'
    );
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    throw new ApiError(response.status, `服务端响应非 JSON 格式 (HTTP ${response.status})`);
  }

  if (!response.ok) {
    // 若非登录接口返回 401，说明本地存储的旧 Token 已过期或失效，自动清理本地会话
    if (response.status === 401 && endpoint !== '/auth/login') {
      clearAuthSession();
      window.dispatchEvent(new CustomEvent('auth:expired'));
    }
    throw new ApiError(
      response.status,
      payload?.message || `请求失败 (HTTP ${response.status})`,
      payload
    );
  }

  return payload;
}

// ==================== 具体业务 API 导出 ====================

export const authApi = {
  register: (data) => request('/auth/register', { method: 'POST', body: data }),
  login: (data) => request('/auth/login', { method: 'POST', body: data }),
  getMe: () => request('/auth/me'),
};

export const bookApi = {
  list: (filters) => request('/books', { method: 'GET', query: filters }),
  detail: (id) => request(`/books/${id}`, { method: 'GET' }),
  create: (data) => request('/books', { method: 'POST', body: data }),
  update: (id, data) => request(`/books/${id}`, { method: 'PUT', body: data }),
  remove: (id) => request(`/books/${id}`, { method: 'DELETE' }),
};
