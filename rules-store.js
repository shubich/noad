const noadRules = (() => {
  const prefix = 'hidden:';
  const keyFor = ({ hostname, pathname }) => `${prefix}${hostname}${pathname}`;
  const get = async (key) => (await chrome.storage.local.get(key))[key] ?? [];
  const list = async () => Object.entries(await chrome.storage.local.get(null))
    .filter(([key, selectors]) => key.startsWith(prefix) && selectors.length)
    .map(([key, selectors]) => ({ key, page: `https://${key.slice(prefix.length)}`, selectors }))
    .sort((a, b) => a.page.localeCompare(b.page));

  function keyFromUrl(input) {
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
    return keyFor(url);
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

  async function save(key, selectors) {
    if (selectors.length) await chrome.storage.local.set({ [key]: selectors });
    else await chrome.storage.local.remove(key);
  }

  async function add(key, input) {
    const selector = validateSelector(input);
    const selectors = await get(key);
    if (selectors.includes(selector)) return { count: selectors.length, added: false };
    const updated = [...selectors, selector];
    await save(key, updated);
    return { count: updated.length, added: true };
  }

  async function update(key, previous, input) {
    const selector = validateSelector(input);
    const selectors = await get(key);
    const index = selectors.indexOf(previous);
    if (index === -1) throw new Error('Это правило уже удалено или изменено.');
    if (selector === previous) return;
    if (selectors.includes(selector)) throw new Error('Этот селектор уже добавлен.');
    selectors[index] = selector;
    await save(key, selectors);
  }

  async function remove(key, selector) {
    const selectors = await get(key);
    const index = selectors.indexOf(selector);
    if (index === -1) throw new Error('Это правило уже удалено или изменено.');
    await save(key, selectors.filter((_, position) => position !== index));
  }

  async function undo(key) {
    const selectors = await get(key);
    if (!selectors.length) return { count: 0 };
    const updated = selectors.slice(0, -1);
    await save(key, updated);
    return { count: updated.length };
  }

  const changed = (changes, area) => area === 'local'
    && Object.keys(changes).some((key) => key.startsWith(prefix));

  return { keyFor, keyFromUrl, get, list, add, update, remove, undo, changed };
})();
