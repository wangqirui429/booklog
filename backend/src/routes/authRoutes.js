/**
 * 认证相关路由定义 (/api/auth/...)
 */
const authController = require('../controllers/authController');
const { requireAuth } = require('../middlewares/auth');

function registerAuthRoutes(app) {
  // 用户注册
  app.post('/api/auth/register', authController.register);

  // 用户登录（获取 Bearer Token）
  app.post('/api/auth/login', authController.login);

  // 获取当前登录用户信息（校验 Token 是否有效）
  app.get('/api/auth/me', requireAuth, authController.getMe);
}

module.exports = registerAuthRoutes;
