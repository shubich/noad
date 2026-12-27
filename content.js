(() => {
  const builtIn = [];
  if (/(^|\.)(yandex\.(ru|com)|ya\.ru)$/.test(location.hostname)) {
    builtIn.push(
      'div[class*="AppMoneySidebarEcom_wrap__"]:has([id^="adv_"])',
      'article[class*="AppMoney_wrap__"] > [id^="adv_"][class*="AppMoney_container__"]',
      'article[class*="AppMoney_wrap__"]:has(> [id^="money-top-"][class*="AppMoney_container__"])',
      'div[class*="MainPage_moneyContainer__"]:has(> article[class*="AppMoney_wrap__"]:only-child > [id^="money-top-"][class*="AppMoney_container__"])',
      'li[class*="AppForecastMoney_wrap__"]:has(> article[class*="AppMoney_wrap__"] > :is([id^="money-middle_up-"], [id^="money-middle_down-"])[class*="AppMoney_container__"])',
    );
  }
  if (/(^|\.)youtube\.com$/.test(location.hostname)) {
    builtIn.push('ytd-display-ad-renderer', 'ytd-promoted-sparkles-web-renderer');
  }
  if (location.hostname === 'www.onliner.by') {
    builtIn.push('#js-pm.b-main-page-parimatch-layer > div.b-main-page-background');
  }

  const sheet = new CSSStyleSheet();
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];

  const hide = (selectors) => sheet.replaceSync(
    selectors.map((selector) => `${selector} { display: none !important; }`).join('\n'),
  );
  const pageKey = () => `hidden:${location.hostname}${location.pathname}`;
  const savedRules = async (key) => (await chrome.storage.local.get(key))[key] ?? [];
  const report = (error) => console.error('Noad:', error);
  let refreshId = 0;

  async function refresh() {
    const id = ++refreshId;
    const selectors = await savedRules(pageKey());
    if (id === refreshId) hide([...builtIn, ...selectors]);
  }

  hide(builtIn);
  void refresh().catch(report);
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && Object.hasOwn(changes, pageKey())) void refresh().catch(report);
  });
  navigation.addEventListener('currententrychange', () => {
    stopPicker?.();
    hide(builtIn);
    void refresh().catch(report);
  });

  function selectorFor(element) {
    const parts = [];
    for (let node = element; node && node !== document.body; node = node.parentElement) {
      if (node.id) {
        const id = `#${CSS.escape(node.id)}`;
        if (document.querySelectorAll(id).length === 1) return [id, ...parts].join(' > ');
      }

      let index = 1;
      for (let sibling = node.previousElementSibling; sibling; sibling = sibling.previousElementSibling) {
        if (sibling.localName === node.localName) index++;
      }
      parts.unshift(`${CSS.escape(node.localName)}:nth-of-type(${index})`);
    }
    return ['body', ...parts].join(' > ');
  }

  function notify(text) {
    const banner = document.createElement('div');
    banner.textContent = text;
    banner.setAttribute('role', 'status');
    Object.assign(banner.style, {
      all: 'initial',
      position: 'fixed',
      bottom: '16px',
      left: '16px',
      zIndex: '2147483647',
      padding: '8px 12px',
      background: '#202124',
      color: '#fff',
      font: '14px system-ui',
      pointerEvents: 'none',
    });
    document.documentElement.append(banner);
    return () => banner.remove();
  }

  let stopPicker;

  function startPicker() {
    if (stopPicker) return;
    if (!document.body) throw new Error('Страница ещё загружается.');
    const key = pageKey();
    const controller = new AbortController();
    const options = { capture: true, signal: controller.signal };
    const hideHint = notify('Noad: клик — скрыть, ↑ — выбрать родителя, Esc — отменить');
    const outline = document.createElement('div');
    Object.assign(outline.style, {
      all: 'initial',
      position: 'fixed',
      zIndex: '2147483646',
      outline: '2px solid #1a73e8',
      background: '#1a73e82b',
      pointerEvents: 'none',
      display: 'none',
    });
    document.documentElement.append(outline);
    stopPicker = () => {
      controller.abort();
      outline.remove();
      hideHint();
      stopPicker = undefined;
    };

    let hovered;
    let selected;
    const canPick = (node) => node instanceof Element && node !== document.body
      && document.body.contains(node);
    function highlight() {
      if (!canPick(selected)) {
        outline.style.display = 'none';
        return;
      }
      const { left, top, width, height } = selected.getBoundingClientRect();
      Object.assign(outline.style, {
        display: 'block', left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px`,
      });
    }
    window.addEventListener('pointermove', ({ target }) => {
      if (target === hovered) return;
      hovered = selected = target;
      highlight();
    }, options);
    window.addEventListener('scroll', highlight, options);
    window.addEventListener('resize', highlight, options);
    window.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' && event.key !== 'ArrowUp') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.key === 'Escape') stopPicker();
      else if (canPick(selected?.parentElement)) {
        selected = selected.parentElement;
        highlight();
      }
    }, options);
    for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click']) {
      window.addEventListener(type, (event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        if (type !== 'click') return;

        const target = event.target === hovered ? selected : event.target;
        if (!canPick(target)) return;
        const selector = selectorFor(target);
        stopPicker();
        void addRule(key, selector).catch((error) => {
          report(error);
          setTimeout(notify('Noad: не удалось сохранить правило.'), 4000);
        });
      }, options);
    }
  }

  async function addRule(key, selector) {
    const selectors = await savedRules(key);
    if (!selectors.includes(selector)) {
      await chrome.storage.local.set({ [key]: [...selectors, selector] });
    }
  }

  async function handle(command) {
    if (command === 'pick') {
      startPicker();
      return {};
    }
    const key = pageKey();
    const selectors = await savedRules(key);
    if (command === 'undo' && selectors.length) {
      if (selectors.length === 1) await chrome.storage.local.remove(key);
      else await chrome.storage.local.set({ [key]: selectors.slice(0, -1) });
      return { count: selectors.length - 1 };
    }
    return { count: selectors.length };
  }

  chrome.runtime.onMessage.addListener((message, _sender, reply) => {
    if (!['pick', 'undo', 'status'].includes(message?.noad)) return false;
    handle(message.noad).then(reply, (error) => {
      report(error);
      reply({ error: error.message });
    });
    return true;
  });
})();
