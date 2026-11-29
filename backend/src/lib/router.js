/**
 * 极简 Express 风格路由器与中间件引擎
 *
 * 【设计初衷】
 * 为了让同学们在 Windows/macOS/Linux 上克隆项目后**零第三方编译依赖、秒级启动**，
 * 同时保留工业界标准的 `router.get('/api/books/:id', requireAuth, controller)` 分层写法，
 * 这里用不到 110 行原生代码实现了路由匹配、`:id` 动态参数提取、Query 解析、JSON Body 解析与异常捕获。
 */
const { URL } = require('node:url');
const { fail } = require('../utils/response');

class MiniApp {
  constructor() {
    this.globalMiddlewares = [];
    this.routes = [];
  }

  /** 注册全局中间件 */
  use(fn) {
    this.globalMiddlewares.push(fn);
  }

  /** 注册路由：支持传入多个中间件与最终控制器函数 */
  addRoute(method, pattern, ...handlers) {
    const paramNames = [];
    const regexStr = pattern.replace(/:([a-zA-Z0-9_]+)/g, (_, paramName) => {
      paramNames.push(paramName);
      return '([^/]+)';
    });
    const regex = new RegExp(`^${regexStr}$`);
    this.routes.push({
      method: method.toUpperCase(),
      pattern,
      regex,
      paramNames,
      handlers,
    });
  }

  get(pattern, ...handlers) {
    this.addRoute('GET', pattern, ...handlers);
  }
  post(pattern, ...handlers) {
    this.addRoute('POST', pattern, ...handlers);
  }
  put(pattern, ...handlers) {
    this.addRoute('PUT', pattern, ...handlers);
  }
  delete(pattern, ...handlers) {
    this.addRoute('DELETE', pattern, ...handlers);
  }

  /** 解析 JSON 请求体（最大限制 1MB） */
  parseJsonBody(req) {
    return new Promise((resolve, reject) => {
      const method = req.method.toUpperCase();
      if (method === 'GET' || method === 'DELETE' || method === 'OPTIONS') {
        resolve({});
        return;
      }

      let raw = '';
      let byteCount = 0;
      req.on('data', (chunk) => {
        byteCount += chunk.length;
        if (byteCount > 1024 * 1024) {
          reject(new Error('PAYLOAD_TOO_LARGE'));
          req.destroy();
          return;
        }
        raw += chunk.toString('utf8');
      });
      req.on('end', () => {
        if (!raw.trim()) {
          resolve({});
          return;
        }
        try {
          const parsed = JSON.parse(raw);
          if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
            reject(new Error('INVALID_JSON_OBJECT'));
            return;
          }
          resolve(parsed);
        } catch {
          reject(new Error('INVALID_JSON'));
        }
      });
      req.on('error', reject);
    });
  }

  /** 生成供 node:http.createServer 使用的请求处理入口 */
  callback() {
    return async (req, res) => {
      try {
        const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
        req.pathname = parsedUrl.pathname.replace(/\/+$/, '') || '/';
        req.query = Object.fromEntries(parsedUrl.searchParams.entries());
        req.params = {};
        req.user = null;

        // 组装中间件执行链
        const matchedRoute = this.routes.find(
          (r) => r.method === req.method.toUpperCase() && r.regex.test(req.pathname)
        );

        const chain = [...this.globalMiddlewares];

        if (matchedRoute) {
          const match = req.pathname.match(matchedRoute.regex);
          matchedRoute.paramNames.forEach((name, idx) => {
            req.params[name] = decodeURIComponent(match[idx + 1]);
          });

          // 在进入业务处理器前解析 JSON 请求体
          chain.push(async (request, response, next) => {
            try {
              request.body = await this.parseJsonBody(request);
              await next();
            } catch (err) {
              if (err.message === 'PAYLOAD_TOO_LARGE') {
                return fail(response, 400, '请求体过大，请控制在 1MB 以内');
              }
              return fail(response, 400, '请求体不是合法的 JSON 对象，请检查 Content-Type 与语法');
            }
          });

          chain.push(...matchedRoute.handlers);
        } else {
          chain.push((request, response) => {
            if (!response.writableEnded) {
              fail(response, 404, `接口不存在：${request.method} ${request.pathname}`);
            }
          });
        }

        // 依次执行中间件链 (洋葱模型)
        let index = -1;
        const dispatch = async (i) => {
          if (i <= index) {
            throw new Error('next() 被重复调用');
          }
          index = i;
          const fn = chain[i];
          if (!fn || res.writableEnded) {
            return;
          }
          await fn(req, res, () => dispatch(i + 1));
        };

        await dispatch(0);
      } catch (err) {
        console.error('[Server Error]', err);
        if (!res.writableEnded) {
          fail(res, 500, '服务器内部错误，请查看后端控制台日志');
        }
      }
    };
  }
}

module.exports = MiniApp;
