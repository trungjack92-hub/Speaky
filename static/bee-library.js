(async () => {
  const search = document.querySelector('#search');
  const groups = document.querySelector('#groups');
  const entries = document.querySelector('#entries');
  const status = document.querySelector('#status');
  const query = new URLSearchParams(location.search);
  const clips = new Map();
  let clipStatus = 'loading';
  let currentGroup = '';
  let library;

  const normalize = value => value.toLowerCase().normalize('NFD')
    .replace(/\p{M}/gu, '').replaceAll('đ', 'd').trim();

  function element(tag, value, className) {
    const node = document.createElement(tag);
    if (value) node.textContent = value;
    if (className) node.className = className;
    return node;
  }

  function makeCard([term, meaning, example]) {
    const card = element('article');
    card.append(element('h3', term), element('p', meaning, 'meaning'), element('p', example, 'example'));
    const count = clips.get(term);
    if (count) {
      const link = element('a', 'Xem ' + count + ' đoạn trên Bee Clips ↗', 'clip');
      link.href = '/bee-clips.html?' + new URLSearchParams({topic: library.topic, q: term});
      card.append(link);
    } else {
      const label = {loading: 'Đang kiểm tra Bee Clips…', ready: 'Chưa có Bee Clips', unavailable: 'Chưa kiểm tra được Bee Clips'};
      card.append(element('span', label[clipStatus], 'clip waiting'));
    }
    return card;
  }

  function render() {
    entries.replaceChildren();
    const value = normalize(search.value);
    let count = 0;
    for (const group of library.groups) {
      if (currentGroup && group.name !== currentGroup) continue;
      const matches = group.terms.filter(([term, meaning]) => normalize(term + ' ' + meaning).includes(value));
      if (!matches.length) continue;
      count += matches.length;
      const section = element('section');
      const cards = element('div', '', 'grid');
      cards.append(...matches.map(makeCard));
      section.append(element('h2', group.name), cards);
      entries.append(section);
    }
    status.textContent = count ? count + ' từ và cụm từ' : 'Không tìm thấy từ hoặc cụm từ phù hợp.';
    for (const button of groups.children) {
      button.setAttribute('aria-pressed', String(button.value === currentGroup));
    }
  }

  try {
    const response = await fetch('/bee-library-food.json?v=1');
    if (!response.ok) throw new Error();
    library = await response.json();
  } catch {
    status.textContent = 'Chưa tải được thư viện. Hãy thử tải lại trang.';
    return;
  }
  for (const name of ['', ...library.groups.map(group => group.name)]) {
    const button = element('button', name || 'Tất cả');
    button.value = name;
    button.onclick = () => {
      currentGroup = name;
      render();
    };
    groups.append(button);
  }
  search.value = query.get('q') || '';
  search.addEventListener('input', render);
  render();
  try {
    const response = await fetch('/api/bee-clips');
    if (!response.ok) throw new Error();
    for (const lesson of await response.json()) {
      if (lesson.topics?.includes(library.topic) && lesson.clips?.length) {
        clips.set(lesson.phrase, lesson.clips.length);
      }
    }
    clipStatus = 'ready';
  } catch {
    clipStatus = 'unavailable';
  }
  render();
})();
