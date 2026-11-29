/**
 * 前端本地鉴权状态管理 (Token & User Storage)
 *
 * 【教学要点】
 * 登录成功后，后端返回 JWT Token 与用户基本信息；
 * 前端将其保存在 localStorage 中，每次请求需认证接口时放入 `Authorization: Bearer <token>` 请求头。
 */
const TOKEN_KEY = 'booklog_auth_token';
const USER_KEY = 'booklog_auth_user';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function getCurrentUser() {
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function saveAuthSession(token, user) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearAuthSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}
