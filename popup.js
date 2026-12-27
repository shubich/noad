const pick = document.querySelector('#pick');
const undo = document.querySelector('#undo');
const status = document.querySelector('#status');
const experiment = document.querySelector('#youtube-experiment');
const experimentStatus = document.querySelector('#experiment-status');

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
  status.textContent = 'Откройте страницу Яндекса, Google, YouTube, Onlíner или DRIVE2. Если она уже открыта, обновите её.';
});

async function initExperiment() {
  const id = 'youtube-player-experiment';
  const scripts = await chrome.scripting.getRegisteredContentScripts({ ids: [id] });
  experiment.checked = scripts.length > 0;
  experiment.disabled = false;
  experiment.addEventListener('change', async () => {
    const enabled = experiment.checked;
    experiment.disabled = true;
    try {
      if (enabled) {
        await chrome.scripting.registerContentScripts([{
          id,
          matches: ['https://www.youtube.com/*'],
          js: ['youtube-player.js'],
          runAt: 'document_start',
          world: 'MAIN',
          persistAcrossSessions: true,
        }]);
      } else {
        await chrome.scripting.unregisterContentScripts({ ids: [id] });
      }
      experimentStatus.textContent = 'Обновите вкладку YouTube, чтобы применить изменение.';
    } catch (error) {
      console.error('Noad:', error);
      experiment.checked = !enabled;
      experimentStatus.textContent = `Не удалось изменить режим: ${error.message}`;
    } finally {
      experiment.disabled = false;
    }
  });
}

void initExperiment().catch((error) => {
  console.error('Noad:', error);
  experimentStatus.textContent = `Не удалось проверить режим: ${error.message}`;
});
