/**
 * BookLog 后端 HTTP 服务启动入口
 */
const http = require('node:http');
const env = require('./config/env');
const createApp = require('./app');

const app = createApp();
const server = http.createServer(app.callback());

server.listen(env.PORT, () => {
  console.log('====================================================');
  console.log(`📚 BookLog 后端 API 服务已启动！`);
  console.log(`👉 接口根地址: http://localhost:${env.PORT}/api`);
  console.log(`👉 健康检查:   http://localhost:${env.PORT}/api/health`);
  console.log(`👉 数据库文件: ${env.DB_PATH}`);
  console.log('====================================================');
});
