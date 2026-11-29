/**
 * 数据库连接与初始化模块（默认基于 Node.js 内置 node:sqlite）
 *
 * 【教学要点】
 * 1. SQLite 默认关闭外键级联检查，每次建立连接必须显式执行 `PRAGMA foreign_keys = ON;`
 * 2. 首次启动自动执行 `backend/db/schema.sql` 建表，并注入两套教学演示账号（alice / bob），
 *    方便同学一启动就能体验“多用户视角 + 403 越权修改拦截”！
 * 3. 若需切换至 MySQL（如 mysql2）或 PostgreSQL（如 pg），只需保持 `models/` 层的函数签名不变，
 *    将本文件的连接实例替换为连接池，参考 `backend/db/schema.mysql.postgres.sql`。
 */
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const env = require('./env');
const { hashPassword } = require('../utils/password');

let dbInstance = null;

function getDb() {
  if (dbInstance) {
    return dbInstance;
  }

  if (env.DB_PATH !== ':memory:') {
    const dir = path.dirname(env.DB_PATH);
    fs.mkdirSync(dir, { recursive: true });
  }

  dbInstance = new DatabaseSync(env.DB_PATH);
  dbInstance.exec('PRAGMA foreign_keys = ON;');
  dbInstance.exec('PRAGMA journal_mode = WAL;');

  // 执行建表 DDL
  const schemaPath = path.resolve(__dirname, '../../db/schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  dbInstance.exec(schemaSql);

  // 非测试跳过模式下，若为空库则自动写入初始教学数据
  if (process.env.BOOKLOG_SKIP_SEED !== '1') {
    seedInitialDataIfEmpty(dbInstance);
  }

  return dbInstance;
}

/**
 * 当 users 表为空时，预置 2 个演示用户与 5 条经典计算机书籍书评
 */
function seedInitialDataIfEmpty(db) {
  const row = db.prepare('SELECT COUNT(*) AS count FROM users').get();
  if (row && row.count > 0) {
    return;
  }

  const insertUser = db.prepare(
    'INSERT INTO users (username, nickname, password_hash) VALUES (?, ?, ?)'
  );
  const aliceRes = insertUser.run('alice', '林小满（大二软工）', hashPassword('123456'));
  const bobRes = insertUser.run('bob', '周明轩（算法社）', hashPassword('123456'));

  const aliceId = Number(aliceRes.lastInsertRowid);
  const bobId = Number(bobRes.lastInsertRowid);

  const insertBook = db.prepare(`
    INSERT INTO books (user_id, title, author, status, rating, review, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const seedBooks = [
    [
      aliceId,
      '代码整洁之道（Clean Code）',
      'Robert C. Martin',
      'read',
      5,
      '读完前五章对自己写的课程大作业羞愧难当。有意义的命名、单一职责的小函数、用异常代替错误码，对我们重构 CRUD 项目特别实用！',
      '2026-11-20 20:15:00',
      '2026-11-20 20:15:00',
    ],
    [
      aliceId,
      '设计数据密集型应用（DDIA）',
      'Martin Kleppmann',
      'reading',
      5,
      '正在啃第三章存储引擎（B-Tree 与 LSM-Tree 对比），终于把数据库原理课上的索引知识跟真实工程连起来了。',
      '2026-11-24 21:30:00',
      '2026-11-25 19:00:00',
    ],
    [
      aliceId,
      '人月神话',
      'Frederick P. Brooks Jr.',
      'want',
      null,
      '软件工程导论老师强烈推荐，“向进度落后的项目中增加人手，只会使进度更加落后”，准备寒假精读。',
      '2026-11-26 10:00:00',
      '2026-11-26 10:00:00',
    ],
    [
      bobId,
      '深入理解计算机系统（CSAPP）',
      'Randal E. Bryant / David R. O’Hallaron',
      'read',
      5,
      '神作名不虚传！配合 Bomb Lab 和 Malloc Lab 做下来，对指针、栈帧、虚拟内存和系统调用的理解彻底通透了。',
      '2026-11-22 18:40:00',
      '2026-11-22 18:40:00',
    ],
    [
      bobId,
      '图解 HTTP',
      '上野宣',
      'read',
      4,
      '半天就能翻完的入门小册子，用来理解 RESTful 状态码（200/201/400/401/403/404）、请求头和 Cookie/Token 非常直观。',
      '2026-11-27 15:20:00',
      '2026-11-27 15:20:00',
    ],
  ];

  for (const item of seedBooks) {
    insertBook.run(...item);
  }
}

function closeDb() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

module.exports = {
  getDb,
  closeDb,
  seedInitialDataIfEmpty,
};
