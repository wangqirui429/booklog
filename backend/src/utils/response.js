/**
 * 统一 HTTP JSON 响应封装
 *
 * 【教学要点】
 * 前后端分离项目应当约定统一的 JSON 包体结构，避免有的接口返回数组、有的返回字符串：
 * {
 *   "code": 200,          // 业务/HTTP 状态码（200/201/400/401/403/404/500）
 *   "message": "操作成功", // 面向前端提示或调试的可读说明
 *   "data": { ... }       // 实际业务载荷（错误时为 null 或字段级错误详情）
 * }
 */

function sendJson(res, httpStatus, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(httpStatus, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

/** 200 OK：查询、登录、更新、删除成功 */
function ok(res, data = null, message = 'ok') {
  sendJson(res, 200, { code: 200, message, data });
}

/** 201 Created：注册新用户、创建新书评记录成功 */
function created(res, data = null, message = '创建成功') {
  sendJson(res, 201, { code: 201, message, data });
}

/** 400/401/403/404/500 统一错误返回 */
function fail(res, statusCode, message, errors = null) {
  const payload = {
    code: statusCode,
    message,
    data: null,
  };
  if (errors) {
    payload.errors = errors;
  }
  sendJson(res, statusCode, payload);
}

module.exports = {
  sendJson,
  ok,
  created,
  fail,
};
