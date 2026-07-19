const api = require('../../../utils/api');
const { TYPE_META, TYPE_NAMES, today, fmtAmount } = require('../../../utils/format');

Page({
  data: {
    projectId: null,
    recordId: null,
    isEdit: false,
    members: [],
    amount: '',          // 字符串，如 "12.30"
    perText: '',
    payMember: '',
    consumersMap: {},
    allSelected: true,
    typeList: TYPE_NAMES.map((n) => ({ name: n, ...TYPE_META[n] })),
    expenseType: '餐饮',
    customType: '',
    payDate: today(),
    remark: '',
    canSave: false,
    saving: false,
  },

  onLoad(options) {
    this.setData({
      projectId: options.projectId,
      recordId: options.recordId || null,
      isEdit: !!options.recordId,
    });
    wx.setNavigationBarTitle({ title: options.recordId ? '编辑记录' : '记一笔' });
    this.bootstrap();
  },

  async bootstrap() {
    try {
      const p = await api.getProject(this.data.projectId);
      const members = p.members || [];
      const consumersMap = {};
      members.forEach((m) => (consumersMap[m] = true));
      this.setData({ members, consumersMap, payMember: members[0] || '' });

      if (this.data.isEdit) {
        const r = (p.records || []).find((x) => x.recordId === Number(this.data.recordId));
        if (r) {
          const map = {};
          members.forEach((m) => (map[m] = r.consumers.includes(m)));
          const builtin = TYPE_NAMES.includes(r.expenseType);
          this.setData({
            amount: String(r.amount),
            payMember: r.payMember,
            consumersMap: map,
            allSelected: r.consumers.length === members.length,
            expenseType: builtin ? r.expenseType : '其他',
            customType: builtin ? '' : r.expenseType,
            payDate: r.payDate,
            remark: r.remark || '',
          });
        }
      }
      this.syncAmount();
      this.validate();
    } catch (e) {
      wx.showToast({ title: e.message || '加载失败', icon: 'none' });
    }
  },

  /* ---------- 金额输入（系统数字键盘） ---------- */

  onAmount(e) {
    // 只保留数字和一个小数点，两位小数封顶，整数位最多 7 位
    let v = String(e.detail.value).replace(/[^\d.]/g, '');
    const firstDot = v.indexOf('.');
    if (firstDot >= 0) {
      v = v.slice(0, firstDot + 1) + v.slice(firstDot + 1).replace(/\./g, '');
      const [i, d] = v.split('.');
      v = i.slice(0, 7) + '.' + (d || '').slice(0, 2);
    } else {
      v = v.slice(0, 7);
    }
    if (v.length > 1 && v[0] === '0' && v[1] !== '.') v = v.replace(/^0+/, '');
    this.setData({ amount: v }, () => { this.syncAmount(); this.validate(); });
    return v;
  },

  syncAmount() {
    const v = parseFloat(this.data.amount);
    const ok = !isNaN(v) && v > 0;
    const consumerCount = Object.values(this.data.consumersMap).filter(Boolean).length;
    this.setData({
      perText: ok && consumerCount ? fmtAmount(v / consumerCount) : '',
    });
  },

  /* ---------- 表单选择 ---------- */

  selectPayer(e) {
    this.setData({ payMember: e.currentTarget.dataset.name }, () => this.validate());
  },

  toggleConsumer(e) {
    const name = e.currentTarget.dataset.name;
    const map = { ...this.data.consumersMap, [name]: !this.data.consumersMap[name] };
    const allSelected = this.data.members.every((m) => map[m]);
    this.setData({ consumersMap: map, allSelected }, () => { this.syncAmount(); this.validate(); });
  },

  toggleAll() {
    const target = !this.data.allSelected;
    const map = {};
    this.data.members.forEach((m) => (map[m] = target));
    this.setData({ consumersMap: map, allSelected: target }, () => { this.syncAmount(); this.validate(); });
  },

  selectType(e) {
    this.setData({ expenseType: e.currentTarget.dataset.name });
  },

  onCustomType(e) { this.setData({ customType: e.detail.value.trim() }); },
  onDate(e) { this.setData({ payDate: e.detail.value }); },
  onRemark(e) { this.setData({ remark: e.detail.value }); },

  validate() {
    const v = parseFloat(this.data.amount);
    const hasConsumer = Object.values(this.data.consumersMap).some(Boolean);
    this.setData({
      canSave: !isNaN(v) && v > 0 && !!this.data.payMember && hasConsumer,
    });
  },

  /* ---------- 保存 ---------- */

  async save() {
    if (!this.data.canSave || this.data.saving) return;
    this.setData({ saving: true });
    const expenseType = this.data.expenseType === '其他' && this.data.customType ? this.data.customType : this.data.expenseType;
    const payload = {
      payMember: this.data.payMember,
      amount: Math.round(parseFloat(this.data.amount) * 100) / 100,
      expenseType,
      consumers: this.data.members.filter((m) => this.data.consumersMap[m]),
      payDate: this.data.payDate,
      remark: this.data.remark.trim(),
    };
    try {
      if (this.data.isEdit) {
        await api.updateRecord(this.data.projectId, this.data.recordId, payload);
      } else {
        await api.addRecord(this.data.projectId, payload);
      }
      wx.vibrateShort({ type: 'light' }).catch(() => {});
      wx.showToast({ title: this.data.isEdit ? '已保存' : '已记好', icon: 'success' });
      setTimeout(() => wx.navigateBack(), 500);
    } catch (e) {
      wx.showToast({ title: e.message || '保存失败', icon: 'none' });
      this.setData({ saving: false });
    }
  },
});
