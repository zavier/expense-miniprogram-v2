/** 格式化与展示辅助 */

const TYPE_META = {
  '餐饮': { emoji: '🍜', bg: '#FFF1E3' },
  '交通': { emoji: '🚗', bg: '#E8F1FF' },
  '住宿': { emoji: '🏠', bg: '#F0EBFF' },
  '购物': { emoji: '🛍️', bg: '#FFEAF2' },
  '娱乐': { emoji: '🎮', bg: '#E9F8EC' },
  '医疗': { emoji: '💊', bg: '#EAF7F8' },
  '其他': { emoji: '📦', bg: '#F1F2F5' },
};

const TYPE_NAMES = Object.keys(TYPE_META);

/** 成员首字圆的稳定配色（按名字哈希取色） */
const AVATAR_COLORS = ['#5A5FE9', '#00B37E', '#F59E0B', '#EC4899', '#0EA5E9', '#8B5CF6', '#F97316', '#14B8A6'];
function avatarColor(name) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

function typeMeta(type) {
  return TYPE_META[type] || TYPE_META['其他'];
}

/** 1234567.8 -> "1,234,567.80" */
function fmtAmount(n) {
  const v = Number(n || 0);
  const sign = v < 0 ? '-' : '';
  const fixed = Math.abs(v).toFixed(2);
  const [int, dec] = fixed.split('.');
  return sign + int.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + dec;
}

/** "2026-07-15" -> { label: "07-15", week: "周二" } */
function fmtDate(iso) {
  const d = new Date(iso + 'T00:00:00');
  const weeks = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return { label: `${m}-${day}`, week: weeks[d.getDay()] };
}

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function greeting() {
  const h = new Date().getHours();
  if (h < 6) return '夜深了';
  if (h < 12) return '早上好';
  if (h < 18) return '下午好';
  return '晚上好';
}

module.exports = { TYPE_META, TYPE_NAMES, avatarColor, typeMeta, fmtAmount, fmtDate, today, greeting };
