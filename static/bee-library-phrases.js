const normalize = text => text.toLowerCase().normalize('NFD')
  .replace(/\p{M}/gu, '').replaceAll('đ', 'd').trim();

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
}

export const phraseRoots = new Set(['sweet', 'salty', 'spicy', 'sour', 'crunchy']);

export async function loadPhrases() {
  const query = new URLSearchParams(location.search);
  const search = document.querySelector('#phrase-search');
  const select = document.querySelector('#phrase-group-select');
  const groups = document.querySelector('#phrase-groups');
  const entries = document.querySelector('#phrase-entries');
  const detail = document.querySelector('#phrase-detail');
  const status = document.querySelector('#phrase-status');
  let root = phraseRoots.has(query.get('word')) ? query.get('word') : 'sweet';
  let selected = query.get('q') || '';
  let clipState = 'loading';
  const clips = new Map();
  const response = await fetch('/bee-library-phrases.json?v=1');
  if (!response.ok) throw new Error('Cannot load phrases');
  const phrases = await response.json();

  function show(phrase) {
    const heading = node('h2', phrase.phrase);
    heading.lang = 'en';
    const example = node('p', phrase.example, 'example');
    example.lang = 'en';
    detail.replaceChildren(heading, node('p', phrase.kind, 'phrase-kind'), node('p', phrase.meaning, 'meaning'),
      example, node('p', phrase.vi, 'translation'));
    if (phrase.phrase === 'sweet tooth') {
      const photo = node('img', '', 'dish');
      photo.src = '/bee-library-sweet-tooth.webp';
      photo.alt = 'Một lát bánh sô-cô-la với quả mọng';
      photo.width = 780;
      photo.height = 520;
      detail.append(photo);
    }
    const count = clips.get(normalize(phrase.phrase));
    if (count) {
      const watch = node('a', 'Xem ' + count + ' đoạn Bee Clips ↗', 'clip');
      watch.href = '/bee-clips.html?' + new URLSearchParams({topic:'food', q:phrase.phrase.toLowerCase()});
      detail.append(watch);
    } else {
      const labels = {loading:'Đang kiểm tra Bee Clips…', ready:'Chưa có Bee Clips đã xác minh', unavailable:'Chưa kiểm tra được Bee Clips'};
      detail.append(node('p', labels[clipState], 'waiting'));
    }
    const back = node('a', 'Về từ ' + phrase.root, 'word-proverbs');
    back.href = '/bee-library.html?' + new URLSearchParams({q:phrase.root});
    detail.append(back);
  }

  function render() {
    const term = normalize(search.value);
    const matches = phrases.filter(record => term
      ? normalize([record.root, record.phrase, record.meaning].join(' ')).includes(term)
      : record.root === root);
    const active = matches.find(record => normalize(record.phrase) === normalize(selected)) || matches[0];
    selected = active?.phrase || '';
    entries.replaceChildren(...matches.map(record => {
      const button = node('button', '', 'word phrase-row');
      button.type = 'button';
      button.setAttribute('aria-pressed', String(record === active));
      const text = node('strong', record.phrase);
      text.lang = 'en';
      button.append(text, node('span', record.meaning), node('small', record.kind, 'phrase-row-kind'));
      button.onclick = () => {
        selected = record.phrase;
        for (const row of entries.children) row.setAttribute('aria-pressed', String(row === button));
        show(record);
        if (matchMedia('(max-width: 720px)').matches) detail.focus();
      };
      return button;
    }));
    detail.hidden = !active;
    if (active) show(active);
    status.textContent = matches.length ? matches.length + ' cụm từ và cách nói' : 'Không tìm thấy cụm từ phù hợp.';
    for (const button of groups.children) button.setAttribute('aria-pressed', String(button.value === root && !term));
    select.value = root;
  }

  function choose(word) {
    root = word;
    search.value = '';
    selected = '';
    render();
  }
  for (const word of phraseRoots) {
    const button = node('button', word);
    button.type = 'button';
    button.value = word;
    button.onclick = () => choose(word);
    groups.append(button);
    select.add(new Option(word, word));
  }
  select.onchange = () => choose(select.value);
  search.addEventListener('input', render);
  render();
  try {
    const catalogue = await fetch('/api/bee-clips');
    if (!catalogue.ok) throw new Error('Cannot load clips');
    for (const lesson of await catalogue.json()) {
      if (lesson.topics?.includes('food')) clips.set(normalize(lesson.phrase), lesson.clips.length);
    }
    clipState = 'ready';
  } catch {
    clipState = 'unavailable';
  }
  if (selected) {
    const item = phrases.find(record => record.phrase === selected);
    if (item) show(item);
  }
}
