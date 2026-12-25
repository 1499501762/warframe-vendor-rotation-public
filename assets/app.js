const state = { vendors: [], errors: [] };

const CHECK_LABELS = {
  expiry_present: "存在到期时间",
  all_items_share_expiry: "条目到期时间一致",
  expires_in_future_at_generation: "生成时未过期",
  live_not_expired: "当前未超过到期时间",
};

function h(tag, attrs, ...children) {
  const node = document.createElement(tag);
  if (attrs) {
    for (const [key, value] of Object.entries(attrs)) {
      if (value === null || value === undefined || value === false) continue;
      if (key === "class") node.className = value;
      else if (key === "text") node.textContent = value;
      else node.setAttribute(key, value);
    }
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

function fmtUtc(ms) {
  if (!ms && ms !== 0) return "—";
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "UTC", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
  }).format(new Date(ms)) + " UTC";
}

function fmtLocal(ms) {
  if (!ms && ms !== 0) return "—";
  return new Intl.DateTimeFormat(undefined, {
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
    timeZoneName: "short",
  }).format(new Date(ms));
}

function fmtDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  return isNaN(d.getTime()) ? iso : d.toISOString().replace(".000Z", "Z");
}

function isLiveExpired(expiry) {
  return Boolean(expiry && expiry.expires_at_ms && Date.now() >= expiry.expires_at_ms);
}

function effectiveStatus(data) {
  const expiry = data.expiry || {};
  const validation = data.expiry_validation || {};
  if (!expiry.expires_at_ms || validation.status === "invalid") return "invalid";
  if (isLiveExpired(expiry)) return "expired";
  const checks = validation.checks || {};
  if (Object.values(checks).some(x => x === false)) return "invalid";
  return "valid";
}

function statusLabel(status) {
  return ({ valid: "有效", expired: "已过期", invalid: "无效" })[status] || status;
}

function badge(status) {
  return h("span", { class: `badge ${status}` }, statusLabel(status));
}

function checksList(data, live) {
  const out = h("ul", { class: "checks" });
  const checks = (data.expiry_validation && data.expiry_validation.checks) || {};
  for (const [key, value] of Object.entries(checks)) {
    out.append(h("li", { class: value ? "ok" : "bad" },
      value ? "通过" : "失败", " · ", CHECK_LABELS[key] || key));
  }
  out.append(h("li", { class: live === "valid" ? "ok" : "bad" },
    live === "valid" ? "通过" : "失败", " · ", CHECK_LABELS.live_not_expired,
    h("span", { class: "expiry-time", text: `（${fmtUtc(Date.now())}）` })));
  return out;
}

function expiryBox(data) {
  const expiry = data.expiry || {};
  const validation = data.expiry_validation || {};
  const live = effectiveStatus(data);
  const box = h("div", { class: `expiry-box ${live === "valid" ? "" : live}` });
  box.append(
    h("div", null,
      h("div", { class: "label" }, "过期标识符 / expiry_id"),
      h("div", { class: "expiry-id" }, data.expiry_id || expiry.id || "—"),
      h("div", { class: "expiry-time" }, h("strong", null, "到期 "), fmtUtc(expiry.expires_at_ms), h("br"), fmtLocal(expiry.expires_at_ms)),
      h("div", { class: "expiry-time", text: `生成时状态：${validation.status || "—"}` })
    ),
    h("div", null,
      h("div", { class: "label" }, "过期校验"),
      checksList(data, live)
    )
  );
  return box;
}

function elementNode(name) {
  return h("span", { class: `element ${String(name || "").toLowerCase()}` }, name || "—");
}

function renderVendor(data) {
  const status = effectiveStatus(data);
  const card = h("article", { class: `panel vendor-card ${status === "valid" ? "" : status}` });
  card.append(h("div", { class: "vendor-title-row" },
    h("div", null,
      h("p", { class: "kicker", text: data.vendor ? data.vendor.toUpperCase() : "ROTATION" }),
      h("h3", null, data.display_name || data.vendor || "—")
    ),
    badge(status)
  ));
  card.append(h("p", { class: "count", text: `${data.item_count ?? (data.items || []).length} 件物品` }));
  card.append(expiryBox(data));

  const rows = (data.items || []).map(item => h("tr", null,
    h("td", null, item.display_name || "—"),
    h("td", null, elementNode(item.element)),
    h("td", null, h("span", { class: "value", text: item.percent_1dp !== undefined ? `${Number(item.percent_1dp).toFixed(1)}%` : "—" }))
  ));
  card.append(h("div", { class: "table-wrap" },
    h("table", null,
      h("thead", null, h("tr", null, h("th", null, "物品"), h("th", null, "元素"), h("th", null, "数值"))),
      h("tbody", null, rows)
    )
  ));
  card.append(h("div", { class: "vendor-footer" },
    h("span", { text: `更新 ${fmtDate(data.generated_at)}` }),
    h("span", { text: `过期标识符 ${data.expiry_id || "—"}` })
  ));
  if (status !== "valid") {
    card.append(h("div", { class: "expiry-time", style: "margin-top:10px", text: "当前数据已过期或无效，请等待下一次更新。" }));
  }
  return card;
}

async function getJson(path) {
  const res = await fetch(`${path}?ts=${Date.now()}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function loadAll() {
  const results = await Promise.allSettled([
    getJson("./api/vendor/coda.json"),
    getJson("./api/vendor/tenet.json"),
  ]);
  state.vendors = results.filter(r => r.status === "fulfilled").map(r => r.value);
  state.errors = results.filter(r => r.status === "rejected").map(r => String(r.reason && r.reason.message || r.reason));
  render();
}

function render() {
  const grid = document.getElementById("vendor-grid");
  grid.replaceChildren();
  if (!state.vendors.length) {
    grid.append(h("div", { class: "panel loading api-error" }, "无法加载轮换数据"));
  } else {
    for (const vendor of state.vendors) grid.append(renderVendor(vendor));
  }
  const global = document.getElementById("global-pill");
  const statuses = state.vendors.map(effectiveStatus);
  if (!statuses.length || state.errors.length) {
    global.className = "pill bad";
    global.textContent = "数据加载异常";
  } else if (statuses.some(s => s === "invalid")) {
    global.className = "pill bad";
    global.textContent = "存在无效数据";
  } else if (statuses.some(s => s === "expired")) {
    global.className = "pill warn";
    global.textContent = "存在已过期数据";
  } else {
    global.className = "pill ok";
    global.textContent = "数据有效";
  }
}

loadAll();
setInterval(render, 30000);
