/**
 * 本地一键联调启动器 (`npm start` 或双击 `一键启动BookLog.bat`)
 * 同时拉起 Backend (:3000) 与 Frontend (:5173)，支持 `--open` 自动打开浏览器
 */
const { spawn, exec } = require('node:child_process');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const autoOpenBrowser = process.argv.includes('--open');
process.title = '笔迹 (BookLog) · 个人书评与阅读记录站';

let backendReady = false;
let frontendReady = false;
let browserOpened = false;

function tryOpenBrowser() {
  if (!autoOpenBrowser || browserOpened || !backendReady || !frontendReady) {
    return;
  }
  browserOpened = true;
  const targetUrl = 'http://localhost:5173';
  console.log(`\n✨ 前后端均已就绪，正在自动打开浏览器: ${targetUrl}`);
  console.log('💡 请保持此窗口开启；关闭窗口或按 Ctrl + C 即可停止服务。\n');

  if (process.platform === 'win32') {
    exec(`cmd /c start "" "${targetUrl}"`);
  } else if (process.platform === 'darwin') {
    exec(`open "${targetUrl}"`);
  } else {
    exec(`xdg-open "${targetUrl}"`);
  }
}

function runProcess(label, scriptRelPath, colorCode, onReadyLine) {
  const child = spawn(process.execPath, [path.join(ROOT, scriptRelPath)], {
    cwd: ROOT,
    env: process.env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const prefix = `\x1b[${colorCode}m[${label}]\x1b[0m `;
  child.stdout.on('data', (chunk) => {
    const text = chunk.toString();
    for (const line of text.split(/\r?\n/)) {
      if (line.trim()) console.log(`${prefix}${line}`);
    }
    if (onReadyLine) onReadyLine(text);
  });
  child.stderr.on('data', (chunk) => {
    const text = chunk.toString();
    for (const line of text.split(/\r?\n/)) {
      if (line.trim()) console.error(`${prefix}${line}`);
    }
    if (text.includes('EADDRINUSE')) {
      console.error(`${prefix}⚠️ 端口已被占用（可能你已经启动过一个窗口了），可直接访问 http://localhost:5173`);
    }
  });

  return child;
}

console.log('🚀 正在一键启动 BookLog 前后端服务（按 Ctrl + C 或关闭窗口可同时停止）...\n');

const backendProc = runProcess('BACKEND ', 'backend/src/server.js', '36', (out) => {
  if (out.includes('localhost:3000')) {
    backendReady = true;
    tryOpenBrowser();
  }
});

const frontendProc = runProcess('FRONTEND', 'frontend/dev-server.js', '32', (out) => {
  if (out.includes('localhost:5173')) {
    frontendReady = true;
    tryOpenBrowser();
  }
});

function shutdown() {
  backendProc.kill();
  frontendProc.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
process.on('exit', () => {
  backendProc.kill();
  frontendProc.kill();
});
