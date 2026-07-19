const api = require('../../utils/api');
const { avatarColor, typeMeta, fmtAmount } = require('../../utils/format');
const { computeSettlement, computeTransfers, unsettledAmount } = require('../../utils/settle');

Page({
  data: {
    id: null,
    isLocal: false,
    projectName: '',
    balance: [],
    rows: [],
    transfers: [],
    settled: false,
    unsettledText: '0.00',
  },

  onLoad(options) {
    this.setData({ id: options.id, isLocal: api.USE_LOCAL });
    if (api.USE_LOCAL) wx.hideShareMenu();
  },

  onShow() {
    if (this.data.id) this.refresh();
  },

  onPullDownRefresh() {
    this.refresh().then(() => wx.stopPullDownRefresh());
  },

  async refresh() {
    try {
      if (api.USE_LOCAL) {
        const p = await api.getProject(this.data.id);
        const rows = computeSettlement(p.members, p.records);
        this.render(p.projectName, rows);
      } else {
        const s = await api.settlement(this.data.id);
        this.render(s.projectName, s.members);
      }
    } catch (e) {
      wx.showToast({ title: e.message || '加载失败', icon: 'none' });
    }
  },

  render(projectName, settleRows) {
    const transfers = computeTransfers(settleRows).map((t) => ({
      ...t,
      amountText: fmtAmount(t.amount),
      fromColor: avatarColor(t.from),
      toColor: avatarColor(t.to),
    }));

    const rows = settleRows.map((r) => ({
      ...r,
      color: avatarColor(r.member),
      paidText: fmtAmount(r.paidAmount),
      consumeText: fmtAmount(r.consumeAmount),
      netText: fmtAmount(Math.abs(r.netAmount)),
      expanded: false,
      details: (r.details || []).map((d) => ({
        ...d,
        meta: typeMeta(d.expenseType),
        roleText: d.role === 'consume' ? `摊 ¥${fmtAmount(d.share)}` : '付款',
        amountLabel: d.role === 'consume' ? `-¥${fmtAmount(d.share)}` : `+¥${fmtAmount(d.amount)}`,
      })),
    }));

    this.setData({
      projectName,
      balance: settleRows.map((r) => ({ member: r.member, netAmount: r.netAmount })),
      rows,
      transfers,
      settled: unsettledAmount(settleRows) <= 0.005,
      unsettledText: fmtAmount(unsettledAmount(settleRows)),
    });
    wx.setNavigationBarTitle({ title: `${projectName} · 结算` });
  },

  toggleExpand(e) {
    const i = e.currentTarget.dataset.index;
    this.setData({ [`rows[${i}].expanded`]: !this.data.rows[i].expanded });
  },

  transferText() {
    return this.data.transfers.map((t) => `${t.from} → ${t.to} ¥${t.amountText}`).join('\n');
  },

  copyOne(e) {
    const t = this.data.transfers[e.currentTarget.dataset.index];
    wx.setClipboardData({ data: `${t.from} → ${t.to} ¥${t.amountText}` });
  },

  copyAll() {
    wx.setClipboardData({
      data: `「${this.data.projectName}」转账方案\n${this.transferText()}`,
    });
  },

  onShareAppMessage() {
    return {
      title: `「${this.data.projectName}」结算单：${this.data.transfers.length} 笔转账即可全部结清`,
      path: `/pages/share/share?id=${this.data.id}`,
    };
  },
});
