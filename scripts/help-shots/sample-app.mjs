// Fictional "Acme Ops" product screens used as demo content in the Help Center
// screenshots and the shipped starter config. Everything here is invented: no
// real companies, people or products.

const CSS = `
*{box-sizing:border-box;margin:0}
body{font:15px/1.45 "DejaVu Sans",system-ui,sans-serif;color:#1e293b;background:#f6f8fb;height:100vh;display:flex;overflow:hidden}
aside{width:220px;flex-shrink:0;background:#0f3d3e;color:#cfe5e3;padding:26px 18px;display:flex;flex-direction:column;gap:6px}
aside b{color:#fff;font-size:20px;margin:0 8px 22px}
aside span{padding:10px 12px;border-radius:8px}
aside span.on{background:#1a5f5f;color:#fff;font-weight:700}
main{flex:1;padding:30px 36px;display:flex;flex-direction:column;gap:22px}
header{display:flex;justify-content:space-between;align-items:center}
h1{font-size:27px}
.btn{background:#0f766e;color:#fff;border-radius:8px;padding:11px 20px;font-weight:700;display:inline-block}
.row{display:flex;gap:18px}
.card{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:20px 22px;flex:1}
.card small{color:#64748b;display:block;margin-bottom:6px}
.card strong{font-size:28px}
.up{color:#0f766e;font-weight:700;font-size:13px;margin-top:4px}
table{width:100%;border-collapse:collapse}
th{font-size:12px;color:#64748b;text-align:left;padding:10px 8px;border-bottom:1px solid #e2e8f0}
td{padding:13px 8px;border-bottom:1px solid #eef2f6}
.pill{border-radius:99px;padding:4px 12px;font-size:12px;font-weight:700;background:#d9f2ee;color:#0f766e}
.pill.w{background:#fef0d5;color:#92600a}
.bars{display:flex;align-items:flex-end;gap:20px;height:250px;padding-top:14px}
.bars div{flex:1;background:#7cc5bd;border-radius:6px 6px 0 0}
.bars div:last-child{background:#0f766e}
`

const page = (active, body) => `<!doctype html><html><head><meta charset="utf-8"><title>Acme Ops</title><style>${CSS}</style></head><body>
<aside><b>Acme Ops</b>${['Dashboard', 'Orders', 'Customers', 'Reports', 'Settings']
  .map((n) => `<span class="${n === active ? 'on' : ''}">${n}</span>`).join('')}</aside><main>${body}</main></body></html>`

const kpi = (label, value, note) =>
  `<div class="card"><small>${label}</small><strong>${value}</strong><div class="up">${note}</div></div>`

const table = (heads, rows) => `<div class="card"><table><tr>${heads.map((h) => `<th>${h}</th>`).join('')}</tr>${rows
  .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</table></div>`

const ok = (s) => `<span class="pill">${s}</span>`
const warn = (s) => `<span class="pill w">${s}</span>`

const cover = (eyebrow, title, sub, bg) => `<!doctype html><html><head><meta charset="utf-8"><style>
*{margin:0;box-sizing:border-box}body{height:100vh;background:${bg};color:#fff;font-family:"DejaVu Sans",system-ui,sans-serif;display:flex;flex-direction:column;justify-content:center;padding:0 130px;gap:26px}
small{font-size:22px;letter-spacing:.12em;opacity:.8}h1{font-size:74px;line-height:1.1;max-width:1050px}p{font-size:28px;opacity:.85;max-width:900px}</style></head>
<body><small>${eyebrow}</small><h1>${title}</h1><p>${sub}</p></body></html>`

/** name → HTML. Rendered to 1440x810 PNGs. */
export const SCREENS = {
  dashboard: page('Dashboard', `<header><h1>Good morning, Taylor</h1><span class="btn">New order</span></header>
<div class="row">${kpi('Orders today', '248', '+12% vs yesterday')}${kpi('On-time delivery', '96.4%', '+1.8 pts this month')}${kpi('Open issues', '7', '3 fewer than last week')}</div>
<div class="card"><small>Orders per week</small><div class="bars">${[42, 55, 49, 63, 58, 71, 80, 92].map((h) => `<div style="height:${h}%"></div>`).join('')}</div></div>`),
  orders: page('Orders', `<header><h1>Orders</h1><span class="btn">Export</span></header>${table(['Order', 'Customer', 'Items', 'Total', 'Status'], [
    ['#1048', 'Example Outfitters', '12', '$1,840', ok('Shipped')],
    ['#1047', 'Sample Foods', '4', '$310', warn('Packing')],
    ['#1046', 'Demo Hardware', '26', '$4,125', ok('Shipped')],
    ['#1045', 'Placeholder Books', '9', '$675', ok('Delivered')],
    ['#1044', 'Test Garden Supply', '15', '$2,090', warn('Packing')],
    ['#1043', 'Example Outfitters', '3', '$220', ok('Delivered')],
    ['#1042', 'Sample Foods', '18', '$1,460', ok('Delivered')]])}`),
  customers: page('Customers', `<header><h1>Customers</h1><span class="btn">Add customer</span></header>
<div class="row">${kpi('Active customers', '1,204', '+38 this month')}${kpi('Repeat orders', '64%', '+5 pts this quarter')}</div>${table(['Customer', 'Region', 'Orders', 'Health'], [
    ['Example Outfitters', 'North', '86', ok('Healthy')],
    ['Sample Foods', 'West', '54', ok('Healthy')],
    ['Demo Hardware', 'South', '41', warn('Needs review')],
    ['Placeholder Books', 'East', '29', ok('Healthy')]])}`),
  report: page('Reports', `<header><h1>Monthly report</h1><span class="btn">Share report</span></header>
<div class="row">${kpi('Hours saved', '320', 'per month')}${kpi('Faster fulfilment', '2.4x', 'since rollout')}</div>
<div class="card"><small>Orders processed automatically</small><div class="bars">${[20, 34, 45, 58, 69, 88].map((h) => `<div style="height:${h}%"></div>`).join('')}</div></div>`),
  overview: cover('PRODUCT OVERVIEW', 'Every order in one place', 'A five-minute tour of Acme Ops', '#0f3d3e'),
  story: cover('CUSTOMER STORY', 'Example Outfitters ships twice as fast', 'How one team replaced four spreadsheets', '#334e7d'),
}
