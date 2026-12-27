const noadWordFilter = (() => {
  const marker = 'data-noad-word-hidden';
  const hideSelector = `[${marker}]`;
  let filters = new Map();
  let activeRules = '[]';
  let hidden = new Set();
  let timer;

  function readText(element) {
    const parts = [];
    function append(node) {
      if (node.nodeType === Node.TEXT_NODE) {
        parts.push(node.data);
        return;
      }
      if (!(node instanceof Element) || node.matches('script, style, noscript, template, [hidden]')) return;
      const boundary = node.localName.includes('-')
        || node.matches('a, article, button, div, h1, h2, h3, h4, h5, h6, li, p, section, br');
      if (boundary) parts.push(' ');
      for (const child of node.childNodes) append(child);
      if (boundary) parts.push(' ');
    }
    append(element);
    return noadRules.normalizeText(parts.join(''));
  }

  function update() {
    timer = undefined;
    const matched = new Set();
    for (const [selector, pattern] of filters) {
      for (const element of document.querySelectorAll(selector)) {
        if (element === document.documentElement || element === document.body || matched.has(element)) continue;
        if (!pattern.test(readText(element))) continue;
        matched.add(element);
        if (!hidden.has(element)) element.setAttribute(marker, '');
      }
    }
    for (const element of hidden) {
      if (!matched.has(element)) element.removeAttribute(marker);
    }
    hidden = matched;
  }

  const observer = new MutationObserver((changes) => {
    if (timer !== undefined || !changes.some((change) => change.attributeName !== marker)) return;
    timer = setTimeout(update, 250);
  });

  function setRules(rules) {
    const state = JSON.stringify(rules);
    if (state === activeRules) return;
    const wordsBySelector = new Map();
    for (const { words, container } of rules) {
      const selector = container || 'a[href]';
      if (!wordsBySelector.has(selector)) wordsBySelector.set(selector, new Set());
      for (const word of words) wordsBySelector.get(selector).add(word);
    }
    filters = new Map(Array.from(wordsBySelector, ([selector, words]) => {
      const alternatives = Array.from(words, (word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
      return [selector, new RegExp(`(?<![\\p{L}\\p{N}\\p{M}_])(?:${alternatives})(?![\\p{L}\\p{N}\\p{M}_])`, 'u')];
    }));
    activeRules = state;
    observer.disconnect();
    clearTimeout(timer);
    update();
    if (filters.size) observer.observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
  }

  return { hideSelector, setRules };
})();
