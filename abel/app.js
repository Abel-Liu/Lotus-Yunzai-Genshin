const byId = (id) => document.getElementById(id);
const role = byId("role"),
  hint = byId("hint"),
  qr = byId("qr");
const key = location.hash.slice(1) || sessionStorage.getItem("key");
if (key) sessionStorage.setItem("key", key);
history.replaceState(null, "", "/");
async function api(action) {
  const response = await fetch("/" + action + "?uid=" + encodeURIComponent(role.value), {
    method: "POST",
    headers: { "x-local-key": key || "" },
  });
  if (!response.ok)
    throw Error(response.status === 403 ? "请从启动时打开的页面访问" : (await response.json()).error);
  return response;
}
let previous = "",
  state;
function render() {
  const { roles, busy, note, image } = state;
  if (previous !== JSON.stringify(roles)) {
    const saved = role.value;
    role.replaceChildren(...roles.map((r) => new Option([r.nickname, r.region, r.uid].join(" · "), r.uid)));
    if (roles.some((r) => r.uid === saved)) role.value = saved;
    previous = JSON.stringify(roles);
  }
  const current = roles.find((r) => r.uid === role.value);
  role.hidden = !current;
  role.disabled = !!busy;
  byId("info").textContent = current
    ? current.updatedAt
      ? current.count + " 名角色 · " + new Date(current.updatedAt).toLocaleString()
      : "尚未采集角色数据"
    : "登录后可更新角色、武器和圣遗物";
  hint.textContent = note || (current ? "下载使用最近一次成功的快照。" : "使用本人国服账号，无需 QQ。");
  qr.hidden = !image;
  if (!image) qr.removeAttribute("src");
  else if (qr.src !== image) qr.src = image;
  byId("tools").hidden = !current;
  byId("logout").hidden = !current;
  byId("login").textContent = current ? "重新扫码" : "米游社扫码登录";
  byId("cancel").hidden = busy !== "/login";
  for (const id of ["login", "logout", "sync", "xlsx", "json"])
    byId(id).disabled = !!busy || (["xlsx", "json"].includes(id) && !current?.updatedAt);
}
role.onchange = render;
async function refresh() {
  try {
    state = await (await api("status")).json();
    render();
  } catch (e) {
    hint.textContent = e.message;
  }
}
for (const id of ["login", "logout", "cancel", "sync", "xlsx", "json"])
  byId(id).onclick = async () => {
    try {
      const response = await api(id);
      if (id === "xlsx" || id === "json") {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(await response.blob());
        a.download = "原神-" + role.value + "." + id;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      } else await refresh();
    } catch (e) {
      hint.textContent = e.message;
    }
  };
refresh();
setInterval(() => {
  if (state?.busy) refresh();
}, 1500);
