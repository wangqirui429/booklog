-- ============================================================================
-- BookLog 个人书评与阅读记录站 - 核心数据库建表脚本 (SQLite 版)
-- 教学重点：主键自增、唯一约束、外键关联 (1:N)、枚举 CHECK 约束、查询索引
-- ============================================================================

PRAGMA foreign_keys = ON;

-- 1. 用户表 (users)
-- 存储注册账号及加盐哈希后的密码，绝不明文存储密码！
CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    username      TEXT    NOT NULL UNIQUE,             -- 登录用户名（唯一）
    nickname      TEXT    NOT NULL,                    -- 页面展示昵称
    password_hash TEXT    NOT NULL,                    -- 格式: salt:hash (PBKDF2-SHA256)
    created_at    TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
);

-- 2. 书评与阅读记录表 (books)
-- 每条记录归属于一个用户 (user_id -> users.id)，构成经典的 1:N 一对多关系
CREATE TABLE IF NOT EXISTS books (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id       INTEGER NOT NULL,                    -- 发布者用户 ID（权限校验核心字段！）
    title         TEXT    NOT NULL,                    -- 书名
    author        TEXT    NOT NULL,                    -- 书籍作者
    status        TEXT    NOT NULL                     -- 阅读状态：want(想读) / reading(在读) / read(已读)
                  CHECK (status IN ('want', 'reading', 'read')),
    rating        INTEGER                              -- 评分：1~5 星；"想读"状态允许为 NULL
                  CHECK (rating IS NULL OR (rating >= 1 AND rating <= 5)),
    review        TEXT    NOT NULL DEFAULT '',         -- 书评/阅读笔记内容
    created_at    TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at    TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 3. 常用查询索引（加速按用户、按阅读状态、按创建时间倒序筛选）
CREATE INDEX IF NOT EXISTS idx_books_user_id    ON books(user_id);
CREATE INDEX IF NOT EXISTS idx_books_status     ON books(status);
CREATE INDEX IF NOT EXISTS idx_books_created_at ON books(created_at DESC);
