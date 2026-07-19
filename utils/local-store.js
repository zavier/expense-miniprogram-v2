/**
 * 本地数据层：数据持久化在 wx.storage 中，
 * 用户在"本地模式"下可离线使用全部功能。
 * 接口形状与 utils/api.js 的服务端分支完全一致。
 */
const { computeSettlement, computeTransfers } = require('./settle');

const KEY = 'pz_local_db_v1';

function seed() {
  return {
    user: { id: 1, userName: '我', email: '' },
    shareToken: '',
    seq: { project: 0, record: 0, member: 0 },
    projects: [],
  };
}

function load() {
  let db = wx.getStorageSync(KEY);
  if (!db) {
    db = seed();
    wx.setStorageSync(KEY, db);
  }
  return db;
}
function save(db) {
  wx.setStorageSync(KEY, db);
}

function findProject(db, id) {
  const p = db.projects.find((x) => x.id === Number(id));
  if (!p) throw { message: '账本不存在' };
  return p;
}

function projectSummary(p) {
  const total = p.records.reduce((s, r) => s + r.amount, 0);
  return {
    projectId: p.id,
    projectName: p.name,
    projectDesc: p.description,
    archived: p.archived,
    locked: p.locked,
    version: p.version,
    totalMember: p.members.length,
    totalRecord: p.records.length,
    totalExpense: Math.round(total * 100) / 100,
    members: p.members.map((m) => m.name),
  };
}

const localStore = {
  user: () => load().user,

  updateUser({ userName }) {
    const db = load();
    if (userName) db.user.userName = userName;
    save(db);
    return db.user;
  },

  listProjects({ name } = {}) {
    const db = load();
    let rows = db.projects.map(projectSummary);
    if (name) rows = rows.filter((r) => r.projectName.includes(name));
    return { rows, totalCount: rows.length };
  },

  getProject(id) {
    const db = load();
    const p = findProject(db, id);
    return { ...projectSummary(p), records: p.records };
  },

  createProject({ name, description, members }) {
    const db = load();
    const id = ++db.seq.project;
    const p = {
      id, name, description: description || '', archived: false, locked: false, version: 1,
      members: members.map((n, i) => ({ id: db.seq.member + i, name: n })),
      records: [],
    };
    db.seq.member += members.length;
    db.projects.unshift(p);
    save(db);
    return projectSummary(p);
  },

  addMembers(id, names) {
    const db = load();
    const p = findProject(db, id);
    const exist = new Set(p.members.map((m) => m.name));
    names.forEach((n) => {
      if (!exist.has(n)) p.members.push({ id: ++db.seq.member, name: n });
    });
    p.version++;
    save(db);
    return p.members.map((m) => m.name);
  },

  renameMember(id, oldName, newName) {
    const db = load();
    const p = findProject(db, id);
    const m = p.members.find((x) => x.name === oldName);
    if (m) m.name = newName;
    p.records.forEach((r) => {
      if (r.payMember === oldName) r.payMember = newName;
      r.consumers = r.consumers.map((c) => (c === oldName ? newName : c));
    });
    p.version++;
    save(db);
  },

  removeMember(id, name) {
    const db = load();
    const p = findProject(db, id);
    const used = p.records.some((r) => r.payMember === name || r.consumers.includes(name));
    if (used) throw { message: '该成员已有消费记录，不能移除' };
    p.members = p.members.filter((m) => m.name !== name);
    p.version++;
    save(db);
  },

  addRecord(id, rec) {
    const db = load();
    const p = findProject(db, id);
    const record = { ...rec, recordId: ++db.seq.record };
    p.records.push(record);
    save(db);
    return record;
  },

  updateRecord(id, recordId, rec) {
    const db = load();
    const p = findProject(db, id);
    const idx = p.records.findIndex((r) => r.recordId === Number(recordId));
    if (idx < 0) throw { message: '记录不存在' };
    p.records[idx] = { ...rec, recordId: Number(recordId) };
    save(db);
    return p.records[idx];
  },

  deleteRecord(id, recordId) {
    const db = load();
    const p = findProject(db, id);
    p.records = p.records.filter((r) => r.recordId !== Number(recordId));
    save(db);
  },

  deleteProject(id) {
    const db = load();
    db.projects = db.projects.filter((x) => x.id !== Number(id));
    save(db);
  },

  archiveProject(id, archived) {
    const db = load();
    const p = findProject(db, id);
    p.archived = !!archived;
    save(db);
    return projectSummary(p);
  },

  settlement(id) {
    const db = load();
    const p = findProject(db, id);
    const rows = computeSettlement(p.members.map((m) => m.name), p.records);
    return { projectId: p.id, projectName: p.name, members: rows, transfers: computeTransfers(rows) };
  },

  statistics(id) {
    const db = load();
    const p = findProject(db, id);
    const byTypeMap = {};
    p.records.forEach((r) => {
      byTypeMap[r.expenseType] = byTypeMap[r.expenseType] || { type: r.expenseType, amount: 0, count: 0 };
      byTypeMap[r.expenseType].amount = Math.round((byTypeMap[r.expenseType].amount + r.amount) * 100) / 100;
      byTypeMap[r.expenseType].count++;
    });
    const totalAmount = Math.round(p.records.reduce((s, r) => s + r.amount, 0) * 100) / 100;
    const byType = Object.values(byTypeMap)
      .sort((a, b) => b.amount - a.amount)
      .map((t) => ({ ...t, percentage: totalAmount ? Math.round((t.amount / totalAmount) * 1000) / 10 : 0 }));
    return {
      summary: { totalAmount, recordCount: p.records.length, memberCount: p.members.length },
      byType,
      byMember: computeSettlement(p.members.map((m) => m.name), p.records),
      records: p.records,
    };
  },

  shareToken(id) {
    findProject(load(), id);
    return load().shareToken;
  },

  shareView(id) {
    const db = load();
    const p = id ? db.projects.find((x) => x.id === Number(id)) : db.projects[0];
    if (!p) throw { message: '账本不存在或已删除' };
    return {
      project: projectSummary(p),
      records: p.records,
      settlement: computeSettlement(p.members.map((m) => m.name), p.records),
    };
  },

  listMembers(id) {
    const db = load();
    const p = findProject(db, id);
    return { rows: p.members };
  },
};

module.exports = localStore;
