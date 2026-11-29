/**
 * 书评与阅读记录数据访问层 (DAO / Model)
 *
 * 【教学要点】
 * 1. 使用 LEFT JOIN / INNER JOIN 关联 `users` 表，一次查询同时拿到书评内容与发布者昵称。
 * 2. 动态拼接多条件筛选（阅读状态 status + 关键词 keyword + 归属范围 userId）时，
 *    条件拼接在数组中，用户输入值始终放入 `params` 参数数组绑定，兼顾灵活性与防注入安全。
 */
const { getDb } = require('../config/db');

/**
 * 将数据库行格式化并补充 `is_owner` 布尔标识
 */
function formatBookRow(row, currentUserId = null) {
  if (!row) return null;
  return {
    id: row.id,
    user_id: row.user_id,
    username: row.username,
    nickname: row.nickname,
    title: row.title,
    author: row.author,
    status: row.status,
    rating: row.rating,
    review: row.review,
    created_at: row.created_at,
    updated_at: row.updated_at,
    is_owner: currentUserId !== null && Number(row.user_id) === Number(currentUserId),
  };
}

/**
 * 查询书评列表（支持按用户归属、阅读状态、书名/作者/书评关键词组合筛选）
 * @param {{ userId?: number|null, status?: string, keyword?: string, viewerUserId?: number|null }} filters
 */
function findAll({ userId = null, status = '', keyword = '', viewerUserId = null }) {
  const db = getDb();
  const conditions = [];
  const params = [];

  if (userId !== null) {
    conditions.push('b.user_id = ?');
    params.push(userId);
  }

  if (status) {
    conditions.push('b.status = ?');
    params.push(status);
  }

  if (keyword) {
    conditions.push('(b.title LIKE ? OR b.author LIKE ? OR b.review LIKE ?)');
    const likePattern = `%${keyword}%`;
    params.push(likePattern, likePattern, likePattern);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const sql = `
    SELECT
      b.id, b.user_id, b.title, b.author, b.status, b.rating, b.review,
      b.created_at, b.updated_at,
      u.username, u.nickname
    FROM books b
    INNER JOIN users u ON b.user_id = u.id
    ${whereClause}
    ORDER BY b.updated_at DESC, b.id DESC
  `;

  const rows = db.prepare(sql).all(...params);
  return rows.map((row) => formatBookRow(row, viewerUserId));
}

/**
 * 统计指定视角（全站或某用户）下各阅读状态的数量，用于前端顶部统计卡片展示
 * @param {number|null} userId
 */
function getStatusStats(userId = null) {
  const db = getDb();
  const whereClause = userId !== null ? 'WHERE user_id = ?' : '';
  const params = userId !== null ? [userId] : [];

  const rows = db
    .prepare(`SELECT status, COUNT(*) AS count FROM books ${whereClause} GROUP BY status`)
    .all(...params);

  const stats = { total: 0, want: 0, reading: 0, read: 0 };
  for (const r of rows) {
    if (r.status in stats) {
      stats[r.status] = Number(r.count);
      stats.total += Number(r.count);
    }
  }
  return stats;
}

/**
 * 根据主键 ID 查询单条书评详情
 * @param {number} id
 * @param {number|null} [viewerUserId]
 */
function findById(id, viewerUserId = null) {
  const db = getDb();
  const row = db
    .prepare(`
      SELECT
        b.id, b.user_id, b.title, b.author, b.status, b.rating, b.review,
        b.created_at, b.updated_at,
        u.username, u.nickname
      FROM books b
      INNER JOIN users u ON b.user_id = u.id
      WHERE b.id = ?
    `)
    .get(id);

  return formatBookRow(row, viewerUserId);
}

/**
 * 新增书评记录
 */
function createBook({ userId, title, author, status, rating, review }) {
  const db = getDb();
  const result = db
    .prepare(`
      INSERT INTO books (user_id, title, author, status, rating, review)
      VALUES (?, ?, ?, ?, ?, ?)
    `)
    .run(userId, title, author, status, rating, review);

  return findById(Number(result.lastInsertRowid), userId);
}

/**
 * 更新书评记录
 */
function updateBook(id, { title, author, status, rating, review }, viewerUserId) {
  const db = getDb();
  db.prepare(`
    UPDATE books
    SET title = ?,
        author = ?,
        status = ?,
        rating = ?,
        review = ?,
        updated_at = datetime('now', 'localtime')
    WHERE id = ?
  `).run(title, author, status, rating, review, id);

  return findById(id, viewerUserId);
}

/**
 * 根据 ID 删除书评记录
 */
function deleteBook(id) {
  const db = getDb();
  const result = db.prepare('DELETE FROM books WHERE id = ?').run(id);
  return result.changes > 0;
}

module.exports = {
  findAll,
  getStatusStats,
  findById,
  createBook,
  updateBook,
  deleteBook,
};
