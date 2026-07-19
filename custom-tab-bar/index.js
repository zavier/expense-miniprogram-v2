const api = require('../utils/api');

Component({
  options: { styleIsolation: 'shared' },

  data: {
    selected: 0,
    pickerShow: false,
    projects: [],
  },

  pageLifetimes: {
    show() {
      // 当前 tab 高亮由各页面 onShow 里调用 setData 同步
    },
  },

  methods: {
    switchTab(e) {
      const { path, index } = e.currentTarget.dataset;
      this.setData({ selected: index });
      wx.switchTab({ url: path });
    },

    async onAdd() {
      wx.vibrateShort({ type: 'light' }).catch(() => {});
      try {
        const { rows } = await api.listProjects();
        const active = (rows || []).filter((p) => !p.archived);
        if (!active.length) {
          wx.navigateTo({ url: '/pages/project/create/create' });
          return;
        }
        if (active.length === 1) {
          this.gotoEdit(active[0].projectId);
          return;
        }
        this.setData({ projects: active, pickerShow: true });
      } catch (e) {
        wx.showToast({ title: e.message || '加载失败', icon: 'none' });
      }
    },

    pickProject(e) {
      const id = e.currentTarget.dataset.id;
      this.closePicker();
      this.gotoEdit(id);
    },

    gotoEdit(projectId) {
      wx.navigateTo({ url: `/pages/expense/edit/edit?projectId=${projectId}` });
    },

    goCreate() {
      this.closePicker();
      wx.navigateTo({ url: '/pages/project/create/create' });
    },

    closePicker() {
      this.setData({ pickerShow: false });
    },

    noop() {},
  },
});
