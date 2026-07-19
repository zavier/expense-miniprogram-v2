/**
 * API 层：对页面暴露与后端一致的 Promise 接口。
 * 通过 wx.storage 中的 pz_data_mode 运行时切换：
 *   'local'  → 本地存储（离线可用，数据持久化在本地 storage）
 *   'server' → 直连 share-expense-ts 后端
 * 默认 'local'，用户可在「我的」页面随时切换。
 */
const localStore = require('./local-store');

const BASE_URL = 'http://localhost:8080';
const MODE_KEY = 'pz_data_mode';

function isLocalMode() {
  return wx.getStorageSync(MODE_KEY) !== 'server';
}
function getDataMode() {
  return isLocalMode() ? 'local' : 'server';
}
function setDataMode(mode) {
  wx.setStorageSync(MODE_KEY, mode === 'server' ? 'server' : 'local');
}

/* ---------------- 真实后端分支 ---------------- */

function getToken() {
  return wx.getStorageSync('token') || '';
}

function request(path, { method = 'GET', data, auth = true, raw = false } = {}) {
  return new Promise((resolve, reject) => {
    wx.request({
      url: BASE_URL + path,
      method,
      data,
      responseType: raw ? 'arraybuffer' : 'text',
      header: {
        'content-type': 'application/json',
        // 注意：不能走 Authorization Bearer——后端把 Bearer 预留给 API Token 通道，
        // JWT 需要以 Cookie 头形式携带（与 v1 行为一致）
        ...(auth && getToken() ? { Cookie: 'token=' + getToken() } : {}),
      },
      success(res) {
        if (raw) {
          if (res.statusCode >= 400) return reject({ message: '请求失败 ' + res.statusCode, statusCode: res.statusCode });
          return resolve(res);
        }
        // 401 才是真正的鉴权失效；网络/5xx 不踢登录（修复 v1 的粗暴行为）
        if (res.statusCode === 401) {
          wx.removeStorageSync('token');
          wx.removeStorageSync('user');
          wx.reLaunch({ url: '/pages/login/login' });
          return reject({ message: '登录已过期', statusCode: 401 });
        }
        const body = res.data || {};
        if (res.statusCode >= 400 || body.status === 1) {
          return reject({ message: body.msg || '请求失败 ' + res.statusCode, statusCode: res.statusCode, errCode: body.errCode });
        }
        resolve(body.data !== undefined ? body.data : body);
      },
      fail(err) {
        reject({ message: '网络异常，请稍后重试', network: true, raw: err });
      },
    });
  });
}

function wxLogin() {
  return new Promise((resolve, reject) => {
    wx.login({
      success: (r) => (r.code ? resolve(r.code) : reject({ message: 'wx.login 未返回 code' })),
      fail: () => reject({ message: '微信登录失败' }),
    });
  });
}

/* ---------------- 统一出口 ---------------- */

const real = {
  async ensureAuth() {
    const user = wx.getStorageSync('user');
    if (getToken() && user) return user;
    throw { message: '未登录', statusCode: 401 };
  },

  async wechatLogin() {
    const code = await wxLogin();
    const data = await request('/api/auth/wechat-login', { method: 'POST', data: { code }, auth: false });
    // 后端走 cookie 下发 JWT；小程序端从 set-cookie 兜底不行时让后端同时返回 token 字段
    if (data.token) wx.setStorageSync('token', data.token);
    wx.setStorageSync('user', data.user || data);
    return data.user || data;
  },

  async passwordLogin(username, password) {
    const data = await request('/api/auth/login', { method: 'POST', data: { username, password }, auth: false });
    if (data.token) wx.setStorageSync('token', data.token);
    wx.setStorageSync('user', data.user || data);
    return data.user || data;
  },

  async register(username, email, password) {
    return request('/api/auth/register', { method: 'POST', data: { username, email, password }, auth: false });
  },

  async logout() {
    try { await request('/api/auth/logout', { method: 'POST' }); } catch (e) {}
    wx.removeStorageSync('token');
    wx.removeStorageSync('user');
  },

  listProjects: (q) => request('/api/projects', { data: { page: 1, size: 100, ...(q || {}) } }),
  createProject: (d) => request('/api/projects', { method: 'POST', data: d }),
  archiveProject: (id, archived) => request(`/api/projects/${id}/archive`, { method: 'POST', data: { archived } }),
  deleteProject: (id) => request(`/api/projects/${id}`, { method: 'DELETE' }),
  shareToken: (id) => request(`/api/projects/${id}/share-token`, { method: 'POST' }),

  getProject: async (id) => {
    // 后端没有单项目详情接口，用列表 + 成员 + 记录三处拼出详情页需要的数据
    const [recordsRes, membersRes, listRes] = await Promise.all([
      request(`/api/projects/${id}/records`),
      request(`/api/projects/${id}/members`),
      request('/api/projects', { data: { page: 1, size: 100 } }),
    ]);
    const members = (membersRes.rows || []).map((m) => m.name);
    const summary = (listRes.rows || []).find((p) => p.projectId === Number(id)) || {};
    return { ...summary, records: recordsRes.rows || [], members, memberList: membersRes.rows || [] };
  },
  addMembers: (id, names) => request(`/api/projects/${id}/members`, { method: 'POST', data: { names } }),
  renameMember: (id, memberId, name) => request(`/api/projects/${id}/members/${memberId}`, { method: 'PUT', data: { name } }),
  removeMember: (id, memberId) => request(`/api/projects/${id}/members/${memberId}`, { method: 'DELETE' }),
  listMembers: (id) => request(`/api/projects/${id}/members`),

  addRecord: (id, rec) => request(`/api/projects/${id}/records`, { method: 'POST', data: rec }),
  updateRecord: (id, recordId, rec) => request(`/api/projects/${id}/records/${recordId}`, { method: 'PUT', data: rec }),
  deleteRecord: (id, recordId) => request(`/api/projects/${id}/records/${recordId}`, { method: 'DELETE' }),

  settlement: (id) => request(`/api/projects/${id}/settlement`),
  statistics: (id) => request(`/api/projects/${id}/statistics`),

  shareRecords: (token) => request(`/api/share/${token}/records`, { auth: false }),
  shareSettlement: (token) => request(`/api/share/${token}/settlement`, { auth: false }),
};

/* ---------------- 本地存储 API（模拟异步延迟） ---------------- */

function wrap(fn) {
  return (...args) =>
    new Promise((resolve, reject) => {
      setTimeout(() => {
        try {
          resolve(fn(...args));
        } catch (e) {
          reject(e);
        }
      }, 200);
    });
}

const localApi = {
  ensureAuth: wrap(localStore.user),
  updateUser: wrap(localStore.updateUser),
  wechatLogin: wrap(localStore.user),
  passwordLogin: wrap(localStore.user),
  register: wrap(() => ({})),
  logout: wrap(() => {}),
  listProjects: wrap(localStore.listProjects),
  getProject: wrap(localStore.getProject),
  createProject: wrap(localStore.createProject),
  addMembers: wrap(localStore.addMembers),
  renameMember: wrap(localStore.renameMember),
  removeMember: wrap(localStore.removeMember),
  addRecord: wrap(localStore.addRecord),
  updateRecord: wrap(localStore.updateRecord),
  deleteRecord: wrap(localStore.deleteRecord),
  deleteProject: wrap(localStore.deleteProject),
  archiveProject: wrap(localStore.archiveProject),
  settlement: wrap(localStore.settlement),
  statistics: wrap(localStore.statistics),
  listMembers: wrap(localStore.listMembers),
  shareToken: wrap(localStore.shareToken),
  shareView: wrap(localStore.shareView),
};

/* ---------------- 动态代理：运行时按 mode 分发到 localApi 或 real ---------------- */

const api = new Proxy({}, {
  get(target, key) {
    // 元属性：始终可用，不代理到具体实现
    if (key === 'USE_LOCAL') return isLocalMode();
    if (key === 'isLocalMode') return isLocalMode;
    if (key === 'getDataMode') return getDataMode;
    if (key === 'setDataMode') return setDataMode;

    const impl = isLocalMode() ? localApi : real;
    const val = impl[key];
    return typeof val === 'function' ? val.bind(impl) : val;
  },
});

module.exports = api;
