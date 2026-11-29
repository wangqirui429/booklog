/**
 * 密码安全工具模块 (PBKDF2-SHA256 加盐哈希)
 *
 * 【教学要点】
 * 1. 为什么不能明文存密码？一旦数据库泄露（拖库），所有用户密码直接暴露。
 * 2. 为什么不能只用普通 MD5/SHA256？相同密码会产生相同哈希值，攻击者可用“彩虹表”反查。
 * 3. 正确做法：为每个密码生成独立的随机盐值 (Salt)，使用慢哈希算法 (PBKDF2 / bcrypt / Argon2) 迭代计算，
 *    校验时使用恒定时间比较 (timingSafeEqual) 防止时序攻击。
 */
const crypto = require('node:crypto');

const ITERATIONS = 100000;
const KEY_LENGTH = 32;
const DIGEST = 'sha256';

/**
 * 将明文密码加密为 `salt:hash` 格式字符串
 * @param {string} plainPassword
 * @returns {string}
 */
function hashPassword(plainPassword) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto
    .pbkdf2Sync(plainPassword, salt, ITERATIONS, KEY_LENGTH, DIGEST)
    .toString('hex');
  return `${salt}:${hash}`;
}

/**
 * 校验用户输入的明文密码是否与数据库存储的 `salt:hash` 匹配
 * @param {string} plainPassword
 * @param {string} storedPasswordHash
 * @returns {boolean}
 */
function verifyPassword(plainPassword, storedPasswordHash) {
  if (!storedPasswordHash || !storedPasswordHash.includes(':')) {
    return false;
  }
  const [salt, originalHashHex] = storedPasswordHash.split(':');
  const candidateBuffer = crypto.pbkdf2Sync(
    plainPassword,
    salt,
    ITERATIONS,
    KEY_LENGTH,
    DIGEST
  );
  const originalBuffer = Buffer.from(originalHashHex, 'hex');

  if (candidateBuffer.length !== originalBuffer.length) {
    return false;
  }
  return crypto.timingSafeEqual(candidateBuffer, originalBuffer);
}

module.exports = {
  hashPassword,
  verifyPassword,
};
