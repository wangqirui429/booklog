-- ============================================================================
-- BookLog 扩展参考：MySQL 8.0+ 与 PostgreSQL 15+ 等价建表语句
-- 当你学完 SQLite 本地版本、准备将项目迁移到生产级关系型数据库时，可直接使用以下脚本
-- ============================================================================

/* ======================== [方案 A] MySQL 8.0+ ========================

CREATE DATABASE IF NOT EXISTS booklog DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE booklog;

CREATE TABLE users (
    id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    username      VARCHAR(32)  NOT NULL UNIQUE COMMENT '登录用户名',
    nickname      VARCHAR(50)  NOT NULL COMMENT '显示昵称',
    password_hash VARCHAR(255) NOT NULL COMMENT 'PBKDF2/Bcrypt 密码哈希',
    created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE books (
    id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id       BIGINT UNSIGNED NOT NULL COMMENT '归属用户ID',
    title         VARCHAR(120) NOT NULL COMMENT '书名',
    author        VARCHAR(80)  NOT NULL COMMENT '作者',
    status        ENUM('want', 'reading', 'read') NOT NULL DEFAULT 'want' COMMENT '阅读状态',
    rating        TINYINT UNSIGNED NULL COMMENT '评分 1-5，想读可为空',
    review        TEXT         NOT NULL COMMENT '书评内容',
    created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT chk_books_rating CHECK (rating IS NULL OR (rating BETWEEN 1 AND 5)),
    CONSTRAINT fk_books_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_books_user_id (user_id),
    INDEX idx_books_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

*/

/* ====================== [方案 B] PostgreSQL 15+ ======================

CREATE TABLE users (
    id            BIGSERIAL PRIMARY KEY,
    username      VARCHAR(32)  NOT NULL UNIQUE,
    nickname      VARCHAR(50)  NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE books (
    id            BIGSERIAL PRIMARY KEY,
    user_id       BIGINT       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title         VARCHAR(120) NOT NULL,
    author        VARCHAR(80)  NOT NULL,
    status        VARCHAR(16)  NOT NULL CHECK (status IN ('want', 'reading', 'read')),
    rating        SMALLINT     NULL CHECK (rating IS NULL OR (rating BETWEEN 1 AND 5)),
    review        TEXT         NOT NULL DEFAULT '',
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_books_user_id ON books(user_id);
CREATE INDEX idx_books_status  ON books(status);

*/
