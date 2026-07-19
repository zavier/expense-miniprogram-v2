# CONTEXT.md — 拼账 领域术语

## 核心概念

- **账本 (Project)**: 一个 AA 分账场景。有名称、描述，包含成员列表和消费记录。可归档。
- **成员 (Member)**: 账本的参与者，由名字标识。在服务端模式下有数字 id；本地模式下按名字唯一。
- **消费记录 (Record)**: 一笔消费，包含：付款人 (payMember)、金额 (amount)、日期 (payDate)、费用类型 (expenseType)、备注 (remark)、消费者列表 (consumers)。
- **费用类型 (ExpenseType)**: 餐饮、交通、住宿、娱乐、购物、医疗、其他 — 每种有固定 emoji 和浅色圆徽。
- **结算 (Settlement)**: 计算每个成员的应付总额 vs 已付总额，得出净额（正=应收、负=应付）。在净额基础上通过贪心算法撮合出最少笔转账方案。
- **归零 (Balance)**: 当所有成员净额 ≤ 0.005 时为"已结清"，平衡条变为青碧色单线。
- **平衡条 (BalanceBar)**: 以零为中心的发散刻度带，成员圆点按净额左右偏移的签名组件。
- **归档 (Archive)**: 已完成的账本从活跃列表隐藏，可从列表页长按卡片操作。
- **分享 (Share)**: 通过 token 生成账本的只读预览页。服务端模式 token 由后端签发；本地模式仅本机预览。

## 基础设施

- **数据模式 (Data Mode)**: `local` | `server`。决定数据读写通道 — 本地 wx.storage 或远端 REST API。运行时通过 `pz_data_mode` (storage key) 切换。
- **本地存储 (Local Store)**: 以 `pz_local_db_v1` 为 key 持久化在 wx.storage 中的完整数据库（用户、账本、记录）。`local-store.js` 提供同步 CRUD，`api.js` 用 200ms 延迟包装为异步 Promise。
- **本地用户 (Local User)**: 本地模式下的用户身份。仅有 userName，无需密码或微信授权。首次启动自动创建（默认名"我"），可在「我的」页面点按昵称修改。切换至本地模式时自动初始化，无需登录。
- **JWT Token**: 服务端模式的鉴权凭证，通过 Cookie 头携带（非 Bearer），401 时清除并跳转登录页。
