# 📚 BookLog · 个人书评与阅读记录站

> 面向大二软件工程课程学习与课设研究的 **“全栈 CRUD + 业务闭环”** 标准教学样板项目。

本项目以“个人阅读记录与书友书评分享”为业务载体，完整实现了 **用户注册登录（密码加盐哈希 + JWT Token 鉴权）→ 阅读记录增删改查（状态/关键词筛选）→ 水平权限控制（仅本人可修改/删除自己的书评）** 的工程闭环。

---

## ✨ 为什么适合作为大二软工学习样板？

1. **零外部编译依赖，克隆即跑**：基于现代 Node.js（`>= 22.5`）内置的 `node:sqlite`、`node:http` 与 `node:crypto` 构建，无需在 Windows 上折腾 `node-gyp` C++ 编译环境，秒级启动。
2. **标准工业级分层架构**：后端严格按 `routes → middlewares → controllers → models → db` 分层；前端采用独立端口（`:5173`）与原生 ES Modules（`api.js` / `auth.js` / `app.js`）模块化组织，真实还原企业级跨域前后端分离场景。
3. **透明可拆解的鉴权实现**：不把密码加密和 JWT 当黑盒调包，而是用几十行清晰注释的原生代码完整实现 `PBKDF2-SHA256` 密码加盐哈希与标准 `HS256 JWT` 签发验签，打开源码就能看懂每一行原理。
4. **内置“🧪 越权实验开关”**：前端顶部内置教学实验开关，开启后可在他人书评上显示编辑/删除按钮，点击即可在浏览器 DevTools Network 面板直观观察后端返回的 `HTTP 403 Forbidden` 拦截！

---

## 🏗️ 一、项目架构与目录概览

```mermaid
flowchart LR
    subgraph Frontend ["前端 (http://localhost:5173)"]
        UI["index.html + style.css"]
        AppJS["js/app.js (视图与交互状态)"]
        AuthJS["js/auth.js (localStorage 会话)"]
        ApiJS["js/api.js (统一 fetch 封装)"]
        UI --> AppJS --> ApiJS
        AppJS --> AuthJS
        ApiJS --> AuthJS
    end

    subgraph Backend ["后端 (http://localhost:3000)"]
        CORS["middlewares/cors.js"]
        Router["routes/authRoutes & bookRoutes"]
        AuthMW["middlewares/auth.js (401 鉴权)"]
        Ctrl["controllers/* (400 校验 & 403 归属权)"]
        Model["models/* (参数化 SQL)"]
        CORS --> Router --> AuthMW --> Ctrl --> Model
    end

    subgraph Database ["数据持久层"]
        SQLite[("SQLite: booklog.db\nusers (1) ──< (N) books")]
    end

    ApiJS -- "HTTP JSON + Bearer Token" --> CORS
    Model --> SQLite
```

### 目录结构说明

```text
booklog/
├── package.json                        # 根目录脚本入口（支持一键同时启动前后端、重置数据库、跑测试）
├── scripts/
│   └── dev.js                          # 双端并发启动器（同时拉起 :3000 后端与 :5173 前端）
├── backend/                            # 【后端工程目录】
│   ├── db/
│   │   ├── schema.sql                  # SQLite 核心建表 SQL（自动执行）
│   │   └── schema.mysql.postgres.sql   # MySQL 8.0 / PostgreSQL 15 等价建表参考脚本
│   ├── scripts/
│   │   └── reset-db.js                 # 一键清空并重建教学演示数据
│   ├── src/
│   │   ├── config/
│   │   │   ├── env.js                  # 端口、密钥、数据库路径配置
│   │   │   └── db.js                   # 数据库连接初始化与预置种子数据
│   │   ├── lib/
│   │   │   └── router.js               # 极简 Express 风格路由与中间件引擎
│   │   ├── middlewares/
│   │   │   ├── cors.js                 # 跨域响应头与 OPTIONS 预检处理
│   │   │   └── auth.js                 # requireAuth / optionalAuth Token 鉴权中间件
│   │   ├── models/
│   │   │   ├── userModel.js            # users 表参数化增查操作
│   │   │   └── bookModel.js            # books 表增删改查、JOIN 用户信息与状态统计
│   │   ├── controllers/
│   │   │   ├── authController.js       # 注册、登录、当前用户查询逻辑
│   │   │   └── bookController.js       # 书评 CRUD、表单校验与“仅本人可改删”403 权限校验
│   │   ├── routes/
│   │   │   ├── authRoutes.js           # /api/auth/* 路由绑定
│   │   │   └── bookRoutes.js           # /api/books/* 路由绑定
│   │   ├── utils/
│   │   │   ├── password.js             # PBKDF2-SHA256 随机盐密码哈希与恒定时间比对
│   │   │   ├── token.js                # 标准 HS256 JWT 签发与验签实现
│   │   │   └── response.js             # 统一 JSON 响应格式封装
│   │   ├── app.js                      # 后端应用装配入口
│   │   └── server.js                   # 后端 HTTP 监听入口 (:3000)
│   └── tests/
│       └── api.test.js                 # 全业务闭环自动化集成测试（覆盖 200/201/400/401/403/404）
├── frontend/                           # 【前端工程目录】
│   ├── dev-server.js                   # 静态资源开发服务器 (:5173)
│   └── public/
│       ├── index.html                  # 页面主体结构（导航栏、统计卡片、筛选栏、列表与三类弹窗）
│       ├── css/style.css               # 响应式样式表
│       └── js/
│           ├── api.js                  # 统一 HTTP 请求封装与 Bearer Token 自动携带
│           ├── auth.js                 # 本地 Token 与用户信息存储管理
│           └── app.js                  # 页面渲染、事件绑定与 XSS 转义控制
├── README.md                           # 项目总览与快速启动文档（本文档）
└── LEARNING_GUIDE.md                   # 配套源码导读与常见 Bug 排错实验手册（重点推荐阅读！）
```

---

## 🗄️ 二、数据库表关系说明

系统包含两张核心表，构成经典的 **一对多（1:N）** 实体关系：一个用户（`users`）可以发布多条书评记录（`books`），每条书评通过外键 `user_id` 唯一归属于一位用户。

```mermaid
erDiagram
    USERS ||--o{ BOOKS : "1:N 发布与归属"
    USERS {
        INTEGER id PK "主键自增"
        TEXT username UK "登录用户名 (唯一, 3~20位)"
        TEXT nickname "展示昵称"
        TEXT password_hash "PBKDF2 加盐哈希 (salt:hash)"
        TEXT created_at "注册时间"
    }
    BOOKS {
        INTEGER id PK "主键自增"
        INTEGER user_id FK "关联 users.id (ON DELETE CASCADE)"
        TEXT title "书名"
        TEXT author "书籍作者"
        TEXT status "阅读状态: want / reading / read"
        INTEGER rating "评分: 1~5 星 (想读/在读允许为 NULL)"
        TEXT review "书评/阅读笔记正文"
        TEXT created_at "创建时间"
        TEXT updated_at "最后更新时间"
    }
```

### 数据库选型与切换说明
- **默认模式（推荐学习使用）**：使用轻量级文件数据库 **SQLite**，首次启动自动在 `backend/data/booklog.db` 生成库表并写入演示数据，无需安装任何数据库服务端软件。
- **切换至 MySQL / PostgreSQL**：项目已在 `backend/db/schema.mysql.postgres.sql` 中提供完整的 MySQL 8.0+ 与 PostgreSQL 15+ 建表脚本。迁移时只需在数据库中执行对应 SQL，并将 `backend/src/config/db.js` 替换为 `mysql2` 或 `pg` 连接池，保持 `models/` 层的函数入参与返回结构不变即可平滑升级。

---

## 🔌 三、核心接口清单与响应规范

### 1. 统一 JSON 响应格式

所有接口均返回统一的 JSON 结构：

```json
{
  "code": 200,
  "message": "操作描述信息",
  "data": {}
}
```

### 2. HTTP 状态码约定

| 状态码 | 含义 | 本项目触发场景举例 |
| :--- | :--- | :--- |
| `200 OK` | 请求成功 | 登录成功、查询列表/详情、更新书评成功、删除成功 |
| `201 Created` | 创建资源成功 | 新用户注册成功、新增阅读记录成功 |
| `400 Bad Request` | 客户端参数错误 | 书名为空、“已读”未打分、用户名重名、非法的状态筛选参数、JSON 语法错误 |
| `401 Unauthorized` | 未认证或凭证失效 | 未登录访问需鉴权接口、账号密码错误、Token 被篡改或已过期 |
| `403 Forbidden` | 权限不足（越权拦截） | 已登录为 `bob`，试图修改或删除属于 `alice` 的书评记录 |
| `404 Not Found` | 资源或路径不存在 | 查询/编辑/删除不存在的书评 ID（如 `/api/books/9999`）或请求未知路由 |

### 3. 接口路由总表

| 模块 | 方法 | 路径 | 需登录 | 功能说明 |
| :--- | :--- | :--- | :---: | :--- |
| 系统 | `GET` | `/api/health` | 否 | 后端存活健康检查 |
| 认证 | `POST` | `/api/auth/register` | 否 | 用户注册（传入 `username`, `password`, `nickname?`），成功后直接签发 Token |
| 认证 | `POST` | `/api/auth/login` | 否 | 用户登录（传入 `username`, `password`），返回 `{ token, user }` |
| 认证 | `GET` | `/api/auth/me` | **是** | 校验当前请求头 Bearer Token 并返回当前登录用户信息 |
| 书评 | `GET` | `/api/books` | 可选 | 列表查询。支持 Query：`status`（`want`/`reading`/`read`）、`keyword`（模糊搜书名/作者/书评）、`scope`（`all` 广场 / `mine` 仅自己） |
| 书评 | `GET` | `/api/books/:id` | 可选 | 获取单条书评详情（带有效 Token 时自动计算 `is_owner`） |
| 书评 | `POST` | `/api/books` | **是** | 新增书评记录（传入 `title`, `author`, `status`, `rating`, `review`） |
| 书评 | `PUT` | `/api/books/:id` | **是（仅本人）** | 编辑更新指定书评（非本人返回 `403`） |
| 书评 | `DELETE` | `/api/books/:id` | **是（仅本人）** | 删除指定书评（非本人返回 `403`） |

---

## 🚀 四、本地一键启动步骤

### 环境前置要求
- 已安装 **Node.js `>= 22.5.0`**（推荐 Node.js 22 LTS 或 24+，可通过 `node -v` 查看）。

### 方式一：一键同时启动前后端（最省心）

在项目根目录 `booklog/` 下打开终端执行：

```bash
npm start
```

终端同时输出 `[BACKEND]` 与 `[FRONTEND]` 启动日志后，直接在浏览器打开：
- 🌐 **前端页面地址**：http://localhost:5173
- 🔌 **后端接口地址**：http://localhost:3000/api/health

### 方式二：分终端独立启动（推荐调试源码时使用）

```bash
# 终端 1：启动后端 API 服务 (监听 3000 端口)
npm run backend

# 终端 2：启动前端静态开发服务 (监听 5173 端口)
npm run frontend
```

### 常用辅助命令

```bash
# 运行全链路自动化集成测试（自动验证注册/登录/CRUD/筛选/400/401/403/404）
npm test

# 一键重置 SQLite 数据库并恢复出厂演示数据
npm run db:reset
```

### 预置演示账号

首次启动会自动初始化两个演示账号，方便你立刻测试多用户视角与权限边界：

| 角色 | 用户名 | 密码 | 预置书评数量 |
| :--- | :--- | :--- | :---: |
| 用户 A | `alice` | `123456` | 3 条（含想读/在读/已读） |
| 用户 B | `bob` | `123456` | 2 条（已读） |

> 💡 **强烈建议**：打开 [`LEARNING_GUIDE.md`](./LEARNING_GUIDE.md)，跟着五个模块逐文件拆解源码，并亲手做一遍里面的越权与排错小实验！
