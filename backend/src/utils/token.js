/**
 * 轻量标准 JWT (JSON Web Token, HS256) 签发与验签模块
 *
 * 【教学要点】
 * JWT 由三段 Base64URL 字符串通过 `.` 拼接而成：`Header.Payload.Signature`
 * - Header: 声明签名算法（HS256）和类型（JWT）
 * - Payload: 存放非敏感身份信息（如 sub/id, username, exp 过期时间戳）——注意 Payload 只是编码不是加密！
 * - Signature: 使用服务端私密密钥对前两段做 HMAC-SHA256 签名，防止客户端篡改身份（例如把 user_id=2 改成 1）
 */
const crypto = require('node:crypto');
const env = require('../config/env');

function base64UrlEncode(input) {
  const str = typeof input === 'string' ? input : JSON.stringify(input);
  return Buffer.from(str, 'utf8').toString('base64url');
}

function base64UrlDecodeToJson(segment) {
  const jsonStr = Buffer.from(segment, 'base64url').toString('utf8');
  return JSON.parse(jsonStr);
}

function signHmacSha256(data, secret) {
  return crypto.createHmac('sha256', secret).update(data).digest('base64url');
}

/**
 * 签发登录 Token
 * @param {{ id: number, username: string, nickname: string }} user
 * @param {number} [expiresInSeconds]
 * @returns {string}
 */
function signToken(user, expiresInSeconds = env.TOKEN_EXPIRES_IN) {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = { alg: 'HS256', typ: 'JWT' };
  const payload = {
    id: user.id,
    username: user.username,
    nickname: user.nickname,
    iat: nowSec,
    exp: nowSec + expiresInSeconds,
  };

  const encodedHeader = base64UrlEncode(header);
  const encodedPayload = base64UrlEncode(payload);
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const signature = signHmacSha256(signingInput, env.TOKEN_SECRET);

  return `${signingInput}.${signature}`;
}

/**
 * 校验并解析 Token；若被篡改、格式错误或已过期则抛出带原因的异常
 * @param {string} token
 * @returns {{ id: number, username: string, nickname: string, iat: number, exp: number }}
 */
function verifyToken(token) {
  if (!token || typeof token !== 'string') {
    throw new Error('缺少登录凭证 Token');
  }

  const parts = token.trim().split('.');
  if (parts.length !== 3) {
    throw new Error('Token 格式非法');
  }

  const [encodedHeader, encodedPayload, providedSignature] = parts;
  const expectedSignature = signHmacSha256(
    `${encodedHeader}.${encodedPayload}`,
    env.TOKEN_SECRET
  );

  // 恒定时间比对签名，防止伪造
  const sigBufA = Buffer.from(providedSignature);
  const sigBufB = Buffer.from(expectedSignature);
  if (sigBufA.length !== sigBufB.length || !crypto.timingSafeEqual(sigBufA, sigBufB)) {
    throw new Error('Token 签名无效或已被篡改');
  }

  let payload;
  try {
    payload = base64UrlDecodeToJson(encodedPayload);
  } catch {
    throw new Error('Token 载荷解析失败');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('登录状态已过期，请重新登录');
  }

  return payload;
}

module.exports = {
  signToken,
  verifyToken,
};
