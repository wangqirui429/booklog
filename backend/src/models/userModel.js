/**
 * 用户数据访问层 (DAO / Model)
 *
 * 【教学要点】
 * 1. 所有 SQL 均使用 `?` 参数化占位符（Prepared Statement），彻底杜绝 SQL 注入攻击。
 * 2. 对外返回用户信息时注意剔除 `password_hash` 字段（仅登录校验内部方法按需读取）。
 */
const { getDb } = require('../config/db');

/**
 * 根据用户名查询完整用户记录（含 password_hash，仅供登录校验使用）
 * @param {string} username
 */
function findByUsernameWithPassword(username) {
  const db = getDb();
  return (
    db
      .prepare(
        'SELECT id, username, nickname, password_hash, created_at FROM users WHERE username = ?'
      )
      .get(username) || null
  );
}

/**
 * 根据用户 ID 查询脱敏后的公开信息
 * @param {number} id
 */
function findById(id) {
  const db = getDb();
  return (
    db
      .prepare('SELECT id, username, nickname, created_at FROM users WHERE id = ?')
      .get(id) || null
  );
}

/**
 * 创建新用户并返回脱敏后的用户对象
 * @param {{ username: string, nickname: string, passwordHash: string }} params
 */
function createUser({ username, nickname, passwordHash }) {
  const db = getDb();
  const result = db
    .prepare('INSERT INTO users (username, nickname, password_hash) VALUES (?, ?, ?)')
    .run(username, nickname, passwordHash);

  return findById(Number(result.lastInsertRowid));
}

module.exports = {
  findByUsernameWithPassword,
  findById,
  createUser,
};
