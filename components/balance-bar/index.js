Component({
  options: { styleIsolation: 'shared' },

  properties: {
    members: { type: Array, value: [] },
    size: { type: String, value: 'mini' }, // mini | full
    animate: { type: Boolean, value: false },
  },

  data: {
    dots: [],
    settled: false,
  },

  observers: {
    members(list) {
      this.layout(list || []);
    },
  },

  methods: {
    layout(list) {
      const settled = list.every((m) => Math.abs(m.netAmount || 0) <= 0.005);
      const maxAbs = Math.max(...list.map((m) => Math.abs(m.netAmount || 0)), 0.01);
      // 同名成员纵向错层（full 尺寸下避免圆点互相覆盖）
      const laneCount = {};
      const dots = list.map((m) => {
        const net = m.netAmount || 0;
        // 圆点中心可在 6% ~ 94% 间移动，零在 50%
        const left = 50 + (net / maxAbs) * 44;
        const lane = (laneCount[Math.round(left)] = (laneCount[Math.round(left)] || 0) + 1);
        return {
          member: m.member,
          netAmount: net,
          initial: (m.member || '?').slice(0, 1),
          left: Math.min(94, Math.max(6, left)),
          zStyle: lane > 1 ? `margin-top: ${(lane - 1) * 12}rpx;` : '',
        };
      });
      this.setData({ dots, settled });
    },
  },
});
