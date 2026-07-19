const api = require('../../utils/api');
const { avatarColor } = require('../../utils/format');

Page({
  data: {
    user: {},
    userInitial: '',
    userColor: '#5A5FE9',
    aboutShow: false,
    dataMode: 'local',
  },

  onShow() {
    const tab = this.getTabBar && this.getTabBar();
    if (tab) tab.setData({ selected: 1 });
    const user = getApp().globalData.user || wx.getStorageSync('user') || {};
    this.setData({
      user,
      userInitial: (user.userName || '友').slice(0, 1),
      userColor: avatarColor(user.userName || '友'),
      dataMode: api.getDataMode(),
    });
  },

  switchDataMode() {
    const next = api.getDataMode() === 'local' ? 'server' : 'local';
    wx.showModal({
      title: '切换数据模式',
      content: next === 'local'
        ? '数据将保存在手机本地，可离线记账。本地与服务器的数据各自独立，不会自动同步。'
        : '数据将从服务器获取，支持多设备查看。需要网络连接，本地数据不会自动上传至服务器。',
      confirmText: '确认切换',
      success: (m) => {
        if (!m.confirm) return;
        // 清除旧模式的身份状态
        wx.removeStorageSync('user');
        wx.removeStorageSync('token');
        getApp().globalData.user = null;

        api.setDataMode(next);

        if (next === 'local') {
          // 本地模式：自动创建本地用户，进入列表页
          const localUser = { id: 1, userName: '我', email: '' };
          wx.setStorageSync('user', localUser);
          getApp().globalData.user = localUser;
          wx.reLaunch({ url: '/pages/project/list/list' });
        } else {
          // 服务端模式：跳转登录页重新认证
          wx.reLaunch({ url: '/pages/login/login' });
        }
      },
    });
  },

  editNickname() {
    if (api.getDataMode() !== 'local') return;
    wx.showModal({
      title: '修改昵称',
      editable: true,
      placeholderText: '输入你的昵称',
      content: this.data.user.userName || '我',
      success: async (m) => {
        if (!m.confirm || !m.content) return;
        try {
          const updated = await api.updateUser({ userName: m.content.trim() });
          wx.setStorageSync('user', updated);
          getApp().globalData.user = updated;
          this.setData({
            user: updated,
            userInitial: updated.userName.slice(0, 1),
            userColor: avatarColor(updated.userName),
          });
          wx.showToast({ title: '昵称已更新', icon: 'success' });
        } catch (e) {
          wx.showToast({ title: e.message || '修改失败', icon: 'none' });
        }
      },
    });
  },

  about() { this.setData({ aboutShow: true }); },
  closeAbout() { this.setData({ aboutShow: false }); },

  logout() {
    wx.showModal({
      title: '退出登录',
      content: '退出后需要重新登录才能记账',
      confirmText: '退出',
      confirmColor: '#FF6B5E',
      success: async (m) => {
        if (!m.confirm) return;
        await api.logout();
        getApp().globalData.user = null;
        wx.reLaunch({ url: '/pages/login/login' });
      },
    });
  },
});
