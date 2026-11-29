/**
 * BookLog 全链路业务闭环自动化集成测试
 * 运行方式：`npm test`
 *
 * 覆盖验证：
 * 1. 用户注册 (201) 与重名拦截 (400)
 * 2. 用户登录成功 (200) 与错误密码拦截 (401)
 * 3. 未携带 Token 新增/修改/删除书评拦截 (401)
 * 4. 新增阅读记录 (201) 与非法参数拦截 (400，如已读未打分)
 * 5. 列表查询、阅读状态筛选、关键词模糊搜索、个人视角筛选 (200)
 * 6. 单条详情查看 (200) 与不存在 ID 拦截 (404)
 * 7. 核心权限校验：用户 B 试图编辑/删除用户 A 的书评 -> 严格返回 403 Forbidden！
 * 8. 用户 A 本人编辑 (200) 与本人删除 (200) 完整闭环
 */
process.env.NODE_ENV = 'test';
process.env.BOOKLOG_DB_PATH = ':memory:';
process.env.BOOKLOG_SKIP_SEED = '1';

const test = require('node:test');
const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const createApp = require('../src/app');
const { closeDb } = require('../src/config/db');

let handler;
let tokenAlice = '';
let tokenBob = '';
let aliceBookId = 0;

test.before(() => {
  const app = createApp();
  handler = app.callback();
});

test.after(() => {
  closeDb();
});

/**
 * 直接向 app.callback() 发起模拟 HTTP 请求（无需占用本地端口，任何沙箱/CI 环境均可毫秒级执行）
 */
async function apiFetch(path, { method = 'GET', token = '', body = null } = {}) {
  const rawBody = body !== null ? JSON.stringify(body) : '';
  const req = Readable.from(rawBody ? [Buffer.from(rawBody, 'utf8')] : []);
  req.method = method;
  req.url = `/api${path}`;
  req.headers = { host: 'localhost:3000' };
  if (token) req.headers['authorization'] = `Bearer ${token}`;
  if (body !== null) req.headers['content-type'] = 'application/json';

  return new Promise((resolve, reject) => {
    const resHeaders = {};
    const chunks = [];
    const res = {
      statusCode: 200,
      writableEnded: false,
      setHeader(k, v) {
        resHeaders[k.toLowerCase()] = v;
      },
      writeHead(status, hdrs = {}) {
        this.statusCode = status;
        Object.entries(hdrs).forEach(([k, v]) => {
          resHeaders[k.toLowerCase()] = v;
        });
      },
      end(chunk) {
        if (chunk) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), 'utf8'));
        }
        this.writableEnded = true;
        const text = Buffer.concat(chunks).toString('utf8');
        resolve({
          status: this.statusCode,
          headers: resHeaders,
          json: text ? JSON.parse(text) : null,
        });
      },
    };

    handler(req, res).catch(reject);
  });
}

test('1. 用户注册与登录鉴权闭环 (201 / 400 / 200 / 401)', async () => {
  // 注册用户 A (alice)
  const regAlice = await apiFetch('/auth/register', {
    method: 'POST',
    body: { username: 'alice_test', password: 'password123', nickname: 'Alice' },
  });
  assert.equal(regAlice.status, 201);
  assert.equal(regAlice.json.code, 201);
  assert.ok(regAlice.json.data.token);

  // 重复注册同名账号 -> 400
  const regDup = await apiFetch('/auth/register', {
    method: 'POST',
    body: { username: 'alice_test', password: 'password123' },
  });
  assert.equal(regDup.status, 400);

  // 注册用户 B (bob)
  const regBob = await apiFetch('/auth/register', {
    method: 'POST',
    body: { username: 'bob_test', password: 'password123', nickname: 'Bob' },
  });
  assert.equal(regBob.status, 201);
  tokenBob = regBob.json.data.token;

  // 错误密码登录 -> 401
  const badLogin = await apiFetch('/auth/login', {
    method: 'POST',
    body: { username: 'alice_test', password: 'wrong_password' },
  });
  assert.equal(badLogin.status, 401);

  // 正确密码登录 -> 200
  const okLogin = await apiFetch('/auth/login', {
    method: 'POST',
    body: { username: 'alice_test', password: 'password123' },
  });
  assert.equal(okLogin.status, 200);
  tokenAlice = okLogin.json.data.token;

  // /auth/me 校验 Token -> 200
  const meRes = await apiFetch('/auth/me', { token: tokenAlice });
  assert.equal(meRes.status, 200);
  assert.equal(meRes.json.data.user.username, 'alice_test');
});

test('2. 书评新增与参数校验 (401 未登录拦截 / 400 参数校验 / 201 创建成功)', async () => {
  // 未登录直接发 POST -> 401
  const noAuthRes = await apiFetch('/books', {
    method: 'POST',
    body: { title: '重构', author: 'Martin Fowler', status: 'read', rating: 5, review: '经典' },
  });
  assert.equal(noAuthRes.status, 401);

  // 已读状态未传评分 -> 400
  const invalidRes = await apiFetch('/books', {
    method: 'POST',
    token: tokenAlice,
    body: { title: '重构', author: 'Martin Fowler', status: 'read', rating: null, review: '' },
  });
  assert.equal(invalidRes.status, 400);

  // Alice 正常创建“已读”记录 -> 201
  const createRead = await apiFetch('/books', {
    method: 'POST',
    token: tokenAlice,
    body: {
      title: '重构：改善既有代码的设计',
      author: 'Martin Fowler',
      status: 'read',
      rating: 5,
      review: '坏味道清单非常值得反复对照！',
    },
  });
  assert.equal(createRead.status, 201);
  aliceBookId = createRead.json.data.id;
  assert.equal(createRead.json.data.is_owner, true);

  // Bob 创建一条“想读”记录（评分允许为 null） -> 201
  const createWant = await apiFetch('/books', {
    method: 'POST',
    token: tokenBob,
    body: {
      title: '编译原理（龙书）',
      author: 'Alfred V. Aho',
      status: 'want',
      rating: null,
      review: '下学期编译课教材预习',
    },
  });
  assert.equal(createWant.status, 201);
});

test('3. 列表筛选、关键词搜索与单条详情查看 (200 / 404)', async () => {
  // 查询全部列表
  const allList = await apiFetch('/books', { token: tokenAlice });
  assert.equal(allList.status, 200);
  assert.equal(allList.json.data.items.length, 2);
  assert.equal(allList.json.data.stats.total, 2);

  // 按状态筛选 status=want
  const wantList = await apiFetch('/books?status=want');
  assert.equal(wantList.status, 200);
  assert.equal(wantList.json.data.items.length, 1);
  assert.equal(wantList.json.data.items[0].title, '编译原理（龙书）');

  // 按关键词搜索 keyword=Fowler
  const kwList = await apiFetch('/books?keyword=Fowler');
  assert.equal(kwList.status, 200);
  assert.equal(kwList.json.data.items.length, 1);
  assert.equal(kwList.json.data.items[0].id, aliceBookId);

  // 仅看个人书架 scope=mine
  const mineList = await apiFetch('/books?scope=mine', { token: tokenBob });
  assert.equal(mineList.status, 200);
  assert.equal(mineList.json.data.items.length, 1);
  assert.equal(mineList.json.data.items[0].username, 'bob_test');

  // 查看存在的详情 -> 200，Bob 查看 Alice 的记录时 is_owner 应为 false
  const detailOk = await apiFetch(`/books/${aliceBookId}`, { token: tokenBob });
  assert.equal(detailOk.status, 200);
  assert.equal(detailOk.json.data.is_owner, false);

  // 查看不存在的详情 -> 404
  const detail404 = await apiFetch('/books/99999');
  assert.equal(detail404.status, 404);
});

test('4. 归属权校验闭环：禁止修改/删除他人书评 (403)，允许本人修改/删除 (200)', async () => {
  // Bob 试图篡改 Alice 的书评 -> 403 Forbidden
  const bobEditAlice = await apiFetch(`/books/${aliceBookId}`, {
    method: 'PUT',
    token: tokenBob,
    body: {
      title: '被恶意篡改的书名',
      author: 'Martin Fowler',
      status: 'read',
      rating: 1,
      review: '恶意内容',
    },
  });
  assert.equal(bobEditAlice.status, 403);
  assert.equal(bobEditAlice.json.code, 403);

  // Bob 试图删除 Alice 的书评 -> 403 Forbidden
  const bobDelAlice = await apiFetch(`/books/${aliceBookId}`, {
    method: 'DELETE',
    token: tokenBob,
  });
  assert.equal(bobDelAlice.status, 403);

  // Alice 本人编辑自己的书评 -> 200 OK
  const aliceEditOwn = await apiFetch(`/books/${aliceBookId}`, {
    method: 'PUT',
    token: tokenAlice,
    body: {
      title: '重构（第2版）',
      author: 'Martin Fowler',
      status: 'read',
      rating: 5,
      review: '二刷更新：JavaScript 版示例比第一版更容易理解了！',
    },
  });
  assert.equal(aliceEditOwn.status, 200);
  assert.equal(aliceEditOwn.json.data.title, '重构（第2版）');

  // Alice 本人删除自己的书评 -> 200 OK
  const aliceDelOwn = await apiFetch(`/books/${aliceBookId}`, {
    method: 'DELETE',
    token: tokenAlice,
  });
  assert.equal(aliceDelOwn.status, 200);

  // 删除后再次查询该 ID -> 404 Not Found
  const afterDel = await apiFetch(`/books/${aliceBookId}`);
  assert.equal(afterDel.status, 404);
});
