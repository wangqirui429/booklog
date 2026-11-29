/**
 * BookLog 前端核心交互控制器
 *
 * 【教学要点】
 * 1. 状态驱动视图：集中维护 `state`（当前登录用户、视角 scope、筛选 status/keyword、列表数据），
 *    任何增删改操作成功后重新拉取列表，保证前端展示与数据库绝对一致。
 * 2. XSS 防护：所有用户输入字段（书名、作者、书评、昵称）插入 HTML 前均经过 `escapeHtml` 转义！
 */
import { authApi, bookApi, ApiError } from './api.js';
import { getCurrentUser, getToken, saveAuthSession, clearAuthSession } from './auth.js';

const STATUS_META = {
  want: { label: '🌱 想读', className: 'status-want' },
  reading: { label: '🔖 在读', className: 'status-reading' },
  read: { label: '✅ 已读', className: 'status-read' },
};

const state = {
  user: getCurrentUser(),
  authMode: 'login', // 'login' | 'register'
  scope: 'all', // 'all' | 'mine'
  status: '', // '' | 'want' | 'reading' | 'read'
  keyword: '',
  books: [],
  debugForceButtons: false, // 教学开关：强制显示非本人记录的编辑/删除按钮以观察后端 403
};

// ==================== 工具函数 ====================

/** 转义 HTML 特殊字符，防止存储型 XSS 跨站脚本攻击 */
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderStars(rating) {
  if (!rating) {
    return '<span class="rating-empty">暂未评分</span>';
  }
  const full = '★'.repeat(rating);
  const empty = '☆'.repeat(5 - rating);
  return `<span class="rating-stars" title="${rating} 星">${full}${empty}</span>`;
}

function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 3600);
}

function handleApiError(err) {
  if (err instanceof ApiError) {
    const codePrefix = err.status ? `[HTTP ${err.status}] ` : '';
    showToast(`${codePrefix}${err.message}`, 'error');
  } else {
    showToast(err?.message || '发生未知错误', 'error');
  }
}

// ==================== 弹窗控制 ====================

function openModal(id) {
  document.getElementById(id).classList.remove('hidden');
}

function closeModal(id) {
  document.getElementById(id).classList.add('hidden');
}

// ==================== 顶部用户态与筛选态渲染 ====================

function renderAuthHeader() {
  const guestArea = document.getElementById('guestArea');
  const userArea = document.getElementById('userArea');
  const badge = document.getElementById('currentUserBadge');

  if (state.user && getToken()) {
    guestArea.classList.add('hidden');
    userArea.classList.remove('hidden');
    badge.textContent = `👤 ${state.user.nickname} (@${state.user.username})`;
  } else {
    guestArea.classList.remove('hidden');
    userArea.classList.add('hidden');
    badge.textContent = '';
  }
}

function syncFilterControls() {
  document.getElementById('tabScopeAll').classList.toggle('active', state.scope === 'all');
  document.getElementById('tabScopeMine').classList.toggle('active', state.scope === 'mine');
  document.getElementById('filterStatus').value = state.status;
  document.getElementById('filterKeyword').value = state.keyword;

  document.querySelectorAll('.stat-card').forEach((card) => {
    card.classList.toggle('active', card.dataset.status === state.status);
  });
}

// ==================== 列表查询与卡片渲染 ====================

async function loadBooks() {
  syncFilterControls();
  try {
    const res = await bookApi.list({
      scope: state.scope,
      status: state.status,
      keyword: state.keyword,
    });
    state.books = res.data.items || [];
    renderStats(res.data.stats);
    renderBookList();
  } catch (err) {
    handleApiError(err);
  }
}

function renderStats(stats = { total: 0, want: 0, reading: 0, read: 0 }) {
  document.getElementById('statTotal').textContent = stats.total;
  document.getElementById('statWant').textContent = stats.want;
  document.getElementById('statReading').textContent = stats.reading;
  document.getElementById('statRead').textContent = stats.read;
}

function renderBookList() {
  const listEl = document.getElementById('bookList');
  const emptyEl = document.getElementById('emptyState');

  if (state.books.length === 0) {
    listEl.innerHTML = '';
    emptyEl.classList.remove('hidden');
    return;
  }

  emptyEl.classList.add('hidden');
  listEl.innerHTML = state.books
    .map((book) => {
      const meta = STATUS_META[book.status] || { label: book.status, className: '' };
      const canOperate = book.is_owner || state.debugForceButtons;
      const labWarnClass = !book.is_owner && state.debugForceButtons ? 'btn-lab-warn' : '';
      const labPrefix = !book.is_owner && state.debugForceButtons ? '🧪 ' : '';

      return `
        <article class="book-card" data-book-id="${book.id}">
          <div>
            <div class="card-top">
              <span class="status-badge ${meta.className}">${meta.label}</span>
              ${renderStars(book.rating)}
            </div>
            <h3 class="book-title" data-action="detail" data-id="${book.id}">
              《${escapeHtml(book.title)}》
            </h3>
            <p class="book-author">作者：${escapeHtml(book.author)}</p>
          </div>

          <p class="book-review-snippet">${
            book.review ? escapeHtml(book.review) : '<span class="rating-empty">（暂无书评文字笔记）</span>'
          }</p>

          <div class="card-footer">
            <div class="publisher-meta">
              <span>${escapeHtml(book.nickname)}</span>
              ${book.is_owner ? '<span class="owner-tag">我的</span>' : ''}
              <div>${escapeHtml(book.updated_at.slice(0, 16))}</div>
            </div>
            <div class="card-actions">
              <button type="button" class="btn btn-sm btn-ghost" data-action="detail" data-id="${book.id}">
                详情
              </button>
              ${
                canOperate
                  ? `
                <button type="button" class="btn btn-sm btn-ghost ${labWarnClass}" data-action="edit" data-id="${book.id}">
                  ${labPrefix}编辑
                </button>
                <button type="button" class="btn btn-sm btn-danger-ghost ${labWarnClass}" data-action="delete" data-id="${book.id}">
                  ${labPrefix}删除
                </button>
              `
                  : ''
              }
            </div>
          </div>
        </article>
      `;
    })
    .join('');
}

// ==================== 详情查看、新增、编辑、删除 ====================

async function openBookDetail(id) {
  try {
    const res = await bookApi.detail(id);
    const book = res.data;
    const meta = STATUS_META[book.status] || { label: book.status, className: '' };
    const canOperate = book.is_owner || state.debugForceButtons;

    const contentEl = document.getElementById('detailModalContent');
    contentEl.innerHTML = `
      <div>
        <div class="card-top" style="margin-bottom: 8px;">
          <span class="status-badge ${meta.className}">${meta.label}</span>
          ${renderStars(book.rating)}
        </div>
        <h3 style="font-size: 20px; margin-bottom: 4px;">《${escapeHtml(book.title)}》</h3>
        <p style="color: var(--text-secondary); font-size: 14px;">作者：${escapeHtml(book.author)}</p>
      </div>

      <div class="detail-meta-box">
        <div>记录发布者：<strong>${escapeHtml(book.nickname)}</strong> (@${escapeHtml(book.username)})</div>
        <div>创建时间：${escapeHtml(book.created_at)} ｜ 最后更新：${escapeHtml(book.updated_at)}</div>
      </div>

      <div>
        <label style="font-size: 13px; font-weight: 600; display:block; margin-bottom: 6px;">书评与阅读笔记：</label>
        <div class="detail-review-body">${
          book.review ? escapeHtml(book.review) : '（作者暂未填写书评内容）'
        }</div>
      </div>

      <div class="modal-footer">
        ${
          canOperate
            ? `
          <button type="button" class="btn btn-outline" id="btnDetailToEdit">编辑此记录</button>
          <button type="button" class="btn btn-danger-ghost" id="btnDetailToDelete">删除此记录</button>
        `
            : ''
        }
        <button type="button" class="btn btn-primary" data-close="detailModal">关闭</button>
      </div>
    `;

    const editBtn = document.getElementById('btnDetailToEdit');
    if (editBtn) {
      editBtn.addEventListener('click', () => {
        closeModal('detailModal');
        openBookFormModal(book);
      });
    }
    const delBtn = document.getElementById('btnDetailToDelete');
    if (delBtn) {
      delBtn.addEventListener('click', async () => {
        closeModal('detailModal');
        await confirmAndDeleteBook(book.id, book.title);
      });
    }

    openModal('detailModal');
  } catch (err) {
    handleApiError(err);
  }
}

function syncRatingRequirementByStatus() {
  const statusVal = document.getElementById('bookStatusInput').value;
  const ratingSelect = document.getElementById('bookRatingInput');
  const mark = document.getElementById('ratingRequiredMark');

  if (statusVal === 'read') {
    mark.classList.remove('hidden');
    if (!ratingSelect.value) {
      ratingSelect.value = '5';
    }
  } else {
    mark.classList.add('hidden');
  }
}

function openBookFormModal(book = null) {
  const isEdit = Boolean(book);
  document.getElementById('bookFormTitle').textContent = isEdit
    ? `编辑阅读记录 #${book.id}`
    : '新增阅读记录';
  document.getElementById('bookIdInput').value = isEdit ? String(book.id) : '';
  document.getElementById('bookTitleInput').value = isEdit ? book.title : '';
  document.getElementById('bookAuthorInput').value = isEdit ? book.author : '';
  document.getElementById('bookStatusInput').value = isEdit ? book.status : 'read';
  document.getElementById('bookRatingInput').value =
    isEdit && book.rating === null ? '' : String(isEdit ? book.rating : 5);
  document.getElementById('bookReviewInput').value = isEdit ? book.review : '';

  syncRatingRequirementByStatus();
  openModal('bookFormModal');
}

async function handleSaveBook(e) {
  e.preventDefault();
  const id = document.getElementById('bookIdInput').value.trim();
  const ratingRaw = document.getElementById('bookRatingInput').value;

  const payload = {
    title: document.getElementById('bookTitleInput').value.trim(),
    author: document.getElementById('bookAuthorInput').value.trim(),
    status: document.getElementById('bookStatusInput').value,
    rating: ratingRaw === '' ? null : Number(ratingRaw),
    review: document.getElementById('bookReviewInput').value.trim(),
  };

  try {
    if (id) {
      const res = await bookApi.update(id, payload);
      showToast(`[HTTP ${res.code}] ${res.message}`, 'success');
    } else {
      const res = await bookApi.create(payload);
      showToast(`[HTTP ${res.code}] ${res.message}`, 'success');
    }
    closeModal('bookFormModal');
    await loadBooks();
  } catch (err) {
    handleApiError(err);
  }
}

async function confirmAndDeleteBook(id, title) {
  const confirmed = window.confirm(`确定要删除《${title}》这条阅读记录吗？删除后不可恢复。`);
  if (!confirmed) return;

  try {
    const res = await bookApi.remove(id);
    showToast(`[HTTP ${res.code}] ${res.message}`, 'success');
    await loadBooks();
  } catch (err) {
    handleApiError(err);
  }
}

// ==================== 登录与注册交互 ====================

function switchAuthMode(mode) {
  state.authMode = mode;
  const isRegister = mode === 'register';
  document.getElementById('tabModeLogin').classList.toggle('active', !isRegister);
  document.getElementById('tabModeRegister').classList.toggle('active', isRegister);
  document.getElementById('nicknameFieldWrap').classList.toggle('hidden', !isRegister);
  document.getElementById('quickDemoBox').classList.toggle('hidden', isRegister);
  document.getElementById('btnAuthSubmit').textContent = isRegister ? '注册并登录' : '立即登录';
}

async function handleAuthSubmit(e) {
  e.preventDefault();
  const username = document.getElementById('authUsername').value.trim();
  const password = document.getElementById('authPassword').value;
  const nickname = document.getElementById('authNickname').value.trim();

  try {
    const res =
      state.authMode === 'register'
        ? await authApi.register({ username, password, nickname })
        : await authApi.login({ username, password });

    saveAuthSession(res.data.token, res.data.user);
    state.user = res.data.user;
    renderAuthHeader();
    closeModal('authModal');
    document.getElementById('authForm').reset();
    showToast(`[HTTP ${res.code}] 欢迎回来，${res.data.user.nickname}！`, 'success');
    await loadBooks();
  } catch (err) {
    handleApiError(err);
  }
}

// ==================== 初始化与事件绑定 ====================

async function initApp() {
  // 若本地已有 Token，启动时向后端校验一次 /api/auth/me 确保未失效
  if (getToken()) {
    try {
      const meRes = await authApi.getMe();
      state.user = meRes.data.user;
    } catch {
      state.user = null;
    }
  }
  renderAuthHeader();

  // 监听 Token 过期全局事件
  window.addEventListener('auth:expired', () => {
    state.user = null;
    if (state.scope === 'mine') {
      state.scope = 'all';
    }
    renderAuthHeader();
  });

  // 顶部导航事件
  document.getElementById('btnOpenLogin').addEventListener('click', () => {
    switchAuthMode('login');
    openModal('authModal');
  });

  document.getElementById('btnNewBook').addEventListener('click', () => {
    openBookFormModal(null);
  });

  document.getElementById('btnLogout').addEventListener('click', async () => {
    clearAuthSession();
    state.user = null;
    if (state.scope === 'mine') {
      state.scope = 'all';
    }
    renderAuthHeader();
    showToast('已退出当前账号', 'info');
    await loadBooks();
  });

  // 越权实验开关
  document.getElementById('debugForceButtons').addEventListener('change', (e) => {
    state.debugForceButtons = e.target.checked;
    renderBookList();
    if (state.debugForceButtons) {
      showToast(
        '🧪 已开启越权实验模式：现在你可以点击他人书评上的【编辑/删除】来观察后端 403/401 拦截！',
        'info'
      );
    }
  });

  // 视角切换（全部广场 vs 我的书架）
  document.querySelectorAll('.scope-tab').forEach((tab) => {
    tab.addEventListener('click', async () => {
      const targetScope = tab.dataset.scope;
      if (targetScope === 'mine' && !getToken()) {
        showToast('请先登录，再查看“我的书架”', 'info');
        switchAuthMode('login');
        openModal('authModal');
        return;
      }
      state.scope = targetScope;
      await loadBooks();
    });
  });

  // 统计卡片快捷筛选
  document.querySelectorAll('.stat-card').forEach((card) => {
    card.addEventListener('click', async () => {
      state.status = card.dataset.status;
      await loadBooks();
    });
  });

  // 筛选表单提交与重置
  document.getElementById('filterForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    state.status = document.getElementById('filterStatus').value;
    state.keyword = document.getElementById('filterKeyword').value.trim();
    await loadBooks();
  });

  document.getElementById('btnResetFilter').addEventListener('click', async () => {
    state.status = '';
    state.keyword = '';
    await loadBooks();
  });

  // 书评列表事件委托（详情 / 编辑 / 删除）
  document.getElementById('bookList').addEventListener('click', async (e) => {
    const trigger = e.target.closest('[data-action]');
    if (!trigger) return;

    const action = trigger.dataset.action;
    const id = Number(trigger.dataset.id);
    const targetBook = state.books.find((b) => b.id === id);

    if (action === 'detail') {
      await openBookDetail(id);
    } else if (action === 'edit' && targetBook) {
      openBookFormModal(targetBook);
    } else if (action === 'delete' && targetBook) {
      await confirmAndDeleteBook(id, targetBook.title);
    }
  });

  // 登录/注册弹窗内部切换与快捷填充
  document.getElementById('tabModeLogin').addEventListener('click', () => switchAuthMode('login'));
  document
    .getElementById('tabModeRegister')
    .addEventListener('click', () => switchAuthMode('register'));
  document.getElementById('authForm').addEventListener('submit', handleAuthSubmit);

  document.querySelectorAll('[data-demo-user]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.getElementById('authUsername').value = btn.dataset.demoUser;
      document.getElementById('authPassword').value = '123456';
    });
  });

  // 书评表单事件
  document
    .getElementById('bookStatusInput')
    .addEventListener('change', syncRatingRequirementByStatus);
  document.getElementById('bookForm').addEventListener('submit', handleSaveBook);

  // 通用关闭弹窗按钮 & 点击遮罩关闭
  document.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.dataset.close));
  });
  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) {
        backdrop.classList.add('hidden');
      }
    });
  });

  await loadBooks();
}

initApp();
