const pick = document.querySelector('#pick');
const undo = document.querySelector('#undo');
const status = document.querySelector('#status');
const form = document.querySelector('#selector-form');
const kind = document.querySelector('#rule-kind');
const wordFields = document.querySelector('#word-fields');
const keywords = document.querySelector('#keywords');
const selectorLabel = document.querySelector('#selector-label');
const selectorInput = document.querySelector('#selector');
const add = document.querySelector('#add-selector');
const catalog = document.querySelector('#open-rules');

function updateFormKind() {
  const words = kind.value === 'words';
  wordFields.hidden = !words;
  keywords.required = words;
  selectorInput.required = !words;
  selectorInput.placeholder = words ? '.card' : '.ad-banner';
  selectorLabel.textContent = words ? 'CSS-селектор контейнера (необязательно)' : 'CSS-селектор';
  add.setAttribute('aria-label', words ? 'Добавить правило по словам' : 'Добавить селектор');
}

function setFormDisabled(disabled) {
  for (const control of [pick, kind, keywords, selectorInput, add]) control.disabled = disabled;
}

async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined) throw new Error('Нет активной вкладки.');

  async function send(command, selector) {
    const response = await chrome.tabs.sendMessage(tab.id, { noad: command, selector });
    if (response.error) throw new Error(response.error);
    return response;
  }

  function showCount({ count, cssCount, added }, command) {
    setFormDisabled(false);
    undo.disabled = cssCount === 0;
    const words = command === 'add-words';
    const feedback = added === true ? (words ? 'Правило добавлено. ' : 'Селектор добавлен. ')
      : added === false ? (words ? 'Это правило уже добавлено. ' : 'Этот селектор уже добавлен. ') : '';
    status.textContent = `${feedback}Правил на этой странице: ${count}`;
  }

  async function run(command, selector) {
    const undoWasDisabled = undo.disabled;
    setFormDisabled(true);
    undo.disabled = true;
    try {
      const response = await send(command, selector);
      if (command === 'pick') {
        window.close();
        return;
      }
      if (response.added) keywords.value = selectorInput.value = '';
      showCount(response, command);
    } catch (error) {
      console.error('Noad:', error);
      status.textContent = `Не удалось выполнить действие: ${error.message}`;
      setFormDisabled(false);
      undo.disabled = undoWasDisabled;
      if (command === 'add') selectorInput.focus();
      if (command === 'add-words') keywords.focus();
    }
  }

  showCount(await send('status'));
  pick.addEventListener('click', () => void run('pick'));
  undo.addEventListener('click', () => void run('undo'));
  kind.addEventListener('change', updateFormKind);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (kind.value === 'words') {
      void run('add-words', { words: keywords.value, container: selectorInput.value });
    } else {
      void run('add', selectorInput.value);
    }
  });
}

void init().catch((error) => {
  console.error('Noad:', error);
  status.textContent = 'Ручное скрытие элементов недоступно на этой странице. Если сайт поддерживается, обновите вкладку.';
});

catalog.addEventListener('click', () => {
  void chrome.runtime.openOptionsPage().catch((error) => {
    console.error('Noad:', error);
    status.textContent = `Не удалось открыть каталог: ${error.message}`;
  });
});
