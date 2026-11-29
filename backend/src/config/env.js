/**
 * 后端全局配置中心
 * 支持通过环境变量覆盖默认配置，方便本地开发、自动化测试与生产部署切换
 */
const path = require('node:path');

module.exports = {
  // 后端服务监听端口
  PORT: Number(process.env.PORT || 3000),

  // SQLite 数据库文件路径（测试环境可传入 :memory: 或独立临时文件）
  DB_PATH:
    process.env.BOOKLOG_DB_PATH ||
    path.resolve(__dirname, '../../data/booklog.db'),

  // Token 签名密钥（生产环境务必通过环境变量注入强随机字符串！）
  TOKEN_SECRET:
    process.env.BOOKLOG_TOKEN_SECRET || 'booklog-se-teaching-secret-key-2026',

  // Token 有效期：默认 7 天（单位：秒）
  TOKEN_EXPIRES_IN: Number(process.env.BOOKLOG_TOKEN_EXPIRES_IN || 7 * 24 * 3600),

  // 允许跨域的前端源（开发态默认允许任意本地端口访问）
  CORS_ORIGIN: process.env.BOOKLOG_CORS_ORIGIN || '*',
};
