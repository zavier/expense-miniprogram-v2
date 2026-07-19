const api = require('../../utils/api');
const { typeMeta, fmtAmount, round2 } = { ...require('../../utils/format'), round2: require('../../utils/settle').round2 };

const TYPE_COLORS = ['#5A5FE9', '#00B37E', '#F59E0B', '#EC4899', '#0EA5E9', '#8B5CF6', '#F97316', '#9BA1AF'];

Page({
  data: {
    id: null,
    summary: { totalText: '0.00', perText: '0.00', recordCount: 0, memberCount: 0 },
    byType: [],
    byMember: [],
    trend: [],
  },

  onLoad(options) {
    this.setData({ id: options.id });
  },

  onShow() {
    if (this.data.id) this.refresh();
  },

  async refresh() {
    try {
      const s = await api.statistics(this.data.id);
      this.render(s);
    } catch (e) {
      wx.showToast({ title: e.message || '加载失败', icon: 'none' });
    }
  },

  render(s) {
    const { summary, byType, byMember, records, dailyTrend } = s;

    const typeRows = (byType || []).map((t, i) => ({
      ...t,
      meta: typeMeta(t.type),
      color: TYPE_COLORS[i % TYPE_COLORS.length],
      amountText: fmtAmount(t.amount),
    }));

    const maxPaid = Math.max(...(byMember || []).map((m) => Math.max(m.paidAmount, m.consumeAmount)), 0.01);
    const memberRows = (byMember || [])
      .slice()
      .sort((a, b) => b.paidAmount - a.paidAmount)
      .map((m) => ({
        ...m,
        paidText: fmtAmount(m.paidAmount),
        // 0 消费/付款的成员不画条，仅参与者显示比例条
        paidPct: m.paidAmount ? Math.max(2, Math.round((m.paidAmount / maxPaid) * 100)) : 0,
        consumePct: m.consumeAmount ? Math.max(2, Math.round((m.consumeAmount / maxPaid) * 100)) : 0,
      }));

    // 近 14 天趋势：服务端返回 dailyTrend（按天聚合、补零）；本地模式从 records 现算
    let dayRows;
    if (Array.isArray(dailyTrend) && dailyTrend.length) {
      dayRows = dailyTrend.map((d) => ({ key: d.date, label: d.date.slice(5).replace('-', '/'), amount: d.amount }));
    } else {
      const map = {};
      dayRows = [];
      for (let i = 13; i >= 0; i--) {
        const d = new Date(Date.now() - i * 86400000);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        map[key] = 0;
        dayRows.push({ key, label: `${d.getMonth() + 1}/${d.getDate()}`, amount: 0 });
      }
      (records || []).forEach((r) => {
        if (map[r.payDate] !== undefined) map[r.payDate] = round2(map[r.payDate] + r.amount);
      });
      dayRows.forEach((d) => (d.amount = map[d.key]));
    }
    const maxDay = Math.max(...dayRows.map((d) => d.amount), 0.01);
    const trend = dayRows.map((d, i) => ({
      date: d.key,
      label: i % 2 === 0 ? d.label : '',
      // $0 的天不画柱子（h=0），非 0 天最小 3% 保证可点可读
      h: d.amount ? Math.max(3, Math.round((d.amount / maxDay) * 100)) : 0,
    }));

    this.setData({
      summary: {
        totalText: fmtAmount(summary.totalAmount),
        perText: fmtAmount(summary.memberCount ? summary.totalAmount / summary.memberCount : 0),
        recordCount: summary.recordCount,
        memberCount: summary.memberCount,
      },
      byType: typeRows,
      byMember: memberRows,
      trend,
    });

    this.drawDonut(typeRows, summary.totalAmount);
  },

  drawDonut(rows, total) {
    if (!rows.length) return;
    wx.createSelectorQuery()
      .in(this)
      .select('#donut')
      .fields({ node: true, size: true })
      .exec((res) => {
        if (!res || !res[0] || !res[0].node) return;
        const canvas = res[0].node;
        const ctx = canvas.getContext('2d');
        const dpr = wx.getWindowInfo ? wx.getWindowInfo().pixelRatio : 2;
        const w = res[0].width, h = res[0].height;
        canvas.width = w * dpr;
        canvas.height = h * dpr;
        ctx.scale(dpr, dpr);

        const cx = w / 2, cy = h / 2, r = Math.min(w, h) / 2 - 6, inner = r * 0.62;
        let angle = -Math.PI / 2;
        rows.forEach((t) => {
          const sweep = (t.amount / total) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(cx, cy, r, angle, angle + sweep);
          ctx.arc(cx, cy, inner, angle + sweep, angle, true);
          ctx.closePath();
          ctx.fillStyle = t.color;
          ctx.fill();
          angle += sweep;
        });

        // 中心文字
        ctx.fillStyle = '#9BA1AF';
        ctx.font = '10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('总支出', cx, cy - 6);
        ctx.fillStyle = '#181B23';
        ctx.font = 'bold 13px sans-serif';
        ctx.fillText(`¥${fmtAmount(total)}`, cx, cy + 14);
      });
  },
});
