# 🧭 BookLog 源码精读与联调排错指南 (`LEARNING_GUIDE.md`)

这份指南专为大二软件工程同学编写。建议你在编辑器中一边打开对应源码文件，一边打开浏览器的 **开发者工具（F12 → Network / Console / Application）**，按下面五个模块循序渐进地拆解整个全栈闭环。

---

## 模块一：数据库表设计（从业务需求到关系模型）

### 📍 关键代码定位
- SQLite 建表 DDL：`backend/db/schema.sql`
- MySQL / PostgreSQL 迁移对照：`backend/db/schema.mysql.postgres.sql`
- 连接初始化与种子数据：`backend/src/config/db.js`
- 参数化 SQL 数据访问层：`backend/src/models/userModel.js`、`backend/src/models/bookModel.js`

### 🔍 核心设计拆解
1. **为什么拆成 `users` 和 `books` 两张表，而不是把用户名直接存在 `books` 表里？**
   - 这就是数据库范式（消除数据冗余与更新异常）的典型应用！如果把 `nickname` 写死在每条书评里，一旦用户将来改昵称，就得全表更新成百上千条书评；而通过 `books.user_id -> users.id` 外键关联，查询时在 `bookModel.js` 中用一句 `INNER JOIN users u ON b.user_id = u.id` 即可实时拿到最新昵称。
2. **用数据库约束兜底脏数据（`CHECK` 与 `FOREIGN KEY`）**：
   - 在 `backend/db/schema.sql` 中，`status` 字段定义了 `CHECK (status IN ('want', 'reading', 'read'))`，`rating` 定义了 `CHECK (rating IS NULL OR (rating >= 1 AND rating <= 5))`。即使后端某处代码粗心漏了校验，数据库也会拒绝写入非法状态或 99 星这种脏数据。
   - **SQLite 必踩坑细节**：SQLite 默认不开启外键约束！观察 `backend/src/config/db.js` 中的 `dbInstance.exec('PRAGMA foreign_keys = ON;')`——漏掉这一行，外键级联删除就会静默失效。
3. **如何彻底防止 SQL 注入？**
   - 阅读 `backend/src/models/bookModel.js` 的 `findAll()`：哪怕是动态多条件筛选（`status` + `keyword`），我们也绝不写 `` `WHERE title LIKE '%${keyword}%'` ``，而是拼接占位符 `b.title LIKE ?`，再将 `` `%${keyword}%` `` 放入 `params` 数组交给 `db.prepare(sql).all(...params)` 预编译绑定。

---

## 模块二：接口设计（RESTful 规范与统一契约）

### 📍 关键代码定位
- 路由定义层：`backend/src/routes/authRoutes.js`、`backend/src/routes/bookRoutes.js`
- 控制器校验与状态码决策：`backend/src/controllers/authController.js`、`backend/src/controllers/bookController.js`
- 统一 JSON 响应工具：`backend/src/utils/response.js`
- 极简路由引擎原理：`backend/src/lib/router.js`

### 🔍 核心设计拆解
1. **RESTful 风格的“名词路径 + HTTP 动词”**：
   - 新手常把接口起名叫 `/api/addBook`、`/api/deleteBookById`、`/api/getBookList`。
   - 对照 `backend/src/routes/bookRoutes.js`：资源路径统一围绕名词复数 `/api/books` 和 `/api/books/:id`，通过 HTTP 方法表达动作：`GET`（查）、`POST`（增）、`PUT`（改）、`DELETE`（删），筛选条件走 Query String（`?status=read&keyword=系统`）。
2. **统一 JSON 包体让前端少写一半判断**：
   - 查看 `backend/src/utils/response.js`：无论成功还是失败，后端永远返回 `{ code, message, data }`。前端 `api.js` 只需要统一判断 `response.ok` 并读取 `payload.message` 即可弹出精准错误提示。
3. **精准使用 HTTP 状态码**：
   - `201 Created` vs `200 OK`：`POST /api/auth/register` 和 `POST /api/books` 在服务端新建了持久化资源，返回 `201` 更符合语义。
   - `400` vs `404`：查看 `bookController.js` 的 `getBookDetail`——请求 `/api/books/abc`（ID 格式根本不是正整数）返回 `400 Bad Request`；请求 `/api/books/9999`（格式合法但库里没这条记录）返回 `404 Not Found`。

---

## 模块三：登录鉴权与资源归属权限（安全闭环核心）

### 📍 关键代码定位
- 密码加盐慢哈希：`backend/src/utils/password.js`
- JWT 签发与防篡改验签：`backend/src/utils/token.js`
- 认证中间件（拦截 `401`）：`backend/src/middlewares/auth.js`
- 水平权限校验（拦截 `403`）：`backend/src/controllers/bookController.js`（`updateBook` 与 `deleteBook`）

### 🔍 核心设计拆解
1. **密码是怎么安全存进数据库的？**
   - 打开 `backend/src/utils/password.js`：注册时先用 `crypto.randomBytes(16)` 生成 16 字节随机盐 `salt`，再通过 `pbkdf2Sync` 迭代 100,000 次生成哈希，存为 `salt:hash`。哪怕两个同学都设密码为 `123456`，数据库里的 `password_hash` 也完全不同！
2. **无状态 Token (JWT) 是怎么防伪造的？**
   - 打开 `backend/src/utils/token.js`：Token 形如 `Header.Payload.Signature`。你可以把登录后浏览器 `localStorage` 里的 `booklog_auth_token` 复制出来，用 `.` 拆开中间那段 Base64 解码，就能看到明文的 `{"id":1,"username":"alice",...}`。
   - **思考题**：既然中间这段谁都能解码，那攻击者把 `"id":2` 改成 `"id":1` 再编码回去，能冒充 `alice` 吗？
   - **答案**：不能！因为攻击者不知道后端的 `TOKEN_SECRET`，算不出匹配的第三段 `Signature`，`verifyToken()` 中的 `crypto.timingSafeEqual` 比对签名会立即报错并返回 `401`。
3. **高频面试必考题：`401 Unauthorized` 和 `403 Forbidden` 有什么本质区别？**
   - 第一道门（`middlewares/auth.js` 中的 `requireAuth`）：检查“**你是谁**”。没带 Token 或 Token 假冒/过期 → 直接返回 **`401`**。
   - 第二道门（`controllers/bookController.js` 第 145 行与第 171 行）：检查“**这条数据是不是你的**”。
     ```js
     // 已经通过 requireAuth 确认当前登录用户是 req.user（比如 bob, id=2）
     // 但查出来的目标书评 existing.user_id 是 1（属于 alice）
     if (Number(existing.user_id) !== Number(req.user.id)) {
       return fail(res, 403, '无权操作：只能修改本人发布的书评记录');
     }
     ```
   - 顺带注意 `createBook`：新增记录时 `userId` 直接取自 `req.user.id`，**绝不能**从前端传来的 `req.body.user_id` 读取，否则任何人都能替别人发书评！

---

## 模块四：前后端联调（从点击按钮到页面重绘）

### 📍 关键代码定位
- 后端跨域支持：`backend/src/middlewares/cors.js`
- 前端请求封装：`frontend/public/js/api.js`
- 前端会话存取：`frontend/public/js/auth.js`
- 前端状态与 DOM 渲染：`frontend/public/js/app.js`

### 🔍 完整请求生命周期追踪（以“新增一条书评”为例）
1. 用户填写弹窗并点击“保存记录” → 触发 `frontend/public/js/app.js` 中的 `handleSaveBook()`。
2. 调用 `bookApi.create(payload)` → 进入 `frontend/public/js/api.js` 的 `request('/books', { method: 'POST', body: payload })`。
3. `request()` 自动从 `auth.js` 读取 `localStorage` 中的 Token，拼装请求头：
   - `Authorization: Bearer eyJhbGci...`
   - `Content-Type: application/json`
4. 浏览器发现页面源是 `http://localhost:5173`，目标地址是 `http://localhost:3000/api/books`（跨端口 = 跨域！），且带有自定义头 `Authorization`，于是**自动先发一个 `OPTIONS /api/books` 预检请求**。
5. 后端 `middlewares/cors.js` 返回 `Access-Control-Allow-Origin` 与 `Access-Control-Allow-Headers: Content-Type, Authorization` 并响应 `204` → 浏览器放行真正的 `POST /api/books` 请求。
6. 后端落库返回 `201 Created` → 前端 `handleSaveBook()` 收到响应弹出绿色 Toast，关闭弹窗并调用 `loadBooks()` 重新拉取最新列表与统计数字，视图完成闭环更新！

---

## 模块五：常见 Bug 排查实战手册（含亲手复现实验）

自己写全栈课设时，90% 的卡壳都集中在下面 6 类问题。你可以直接在项目里做破坏性实验来加深印象：

### 🐛 Bug 1：点击编辑/删除报 `[HTTP 403] 无权操作`（水平越权实验）
- **复现方法**：
  1. 用 `bob / 123456` 登录前端。
  2. 勾选右上角橙色的 **「🧪 越权实验开关」**。
  3. 找到发布者为“林小满（`alice`）”的《代码整洁之道》，点击卡片上的 **「🧪 删除」** 并确认。
- **观察现象**：右上角弹出红色 `[HTTP 403] 无权操作：只能删除本人发布的书评记录`；打开 F12 → Network，可以看到 `DELETE /api/books/1` 状态码为红色的 `403`。
- **核心启示**：前端用 `v-if` 或 `book.is_owner` 隐藏按钮**仅仅是为了界面美观**，攻击者随时可以用 curl/Postman 或控制台直接发请求，权限校验永远必须在后端 `bookController.js` 里落地！

---

### 🐛 Bug 2：控制台报 `Access to fetch ... has been blocked by CORS policy` 或 `无法连接到后端服务`
- **常见原因 A**：只启动了前端（`:5173`），忘了启动后端（`:3000`），或者后端改代码报错崩溃退出了。
  - **排查**：直接在浏览器访问 `http://localhost:3000/api/health`，看能否返回 `"status": "healthy"`。
- **常见原因 B**：手写后端 CORS 时，在 `Access-Control-Allow-Headers` 里漏写了 `Authorization`，或者没处理 `OPTIONS` 请求。
  - **排查**：打开 `backend/src/middlewares/cors.js` 对照检查第 12~20 行；在 F12 Network 面板勾选 `All` 查看是否有失败的 `OPTIONS` 请求。
- **常见原因 C**：直接在文件夹里**双击 `index.html`** 用 `file:///C:/...` 协议打开页面！
  - **原因与解决**：现代浏览器禁止在 `file://` 协议下加载 `<script type="module">`，必须通过 `npm start` 或 `npm run frontend` 访问 `http://localhost:5173`。

---

### 🐛 Bug 3：明明刚登录成功，发请求却一直报 `401 Unauthorized`
- **排查清单（三步定位法）**：
  1. **查 F12 → Application → Local Storage**：看 `booklog_auth_token` 是否有值？
  2. **查 F12 → Network → 点击对应请求 → Headers → Request Headers**：
     - 看有没有 `Authorization` 请求头？
     - 格式是不是严格的 `Bearer <空格><Token>`？（新手极易漏掉 `Bearer` 后面的空格，写成 `Bearerxxx`，导致后端 `authHeader.startsWith('Bearer ')` 返回 `false`！）
  3. **是否刚重置过数据库？**
     - 如果你当前登录的是自己新注册的第 3 号用户，随后在终端执行了 `npm run db:reset`，数据库里只剩 1 号和 2 号用户。此时旧 Token 虽然签名合法，但 `middlewares/auth.js` 第 35 行 `userModel.findById(payload.id)` 查不到人，会主动返回 `401` 引导前端清理旧状态重新登录（从而避免后续插入书评时触发 SQLite `FOREIGN KEY constraint failed` 500 崩溃！）。

---

### 🐛 Bug 4：提交表单返回 `400 Bad Request`
- **常见触发点**：
  1. 阅读状态选了 `已读 (read)`，但评分选了“暂不评分”（空值） → 后端 `bookController.js` 规则要求已读书籍必须打 1~5 星。
  2. 用 Postman / Apifox 调接口时，Body 选成了 `Text` 而不是 `JSON`，或者漏传 `Content-Type: application/json`，或者 JSON 最后一个字段多写了一个逗号（Trailing comma），触发 `router.js` 的 JSON 解析保护返回 `400`。
- **排查方法**：切到 F12 Network → 点击红色的 `400` 请求 → 查看 **Payload（发了什么）** 与 **Response（后端 `message` 具体抱怨哪个字段）**。

---

### 🐛 Bug 5：页面出现文字错乱或弹窗脚本注入（XSS 漏洞排查）
- **原理实验**：假设有人把书名填成 `<img src=x onerror=alert('XSS')>`。
- **查看防护代码**：打开 `frontend/public/js/app.js` 第 27 行的 `escapeHtml()` 函数。因为所有动态拼入 `innerHTML` 的字段都包裹了 `escapeHtml(book.title)`，浏览器只会原样把这段尖括号当普通书名显示出来，绝不会当成恶意脚本执行！

---

### 🐛 Bug 6：修改了代码但刷新页面没生效
- **后端代码修改后**：如果你用的是 `node backend/src/server.js`，修改后端 `.js` 文件后需要 `Ctrl + C` 重启服务（或使用 `node --watch backend/src/server.js` 开启热重载）。
- **前端样式/脚本修改后**：`frontend/dev-server.js` 已配置 `Cache-Control: no-cache`，普通刷新即可；若遇浏览器强缓存，按 `Ctrl + Shift + R` 强制刷新即可。

---

## 🎯 课后进阶练手建议（供你自己动手扩展）

当你完全吃透现有代码后，可以尝试按难度递增完成以下 3 个扩展任务，检验自己的全栈掌握度：
1. **初级（字段扩展）**：给 `books` 表增加一个 `tags`（标签，如“专业课/小说/传记”）或 `finished_date`（读完日期）字段，走通“改 `schema.sql` → 改 `bookModel.js` → 改 `bookController.js` → 改前端表单与卡片”的全流程。
2. **中级（分页查询）**：当书评超过 20 条时，在 `GET /api/books` 增加 `page` 与 `pageSize` 参数，使用 SQL 的 `LIMIT ? OFFSET ?` 实现真分页，并在前端底部渲染上一页/下一页组件。
3. **进阶（互动闭环）**：新增第三张表 `comments`（书评回复表，关联 `book_id` 与 `user_id`），在详情弹窗里实现书友互相留言评论，并实现“评论作者本人或原书评作者均可删除该评论”的复合权限校验！
