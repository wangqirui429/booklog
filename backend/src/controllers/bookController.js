/**
 * 书评与阅读记录控制器 (Book Controller)
 *
 * 【核心业务闭环 & 安全边界要点】
 * 1. 新增记录时，`user_id` 必须取自服务端验签后的 `req.user.id`，绝不信任前端请求体传来的 `user_id`！
 * 2. 编辑/删除记录时，必须执行三步检查：
 *    Step 1: ID 参数是否合法 -> 否则 400 Bad Request
 *    Step 2: 目标书评是否存在 -> 否则 404 Not Found
 *    Step 3: `existing.user_id === req.user.id` 是否成立 -> 否则 403 Forbidden（越权拦截！）
 */
const bookModel = require('../models/bookModel');
const { ok, created, fail } = require('../utils/response');

const VALID_STATUSES = ['want', 'reading', 'read'];

/**
 * 解析正整数 ID 参数
 */
function parsePositiveId(rawId) {
  const num = Number(rawId);
  if (!Number.isInteger(num) || num <= 0) {
    return null;
  }
  return num;
}

/**
 * 统一校验并清洗新增/编辑书评表单字段
 */
function validateBookPayload(body) {
  const title = String(body.title || '').trim();
  const author = String(body.author || '').trim();
  const status = String(body.status || '').trim();
  const review = String(body.review ?? '').trim();
  const rawRating = body.rating;

  if (!title) {
    return { error: '书名不能为空' };
  }
  if (title.length > 120) {
    return { error: '书名长度不能超过 120 个字符' };
  }
  if (!author) {
    return { error: '作者不能为空' };
  }
  if (author.length > 80) {
    return { error: '作者长度不能超过 80 个字符' };
  }
  if (!VALID_STATUSES.includes(status)) {
    return { error: '阅读状态不合法，仅支持 want（想读）、reading（在读）、read（已读）' };
  }
  if (review.length > 5000) {
    return { error: '书评内容不能超过 5000 字' };
  }

  // 评分校验：允许空值（针对“想读”或“在读”暂未打分），若填写则必须是 1~5 的整数；“已读”状态要求必填 1~5 星
  let rating = null;
  if (rawRating !== null && rawRating !== undefined && rawRating !== '') {
    const parsedRating = Number(rawRating);
    if (!Number.isInteger(parsedRating) || parsedRating < 1 || parsedRating > 5) {
      return { error: '评分必须是 1 到 5 之间的整数' };
    }
    rating = parsedRating;
  } else if (status === 'read') {
    return { error: '“已读”状态下请为书籍打分（1~5 星）' };
  }

  return {
    value: { title, author, status, rating, review },
  };
}

/**
 * GET /api/books - 查询书评列表（支持 status、keyword、scope=all|mine 筛选）
 */
function listBooks(req, res) {
  const status = String(req.query.status || '').trim();
  const keyword = String(req.query.keyword || '').trim();
  const scope = String(req.query.scope || 'all').trim();

  if (status && !VALID_STATUSES.includes(status)) {
    return fail(res, 400, '阅读状态筛选参数无效，仅支持 want / reading / read');
  }
  if (!['all', 'mine'].includes(scope)) {
    return fail(res, 400, '视角参数 scope 无效，仅支持 all 或 mine');
  }
  if (scope === 'mine' && !req.user) {
    return fail(res, 401, '查看“我的阅读记录”请先登录');
  }

  const filterUserId = scope === 'mine' ? req.user.id : null;
  const viewerUserId = req.user ? req.user.id : null;

  const items = bookModel.findAll({
    userId: filterUserId,
    status,
    keyword,
    viewerUserId,
  });
  const stats = bookModel.getStatusStats(filterUserId);

  return ok(res, { items, stats }, '查询书评列表成功');
}

/**
 * GET /api/books/:id - 查询单条书评详情
 */
function getBookDetail(req, res) {
  const id = parsePositiveId(req.params.id);
  if (!id) {
    return fail(res, 400, '书评 ID 必须是正整数');
  }

  const viewerUserId = req.user ? req.user.id : null;
  const book = bookModel.findById(id, viewerUserId);
  if (!book) {
    return fail(res, 404, `未找到 ID 为 ${id} 的书评记录`);
  }

  return ok(res, book, '获取书评详情成功');
}

/**
 * POST /api/books - 新增书评/阅读记录（需登录）
 */
function createBook(req, res) {
  const { error, value } = validateBookPayload(req.body);
  if (error) {
    return fail(res, 400, error);
  }

  const createdRecord = bookModel.createBook({
    userId: req.user.id,
    ...value,
  });

  return created(res, createdRecord, '新增阅读记录成功');
}

/**
 * PUT /api/books/:id - 编辑更新书评记录（需登录 + 仅限本人！）
 */
function updateBook(req, res) {
  const id = parsePositiveId(req.params.id);
  if (!id) {
    return fail(res, 400, '书评 ID 必须是正整数');
  }

  const existing = bookModel.findById(id, req.user.id);
  if (!existing) {
    return fail(res, 404, `未找到 ID 为 ${id} 的书评记录`);
  }

  // 【关键权限校验】只能修改本人发布的书评
  if (Number(existing.user_id) !== Number(req.user.id)) {
    return fail(res, 403, '无权操作：只能修改本人发布的书评记录');
  }

  const { error, value } = validateBookPayload(req.body);
  if (error) {
    return fail(res, 400, error);
  }

  const updatedRecord = bookModel.updateBook(id, value, req.user.id);
  return ok(res, updatedRecord, '书评更新成功');
}

/**
 * DELETE /api/books/:id - 删除书评记录（需登录 + 仅限本人！）
 */
function deleteBook(req, res) {
  const id = parsePositiveId(req.params.id);
  if (!id) {
    return fail(res, 400, '书评 ID 必须是正整数');
  }

  const existing = bookModel.findById(id, req.user.id);
  if (!existing) {
    return fail(res, 404, `未找到 ID 为 ${id} 的书评记录`);
  }

  // 【关键权限校验】只能删除本人发布的书评
  if (Number(existing.user_id) !== Number(req.user.id)) {
    return fail(res, 403, '无权操作：只能删除本人发布的书评记录');
  }

  bookModel.deleteBook(id);
  return ok(res, { deletedId: id }, '书评已删除');
}

module.exports = {
  listBooks,
  getBookDetail,
  createBook,
  updateBook,
  deleteBook,
};
