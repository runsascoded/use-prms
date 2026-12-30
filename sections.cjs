'use strict';

var react = require('react');
var jsxRuntime = require('react/jsx-runtime');

// src/sections/spy.tsx

// src/strategies.ts
function parseMultiParams(source) {
  const searchParams = typeof source === "string" ? new URLSearchParams(source) : source;
  const result = {};
  const keys = new Set(searchParams.keys());
  for (const key of keys) {
    result[key] = searchParams.getAll(key);
  }
  return result;
}
var LITERALS = { "%2C": ",", "%3A": ":", "%2F": "/", "%40": "@" };
function unescapeLiterals(query) {
  return query.replace(/%(?:2C|3A|2F|40)/g, (esc) => LITERALS[esc]);
}
function serializeMultiParams(params) {
  const searchParams = new URLSearchParams();
  for (const [key, values] of Object.entries(params)) {
    for (const value of values) {
      if (value === "") {
        continue;
      }
      searchParams.append(key, value);
    }
  }
  let result = searchParams.toString();
  const valuelessKeys = Object.entries(params).filter(([_, values]) => values.includes("")).map(([key, _]) => encodeURIComponent(key));
  if (valuelessKeys.length > 0) {
    const valuelessPart = valuelessKeys.join("&");
    result = result ? `${result}&${valuelessPart}` : valuelessPart;
  }
  return unescapeLiterals(result);
}
var LOCATION_CHANGE_EVENT = "use-prms:locationchange";
var historyPatched = false;
var unpatchedPushState = null;
var unpatchedReplaceState = null;
function patchHistoryApi() {
  if (typeof window === "undefined" || historyPatched) return;
  historyPatched = true;
  const originalPushState = history.pushState.bind(history);
  const originalReplaceState = history.replaceState.bind(history);
  unpatchedPushState = originalPushState;
  unpatchedReplaceState = originalReplaceState;
  history.pushState = function(state, title, url) {
    originalPushState(state, title, url);
    window.dispatchEvent(new CustomEvent(LOCATION_CHANGE_EVENT));
  };
  history.replaceState = function(state, title, url) {
    originalReplaceState(state, title, url);
    window.dispatchEvent(new CustomEvent(LOCATION_CHANGE_EVENT));
  };
}
function silentReplaceState(data, unused, url) {
  if (unpatchedReplaceState) unpatchedReplaceState(data, unused, url);
  else if (typeof window !== "undefined") window.history.replaceState(data, unused, url);
}
function silentPushState(data, unused, url) {
  if (unpatchedPushState) unpatchedPushState(data, unused, url);
  else if (typeof window !== "undefined") window.history.pushState(data, unused, url);
}
patchHistoryApi();
var queryStrategy = {
  getRaw() {
    if (typeof window === "undefined") return "";
    return window.location.search;
  },
  parse() {
    if (typeof window === "undefined") return {};
    return parseMultiParams(window.location.search);
  },
  buildUrl(base, params) {
    base.search = serializeMultiParams(params);
    return base.toString();
  },
  subscribe(callback) {
    if (typeof window === "undefined") return () => {
    };
    window.addEventListener("popstate", callback);
    window.addEventListener(LOCATION_CHANGE_EVENT, callback);
    return () => {
      window.removeEventListener("popstate", callback);
      window.removeEventListener(LOCATION_CHANGE_EVENT, callback);
    };
  }
};
var hashStrategy = {
  getRaw() {
    if (typeof window === "undefined") return "";
    return window.location.hash;
  },
  parse() {
    if (typeof window === "undefined") return {};
    const hash = window.location.hash;
    const hashString = hash.startsWith("#") ? hash.slice(1) : hash;
    return parseMultiParams(hashString);
  },
  buildUrl(base, params) {
    base.hash = serializeMultiParams(params);
    return base.toString();
  },
  subscribe(callback) {
    if (typeof window === "undefined") return () => {
    };
    window.addEventListener("hashchange", callback);
    window.addEventListener("popstate", callback);
    window.addEventListener(LOCATION_CHANGE_EVENT, callback);
    return () => {
      window.removeEventListener("hashchange", callback);
      window.removeEventListener("popstate", callback);
      window.removeEventListener(LOCATION_CHANGE_EVENT, callback);
    };
  }
};
var defaultStrategy = queryStrategy;
function getDefaultStrategy() {
  return defaultStrategy;
}

// src/registry.ts
function strategyName(strategy) {
  return strategy === hashStrategy ? "hash" : "query";
}
var REGISTRY_KEY = Symbol.for("use-prms.registry");
function sharedState() {
  const g2 = globalThis;
  const existing = g2[REGISTRY_KEY];
  if (existing?.version === 1) return existing;
  const state = { version: 1, live: /* @__PURE__ */ new Map(), catalogue: /* @__PURE__ */ new Map(), listeners: /* @__PURE__ */ new Set() };
  if (!existing) g2[REGISTRY_KEY] = state;
  return state;
}
var { live, catalogue, listeners } = sharedState();
var idOf = (strategy, key) => `${strategy}::${key}`;
function addOwnerRef(entry, owner, delta) {
  const refs = entry.ownerRefs ?? (entry.ownerRefs = /* @__PURE__ */ new Map([[entry.owner ?? null, entry.refs - delta]]));
  const n = (refs.get(owner) ?? 0) + delta;
  if (n > 0) refs.set(owner, n);
  else refs.delete(owner);
}
function ownersOfEntry(entry) {
  return entry.ownerRefs ? [...entry.ownerRefs.keys()] : [entry.owner ?? null];
}
function ownersOf(strategy, key) {
  const owners = /* @__PURE__ */ new Set();
  for (const map of [live, catalogue]) {
    for (const entry of map.values()) {
      if (entry.strategy !== strategy || !entry.keys.includes(key)) continue;
      for (const o of ownersOfEntry(entry)) owners.add(o);
    }
  }
  return [...owners];
}
var urlForm = (strategy, key) => `${strategy === "hash" ? "#" : "?"}${key}=`;
var ownerName = (o) => o ?? "the app";
var warned = /* @__PURE__ */ new Set();
function warnConflicts(strategy, keys) {
  for (const key of keys) {
    const id = idOf(strategy, key);
    if (warned.has(id)) continue;
    const owners = ownersOf(strategy, key);
    if (owners.length < 2) continue;
    warned.add(id);
    console.warn(`[use-prms] ${urlForm(strategy, key)} is registered by ${owners.map(ownerName).join(" and ")}, which share its one value; give one of them another key`);
  }
}
function notify() {
  for (const cb of listeners) cb();
}
function onRegistryChange(cb) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}
function defaultEncodedOf(input) {
  if (input.multi) return void 0;
  try {
    return input.param.encode(input.param.decode(void 0));
  } catch {
    return void 0;
  }
}
function registerParam(input) {
  const id = idOf(input.strategy, input.key);
  const owner = input.owner ?? null;
  const existing = live.get(id);
  if (existing) {
    existing.refs += 1;
    addOwnerRef(existing, owner, 1);
  } else {
    const entry = {
      key: input.key,
      keys: input.keys ?? [input.key],
      strategy: input.strategy,
      param: input.param,
      aliasParams: input.aliasParams,
      multi: input.multi ?? false,
      label: input.label,
      description: input.description,
      examples: input.examples,
      values: input.values,
      defaultEncoded: defaultEncodedOf(input),
      refs: 1,
      ...input.owner !== void 0 && { owner: input.owner },
      ownerRefs: /* @__PURE__ */ new Map([[owner, 1]])
    };
    live.set(id, entry);
  }
  warnConflicts(input.strategy, input.keys ?? [input.key]);
  notify();
  let disposed = false;
  return () => {
    if (disposed) return;
    disposed = true;
    const entry = live.get(id);
    if (!entry) return;
    entry.refs -= 1;
    addOwnerRef(entry, owner, -1);
    if (entry.refs <= 0) live.delete(id);
    notify();
  };
}
function liveRegistrations(strategy) {
  const all = [...live.values()];
  return strategy ? all.filter((e) => e.strategy === strategy) : all;
}
function catalogueRegistrations(strategy) {
  const all = [...catalogue.values()];
  return strategy ? all.filter((e) => e.strategy === strategy) : all;
}

// src/diagnostics.ts
function classifyParam(param, raw) {
  if (raw === void 0) return { state: "absent" };
  const decoded = param.decode(raw);
  const reencoded = param.encode(decoded);
  if (raw === reencoded) return { state: "canonical", raw };
  const malformed = param.accepts ? !param.accepts(raw) : reencoded === param.encode(param.decode(void 0));
  return { state: malformed ? "malformed" : "stale", raw, canonical: reencoded };
}

// src/reflect.ts
var sameStrings = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
function resolveStrategy(opts) {
  return opts.strategy ?? strategyName(getDefaultStrategy());
}
function parseFor(strategy) {
  return (strategy === "hash" ? hashStrategy : queryStrategy).parse();
}
function reflectParams(opts = {}) {
  const strategy = resolveStrategy(opts);
  const urlParams = parseFor(strategy);
  const merged = /* @__PURE__ */ new Map();
  for (const e of liveRegistrations(strategy)) {
    (merged.get(e.key) ?? merged.set(e.key, {}).get(e.key)).live = e;
  }
  for (const e of catalogueRegistrations(strategy)) {
    (merged.get(e.key) ?? merged.set(e.key, {}).get(e.key)).cat = e;
  }
  const out = [];
  for (const [key, { live: L, cat: C }] of merged) {
    const base = L ?? C;
    const keys = base.keys;
    const isAlias = keys.length > 1;
    const liveKey = isAlias ? keys.find((k) => urlParams[k] !== void 0) ?? keys[0] : key;
    const decodeParam = base.aliasParams?.[liveKey] ?? base.param;
    let state;
    let raw;
    let canonical;
    let value;
    let atDefault;
    const values = L?.values ?? C?.values;
    let valueLabel;
    let valueLabels;
    let defaultRaw;
    let defaultLabel;
    if (base.multi) {
      const arr = urlParams[liveKey] ?? [];
      raw = arr.length ? arr.join(",") : void 0;
      const multi = decodeParam;
      value = multi.decode(arr);
      state = arr.length ? "canonical" : "absent";
      atDefault = sameStrings(multi.encode(value), multi.encode(multi.decode([])));
      if (values && arr.length) valueLabels = arr.map((v) => labelOf(values, v));
    } else {
      const enc = urlParams[liveKey]?.[0];
      const c = classifyParam(decodeParam, enc);
      state = c.state;
      value = decodeParam.decode(enc);
      atDefault = decodeParam.encode(value) === decodeParam.encode(decodeParam.decode(void 0));
      if (c.state !== "absent") raw = c.raw;
      if (values && enc !== void 0) valueLabel = labelOf(values, enc);
      if (c.state === "stale" || c.state === "malformed") canonical = c.canonical;
      const param = base.param;
      defaultRaw = base.defaultEncoded ?? param.encodeExplicit?.(param.decode(void 0));
      if (values && defaultRaw !== void 0) defaultLabel = labelOf(values, defaultRaw);
    }
    const owner = L ? L.owner : C?.owner;
    const conflicts = keys.map((k) => ({ key: k, owners: ownersOf(strategy, k) })).filter((c) => c.owners.length > 1);
    out.push({
      key,
      keys,
      strategy,
      param: base.param,
      aliasParams: base.aliasParams,
      multi: base.multi,
      label: L?.label ?? C?.label,
      description: L?.description ?? C?.description,
      examples: L?.examples ?? C?.examples,
      values,
      defaultEncoded: base.defaultEncoded,
      refs: L?.refs ?? 0,
      ...owner !== void 0 && { owner },
      ...isAlias && { liveKey },
      state,
      ...raw !== void 0 && { raw },
      ...canonical !== void 0 && { canonical },
      value,
      atDefault,
      ...valueLabel !== void 0 && { valueLabel },
      ...valueLabels !== void 0 && { valueLabels },
      ...defaultRaw !== void 0 && { defaultRaw },
      ...defaultLabel !== void 0 && { defaultLabel },
      ...conflicts.length > 0 && { conflicts }
    });
  }
  return out;
}
function reflectUnknown(opts = {}) {
  const strategy = resolveStrategy(opts);
  const urlParams = parseFor(strategy);
  const known = /* @__PURE__ */ new Set();
  for (const e of liveRegistrations(strategy)) for (const k of e.keys) known.add(k);
  for (const e of catalogueRegistrations(strategy)) for (const k of e.keys) known.add(k);
  return Object.keys(urlParams).filter((k) => !known.has(k)).map((k) => ({ key: k, raw: (urlParams[k] ?? []).join(",") }));
}
function onReflectionChange(cb) {
  const unRegistry = onRegistryChange(cb);
  const unQuery = queryStrategy.subscribe(cb);
  const unHash = hashStrategy.subscribe(cb);
  return () => {
    unRegistry();
    unQuery();
    unHash();
  };
}
function labelOf(values, v) {
  return Object.prototype.hasOwnProperty.call(values, v) ? values[v] : void 0;
}
var REFLECTION_HANDLE_KEY = Symbol.for("use-prms.reflection");
var g = globalThis;
if (g[REFLECTION_HANDLE_KEY] === void 0) {
  const handle = { version: 1, reflectParams, reflectUnknown, onReflectionChange };
  g[REFLECTION_HANDLE_KEY] = handle;
}

// src/sections/nav.ts
function navScroll(prev, next, navType, live2, saved) {
  const target = next.section ? { kind: "section", id: next.section } : { kind: "none" };
  if (!prev) return saved !== void 0 ? { kind: "restore", y: saved } : target;
  const pathChanged = next.pathname !== prev.pathname;
  if (navType === "POP" && next.key !== prev.key) {
    if (saved !== void 0) return { kind: "restore", y: saved };
    return next.section ? target : pathChanged ? { kind: "top" } : { kind: "none" };
  }
  if (pathChanged) {
    if (next.section && next.section === prev.section) return { kind: "top" };
    return next.section ? target : { kind: "top" };
  }
  if (navType === "POP" && next.key === prev.key) return { kind: "none" };
  return next.section !== live2 && next.section !== prev.section ? target : { kind: "none" };
}
function scrolledOutside(prev, now, vh) {
  const dy = now.y - prev.y;
  if (Math.abs(dy) <= 2 || Math.abs(dy - (now.d - prev.d)) <= 2) return false;
  const clamped = now.h < prev.h && dy < 0 && now.y >= Math.max(0, now.h - vh) - 1;
  return !clamped;
}
var defaultReference = {
  offset: () => 0,
  nearFrac: 1 / 3,
  nearPx: 150,
  slidePx: 280,
  topPx: 40
};
var clamp01 = (x) => x < 0 ? 0 : x > 1 ? 1 : x;
function referenceLine(absTops, y, maxY, near, h, slidePx) {
  let deepest = -Infinity;
  let reachEnd = -Infinity;
  for (const abs of absTops) {
    const atBottom = abs - maxY;
    if (atBottom > deepest) deepest = atBottom;
    if (atBottom <= near) reachEnd = Math.max(reachEnd, abs - near);
  }
  const yEnd = Math.max(near, Math.min(h, deepest) + 1);
  const bottom = maxY - 1;
  const start = Math.max(0, maxY - slidePx, reachEnd);
  if (yEnd <= near || start >= bottom) return y >= bottom ? yEnd : near;
  return near + (yEnd - near) * clamp01((y - start) / (bottom - start));
}
function sectionInView(ids, ref) {
  const h = window.innerHeight;
  const y = window.scrollY;
  const maxY = document.documentElement.scrollHeight - h;
  const near = ref.offset() + Math.min(h * ref.nearFrac, ref.nearPx);
  const tops = [];
  for (const id of ids) {
    const el = document.getElementById(id);
    if (el) tops.push([id, el.getBoundingClientRect().top]);
  }
  const yRef = referenceLine(tops.map(([, top]) => top + y), y, maxY, near, h, ref.slidePx);
  let cur = "";
  for (const [id, top] of tops) if (top <= yRef) cur = id;
  return y < ref.topPx ? "" : cur;
}

// src/sections/userScroll.ts
var lastInput = -Infinity;
var pursuits = 0;
var ownUntil = -Infinity;
var jumpTimer;
var OWN_MS = 100;
var SETTLE_MS = 150;
var SCROLL_KEYS = /* @__PURE__ */ new Set(["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "]);
var INPUT_EVENTS = ["wheel", "touchmove", "keydown", "pointerdown"];
function isSpyScroll(now) {
  return pursuits > 0 || jumpTimer !== void 0 || now < ownUntil;
}
function beginPursuit() {
  pursuits += 1;
  let done = false;
  return () => {
    if (done) return;
    done = true;
    pursuits -= 1;
  };
}
function markOwnScroll() {
  ownUntil = performance.now() + OWN_MS;
}
function beginJump() {
  clearTimeout(jumpTimer);
  jumpTimer = setTimeout(() => {
    jumpTimer = void 0;
  }, SETTLE_MS);
}
function extendJump() {
  if (jumpTimer !== void 0) beginJump();
}
function release() {
  clearTimeout(jumpTimer);
  jumpTimer = void 0;
  ownUntil = -Infinity;
}
function lastInputAt() {
  return lastInput;
}
function editable(t) {
  const el = t;
  return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName ?? ""));
}
function onInput(e) {
  if (e.type === "keydown") {
    const k = e;
    if (!SCROLL_KEYS.has(k.key) || editable(k.target)) return;
  } else if (e.type === "pointerdown") {
    const p = e;
    if (p.target !== document.documentElement && p.clientX < document.documentElement.clientWidth) return;
  }
  lastInput = performance.now();
  release();
}
var NUDGE_MS = 250;
var WRITE_THROTTLE_MS = 100;
var DEFAULT_POS = { storage: "session", key: "use-prms:sections:pos", max: 200 };
var liveSection = "";
var sectionListeners = /* @__PURE__ */ new Set();
function publishSection(s) {
  if (s === liveSection) return;
  liveSection = s;
  for (const cb of sectionListeners) cb();
}
function useSectionInView() {
  return react.useSyncExternalStore(
    (cb) => {
      sectionListeners.add(cb);
      return () => {
        sectionListeners.delete(cb);
      };
    },
    () => liveSection,
    () => ""
  );
}
var currentMode = { kind: "fragment" };
var currentJumpWrite = "replace";
var currentAliases = {};
var currentIds = () => [];
var stripLead = (s) => s.replace(/^[?#]/, "");
function decodeSection(mode, loc) {
  if (mode.kind === "fragment") {
    const id2 = loc.hash ? stripLead(loc.hash) : "";
    return currentAliases[id2] ?? id2;
  }
  const raw = (mode.location ?? "query") === "hash" ? loc.hash : loc.search;
  const v = parseMultiParams(stripLead(raw))[mode.key ?? "s"]?.[0];
  if (!v) return "";
  const id = mode.decode ? mode.decode(v) : v;
  return currentAliases[id] ?? id;
}
function sectionFragment(hash) {
  const frag = stripLead(hash);
  if (!frag || /[=&]/.test(frag) || getDefaultStrategy() === hashStrategy) return "";
  const id = currentAliases[frag] ?? frag;
  return currentIds().includes(id) ? id : "";
}
function applySection(url, mode, id) {
  if (mode.kind === "fragment") {
    url.hash = id ? `#${id}` : "";
    return;
  }
  const key = mode.key ?? "s";
  const value = id ? mode.encode ? mode.encode(id) : id : "";
  const inHash = (mode.location ?? "query") === "hash";
  const params = parseMultiParams(stripLead(inHash ? url.hash : url.search));
  if (value) params[key] = [value];
  else delete params[key];
  const serialized = serializeMultiParams(params);
  if (inHash) url.hash = serialized ? `#${serialized}` : "";
  else url.search = serialized ? `?${serialized}` : "";
}
function sectionUrl(mode, id, pathname) {
  const url = new URL(window.location.href);
  if (pathname !== void 0) url.pathname = pathname;
  if (mode.kind === "param" && sectionFragment(url.hash)) url.hash = "";
  applySection(url, mode, id);
  return url.pathname + url.search + url.hash;
}
function adoptedUrl(mode, id) {
  const url = new URL(window.location.href);
  url.hash = "";
  applySection(url, mode, id);
  return url.pathname + url.search + url.hash;
}
function writeSection(mode, id, op) {
  publishSection(id);
  const url = sectionUrl(mode, id);
  (op === "push" ? silentPushState : silentReplaceState)(history.state, "", url);
}
var parkedAt = (el) => parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
function focusSection(el, focus = true) {
  if (focus) {
    if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "-1");
    try {
      el.focus({ preventScroll: true });
    } catch {
    }
  }
  el.setAttribute("data-section-target", "");
}
function jumpToSection(id) {
  const el = document.getElementById(id);
  if (!el) return;
  beginJump();
  el.scrollIntoView({ behavior: "smooth", block: "start" });
  focusSection(el);
  writeSection(currentMode, id, currentJumpWrite);
}
function sectionHref(id, opts) {
  return sectionUrl(currentMode, id, opts?.pathname);
}
function withoutSection(search) {
  if (currentMode.kind !== "param" || (currentMode.location ?? "query") === "hash") return search;
  const params = parseMultiParams(stripLead(search));
  delete params[currentMode.key ?? "s"];
  const s = serializeMultiParams(params);
  return s ? `?${s}` : "";
}
function SectionLink({ id, className, children }) {
  return /* @__PURE__ */ jsxRuntime.jsx(
    "a",
    {
      className,
      href: sectionHref(id),
      onClick: (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        jumpToSection(id);
      },
      children
    }
  );
}
function store(cfg) {
  if (!cfg || typeof window === "undefined") return null;
  try {
    return cfg.storage === "local" ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}
function loadPositions(cfg) {
  const s = store(cfg);
  if (!s || !cfg) return {};
  try {
    return JSON.parse(s.getItem(cfg.key) ?? "{}");
  } catch {
    return {};
  }
}
function savePosition(cfg, key, y) {
  const s = store(cfg);
  if (!s || !cfg) return;
  try {
    const all = loadPositions(cfg);
    all[key] = Math.round(y);
    const keys = Object.keys(all);
    if (keys.length > cfg.max) for (const k of keys.slice(0, keys.length - cfg.max)) delete all[k];
    s.setItem(cfg.key, JSON.stringify(all));
  } catch {
  }
}
function savedPosition(cfg, key) {
  return loadPositions(cfg)[key];
}
function liveEntryKey() {
  return history.state?.upKey;
}
function entryKey() {
  const st = history.state ?? {};
  if (st.upKey) return st.upKey;
  const upKey = `up-${Math.random().toString(36).slice(2, 10)}`;
  silentReplaceState({ ...st, upKey }, "", window.location.href);
  return upKey;
}
function resolveMode(mode) {
  const hashEntry = getDefaultStrategy() === hashStrategy;
  if (!mode) {
    if (hashEntry) return { mode: null, warn: 'useSectionSpy: no default mode under use-prms/hash (the fragment holds params). Pass mode: { kind: "param" }. Spy inert.' };
    return { mode: { kind: "fragment" } };
  }
  if (mode.kind === "fragment" && hashEntry) {
    return { mode: null, warn: "useSectionSpy: fragment mode refused under use-prms/hash (the fragment holds params). Spy inert." };
  }
  return { mode };
}
function sectionParam(mode, ids, aliases) {
  const known = new Set(ids);
  return {
    encode: (id) => id ? mode.encode ? mode.encode(id) : id : void 0,
    decode: (v) => {
      if (!v) return "";
      const decoded = mode.decode ? mode.decode(v) : v;
      const id = aliases[decoded] ?? decoded;
      return known.size === 0 || known.has(id) ? id : "";
    }
  };
}
function resolveIds(sections) {
  if (!sections) sections = { selector: "[data-section]" };
  if (Array.isArray(sections)) return [...sections];
  const sel = sections.selector;
  return [...document.querySelectorAll(sel)].map((el) => el.getAttribute("data-section") || el.id).filter(Boolean);
}
function useWindowNav() {
  const [, force] = react.useReducer((c) => c + 1, 0);
  const navTypeRef = react.useRef("POP");
  react.useEffect(() => {
    const onPop = () => {
      navTypeRef.current = "POP";
      force();
    };
    const onChange = () => {
      navTypeRef.current = "REPLACE";
      force();
    };
    window.addEventListener("popstate", onPop);
    window.addEventListener("use-prms:locationchange", onChange);
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("use-prms:locationchange", onChange);
    };
  }, []);
  const { pathname, search, hash } = typeof window !== "undefined" ? window.location : { pathname: "/", search: "", hash: "" };
  const location = react.useMemo(
    () => ({ pathname, search, hash, key: "default" }),
    [pathname, search, hash]
  );
  return { location, navType: navTypeRef.current };
}
var mountedSpies = 0;
function useSectionSpy(opts = {}) {
  const windowNav = useWindowNav();
  const nav = opts.nav ?? windowNav;
  const { location, navType } = nav;
  const m = opts.mode;
  const p = m?.kind === "param" ? m : void 0;
  const resolved = react.useMemo(
    () => resolveMode(m),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [m?.kind, p?.key, p?.location, p?.adoptFragment, p?.encode, p?.decode]
  );
  const mode = resolved.mode;
  const write = opts.write ?? "replace";
  const jumpWrite = opts.jumpWrite ?? "replace";
  const aliases = opts.aliases ?? {};
  const pursuitMs = opts.pursuitMs ?? 2e4;
  const posCfg = opts.positions === false ? null : { ...DEFAULT_POS, ...opts.positions };
  const reference = { ...defaultReference, ...opts.reference };
  const deps = opts.deps ?? [];
  currentMode = mode ?? { kind: "fragment" };
  currentJumpWrite = jumpWrite;
  currentAliases = aliases;
  const prev = react.useRef(null);
  const prevHash = react.useRef("");
  const keyRef = react.useRef("");
  const target = react.useRef({ kind: "none" });
  const targetFocus = react.useRef(null);
  const parked = react.useRef(null);
  const syncScroll = react.useRef(() => {
  });
  const stopPursuit = react.useRef(() => {
  });
  react.useEffect(() => {
    if (resolved.warn) console.warn(resolved.warn);
  }, [resolved.warn]);
  react.useEffect(() => {
    mountedSpies += 1;
    if (mountedSpies > 1) {
      console.warn("useSectionSpy: more than one spy mounted; only one per page is supported.");
    }
    return () => {
      mountedSpies -= 1;
    };
  }, []);
  const idsFor = () => resolveIds(opts.sections);
  currentIds = idsFor;
  const pursue = () => {
    stopPursuit.current();
    const t = target.current;
    if (t.kind !== "section" && t.kind !== "restore") return;
    const id = t.kind === "section" ? aliases[t.id] ?? t.id : "";
    let last = NaN;
    let lastH = NaN;
    let tries = 0;
    const step = () => {
      const h = document.documentElement.scrollHeight;
      if (t.kind === "restore") {
        if (Math.abs(window.scrollY - t.y) < 2 && h === lastH) return true;
        lastH = h;
        window.scrollTo({ top: t.y, behavior: "instant" });
        return false;
      }
      const el = document.getElementById(id);
      if (!el) return false;
      const top = el.getBoundingClientRect().top;
      if (parked.current && scrolledOutside(parked.current, { y: window.scrollY, d: top + window.scrollY, h }, window.innerHeight)) {
        target.current = { kind: "none" };
        parked.current = null;
        stop();
        syncScroll.current();
        return true;
      }
      if (Math.abs(top - parkedAt(el)) < 4 && top === last && h === lastH) {
        const a = document.activeElement;
        focusSection(el, !a || a === document.body || a === targetFocus.current);
        return true;
      }
      last = top;
      lastH = h;
      el.scrollIntoView({ behavior: "instant", block: "start" });
      parked.current = { y: window.scrollY, d: el.getBoundingClientRect().top + window.scrollY, h: document.documentElement.scrollHeight };
      return false;
    };
    const endPursuit = beginPursuit();
    const stop = () => {
      clearInterval(iv);
      for (const ev of INPUT_EVENTS) window.removeEventListener(ev, cancel);
      endPursuit();
      stopPursuit.current = () => {
      };
    };
    const cancel = (e) => {
      onInput(e);
      if (performance.now() - lastInputAt() > 50) return;
      target.current = { kind: "none" };
      stop();
    };
    const iv = setInterval(() => {
      if (++tries > pursuitMs / NUDGE_MS || step()) stop();
    }, NUDGE_MS);
    for (const ev of INPUT_EVENTS) window.addEventListener(ev, cancel, { passive: true });
    stopPursuit.current = stop;
    step();
  };
  react.useLayoutEffect(() => {
    if (!mode) return;
    const from = prev.current;
    const fresh = !liveEntryKey();
    const k = entryKey();
    let next = { pathname: location.pathname, section: decodeSection(mode, location), key: k };
    const frag = mode.kind === "param" && (mode.adoptFragment ?? true) ? sectionFragment(location.hash) : "";
    const adopted = !!frag && (!from || navType === "POP" || location.hash !== prevHash.current || location.pathname !== from.pathname);
    if (adopted) next = { ...next, section: frag };
    const nativeAnchor = mode.kind === "param" && !!from && navType === "POP" && fresh && !frag && location.pathname === from.pathname && !!location.hash && location.hash !== prevHash.current;
    if (frag) {
      const url = new URL(window.location.href);
      url.hash = "";
      silentReplaceState(history.state, "", adopted ? adoptedUrl(mode, frag) : url.pathname + url.search);
    }
    prevHash.current = location.hash;
    const curLive = from ? liveSection : next.section;
    const saved = savedPosition(posCfg, k);
    const act = nativeAnchor ? { kind: "none" } : adopted && from ? navType === "POP" && saved !== void 0 ? { kind: "restore", y: saved } : { kind: "section", id: frag } : navScroll(from, next, navType, curLive, saved);
    prev.current = next;
    keyRef.current = k;
    if (act.kind === "none") {
      if (nativeAnchor) {
        stopPursuit.current();
        target.current = act;
      }
      if (write === "off" || next.section === curLive) publishSection(next.section);
      else silentReplaceState(history.state, "", sectionUrl(mode, curLive));
      return;
    }
    publishSection(next.section);
    target.current = act;
    targetFocus.current = document.activeElement;
    parked.current = null;
    if (act.kind === "top") {
      stopPursuit.current();
      markOwnScroll();
      window.scrollTo({ top: 0, behavior: "instant" });
      publishSection("");
      if (next.section) silentReplaceState(history.state, "", sectionUrl(mode, ""));
      savePosition(posCfg, k, 0);
      return;
    }
    pursue();
  }, [location.key, location.pathname, location.search, location.hash]);
  react.useEffect(() => {
    if (target.current.kind === "section" || target.current.kind === "restore") pursue();
  }, deps);
  react.useEffect(() => () => stopPursuit.current(), []);
  const reflectRef = react.useRef({ titles: opts.titles, describe: opts.describe });
  reflectRef.current = { titles: opts.titles, describe: opts.describe };
  const secs = opts.sections;
  const sectionsSig = Array.isArray(secs) ? secs.join("\0") : secs?.selector ?? "";
  react.useEffect(() => {
    if (mode?.kind !== "param") return;
    const { titles, describe } = reflectRef.current;
    const ids = resolveIds(secs);
    return registerParam({
      key: mode.key ?? "s",
      strategy: mode.location ?? "query",
      param: sectionParam(mode, ids, aliases),
      label: describe?.label ?? "Section",
      description: describe?.description,
      examples: describe?.examples,
      values: Object.fromEntries(ids.map((id) => [mode.encode ? mode.encode(id) : id, titles?.[id] ?? id]))
    });
  }, [mode, sectionsSig, ...deps]);
  react.useEffect(() => {
    if (!mode) return;
    const prevRestoration = history.scrollRestoration;
    history.scrollRestoration = "manual";
    let raf = 0;
    let trail;
    let lastWrite = -Infinity;
    let lastH = document.documentElement.scrollHeight;
    let lastY = window.scrollY;
    const sync = () => {
      const h = document.documentElement.scrollHeight;
      const y = window.scrollY;
      const clamped = h < lastH && y < lastY && y >= Math.max(0, h - window.innerHeight) - 1;
      lastH = h;
      lastY = y;
      if (clamped) return;
      const key = liveEntryKey();
      if (key) savePosition(posCfg, key, window.scrollY);
      if (write === "off") return;
      const id = sectionInView(idsFor(), reference);
      if (id === liveSection) return;
      const wait = lastWrite + WRITE_THROTTLE_MS - performance.now();
      if (wait > 0) {
        if (!trail) trail = setTimeout(() => {
          trail = void 0;
          if (!isSpyScroll(performance.now())) sync();
        }, wait);
        return;
      }
      lastWrite = performance.now();
      writeSection(mode, id, "replace");
    };
    syncScroll.current = sync;
    const onScroll = () => {
      extendJump();
      if (raf || isSpyScroll(performance.now())) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        sync();
      });
    };
    const onPop = () => {
      if (keyRef.current && !isSpyScroll(performance.now())) savePosition(posCfg, keyRef.current, window.scrollY);
    };
    for (const ev of INPUT_EVENTS) window.addEventListener(ev, onInput, { passive: true, capture: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("popstate", onPop, { capture: true });
    return () => {
      for (const ev of INPUT_EVENTS) window.removeEventListener(ev, onInput, { capture: true });
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("popstate", onPop, { capture: true });
      if (raf) cancelAnimationFrame(raf);
      clearTimeout(trail);
      syncScroll.current = () => {
      };
      history.scrollRestoration = prevRestoration;
    };
  }, [mode, write]);
}

exports.SectionLink = SectionLink;
exports.jumpToSection = jumpToSection;
exports.navScroll = navScroll;
exports.referenceLine = referenceLine;
exports.sectionHref = sectionHref;
exports.sectionInView = sectionInView;
exports.useSectionInView = useSectionInView;
exports.useSectionSpy = useSectionSpy;
exports.useWindowNav = useWindowNav;
exports.withoutSection = withoutSection;
//# sourceMappingURL=sections.cjs.map
//# sourceMappingURL=sections.cjs.map