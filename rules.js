const form = document.querySelector('#rule-form');
const fields = document.querySelector('#rule-fields');
const formTitle = document.querySelector('#form-title');
const pageInput = document.querySelector('#page');
const kindInput = document.querySelector('#rule-kind');
const wordFields = document.querySelector('#word-fields');
const keywordsInput = document.querySelector('#keywords');
const selectorLabel = document.querySelector('#selector-label');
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

function updateFormKind() {
  const words = kindInput.value === 'words';
  wordFields.hidden = !words;
  keywordsInput.required = words;
  selectorInput.required = !words;
  selectorInput.placeholder = words ? '.card' : '.ad-banner';
  selectorLabel.textContent = words ? 'CSS-селектор контейнера (необязательно)' : 'CSS-селектор';
}

function setEditing(rule) {
  editing = rule;
  form.reset();
  pageInput.readOnly = Boolean(rule);
  kindInput.disabled = Boolean(rule);
  kindInput.value = rule?.kind ?? 'css';
  updateFormKind();
  cancel.hidden = !rule;
  formTitle.textContent = rule ? 'Редактирование правила' : 'Новое правило';
  save.textContent = rule ? 'Сохранить изменения' : 'Добавить правило';
  if (rule) {
    pageInput.value = rule.page;
    if (rule.kind === 'words') {
      keywordsInput.value = rule.rule.words.join('\n');
      selectorInput.value = rule.rule.container;
      keywordsInput.focus();
    } else {
      selectorInput.value = rule.rule;
      selectorInput.focus();
    }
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

function describeRule(kind, rule) {
  if (kind === 'css') {
    const code = document.createElement('code');
    code.textContent = rule;
    return code;
  }
  const description = document.createElement('div');
  description.className = 'word-rule';
  for (const word of rule.words) {
    const term = document.createElement('code');
    term.textContent = word;
    description.append(term);
  }
  const scope = document.createElement('p');
  scope.className = 'muted';
  scope.textContent = rule.container ? `По словам · контейнер ${rule.container}` : 'По словам · совпавшие ссылки';
  description.append(scope);
  return description;
}

async function refresh() {
  const id = ++refreshId;
  const groups = await noadRules.list();
  if (id !== refreshId) return;

  const content = document.createDocumentFragment();
  for (const { page, rules } of groups) {
    const group = document.createElement('section');
    group.className = 'card rule-group';
    const title = document.createElement('h3');
    title.textContent = page;
    const entries = document.createElement('ul');
    for (const { key, kind, rule } of rules) {
      const entry = document.createElement('li');
      const actions = document.createElement('div');
      actions.className = 'rule-actions';
      actions.append(
        button('Изменить', () => {
          if (!fields.disabled) setEditing({ key, page, kind, rule });
        }),
        button('Удалить', () => void run(async () => {
          await noadRules.remove(key, rule);
          if (editing?.key === key && noadRules.sameRule(editing.rule, rule)) setEditing();
          return 'Правило удалено.';
        }), 'danger'),
      );
      entry.append(describeRule(kind, rule), actions);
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
    const kind = kindInput.value;
    const input = kind === 'words'
      ? { words: keywordsInput.value, container: selectorInput.value }
      : selectorInput.value;
    if (editing) {
      await noadRules.update(editing.key, editing.rule, input);
      setEditing();
      return 'Правило обновлено.';
    }
    const result = await noadRules.add(noadRules.keyFromUrl(pageInput.value, kind), input);
    if (!result.added) return kind === 'css' ? 'Этот селектор уже добавлен.' : 'Это правило уже добавлено.';
    keywordsInput.value = '';
    selectorInput.value = '';
    return 'Правило добавлено.';
  });
});
kindInput.addEventListener('change', updateFormKind);
cancel.addEventListener('click', () => setEditing());
chrome.storage.onChanged.addListener((changes, area) => {
  if (noadRules.changed(changes, area)) void refresh().catch(showError);
});
void refresh().catch(showError);
