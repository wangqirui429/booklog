/**
 * 登录鉴权中间件 (Token 认证)
 *
 * 【教学要点：区分 401 与 403】
 * - 401 Unauthorized（未认证）：客户端没带 Token、Token 格式不对或已过期 -> “我不知道你是谁，请先登录”
 * - 403 Forbidden（无权限）：Token 有效，我知道你是 Bob，但你想改 Alice 的书评 -> “我知道你是谁，但你没权改这条数据”
 *   （403 校验位于 bookController.js 的业务层，因为需要先查出目标书评属于谁）
 */
const { verifyToken } = require('../utils/token');
const { fail } = require('../utils/response');
const userModel = require('../models/userModel');

/**
 * 从请求头提取 Bearer Token：`Authorization: Bearer <token>`
 */
function extractBearerToken(req) {
  const authHeader = req.headers['authorization'] || '';
  if (!authHeader.startsWith('Bearer ')) {
    return null;
  }
  return authHeader.slice(7).trim();
}

/**
 * 强制鉴权中间件：未登录或 Token 失效直接拦截并返回 401
 */
function requireAuth(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    return fail(res, 401, '未登录或缺少 Authorization Bearer Token，请先登录');
  }

  try {
    const payload = verifyToken(token);
    // 二次确认用户仍存在于数据库中（防止删库重建后旧 Token 指向幽灵用户触发外键报错）
    const currentUser = userModel.findById(payload.id);
    if (!currentUser) {
      return fail(res, 401, '当前登录账号不存在或已失效，请重新登录');
    }
    req.user = currentUser;
    return next();
  } catch (err) {
    return fail(res, 401, err.message || '登录凭证无效，请重新登录');
  }
}

/**
 * 可选鉴权中间件：用于公开可读但登录态下需标记 `is_owner` 的查询接口
 * - 若未带 Token：放行，`req.user = null`
 * - 若带了合法 Token：解析出 `req.user`
 * - 若显式带了损坏/过期的 Token：返回 401 提示前端清理失效状态
 */
function optionalAuth(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    req.user = null;
    return next();
  }

  try {
    const payload = verifyToken(token);
    req.user = userModel.findById(payload.id) || null;
    return next();
  } catch (err) {
    return fail(res, 401, err.message || '登录凭证已失效，请重新登录');
  }
}

module.exports = {
  requireAuth,
  optionalAuth,
};
