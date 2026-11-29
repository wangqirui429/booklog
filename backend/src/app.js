/**
 * 后端应用装配入口（将路由、中间件与 HTTP Server 解耦，方便单元测试直接引用）
 */
const MiniApp = require('./lib/router');
const corsMiddleware = require('./middlewares/cors');
const { ok } = require('./utils/response');
const { getDb } = require('./config/db');
const registerAuthRoutes = require('./routes/authRoutes');
const registerBookRoutes = require('./routes/bookRoutes');

function createApp() {
  // 确保数据库建表与初始化已完成
  getDb();

  const app = new MiniApp();

  // 1. 挂载全局跨域与请求日志中间件
  app.use(corsMiddleware);
  app.use(async (req, res, next) => {
    const start = Date.now();
    await next();
    if (process.env.NODE_ENV !== 'test') {
      const ms = Date.now() - start;
      console.log(`[API] ${req.method} ${req.url} -> ${res.statusCode} (${ms}ms)`);
    }
  });

  // 2. 健康检查接口（用于联调排错时快速确认后端是否存活）
  app.get('/api/health', (req, res) => {
    ok(res, { service: 'booklog-backend', status: 'healthy' }, '后端服务运行正常');
  });

  // 3. 挂载业务路由模块
  registerAuthRoutes(app);
  registerBookRoutes(app);

  return app;
}

module.exports = createApp;
