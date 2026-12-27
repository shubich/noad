const pick = document.querySelector('#pick');
const undo = document.querySelector('#undo');
const status = document.querySelector('#status');
const form = document.querySelector('#selector-form');
const selectorInput = document.querySelector('#selector');
const add = document.querySelector('#add-selector');
const catalog = document.querySelector('#open-rules');

async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined) throw new Error('Нет активной вкладки.');

  async function send(command, selector) {
    const response = await chrome.tabs.sendMessage(tab.id, { noad: command, selector });
    if (response.error) throw new Error(response.error);
    return response;
  }

  function showCount({ count, added }) {
    pick.disabled = selectorInput.disabled = add.disabled = false;
    undo.disabled = count === 0;
    const feedback = added === true ? 'Селектор добавлен. '
      : added === false ? 'Этот селектор уже добавлен. ' : '';
    status.textContent = `${feedback}Правил на этой странице: ${count}`;
  }

  async function run(command, selector) {
    const undoWasDisabled = undo.disabled;
    pick.disabled = undo.disabled = selectorInput.disabled = add.disabled = true;
    try {
      const response = await send(command, selector);
      if (command === 'pick') {
        window.close();
        return;
      }
      if (response.added) form.reset();
      showCount(response);
    } catch (error) {
      console.error('Noad:', error);
      status.textContent = `Не удалось выполнить действие: ${error.message}`;
      pick.disabled = selectorInput.disabled = add.disabled = false;
      undo.disabled = undoWasDisabled;
      if (command === 'add') selectorInput.focus();
    }
  }

  showCount(await send('status'));
  pick.addEventListener('click', () => void run('pick'));
  undo.addEventListener('click', () => void run('undo'));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void run('add', selectorInput.value);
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
