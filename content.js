(() => {
  const builtIn = [
    noadWordFilter.hideSelector,
    'div[data-container-id^="adfox_"], div[id^="adfox_"], a[href^="https://yandex.ru/adfox/"]',
  ];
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
    builtIn.push(
      'ytd-display-ad-renderer',
      'ytd-promoted-sparkles-web-renderer',
      'ytd-search ytd-search-pyv-renderer',
      'ytd-rich-item-renderer:has(> ytd-ad-slot-renderer)',
      'ytd-watch-flexy :is(ytd-ad-slot-renderer, ytd-in-feed-ad-layout-renderer):has(.ytwVideoDisplayFullLayoutViewModelHostWatchNextGrid)',
      'ytd-watch-flexy #related [data-noad-sponsored]',
    );
    hideSponsoredRecommendations();
    autoSkipYouTubeAds();
  }
  if (/(^|\.)drive2\.ru$/.test(location.hostname)) {
    builtIn.push('div.yandex_rtb_R-A-142545-103[id^="yandex_rtb_"]');
  }
  const sheet = new CSSStyleSheet();
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];

  const hide = (selectors) => sheet.replaceSync(
    selectors.map((selector) => `${selector} { display: none !important; }`).join('\n'),
  );
  const pageKey = () => noadRules.keyFor(location);
  const report = (error) => console.error('Noad:', error);
  let refreshId = 0;

  async function refresh() {
    const id = ++refreshId;
    const { selectors, words } = await noadRules.getPageRules(location);
    if (id !== refreshId) return;
    hide([...builtIn, ...selectors]);
    noadWordFilter.setRules(words);
  }

  hide(builtIn);
  void refresh().catch(report);
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && (Object.hasOwn(changes, pageKey())
      || Object.hasOwn(changes, noadRules.keyFor(location, 'words')))) void refresh().catch(report);
  });
  navigation.addEventListener('currententrychange', () => {
    stopPicker?.();
    hide(builtIn);
    noadWordFilter.setRules([]);
    void refresh().catch(report);
  });

  function hideSponsoredRecommendations() {
    const regionSelector = 'ytd-watch-flexy #related';
    const badgeSelector = 'ad-badge-view-model, badge-shape .ytBadgeShapeText, ytd-badge-supported-renderer .badge';
    const cardSelector = 'ytd-ad-slot-renderer, ytd-in-feed-ad-layout-renderer, ytd-rich-item-renderer, ytd-compact-video-renderer, yt-lockup-view-model';
    const marker = 'data-noad-sponsored';
    let region = document.querySelector(regionSelector);
    let hiddenCards = new Set();
    let pending = false;

    function update() {
      pending = false;
      region = document.querySelector(regionSelector);
      const nextHidden = new Set();
      for (const badge of region?.querySelectorAll(badgeSelector) ?? []) {
        if (badge.textContent.trim().toLowerCase() !== 'реклама') continue;
        let card = badge.closest(cardSelector);
        if (!card || !region.contains(card)) continue;
        for (let outer = card.parentElement?.closest(cardSelector);
          outer && region.contains(outer); outer = outer.parentElement?.closest(cardSelector)) {
          card = outer;
        }
        nextHidden.add(card);
        if (!hiddenCards.has(card)) card.setAttribute(marker, '');
      }
      for (const card of hiddenCards) {
        if (!nextHidden.has(card)) card.removeAttribute(marker);
      }
      hiddenCards = nextHidden;
    }

    const observer = new MutationObserver((records) => {
      if (pending) return;
      const previousRegion = region;
      if (!region?.isConnected) region = document.querySelector(regionSelector);
      if (region === previousRegion && !records.some(({ target }) => region?.contains(target))) return;
      pending = true;
      requestAnimationFrame(update);
    });
    observer.observe(document, {
      childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class'],
    });
    update();
  }

  function autoSkipYouTubeAds() {
    let pending = false;
    let clicked;
    const observer = new MutationObserver(checkPlayer);
    observer.observe(document, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'disabled', 'aria-disabled', 'hidden', 'style'],
    });

    function checkPlayer() {
      const player = document.getElementById('movie_player');
      if (!player?.matches('.ad-showing, .ad-interrupting')) {
        clicked = undefined;
        return;
      }
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => {
        pending = false;
        const currentPlayer = document.getElementById('movie_player');
        const buttons = currentPlayer?.matches('.ad-showing, .ad-interrupting')
          ? currentPlayer.querySelectorAll(
            'button:is(.ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-ad-skip-button-modern)',
          )
          : [];
        const button = Array.from(buttons).find((candidate) =>
          !candidate.disabled && candidate.getAttribute('aria-disabled') !== 'true'
          && candidate.getClientRects().length && getComputedStyle(candidate).visibility === 'visible');
        if (!button) {
          clicked = undefined;
          return;
        }
        if (button === clicked) return;
        clicked = button;
        button.click();
      });
    }

    checkPlayer();
  }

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
        void noadRules.add(key, selector).catch((error) => {
          report(error);
          setTimeout(notify('Noad: не удалось сохранить правило.'), 4000);
        });
      }, options);
    }
  }

  async function handle({ noad: command, selector: input }) {
    if (command === 'pick') {
      startPicker();
      return {};
    }
    const url = new URL(location.href);
    let added;
    if (command === 'add' || command === 'add-words') {
      const kind = command === 'add-words' ? 'words' : 'css';
      ({ added } = await noadRules.add(noadRules.keyFor(url, kind), input));
    }
    if (command === 'undo') await noadRules.undo(noadRules.keyFor(url));
    const { selectors, words } = await noadRules.getPageRules(url);
    return { count: selectors.length + words.length, cssCount: selectors.length, added };
  }

  chrome.runtime.onMessage.addListener((message, _sender, reply) => {
    if (!['pick', 'add', 'add-words', 'undo', 'status'].includes(message?.noad)) return false;
    handle(message).then(reply, (error) => {
      report(error);
      reply({ error: error.message });
    });
    return true;
  });
})();
