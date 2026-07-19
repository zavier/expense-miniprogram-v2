const api = require('../../utils/api');
const { avatarColor, typeMeta, fmtAmount, fmtDate, round2 } = { ...require('../../utils/format'), round2: require('../../utils/settle').round2 };
const { computeSettlement } = require('../../utils/settle');

Page({
  data: {
    loading: true,
    error: '',
    isLocal: false,
    project: {},
    balance: [],
    rows: [],
    groups: [],
  },

  onLoad(options) {
    this.token = options.token || '';
    this.id = options.id;
    this.setData({ isLocal: api.USE_LOCAL });
    this.refresh();
  },

  async refresh() {
    try {
      if (api.USE_LOCAL) {
        // 本地模式：根据传入的 id 预览本机账本
        const v = await api.shareView(this.id);
        this.render(v.project, v.records, v.settlement);
      } else {
        const [recRes, setRes] = await Promise.all([
          api.shareRecords(this.token),
          api.shareSettlement(this.token),
        ]);
        const settle = setRes.members || [];
        this.render(
          { projectName: setRes.projectName, projectDesc: '' },
          recRes.rows || [],
          settle
        );
      }
    } catch (e) {
      const isLocalErr = api.USE_LOCAL && (e.message || '').includes('不存在');
      this.setData({
        loading: false,
        error: isLocalErr
          ? '本地模式下，账本数据仅保存在本机，无法跨设备查看。\n请让分享人在自己的手机上预览。'
          : (e.message || '分享已失效'),
      });
    }
  },

  render(project, records, settleRows) {
    const groupMap = {};
    (records || [])
      .slice()
      .sort((a, b) => (a.payDate < b.payDate ? 1 : -1))
      .forEach((r) => {
        const g = (groupMap[r.payDate] = groupMap[r.payDate] || { date: r.payDate, ...fmtDate(r.payDate), total: 0, records: [] });
        g.total = round2(g.total + r.amount);
        g.records.push({ ...r, meta: typeMeta(r.expenseType), amountText: fmtAmount(r.amount) });
      });

    this.setData({
      loading: false,
      project,
      balance: settleRows.map((r) => ({ member: r.member, netAmount: r.netAmount })),
      rows: settleRows.map((r) => ({
        ...r,
        color: avatarColor(r.member),
        paidText: fmtAmount(r.paidAmount),
        netText: fmtAmount(Math.abs(r.netAmount)),
      })),
      groups: Object.values(groupMap).map((g) => ({ ...g, totalText: fmtAmount(g.total) })),
    });
    wx.setNavigationBarTitle({ title: project.projectName || '分享的账单' });
  },

  goHome() {
    wx.switchTab({ url: '/pages/project/list/list' });
  },
});
