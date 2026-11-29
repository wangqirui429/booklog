/**
 * 认证控制器 (Auth Controller)
 * 负责处理：用户注册、用户登录、获取当前登录用户信息
 */
const userModel = require('../models/userModel');
const { hashPassword, verifyPassword } = require('../utils/password');
const { signToken } = require('../utils/token');
const { ok, created, fail } = require('../utils/response');

const USERNAME_REGEX = /^[a-zA-Z0-9_]{3,20}$/;

/**
 * POST /api/auth/register - 用户注册
 */
function register(req, res) {
  const username = String(req.body.username || '').trim();
  const password = String(req.body.password || '');
  const nickname = String(req.body.nickname || '').trim() || username;

  if (!USERNAME_REGEX.test(username)) {
    return fail(res, 400, '用户名需由 3~20 位字母、数字或下划线组成');
  }
  if (password.length < 6 || password.length > 32) {
    return fail(res, 400, '密码长度需在 6~32 位之间');
  }
  if (nickname.length > 30) {
    return fail(res, 400, '昵称长度不能超过 30 个字符');
  }

  const existing = userModel.findByUsernameWithPassword(username);
  if (existing) {
    return fail(res, 400, `用户名 "${username}" 已被注册，请换一个试试`);
  }

  const passwordHash = hashPassword(password);
  const newUser = userModel.createUser({ username, nickname, passwordHash });
  const token = signToken(newUser);

  return created(
    res,
    { token, user: newUser },
    '注册成功，已自动为您登录'
  );
}

/**
 * POST /api/auth/login - 用户登录
 */
function login(req, res) {
  const username = String(req.body.username || '').trim();
  const password = String(req.body.password || '');

  if (!username || !password) {
    return fail(res, 400, '请输入用户名和密码');
  }

  const userWithPwd = userModel.findByUsernameWithPassword(username);
  // 安全提示：统一提示“用户名或密码错误”，避免攻击者通过提示差异枚举系统内已存在的账号
  if (!userWithPwd || !verifyPassword(password, userWithPwd.password_hash)) {
    return fail(res, 401, '用户名或密码错误');
  }

  const safeUser = {
    id: userWithPwd.id,
    username: userWithPwd.username,
    nickname: userWithPwd.nickname,
    created_at: userWithPwd.created_at,
  };
  const token = signToken(safeUser);

  return ok(res, { token, user: safeUser }, '登录成功');
}

/**
 * GET /api/auth/me - 获取当前 Token 对应的登录用户信息
 */
function getMe(req, res) {
  return ok(res, { user: req.user }, '获取当前用户信息成功');
}

module.exports = {
  register,
  login,
  getMe,
};
