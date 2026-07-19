const api = require('../../../utils/api');
const { avatarColor } = require('../../../utils/format');

Page({
  data: {
    name: '',
    desc: '',
    memberInput: '',
    members: [],
    submitting: false,
    canSubmit: false,
  },

  onName(e) {
    this.setData({ name: e.detail.value }, () => this.validate());
  },
  onDesc(e) {
    this.setData({ desc: e.detail.value });
  },
  onMemberInput(e) {
    this.setData({ memberInput: e.detail.value.trim() });
  },

  validate() {
    this.setData({ canSubmit: !!this.data.name.trim() && this.data.members.length > 0 });
  },

  addMember() {
    const name = this.data.memberInput;
    if (!name) return;
    if (this.data.members.some((m) => m.name === name)) {
      wx.showToast({ title: '成员已存在', icon: 'none' });
      return;
    }
    if (this.data.members.length >= 20) {
      wx.showToast({ title: '最多 20 位成员', icon: 'none' });
      return;
    }
    this.setData(
      {
        members: [...this.data.members, { name, initial: name.slice(0, 1), color: avatarColor(name) }],
        memberInput: '',
      },
      () => this.validate()
    );
  },

  removeMember(e) {
    const members = [...this.data.members];
    members.splice(e.currentTarget.dataset.index, 1);
    this.setData({ members }, () => this.validate());
  },

  async submit() {
    if (!this.data.canSubmit || this.data.submitting) return;
    this.setData({ submitting: true });
    try {
      const p = await api.createProject({
        name: this.data.name.trim(),
        description: this.data.desc.trim(),
        members: this.data.members.map((m) => m.name),
      });
      wx.vibrateShort({ type: 'light' }).catch(() => {});
      wx.showToast({ title: '账本已创建', icon: 'success' });
      setTimeout(() => {
        wx.redirectTo({ url: `/pages/project/detail/detail?id=${p.projectId}&guide=1` });
      }, 600);
    } catch (e) {
      wx.showToast({ title: e.message || '创建失败', icon: 'none' });
      this.setData({ submitting: false });
    }
  },
});
