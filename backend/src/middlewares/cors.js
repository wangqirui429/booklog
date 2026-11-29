/**
 * CORS 跨域资源共享中间件
 *
 * 【教学要点】
 * 当前端运行在 http://localhost:5173，后端运行在 http://localhost:3000 时，
 * 因“协议 + 域名 + 端口”中的端口不同，浏览器同源策略会拦截请求；
 * 且当请求携带 `Authorization` 头或使用 `PUT` / `DELETE` 方法时，浏览器会先发送 `OPTIONS` 预检请求。
 */
const env = require('../config/env');

function corsMiddleware(req, res, next) {
  res.setHeader('Access-Control-Allow-Origin', env.CORS_ORIGIN);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Max-Age', '86400');

  // 处理浏览器的 OPTIONS 预检请求，直接返回 204 No Content
  if (req.method.toUpperCase() === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  return next();
}

module.exports = corsMiddleware;
