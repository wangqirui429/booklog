/**
 * 书评与阅读记录路由定义 (/api/books/...)
 */
const bookController = require('../controllers/bookController');
const { requireAuth, optionalAuth } = require('../middlewares/auth');

function registerBookRoutes(app) {
  // 列表查询（公开可访问，带 Token 时可查 scope=mine 并标记 is_owner）
  app.get('/api/books', optionalAuth, bookController.listBooks);

  // 单条详情查询
  app.get('/api/books/:id', optionalAuth, bookController.getBookDetail);

  // 新增书评记录（必须登录）
  app.post('/api/books', requireAuth, bookController.createBook);

  // 编辑书评记录（必须登录 + 控制器内校验资源归属权）
  app.put('/api/books/:id', requireAuth, bookController.updateBook);

  // 删除书评记录（必须登录 + 控制器内校验资源归属权）
  app.delete('/api/books/:id', requireAuth, bookController.deleteBook);
}

module.exports = registerBookRoutes;
