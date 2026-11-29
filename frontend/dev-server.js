/**
 * 前端独立静态资源开发服务器（默认监听 5173 端口）
 *
 * 【教学要点】
 * 为什么要给前端单独开一个 5173 端口，而不是直接双击打开 index.html (file://)？
 * 1. 现代浏览器使用 `<script type="module">` 模块化加载 JS 时，禁止通过 `file://` 协议加载（触发 CORS 安全限制）。
 * 2. 前端跑在 `http://localhost:5173`，后端跑在 `http://localhost:3000`，真实还原企业级“前后端分离跨域联调”场景！
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const PORT = Number(process.env.FRONTEND_PORT || 5173);
const PUBLIC_DIR = path.resolve(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  const relativePath = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const safePath = path.normalize(relativePath).replace(/^(\.\.(\/|\\|$))+/, '');
  const filePath = path.join(PUBLIC_DIR, safePath);

  // 防止目录穿越访问 PUBLIC_DIR 之外的文件
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('403 Forbidden');
    return;
  }

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(content);
  });
});

server.listen(PORT, () => {
  console.log('====================================================');
  console.log(`🌐 BookLog 前端开发服务器已启动！`);
  console.log(`👉 浏览器访问: http://localhost:${PORT}`);
  console.log('====================================================');
});
