const pick = document.querySelector('#pick');
const undo = document.querySelector('#undo');
const status = document.querySelector('#status');

async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined) throw new Error('Нет активной вкладки.');

  async function send(command) {
    const response = await chrome.tabs.sendMessage(tab.id, { noad: command });
    if (response.error) throw new Error(response.error);
    return response;
  }

  function showCount({ count }) {
    pick.disabled = false;
    undo.disabled = count === 0;
    status.textContent = `Правил на этой странице: ${count}`;
  }

  async function run(command) {
    const undoWasDisabled = undo.disabled;
    pick.disabled = undo.disabled = true;
    try {
      const response = await send(command);
      if (command === 'pick') window.close();
      else showCount(response);
    } catch (error) {
      console.error('Noad:', error);
      status.textContent = `Не удалось выполнить действие: ${error.message}`;
      pick.disabled = false;
      undo.disabled = undoWasDisabled;
    }
  }

  showCount(await send('status'));
  pick.addEventListener('click', () => void run('pick'));
  undo.addEventListener('click', () => void run('undo'));
}

void init().catch((error) => {
  console.error('Noad:', error);
  status.textContent = 'Ручное скрытие элементов недоступно на этой странице. Если сайт поддерживается, обновите вкладку.';
});
