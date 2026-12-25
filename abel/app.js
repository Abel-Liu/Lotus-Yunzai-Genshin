import { createApp, ref, computed, watch, shallowRef, nextTick } from "/vue.js";
import { render } from "/template.js";
const key = location.hash.slice(1) || sessionStorage.getItem("key");
if (key) sessionStorage.setItem("key", key);
history.replaceState(null, "", "/");
const tabs = ["角色", "武器", "圣遗物"];
const elements = { Pyro: "火", Hydro: "水", Anemo: "风", Electro: "雷", Dendro: "草", Cryo: "冰", Geo: "岩" };
const slots = ["", "生之花", "死之羽", "时之沙", "空之杯", "理之冠"];
const groups = { base_properties: "基础属性", extra_properties: "进阶属性", element_properties: "伤害加成与抗性" };
const colors = {
  Pyro: "#b95b46",
  Hydro: "#357fbc",
  Anemo: "#328c84",
  Electro: "#8358ae",
  Dendro: "#74983e",
  Cryo: "#498fa9",
  Geo: "#b18136",
};
const icons = {
  角色: "M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 1 0 0 9ZM4 21a8 7 0 0 1 16 0Z",
  武器: "m5 15 4 4m-6 2 4-4m0-2L17 4l4-1-1 4L9 17M4 13l7 7",
  圣遗物:
    "M12 12C2 5 17-1 14 10 20-1 26 13 15 13 27 17 14 26 12 15 10 26-3 17 9 13-2 13 4-1 12 12ZM12 10a2 2 0 1 0 .01 4A2 2 0 0 0 12 10",
  更新: "M20 11a8 8 0 0 0-14-4L3 10m0-6v6h6m-5 3a8 8 0 0 0 14 4l3-3m0 6v-6h-6",
  导出: "M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",
  搜索: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6",
  时间: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 6v6l4 2",
  关闭: "m6 6 12 12M6 18 18 6",
};
const asset = (type, name, end = "") => "/img/" + type + "/" + encodeURIComponent(name) + (end ? "/" + end : "");
const portrait = (a, kind = "face") => asset("character", a.name, kind);
const stampText = (s) => s?.replace(/T(\d+)-(\d+)-(\d+)/, "T$1:$2:$3");
const date = (s) => (s ? new Date(stampText(s)).toLocaleString("sv-SE", { hour12: false }) : "暂无快照");
const talent = (a) => ["a", "e", "q"].map((k) => a.skills.find((s) => s.key === k)?.displayed ?? "–").join(" / ");
const prop = (a, t) => a.properties.find((p) => Number(p.type) === t)?.final ?? "—";
const level = (x) => Number(x.item.level ?? -1);
const orders = {
  等级从高到低: level,
  等级从低到高: (x) => -level(x),
  星级优先: (x) => Number(x.item.star),
  命座优先: (x) => Number(x.a.cons),
  暴击率优先: (x) => parseFloat(prop(x.a, 20)),
  暴击伤害优先: (x) => parseFloat(prop(x.a, 22)),
  精炼优先: (x) => Number(x.item.refine),
};
createApp({
  render,
  setup() {
    const status = ref({ roles: [] }),
      records = ref([]),
      uid = ref(""),
      stamp = ref(""),
      data = shallowRef(null),
      busy = ref(false),
      warning = ref(""),
      notice = ref("");
    const tab = ref(0),
      query = ref(""),
      element = ref(""),
      star = ref(""),
      kind = ref(""),
      set = ref(""),
      sort = ref("等级从高到低");
    const mainStat = ref(""),
      subStat = ref(""),
      selectedSlot = ref(null);
    const statLabel = (p) => ([3, 6, 9].includes(+p.type) ? p.name + "百分比" : p.name);
    const mainStats = computed(() => [...new Set(lists.value[2].map((x) => statLabel(x.item.main)))]);
    const subStats = computed(() => [...new Set(lists.value[2].flatMap((x) => x.item.subs.map(statLabel)))]);
    const modal = ref(""),
      focus = shallowRef(null),
      section = ref(0),
      dialog = ref(null);
    const users = computed(() => [
      ...new Set([...status.value.roles.map((r) => r.uid), ...records.value.map((r) => r.uid)]),
    ]);
    const role = computed(() => status.value.roles.find((r) => r.uid === uid.value));
    const historyList = computed(() => records.value.find((r) => r.uid === uid.value)?.stamps || []);
    const characters = computed(() => data.value?.characters || []);
    const account = computed(() => data.value?.account || role.value || {});
    const lists = computed(() => [
      characters.value.map((a) => ({ a, item: a })),
      characters.value.filter((a) => a.weapon).map((a) => ({ a, item: a.weapon })),
      characters.value.flatMap((a) => a.artifacts.map((item) => ({ a, item }))),
    ]);
    const group = (x) => (tab.value === 1 ? x.item.type : slots[x.item.slot]);
    const choices = computed(() => [...new Set(lists.value[tab.value].map(group).filter(Boolean))]);
    const sets = computed(() => [...new Set(lists.value[2].map((x) => x.item.set).filter(Boolean))]);
    const results = computed(() =>
      lists.value[tab.value]
        .filter((x) => {
          const { a, item } = x;
          return (
            (!mainStat.value || statLabel(item.main) === mainStat.value) &&
            (!subStat.value || item.subs.some((s) => statLabel(s) === subStat.value)) &&
            (!element.value || a.element === element.value) &&
            (!kind.value || group(x) === kind.value) &&
            (!star.value || item.star == star.value) &&
            (!set.value || item.set === set.value) &&
            [a.name, item.name, item.set, item.main?.name, ...(item.subs || []).map((s) => s.name)].some((s) =>
              s?.includes(query.value.trim()),
            )
          );
        })
        .sort((a, b) => orders[sort.value](b) - orders[sort.value](a)),
    );
    const pic = (x, i = tab.value) =>
      i === 0
        ? portrait(x.a)
        : i === 1
          ? asset("weapon", x.item.name)
          : asset("artifact", x.item.set, x.item.slot);
    function reset() {
      mainStat.value = subStat.value = element.value = kind.value = star.value = set.value = query.value = "";
      sort.value = "等级从高到低";
    }
    watch(tab, reset);
    function open(name, a = null, page = 0) {
      modal.value = name;
      focus.value = a;
      section.value = page;
      nextTick(() => {
        if (!dialog.value.open) dialog.value.showModal();
        dialog.value.scrollTop = 0;
      });
    }
    function inspect(x) {
      selectedSlot.value = tab.value === 2 ? x.item.slot : null;
      open(tabs[tab.value] + "详情", x.a, [0, 2, 3][tab.value]);
      if (selectedSlot.value)
        nextTick(() => dialog.value.querySelector(".selected-relic")?.scrollIntoView({ block: "center" }));
    }
    function close() {
      dialog.value?.close();
      modal.value = "";
      focus.value = null;
    }
    async function api(action, params = {}) {
      const response = await fetch("/" + action + "?" + new URLSearchParams(params), {
        method: "POST",
        headers: { "x-local-key": key || "" },
      });
      if (!response.ok)
        throw Error(
          response.status === 403
            ? "请使用启动工具时自动打开的页面。"
            : (await response.json()).error || "读取失败",
        );
      return response;
    }
    let seq = 0;
    async function load(s) {
      const id = ++seq;
      stamp.value = s || "";
      data.value = null;
      warning.value = "";
      close();
      reset();
      if (!s) return;
      try {
        const result = await (await api("json", { uid: uid.value, stamp: s })).json();
        if (seq === id) data.value = result;
      } catch (e) {
        if (seq === id) warning.value = e.message;
      }
    }
    function change(id) {
      uid.value = id;
      return load(historyList.value[0]);
    }
    async function refresh(first = false) {
      const prior = status.value.busy;
      status.value = await (await api("status")).json();
      if (first || (prior && !status.value.busy)) {
        records.value = await (await api("library")).json();
        const id =
          prior === "/login" && status.value.roles.length
            ? status.value.roles[0].uid
            : users.value.includes(uid.value)
              ? uid.value
              : users.value[0] || "";
        await change(id);
        if (prior) notice.value = status.value.note;
      }
      if (status.value.busy) setTimeout(() => refresh().catch((e) => (warning.value = e.message)), 1300);
    }
    async function act(action) {
      if (action === "logout" && !confirm("清除本机登录凭据？历史快照仍可在此电脑查看。")) return;
      busy.value = true;
      warning.value = notice.value = "";
      try {
        if (action === "json" || action === "xlsx") {
          const r = await api(action, { uid: uid.value, stamp: stamp.value });
          const a = document.createElement("a");
          a.href = URL.createObjectURL(await r.blob());
          a.download = "原神-" + uid.value + "-" + stamp.value + "." + action;
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 30000);
          close();
        } else {
          await api(action, { uid: uid.value });
          if (action !== "login") close();
          if (action !== "cancel") {
            status.value.busy = "/" + action;
            await refresh();
            if (status.value.busy === "/login") open("登录");
          }
        }
      } catch (e) {
        warning.value = e.message;
        close();
      } finally {
        busy.value = false;
      }
    }
    refresh(true).catch((e) => (warning.value = e.message));
    return {
      mainStat,
      subStat,
      mainStats,
      subStats,
      selectedSlot,
      inspect,
      tabs,
      colors,
      groups,
      slots,
      icons,
      elements,
      portrait,
      asset,
      talent,
      prop,
      date,
      tab,
      query,
      element,
      star,
      kind,
      set,
      sort,
      status,
      records,
      uid,
      stamp,
      data,
      busy,
      warning,
      notice,
      modal,
      focus,
      section,
      dialog,
      users,
      role,
      historyList,
      characters,
      account,
      lists,
      choices,
      sets,
      results,
      pic,
      reset,
      open,
      close,
      load,
      change,
      act,
    };
  },
}).mount("#app");
