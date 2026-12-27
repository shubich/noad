const noadRules = (() => {
  const prefixes = { css: 'hidden:', words: 'hidden-words:' };
  const keyFor = ({ hostname, pathname }, kind = 'css') => `${prefixes[kind]}${hostname}${pathname}`;
  const get = async (key) => (await chrome.storage.local.get(key))[key] ?? [];
  const normalizeText = (text) => text.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();

  async function getPageRules(url) {
    const cssKey = keyFor(url);
    const wordsKey = keyFor(url, 'words');
    const stored = await chrome.storage.local.get([cssKey, wordsKey]);
    return { selectors: stored[cssKey] ?? [], words: stored[wordsKey] ?? [] };
  }

  async function list() {
    const groups = new Map();
    for (const [key, rules] of Object.entries(await chrome.storage.local.get(null))) {
      const kind = Object.keys(prefixes).find((type) => key.startsWith(prefixes[type]));
      if (!kind || !rules.length) continue;
      const page = `https://${key.slice(prefixes[kind].length)}`;
      if (!groups.has(page)) groups.set(page, []);
      for (const rule of rules) groups.get(page).push({ key, kind, rule });
    }
    return Array.from(groups, ([page, rules]) => ({ page, rules }))
      .sort((a, b) => a.page.localeCompare(b.page));
  }

  function keyFromUrl(input, kind) {
    const url = URL.parse(input.trim());
    if (!url || url.protocol !== 'https:' || url.username || url.password) {
      throw new Error('Введите полный адрес страницы, начинающийся с https://.');
    }

    const matches = chrome.runtime.getManifest().content_scripts
      .find((entry) => entry.js?.includes('content.js')).matches;
    const labels = url.hostname.split('.');
    const supported = matches.includes(`https://${url.hostname}/*`)
      || labels.some((_, index) => matches.includes(`https://*.${labels.slice(index).join('.')}/*`));
    if (!supported) throw new Error('Ручные правила недоступны на этом сайте.');
    return keyFor(url, kind);
  }

  function validateSelector(input) {
    if (typeof input !== 'string' || !input.trim()) throw new Error('Введите CSS-селектор.');
    const selector = input.trim();
    try {
      document.createDocumentFragment().querySelector(selector);
    } catch (error) {
      if (!(error instanceof DOMException) || error.name !== 'SyntaxError') throw error;
      throw new Error('Некорректный CSS-селектор. Вставьте только селектор, без блока стилей.');
    }
    return selector;
  }

  function validateRule(key, input) {
    if (!key.startsWith(prefixes.words)) return validateSelector(input);
    const words = [...new Set(input.words.split(/\r?\n/).map(normalizeText).filter(Boolean))].sort();
    if (!words.length) throw new Error('Введите хотя бы одно слово или фразу.');
    const container = input.container.trim() ? validateSelector(input.container) : '';
    return { words, container };
  }

  function sameRule(left, right) {
    if (typeof left === 'string' || typeof right === 'string') return left === right;
    return left.container === right.container && left.words.length === right.words.length
      && left.words.every((word, index) => word === right.words[index]);
  }

  async function save(key, rules) {
    if (rules.length) await chrome.storage.local.set({ [key]: rules });
    else await chrome.storage.local.remove(key);
  }

  async function add(key, input) {
    const rule = validateRule(key, input);
    const rules = await get(key);
    if (rules.some((existing) => sameRule(existing, rule))) return { count: rules.length, added: false };
    const updated = [...rules, rule];
    await save(key, updated);
    return { count: updated.length, added: true };
  }

  async function update(key, previous, input) {
    const rule = validateRule(key, input);
    const rules = await get(key);
    const index = rules.findIndex((existing) => sameRule(existing, previous));
    if (index === -1) throw new Error('Это правило уже удалено или изменено.');
    if (sameRule(rule, previous)) return;
    if (rules.some((existing) => sameRule(existing, rule))) throw new Error('Это правило уже добавлено.');
    rules[index] = rule;
    await save(key, rules);
  }

  async function remove(key, rule) {
    const rules = await get(key);
    const index = rules.findIndex((existing) => sameRule(existing, rule));
    if (index === -1) throw new Error('Это правило уже удалено или изменено.');
    await save(key, rules.filter((_, position) => position !== index));
  }

  async function undo(key) {
    const selectors = await get(key);
    if (!selectors.length) return { count: 0 };
    const updated = selectors.slice(0, -1);
    await save(key, updated);
    return { count: updated.length };
  }

  const changed = (changes, area) => area === 'local'
    && Object.keys(changes).some((key) => Object.values(prefixes).some((prefix) => key.startsWith(prefix)));

  return { keyFor, keyFromUrl, get, getPageRules, list, add, update, remove, undo, changed, normalizeText, sameRule };
})();
