const api = require('../../../utils/api');
const { greeting, avatarColor, fmtAmount } = require('../../../utils/format');
const { computeSettlement } = require('../../../utils/settle');

Page({
  data: {
    loading: true,
    greeting: greeting(),
    userName: '',
    userInitial: '',
    userColor: '#5A5FE9',
    keyword: '',
    projects: [],
    overview: { totalExpenseText: '0.00', activeCount: 0 },
  },

  onShow() {
    const tab = this.getTabBar && this.getTabBar();
    if (tab) tab.setData({ selected: 0 });
    this.refresh();
  },

  onPullDownRefresh() {
    this.refresh().then(() => wx.stopPullDownRefresh());
  },

  async refresh() {
    try {
      const app = getApp();
      const user = await app.ensureAuth();
      const { rows } = await api.listProjects(this.data.keyword ? { name: this.data.keyword } : {});
      // 补充各账本净额，驱动卡片上的 mini 平衡条
      await Promise.all(
        (rows || []).map((r) =>
          api.settlement(r.projectId)
            .then((s) => { r.balance = s.members.map((m) => ({ member: m.member, netAmount: m.netAmount })); })
            .catch(() => {})
        )
      );
      const projects = (rows || [])
        .map((p) => this.decorate(p))
        .sort((a, b) => (a.archived ? 1 : 0) - (b.archived ? 1 : 0));
      this.setData({
        loading: false,
        userName: user.userName || '朋友',
        userInitial: (user.userName || '友').slice(0, 1),
        userColor: avatarColor(user.userName || '友'),
        projects,
        overview: {
          totalExpenseText: fmtAmount(projects.reduce((s, p) => s + (p.totalExpense || 0), 0)),
          activeCount: projects.filter((p) => !p.archived).length,
        },
      });
    } catch (e) {
      if (e.statusCode !== 401) wx.showToast({ title: e.message || '加载失败', icon: 'none' });
      this.setData({ loading: false });
    }
  },

  decorate(p) {
    const names = p.members || [];
    return {
      ...p,
      totalExpenseText: fmtAmount(p.totalExpense),
      avatarList: names.slice(0, 4).map((n) => ({ initial: n.slice(0, 1), color: avatarColor(n) })),
      moreMember: names.length > 4 ? names.length - 4 : 0,
      // mini 平衡条：本地模式下用结算净额；服务端模式由列表接口返回 members 净额时同理
      balance: (p.balance || names.map((n) => ({ member: n, netAmount: 0 }))),
    };
  },

  onSearch(e) {
    this.setData({ keyword: e.detail.value.trim() });
    clearTimeout(this._t);
    this._t = setTimeout(() => this.refresh(), 300);
  },

  goDetail(e) {
    wx.navigateTo({ url: `/pages/project/detail/detail?id=${e.currentTarget.dataset.id}` });
  },

  /* 长按卡片：归档 / 恢复 / 删除 */
  onProjectLongPress(e) {
    const id = e.currentTarget.dataset.id;
    const p = this.data.projects.find((x) => x.projectId === id);
    if (!p) return;
    wx.showActionSheet({
      itemList: [p.archived ? '恢复账本' : '标记完成（归档）', '删除账本'],
      success: ({ tapIndex }) => {
        if (tapIndex === 0) this.toggleArchive(p);
        else if (tapIndex === 1) this.confirmDelete(p);
      },
    });
  },

  async toggleArchive(p) {
    try {
      await api.archiveProject(p.projectId, !p.archived);
      wx.showToast({ title: p.archived ? '已恢复' : '已归档', icon: 'success' });
      this.refresh();
    } catch (e) {
      wx.showToast({ title: e.message || '操作失败', icon: 'none' });
    }
  },

  confirmDelete(p) {
    wx.showModal({
      title: '删除账本',
      content: `确定删除「${p.projectName}」吗？账本下的 ${p.totalRecord} 笔记录会一起删除，不可恢复。`,
      confirmText: '删除',
      confirmColor: '#FF6B5E',
      success: async (m) => {
        if (!m.confirm) return;
        try {
          await api.deleteProject(p.projectId);
          wx.showToast({ title: '已删除', icon: 'success' });
          this.refresh();
        } catch (e) {
          wx.showToast({ title: e.message || '删除失败', icon: 'none' });
        }
      },
    });
  },

  goCreate() {
    wx.navigateTo({ url: '/pages/project/create/create' });
  },

  goMine() {
    wx.switchTab({ url: '/pages/mine/mine' });
  },
});
