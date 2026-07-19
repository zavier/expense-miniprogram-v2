const api = require('../../utils/api');

Page({
  data: {
    loading: false,
    pwOpen: false,
    isRegister: false,
    username: '',
    email: '',
    password: '',
    isLocal: api.isLocalMode(),
  },

  onLoad() {
    // 本地模式：无需微信登录，自动以本地用户身份进入
    if (api.isLocalMode()) {
      this.done(getApp().globalData.user || wx.getStorageSync('user') || { id: 1, userName: '我', email: '' });
    }
  },

  switchToLocal() {
    api.setDataMode('local');
    wx.removeStorageSync('token');
    const localUser = { id: 1, userName: '我', email: '' };
    wx.setStorageSync('user', localUser);
    getApp().globalData.user = localUser;
    wx.reLaunch({ url: '/pages/project/list/list' });
  },

  togglePw() { this.setData({ pwOpen: !this.data.pwOpen }); },
  toggleMode() { this.setData({ isRegister: !this.data.isRegister }); },
  onUsername(e) { this.setData({ username: e.detail.value.trim() }); },
  onEmail(e) { this.setData({ email: e.detail.value.trim() }); },
  onPassword(e) { this.setData({ password: e.detail.value }); },

  done(user) {
    getApp().globalData.user = user;
    wx.switchTab({ url: '/pages/project/list/list' });
  },

  async wechatLogin() {
    if (this.data.loading) return;
    this.setData({ loading: true });
    try {
      const user = await api.wechatLogin();
      this.done(user);
    } catch (e) {
      wx.showToast({ title: e.message || '登录失败', icon: 'none' });
      this.setData({ loading: false });
    }
  },

  async passwordSubmit() {
    const { username, email, password, isRegister } = this.data;
    if (!username || !password) {
      wx.showToast({ title: '请填写用户名和密码', icon: 'none' });
      return;
    }
    if (isRegister && !email) {
      wx.showToast({ title: '请填写邮箱', icon: 'none' });
      return;
    }
    this.setData({ loading: true });
    try {
      if (isRegister) await api.register(username, email, password);
      const user = await api.passwordLogin(username, password);
      this.done(user);
    } catch (e) {
      wx.showToast({ title: e.message || '操作失败', icon: 'none' });
      this.setData({ loading: false });
    }
  },
});
