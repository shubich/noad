const form = document.querySelector('#rule-form');
const fields = document.querySelector('#rule-fields');
const formTitle = document.querySelector('#form-title');
const pageInput = document.querySelector('#page');
const selectorInput = document.querySelector('#selector');
const save = document.querySelector('#save-rule');
const cancel = document.querySelector('#cancel-edit');
const status = document.querySelector('#status');
const list = document.querySelector('#rules-list');
let editing;
let refreshId = 0;

function showError(error) {
  console.error('Noad:', error);
  status.textContent = `Не удалось выполнить действие: ${error.message}`;
}

function setEditing(rule) {
  editing = rule;
  form.reset();
  pageInput.readOnly = Boolean(rule);
  cancel.hidden = !rule;
  formTitle.textContent = rule ? 'Редактирование правила' : 'Новое правило';
  save.textContent = rule ? 'Сохранить изменения' : 'Добавить правило';
  if (rule) {
    pageInput.value = rule.page;
    selectorInput.value = rule.selector;
    selectorInput.focus();
  }
}

async function run(action) {
  if (fields.disabled) return;
  fields.disabled = true;
  try {
    status.textContent = await action();
  } catch (error) {
    showError(error);
  } finally {
    fields.disabled = false;
  }
}

function button(label, click, className = '') {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = label;
  element.className = className;
  element.addEventListener('click', click);
  return element;
}

async function refresh() {
  const id = ++refreshId;
  const groups = await noadRules.list();
  if (id !== refreshId) return;

  const content = document.createDocumentFragment();
  for (const { key, page, selectors } of groups) {
    const group = document.createElement('section');
    group.className = 'card rule-group';
    const title = document.createElement('h3');
    title.textContent = page;
    const entries = document.createElement('ul');
    for (const selector of selectors) {
      const entry = document.createElement('li');
      const code = document.createElement('code');
      code.textContent = selector;
      const actions = document.createElement('div');
      actions.className = 'rule-actions';
      actions.append(
        button('Изменить', () => {
          if (!fields.disabled) setEditing({ key, page, selector });
        }),
        button('Удалить', () => void run(async () => {
          await noadRules.remove(key, selector);
          if (editing?.key === key && editing.selector === selector) setEditing();
          return 'Правило удалено.';
        }), 'danger'),
      );
      entry.append(code, actions);
      entries.append(entry);
    }
    group.append(title, entries);
    content.append(group);
  }

  list.replaceChildren(groups.length ? content : 'Ручных правил пока нет.');
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  void run(async () => {
    if (editing) {
      await noadRules.update(editing.key, editing.selector, selectorInput.value);
      setEditing();
      return 'Правило обновлено.';
    }
    const result = await noadRules.add(noadRules.keyFromUrl(pageInput.value), selectorInput.value);
    if (!result.added) return 'Этот селектор уже добавлен.';
    selectorInput.value = '';
    return 'Правило добавлено.';
  });
});
cancel.addEventListener('click', () => setEditing());
chrome.storage.onChanged.addListener((changes, area) => {
  if (noadRules.changed(changes, area)) void refresh().catch(showError);
});
void refresh().catch(showError);
