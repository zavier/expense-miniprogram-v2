/**
 * AA 结算算法（与 share-expense-ts 后端语义一致）：
 * 每条记录 人均 = round2(金额 / 消费人数)，付款人自身也按是否列入消费成员计份额。
 * netAmount = 实付 - 应摊；正=应收回，负=应付出。
 */

function round2(n) {
  return Math.round(n * 100) / 100;
}

/**
 * @param members string[]
 * @param records [{recordId, payMember, amount, expenseType, payDate, remark, consumers: string[]}]
 * @returns [{ member, paidAmount, consumeAmount, netAmount, details: [] }]
 */
function computeSettlement(members, records) {
  const map = {};
  members.forEach((m) => {
    map[m] = { member: m, paidAmount: 0, consumeAmount: 0, netAmount: 0, details: [] };
  });

  records.forEach((r) => {
    const consumers = r.consumers && r.consumers.length ? r.consumers : [];
    const share = consumers.length ? round2(r.amount / consumers.length) : 0;

    if (map[r.payMember]) {
      map[r.payMember].paidAmount = round2(map[r.payMember].paidAmount + r.amount);
    }
    consumers.forEach((c) => {
      if (map[c]) map[c].consumeAmount = round2(map[c].consumeAmount + share);
    });

    const detail = {
      recordId: r.recordId,
      payMember: r.payMember,
      amount: r.amount,
      expenseType: r.expenseType,
      remark: r.remark || '',
      payDate: r.payDate,
      consumerCount: consumers.length,
      share,
    };
    consumers.forEach((c) => {
      if (map[c]) map[c].details.push({ ...detail, role: c === r.payMember ? 'pay+consume' : 'consume' });
    });
    if (r.payMember && map[r.payMember] && !consumers.includes(r.payMember)) {
      map[r.payMember].details.push({ ...detail, role: 'pay' });
    }
  });

  const rows = Object.keys(map).map((m) => {
    const row = map[m];
    row.netAmount = round2(row.paidAmount - row.consumeAmount);
    return row;
  });
  // 应收回多的排前面
  rows.sort((a, b) => b.netAmount - a.netAmount);
  return rows;
}

/**
 * 贪心撮合转账方案：债务人按欠款从多到少，向债权人多者优先转账。
 * @returns [{ from, to, amount }]
 */
function computeTransfers(settlementRows) {
  const debtors = settlementRows
    .filter((r) => r.netAmount < -0.005)
    .map((r) => ({ name: r.member, amt: round2(-r.netAmount) }))
    .sort((a, b) => b.amt - a.amt);
  const creditors = settlementRows
    .filter((r) => r.netAmount > 0.005)
    .map((r) => ({ name: r.member, amt: r.netAmount }))
    .sort((a, b) => b.amt - a.amt);

  const transfers = [];
  let i = 0, j = 0;
  while (i < debtors.length && j < creditors.length) {
    const pay = Math.min(debtors[i].amt, creditors[j].amt);
    const v = round2(pay);
    if (v > 0) transfers.push({ from: debtors[i].name, to: creditors[j].name, amount: v });
    debtors[i].amt = round2(debtors[i].amt - v);
    creditors[j].amt = round2(creditors[j].amt - v);
    if (debtors[i].amt <= 0.005) i++;
    if (creditors[j].amt <= 0.005) j++;
  }
  return transfers;
}

/** 距归零还差多少（所有应付总额） */
function unsettledAmount(settlementRows) {
  return round2(
    settlementRows.reduce((s, r) => s + (r.netAmount < 0 ? -r.netAmount : 0), 0)
  );
}

module.exports = { computeSettlement, computeTransfers, unsettledAmount, round2 };
