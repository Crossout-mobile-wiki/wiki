(() => {
  'use strict';

  const SECTIONS_FILE = 'data/sections.json';
  const SAFE_ID = /^[a-z0-9_-]+$/i;
  const driveImg = (id, w = 400) => `https://lh3.googleusercontent.com/d/${id}=w${w}`;
  const normalize = (s) => String(s).toLowerCase().replace(/ё/g, 'е');

  const state = {
    sections: [],
    indexCache: new Map(),
    itemCache: new Map(),
    linkIndex: null,
  };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  async function fetchJson(url) {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${url}`);
    return res.json();
  }

  async function loadSections() {
    if (state.sections.length) return state.sections;
    const data = await fetchJson(SECTIONS_FILE);
    state.sections = Array.isArray(data.sections) ? data.sections : [];
    return state.sections;
  }

  async function loadIndex(key) {
    if (state.indexCache.has(key)) return state.indexCache.get(key);
    const data = await fetchJson(`data/${key}/index.json`);
    const items = Array.isArray(data.items) ? data.items : [];
    state.indexCache.set(key, items);
    return items;
  }

  async function loadItem(key, id) {
    const cacheKey = `${key}/${id}`;
    if (state.itemCache.has(cacheKey)) return state.itemCache.get(cacheKey);
    const data = await fetchJson(`data/${key}/${id}.json`);
    state.itemCache.set(cacheKey, data);
    return data;
  }

  /* ---------- Автоссылки: упрощённый стемминг ---------- */
  function stem(word) {
    const w = normalize(word).replace(/[^\p{L}\p{N}-]/gu, '');
    if (!w) return '';
    const m = w.match(/^(.*?)[аеёиоуыэюя]([^аеёиоуыэюя]*)$/);
    return m ? m[1] : w;
  }

  async function buildLinkIndex() {
    const map = new Map();
    const sections = await loadSections();
    for (const s of sections) {
      const secStem = stem(s.title);
      if (secStem) map.set(secStem, `#/${s.key}`);
      try {
        const items = await loadIndex(s.key);
        for (const it of items) {
          const st = stem(it.name || '');
          if (st) map.set(st, `#/${s.key}/${it.id}`);
        }
      } catch { /* раздел ещё не наполнен */ }
    }
    state.linkIndex = map;
  }

  function linkify(text) {
    const frag = document.createDocumentFragment();
    if (!text) return frag;
    if (!state.linkIndex || state.linkIndex.size === 0) {
      frag.appendChild(document.createTextNode(text));
      return frag;
    }
    const seen = new Set();
    const parts = String(text).split(/(\s+)/);
    for (const part of parts) {
      if (!part || /^\s+$/.test(part)) {
        frag.appendChild(document.createTextNode(part));
        continue;
      }
      const key = stem(part);
      const target = key ? state.linkIndex.get(key) : null;
      if (target && !seen.has(key)) {
        seen.add(key);
        const a = el('a', 'wiki-link', part);
        a.href = target;
        frag.appendChild(a);
      } else {
        frag.appendChild(document.createTextNode(part));
      }
    }
    return frag;
  }

  /* ---------- Рендер: главная ---------- */
  async function renderHome() {
    const app = $('#app');
    app.replaceChildren();
    document.title = 'Crossout Mobile Wiki';

    app.appendChild(el('h1', 'page-title', 'Crossout Mobile Wiki'));

    const sections = await loadSections();
    const grid = el('div', 'section-grid');

    for (const s of sections) {
      let first = null;
      try {
        const items = await loadIndex(s.key);
        first = items[0] || null;
      } catch { first = null; }

      const card = el('a', 'section-card');
      card.href = `#/${s.key}`;
      if (first?.image) {
        const img = el('img', 'section-thumb');
        img.src = driveImg(first.image, 300);
        img.alt = first.name || s.title;
        img.loading = 'lazy';
        img.decoding = 'async';
        card.appendChild(img);
      } else {
        card.appendChild(el('div', 'section-thumb'));
      }
      card.appendChild(el('span', 'section-name', s.title));
      grid.appendChild(card);
    }
    app.appendChild(grid);

    const authorBox = el('section', 'author-box');
    authorBox.appendChild(el('h2', null, 'Поддержать автора'));

    const idRow = el('div', 'id-row');
    idRow.appendChild(el('span', null, 'ID: 22953161'));
    const copyBtn = el('button', 'btn', 'Скопировать');
    copyBtn.type = 'button';
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText('22953161');
        copyBtn.textContent = 'Скопировано';
        setTimeout(() => (copyBtn.textContent = 'Скопировать'), 1500);
      } catch { /* ignore */ }
    });
    idRow.appendChild(copyBtn);
    authorBox.appendChild(idRow);

    const shop = el('a', 'btn btn-accent', 'Магазин Xsolla');
    shop.href = 'https://crossout-mobile.xsolla.site/ru-RU';
    shop.target = '_blank';
    shop.rel = 'noopener noreferrer';
    authorBox.appendChild(shop);

    authorBox.appendChild(el('p', 'muted small', '😊 закиньте на бп пж'));
    app.appendChild(authorBox);
  }

  /* ---------- Рендер: список раздела ---------- */
  async function renderSection(key) {
    const sections = await loadSections();
    const sec = sections.find((s) => s.key === key);
    const app = $('#app');
    app.replaceChildren();

    if (!sec) return renderNotFound();

    document.title = `${sec.title} — Crossout Mobile Wiki`;

    const crumbs = el('div', 'breadcrumbs');
    const homeLink = el('a', null, 'Главная');
    homeLink.href = '#/';
    crumbs.appendChild(homeLink);
    crumbs.appendChild(document.createTextNode(' / '));
    crumbs.appendChild(document.createTextNode(sec.title));
    app.appendChild(crumbs);

    app.appendChild(el('h1', 'page-title', sec.title));

    let items;
    try {
      items = await loadIndex(key);
    } catch {
      app.appendChild(el('p', 'empty', 'Раздел ещё не заполнен.'));
      return;
    }
    if (!items.length) {
      app.appendChild(el('p', 'empty', 'Раздел ещё не заполнен.'));
      return;
    }

    const grid = el('div', 'item-grid');
    items.forEach((it) => {
      const a = el('a', 'item-card');
      a.href = `#/${key}/${it.id}`;
      if (it.image) {
        const img = el('img', 'item-thumb');
        img.src = driveImg(it.image, 300);
        img.alt = it.name;
        img.loading = 'lazy';
        img.decoding = 'async';
        a.appendChild(img);
      } else {
        a.appendChild(el('div', 'item-thumb'));
      }
      const name = el('span', `item-name rarity-${it.rarity || 'common'}`, it.name);
      a.appendChild(name);
      grid.appendChild(a);
    });
    app.appendChild(grid);
  }

  /* ---------- Рендер: детальная ---------- */
  function statRow(label, value) {
    const row = el('div', 'stat-row');
    row.appendChild(el('span', null, label));
    row.appendChild(el('span', 'val', String(value)));
    return row;
  }

  function resistancesBlock(res) {
    if (!res || typeof res !== 'object') return null;
    const box = el('div', 'perk-block');
    box.appendChild(el('h3', null, 'Сопротивления'));
    const names = {
      bullet: 'Пули', explosive: 'Взрыв', energy: 'Энергия',
      fire: 'Огонь', ram: 'Таран', melee: 'Ближний бой',
    };
    Object.entries(res).forEach(([k, v]) => {
      box.appendChild(statRow(names[k] || k, `${v}%`));
    });
    return box;
  }

  function perkBlock(perk) {
    if (!perk) return null;
    const list = Array.isArray(perk) ? perk : [perk];
    const box = el('div', 'perk-block');
    box.appendChild(el('h3', null, 'Перк'));
    list.forEach((p) => {
      const para = el('p');
      para.appendChild(linkify(p));
      box.appendChild(para);
    });
    return box;
  }

  function featuresBlock(features) {
    if (!Array.isArray(features) || !features.length) return null;
    const box = el('div', 'perk-block');
    box.appendChild(el('h3', null, 'Особенности'));
    const ul = el('ul', 'features');
    features.forEach((f) => {
      const li = el('li');
      li.appendChild(linkify(f));
      ul.appendChild(li);
    });
    box.appendChild(ul);
    return box;
  }

  function buildInfobox(it) {
    const box = el('aside', 'infobox');
    box.appendChild(el('h3', null, 'Характеристики'));

    const rows = [];
    if (it.faction) rows.push(['Фракция', it.faction]);
    if (it.cabType) rows.push(['Тип', it.cabType]);
    if (it.moduleType) rows.push(['Тип', it.moduleType]);
    if (it.weaponType) rows.push(['Тип', it.weaponType]);
    if (it.chassisType) rows.push(['Тип', it.chassisType]);
    if (it.rank) rows.push(['Ранг', it.rank]);

    if (it.power != null) rows.push(['Мощь', it.power]);
    else if (it.powerLevel1 != null) rows.push(['Мощь (1 ур.)', it.powerLevel1]);

    if (it.durability != null) rows.push(['Прочность', `${it.durability} ед.`]);
    if (it.vehicleDurability != null) rows.push(['Прочность бронемобиля', `${it.vehicleDurability} ед.`]);
    if (it.mass != null) rows.push(['Масса', `${it.mass} кг.`]);
    if (it.speed != null) rows.push(['Скорость', `${it.speed} км/ч`]);
    if (it.carryingCapacity != null) rows.push(['Грузоподъёмность', `${it.carryingCapacity} кг.`]);
    if (it.maxMass != null) rows.push(['Предельная масса', `${it.maxMass} кг.`]);
    if (it.energyGiven != null) rows.push(['Даёт энергии', it.energyGiven]);
    if (it.energyCost != null) rows.push(['Расход энергии', `${it.energyCost} ед.`]);
    if (it.passiveModules != null) rows.push(['Пассивных модулей', it.passiveModules]);
    if (it.utilizationBonus != null) rows.push(['Утилизация', `+${it.utilizationBonus}`]);
    if (it.firepower != null) rows.push(['Огневая мощь', it.firepower]);
    if (it.damagePass != null) rows.push(['Пропускает урон', `${it.damagePass}%`]);
    if (it.difficulty != null) rows.push(['Сложность', it.difficulty]);

    rows.forEach(([l, v]) => box.appendChild(statRow(l, v)));

    const res = resistancesBlock(it.resistances);
    if (res) box.appendChild(res);

    return box;
  }

  async function renderItem(key, id) {
    const app = $('#app');
    app.replaceChildren();

    if (!SAFE_ID.test(id)) return renderNotFound();

    const sections = await loadSections();
    const sec = sections.find((s) => s.key === key);
    if (!sec) return renderNotFound();

    let it;
    try {
      it = await loadItem(key, id);
    } catch {
      return renderNotFound();
    }

    document.title = `${it.name} — Crossout Mobile Wiki`;

    const crumbs = el('div', 'breadcrumbs');
    const homeLink = el('a', null, 'Главная'); homeLink.href = '#/';
    const secLink = el('a', null, sec.title); secLink.href = `#/${key}`;
    crumbs.appendChild(homeLink);
    crumbs.appendChild(document.createTextNode(' / '));
    crumbs.appendChild(secLink);
    crumbs.appendChild(document.createTextNode(' / '));
    crumbs.appendChild(document.createTextNode(it.name));
    app.appendChild(crumbs);

    app.appendChild(el('h1', `page-title rarity-${it.rarity || 'common'}`, it.name));

    const layout = el('div', 'detail-layout');
    const main = el('div', 'detail-main');

    if (it.image || it.logo) {
      const img = el('img', 'detail-img');
      img.src = driveImg(it.image || it.logo, 600);
      img.alt = it.name;
      img.loading = 'lazy';
      img.decoding = 'async';
      main.appendChild(img);
    }

    if (it.description) {
      const p = el('p', 'detail-desc');
      p.appendChild(linkify(it.description));
      main.appendChild(p);
    }

    if (it.history) {
      const hist = el('div', 'perk-block');
      hist.appendChild(el('h3', null, 'История'));
      const p = el('p');
      p.appendChild(linkify(it.history));
      hist.appendChild(p);
      main.appendChild(hist);
    }

    const perk = perkBlock(it.perk);
    if (perk) main.appendChild(perk);

    const feats = featuresBlock(it.features);
    if (feats) main.appendChild(feats);

    if (it.source) {
      const s = el('p', 'detail-desc');
      s.appendChild(el('b', null, 'Место получения: '));
      s.appendChild(document.createTextNode(it.source));
      main.appendChild(s);
    }

    if (Array.isArray(it.acquisition)) {
      const box = el('div', 'perk-block');
      box.appendChild(el('h3', null, 'Способ получения'));
      const ul = el('ul', 'features');
      it.acquisition.forEach((x) => { const li = el('li'); li.appendChild(linkify(x)); ul.appendChild(li); });
      box.appendChild(ul);
      main.appendChild(box);
    }

    if (Array.isArray(it.usage)) {
      const box = el('div', 'perk-block');
      box.appendChild(el('h3', null, 'Применение'));
      const ul = el('ul', 'features');
      it.usage.forEach((x) => { const li = el('li'); li.appendChild(linkify(x)); ul.appendChild(li); });
      box.appendChild(ul);
      main.appendChild(box);
    }

    if (it.audio) {
      const audio = el('audio', 'audio-player');
      audio.controls = true;
      audio.preload = 'none';
      audio.src = it.audio;
      main.appendChild(audio);
    }

    if (Array.isArray(it.passiveSkills) && it.passiveSkills.length) {
      const box = el('div', 'perk-block');
      box.appendChild(el('h3', null, 'Пассивные навыки'));
      it.passiveSkills.forEach((ps) => {
        const line = el('p');
        const b = el('b', `rarity-${ps.rarity || 'common'}`, ps.name);
        line.appendChild(b);
        line.appendChild(document.createTextNode(` — ${ps.effect}`));
        box.appendChild(line);
      });
      main.appendChild(box);
    }

    if (it.activeSkill) {
      const box = el('div', 'perk-block');
      box.appendChild(el('h3', null, 'Активный навык'));
      if (it.activeSkill.activation) box.appendChild(el('p', null, it.activeSkill.activation));
      if (it.activeSkill.effect) box.appendChild(el('p', null, it.activeSkill.effect));
      main.appendChild(box);
    }

    if (Array.isArray(it.loot) && it.loot.length) {
      const box = el('div', 'perk-block');
      box.appendChild(el('h3', null, 'Содержимое'));
      it.loot.forEach((l) => {
        box.appendChild(statRow(`${l.name} (${l.rarity || '—'})`, `${l.chance}%`));
      });
      main.appendChild(box);
    }

    layout.appendChild(main);
    layout.appendChild(buildInfobox(it));
    app.appendChild(layout);
  }

  function renderNotFound() {
    const app = $('#app');
    app.replaceChildren();
    document.title = 'Не найдено — Crossout Mobile Wiki';
    app.appendChild(el('h1', 'page-title', 'Страница не найдена'));
    const back = el('a', 'btn', '← На главную');
    back.href = '#/';
    app.appendChild(back);
  }

  /* ---------- Роутинг ---------- */
  async function route() {
    closeDrawer();
    closeAllModals();
    const hash = location.hash.slice(1) || '/';
    const parts = hash.split('/').filter(Boolean);
    const [key, id] = parts;

    try {
      if (!key) return await renderHome();
      if (key && !id) return await renderSection(key);
      return await renderItem(key, id);
    } catch {
      renderNotFound();
    }
  }

  /* ---------- Меню и модалки ---------- */
  function closeDrawer() {
    const d = $('#drawer');
    const b = $('#drawerBackdrop');
    const btn = $('#burgerBtn');
    if (d) d.hidden = true;
    if (b) b.hidden = true;
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }
  function openDrawer() {
    const d = $('#drawer');
    const b = $('#drawerBackdrop');
    const btn = $('#burgerBtn');
    if (d) d.hidden = false;
    if (b) b.hidden = false;
    if (btn) btn.setAttribute('aria-expanded', 'true');
  }

  function closeModal(id) {
    const m = document.getElementById(id);
    if (m) m.hidden = true;
  }
  function closeAllModals() {
    ['supportModal', 'authorModal'].forEach(closeModal);
  }
  function openModal(id) {
    closeDrawer();
    closeAllModals();
    const m = document.getElementById(id);
    if (!m) return;
    m.hidden = false;
    const f = m.querySelector('input, textarea, button');
    if (f) f.focus();
  }

  async function hashText(text) {
    const data = new TextEncoder().encode(text);
    const buf = await crypto.subtle.digest('SHA-256', data);
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  async function handleSupportSubmit(e) {
    e.preventDefault();
    const form = e.target;
    const status = $('#supportStatus');
    const fd = new FormData(form);
    const payload = {
      contact: String(fd.get('contact') || '').trim().slice(0, 64),
      message: String(fd.get('message') || '').trim().slice(0, 1000),
    };
    if (!payload.message) { status.textContent = 'Введите сообщение.'; return; }

    const key = await hashText(normalize(payload.contact + '|' + payload.message));
    let sent = [];
    try { sent = JSON.parse(localStorage.getItem('supportSent') || '[]'); } catch { sent = []; }
    if (!Array.isArray(sent)) sent = [];

    if (sent.includes(key)) {
      status.textContent = 'Отправлено.';
      form.reset();
      return;
    }

    // TODO: Cloudflare Worker
    // await fetch('https://<worker-subdomain>.workers.dev/support', {
    //   method: 'POST',
    //   headers: { 'Content-Type': 'application/json' },
    //   body: JSON.stringify(payload),
    // });

    sent.push(key);
    try { localStorage.setItem('supportSent', JSON.stringify(sent)); } catch {}
    status.textContent = 'Отправлено.';
    form.reset();
  }

  function initUI() {
    // При старте всё скрыто принудительно
    closeDrawer();
    closeAllModals();

    $('#burgerBtn').addEventListener('click', () => {
      const d = $('#drawer');
      if (d.hidden) openDrawer(); else closeDrawer();
    });
    $('#drawerBackdrop').addEventListener('click', closeDrawer);

    $$('[data-open-support]').forEach((b) =>
      b.addEventListener('click', () => openModal('supportModal')));
    $$('[data-close-support]').forEach((b) =>
      b.addEventListener('click', () => closeModal('supportModal')));

    $$('[data-open-author]').forEach((b) =>
      b.addEventListener('click', () => openModal('authorModal')));
    $$('[data-close-author]').forEach((b) =>
      b.addEventListener('click', () => closeModal('authorModal')));

    // Клик по фону закрывает модалку
    ['supportModal', 'authorModal'].forEach((id) => {
      const m = document.getElementById(id);
      if (!m) return;
      m.addEventListener('click', (e) => {
        if (e.target === m) closeModal(id);
      });
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeDrawer();
        closeAllModals();
      }
    });

    $('#supportForm').addEventListener('submit', handleSupportSubmit);

    const copyBtn = $('#copyIdBtn');
    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        const st = $('#copyStatus');
        try {
          await navigator.clipboard.writeText('22953161');
          st.textContent = 'ID скопирован.';
        } catch {
          st.textContent = 'Не удалось скопировать — скопируйте вручную: 22953161';
        }
      });
    }
  }

  function fillDrawerSections() {
    const box = $('#drawerSections');
    box.replaceChildren();
    state.sections.forEach((s) => {
      const a = el('a', null, s.title);
      a.href = `#/${s.key}`;
      box.appendChild(a);
    });
  }

  window.addEventListener('hashchange', route);
  window.addEventListener('DOMContentLoaded', async () => {
    initUI();
    try {
      await loadSections();
      fillDrawerSections();
      await buildLinkIndex();
    } catch { /* sections.json ещё не создан */ }
    route();
  });
})();
