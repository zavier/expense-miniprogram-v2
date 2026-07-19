const api = require('./utils/api');

App({
  globalData: {
    user: null,
    // 记一笔后回详情页时触发刷新用的时间戳
    recordDirtyAt: 0,
  },

  onLaunch() {
    // 数字展示字体（可选增强，失败静默回退系统字体）
    if (wx.loadFontFace) {
      wx.loadFontFace({
        global: true,
        family: 'MiSans',
        source: 'url("https://cdn.jsdelivr.net/npm/misans@4.0.0/lib/Normal/MiSans-Demibold.min.ttf")',
        scopes: ['webview', 'native'],
        success: () => {},
        fail: () => {},
      });
    }
    const user = wx.getStorageSync('user');
    if (user) {
      this.globalData.user = user;
    } else if (api.isLocalMode()) {
      // 本地模式：自动初始化本地用户，无需经过登录页
      const localUser = { id: 1, userName: '我', email: '' };
      wx.setStorageSync('user', localUser);
      this.globalData.user = localUser;
    }
  },

  /** 服务端模式下校验登录态，401 时自动跳转登录页；本地模式下直接返回本地用户 */
  ensureAuth() {
    return api.ensureAuth().then((user) => {
      this.globalData.user = user;
      return user;
    });
  },
});
