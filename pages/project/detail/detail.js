const api = require('../../../utils/api');
const { avatarColor, typeMeta, fmtAmount, fmtDate } = require('../../../utils/format');
const { computeSettlement, computeTransfers, unsettledAmount, round2 } = require('../../../utils/settle');

Page({
  data: {
    id: null,
    loading: true,
    isShared: false,
    isLocal: false,
    project: { projectName: '', avatarList: [], avatarListFull: [] },
    groups: [],
    balance: [],
    settled: false,
    unsettledText: '0.00',
    transfersCount: 0,
    memberSheet: false,
    newMember: '',
  },

  onLoad(options) {
    this.setData({ id: options.id, isLocal: api.USE_LOCAL });
    if (api.USE_LOCAL) wx.hideShareMenu();
    if (options.guide) {
      setTimeout(() => wx.showToast({ title: '点「记一笔」开始记账', icon: 'none' }), 800);
    }
  },

  onShow() {
    // 记账/编辑返回后刷新
    if (this.data.id) this.refresh();
  },

  onPullDownRefresh() {
    this.refresh().then(() => wx.stopPullDownRefresh());
  },

  async refresh() {
    try {
      const p = await api.getProject(this.data.id);
      this.render(p);
    } catch (e) {
      wx.showToast({ title: e.message || '加载失败', icon: 'none' });
      this.setData({ loading: false });
    }
  },

  render(p) {
    const memberNames = p.members || (p.avatarListFull || []).map((m) => m.name);
    const records = (p.records || []).slice().sort((a, b) => (a.payDate < b.payDate ? 1 : -1));

    // 按日期分组
    const groupMap = {};
    records.forEach((r) => {
      const g = (groupMap[r.payDate] = groupMap[r.payDate] || { date: r.payDate, ...fmtDate(r.payDate), total: 0, records: [] });
      g.total = round2(g.total + r.amount);
      g.records.push({
        ...r,
        meta: typeMeta(r.expenseType),
        amountText: fmtAmount(r.amount),
        perText: fmtAmount(r.consumers.length ? r.amount / r.consumers.length : 0),
      });
    });
    const groups = Object.values(groupMap).map((g) => ({ ...g, totalText: fmtAmount(g.total) }));

    // 结算
    const settle = computeSettlement(memberNames, records);
    const transfers = computeTransfers(settle);

    this.setData({
      loading: false,
      project: {
        ...p,
        avatarList: memberNames.slice(0, 8).map((n) => ({ initial: n.slice(0, 1), color: avatarColor(n) })),
        avatarListFull: memberNames.map((n) => ({ name: n, initial: n.slice(0, 1), color: avatarColor(n) })),
      },
      groups,
      balance: settle.map((s) => ({ member: s.member, netAmount: s.netAmount })),
      settled: unsettledAmount(settle) <= 0.005,
      unsettledText: fmtAmount(unsettledAmount(settle)),
      transfersCount: transfers.length,
    });
    wx.setNavigationBarTitle({ title: p.projectName || '账本详情' });
  },

  /* ---------- 记录操作 ---------- */

  onRecordLongPress(e) {
    const r = e.currentTarget.dataset.record;
    wx.showActionSheet({
      itemList: ['编辑', '删除'],
      success: ({ tapIndex }) => {
        if (tapIndex === 0) {
          wx.navigateTo({
            url: `/pages/expense/edit/edit?projectId=${this.data.id}&recordId=${r.recordId}`,
          });
        } else if (tapIndex === 1) {
          wx.showModal({
            title: '删除记录',
            content: `确定删除「${r.remark || r.expenseType}」¥${r.amountText} 吗？`,
            confirmText: '删除',
            confirmColor: '#FF6B5E',
            success: async (m) => {
              if (!m.confirm) return;
              try {
                await api.deleteRecord(this.data.id, r.recordId);
                wx.showToast({ title: '已删除', icon: 'success' });
                this.refresh();
              } catch (err) {
                wx.showToast({ title: err.message || '删除失败', icon: 'none' });
              }
            },
          });
        }
      },
    });
  },

  /* ---------- 成员管理 ---------- */

  openMembers() { this.setData({ memberSheet: true }); },
  closeMembers() { this.setData({ memberSheet: false, newMember: '' }); },
  onNewMember(e) { this.setData({ newMember: e.detail.value.trim() }); },

  async addMember() {
    const name = this.data.newMember;
    if (!name) return;
    try {
      await api.addMembers(this.data.id, [name]);
      this.setData({ newMember: '' });
      wx.showToast({ title: '已添加', icon: 'success' });
      this.refresh();
    } catch (e) {
      wx.showToast({ title: e.message || '添加失败', icon: 'none' });
    }
  },

  removeMember(e) {
    const name = e.currentTarget.dataset.name;
    wx.showModal({
      title: '移除成员',
      content: `确定把「${name}」移出账本吗？`,
      confirmText: '移除',
      confirmColor: '#FF6B5E',
      success: async (m) => {
        if (!m.confirm) return;
        try {
          // 本地模式按名字移除；服务端模式后端按成员 id 移除
          const ref = api.USE_LOCAL
            ? name
            : ((this.data.project.memberList || []).find((x) => x.name === name) || {}).id;
          await api.removeMember(this.data.id, ref);
          wx.showToast({ title: '已移除', icon: 'success' });
          this.refresh();
        } catch (err) {
          wx.showToast({ title: err.message || '移除失败', icon: 'none' });
        }
      },
    });
  },

  /* ---------- 跳转与分享 ---------- */

  goEdit() {
    wx.navigateTo({ url: `/pages/expense/edit/edit?projectId=${this.data.id}` });
  },
  goSettlement() {
    wx.navigateTo({ url: `/pages/settlement/settlement?id=${this.data.id}` });
  },
  goStats() {
    wx.navigateTo({ url: `/pages/stats/stats?id=${this.data.id}` });
  },

  noop() {},

  async onShareAppMessage() {
    let token = '';
    try {
      const t = await api.shareToken(this.data.id);
      token = t.token || t;
    } catch (e) {}
    if (api.USE_LOCAL) {
      return {
        title: `「${this.data.project.projectName}」的账单（本机预览）`,
        path: `/pages/share/share?token=&id=${this.data.id}`,
      };
    }
    return {
      title: `「${this.data.project.projectName}」的账单，快来看看你摊了多少`,
      path: `/pages/share/share?token=${encodeURIComponent(token)}&id=${this.data.id}`,
    };
  },
});
