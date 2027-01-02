(async () => {
  const search = document.querySelector('#search');
  const groups = document.querySelector('#groups');
  const groupSelect = document.querySelector('#group-select');
  const entries = document.querySelector('#entries');
  const detail = document.querySelector('#detail');
  const status = document.querySelector('#status');
  const query = new URLSearchParams(location.search);
  const clips = new Map();
  const featured = {
    spicy: 'Món cà ri có cay lắm không?',
    salty: 'Món súp hơi mặn quá.',
    sweet: 'Quả xoài có vị ngọt tự nhiên.',
    sour: 'Quả chanh này có vị chua.',
    crunchy: 'Cà rốt vẫn còn giòn.',
    tasty: 'Đó là một bữa trưa rất ngon.',
  };
  let clipStatus = 'loading';
  let currentGroup = '';
  let selected = query.get('q') || 'spicy';
  let library;
  let saved = [];
  try { saved = JSON.parse(localStorage.getItem('bee-library-saved') || '[]'); } catch {}
  if (!Array.isArray(saved)) saved = [];

  const normalize = value => value.toLowerCase().normalize('NFD')
    .replace(/\p{M}/gu, '').replaceAll('đ', 'd').trim();

  function element(tag, value, className) {
    const node = document.createElement(tag);
    if (value) node.textContent = value;
    if (className) node.className = className;
    return node;
  }

  function showMedia(term) {
    const cover = element('div', '', 'media-cover');
    const photo = library.photos?.[term];
    if (photo?.src) {
      const image = element('img', '', 'dish');
      image.src = photo.src;
      image.alt = photo.alt;
      image.width = 800;
      image.height = 400;
      cover.append(image);
    } else if (photo) {
      const image = element('div', '', 'term-photo');
      image.setAttribute('role', 'img');
      image.setAttribute('aria-label', photo.alt);
      image.style.backgroundImage = 'url(/bee-library-' + photo.sheet + '.webp)';
      image.style.backgroundPosition = (photo.cell % 3) * 50 + '% ' + Math.floor(photo.cell / 3) * 50 + '%';
      cover.append(image);
    }
    const available = clips.get(term);
    if (available?.length) {
      const first = available[0];
      const preview = element('button', '▶ Xem trước', photo ? 'preview-clip' : 'preview-clip standalone');
      preview.type = 'button';
      preview.onclick = () => {
        const player = element('iframe', '', 'preview-player');
        player.title = term + ' · ' + first.speaker;
        player.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
        player.referrerPolicy = 'strict-origin-when-cross-origin';
        player.allowFullscreen = true;
        player.src = 'https://www.youtube.com/embed/' + first.video + '?' + new URLSearchParams({
          start: first.start, end: first.end, autoplay: 1, playsinline: 1, rel: 0,
        });
        cover.replaceChildren(player);
        player.focus();
      };
      cover.append(preview);
    }
    return cover.childElementCount ? cover : null;
  }

  function showPronunciation(term) {
    const ipa = library.pronunciations?.[term];
    if (!ipa) return;
    const row = element('div', '', 'pronunciation');
    const text = element('span', '/' + ipa + '/', 'ipa');
    text.lang = 'en-fonipa';
    row.append(text);
    if ('speechSynthesis' in window && 'SpeechSynthesisUtterance' in window) {
      const button = element('button', 'Nghe cách đọc', 'speak-word');
      button.type = 'button';
      button.setAttribute('aria-label', 'Nghe cách đọc ' + term);
      button.onclick = () => {
        speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(term);
        const preferred = speechSynthesis.getVoices();
        const voice = preferred.find(item => item.lang.toLowerCase() === 'en-gb')
          || preferred.find(item => item.lang.toLowerCase() === 'en-au')
          || preferred.find(item => item.lang.toLowerCase().startsWith('en'));
        if (voice) utterance.voice = voice;
        utterance.lang = voice?.lang || 'en-GB';
        utterance.rate = 0.88;
        utterance.onerror = e => {
          if (e.error !== 'interrupted' && e.error !== 'canceled') {
            button.textContent = 'Không phát được. Thử lại';
          }
        };
        button.textContent = 'Nghe cách đọc';
        speechSynthesis.speak(utterance);
      };
      row.append(button);
    }
    detail.append(row);
  }

  function showDetail([term, meaning, example]) {
    const title = element('div', '', 'detail-head');
    const name = element('h2', term);
    name.lang = 'en';
    const save = element('button', '', 'bookmark');
    function updateSave() {
      const active = saved.includes(term);
      save.textContent = active ? 'Đã lưu' : 'Lưu từ';
      save.setAttribute('aria-pressed', String(active));
    }
    save.onclick = () => {
      saved = saved.includes(term) ? saved.filter(item => item !== term) : [...saved, term];
      try { localStorage.setItem('bee-library-saved', JSON.stringify(saved)); } catch {}
      updateSave();
    };
    updateSave();
    title.append(name, save);
    detail.replaceChildren(title);
    showPronunciation(term);
    const sentence = element('p', example, 'example');
    sentence.lang = 'en';
    detail.append(element('p', meaning, 'meaning'), sentence);
    if (featured[term]) detail.append(element('p', featured[term], 'translation'));
    const media = showMedia(term);
    if (media) detail.append(media);
    const count = clips.get(term)?.length;
    if (count) {
      const link = element('a', 'Xem ' + count + ' đoạn trên Bee Clips ↗', 'clip');
      link.href = '/bee-clips.html?' + new URLSearchParams({topic: library.topic, q: term});
      detail.append(link);
    } else {
      const labels = {loading: 'Đang kiểm tra Bee Clips…', ready: 'Chưa có Bee Clips', unavailable: 'Chưa kiểm tra được Bee Clips'};
      detail.append(element('p', labels[clipStatus], 'waiting'));
    }
  }

  function render() {
    const value = normalize(search.value);
    const words = library.groups.filter(group => value || !currentGroup || currentGroup === group.name)
      .flatMap(group => group.terms)
      .filter(([term, meaning]) => normalize(term + ' ' + meaning).includes(value));
    const active = words.find(([term]) => term === selected) || words[0];
    selected = active?.[0] || '';
    entries.replaceChildren(...words.map(([term, meaning]) => {
      const row = element('button', '', 'word');
      const word = element('strong', term);
      word.lang = 'en';
      const arrow = element('i', '›');
      arrow.setAttribute('aria-hidden', 'true');
      row.type = 'button';
      row.append(word, element('span', meaning), arrow);
      row.setAttribute('aria-pressed', String(term === selected));
      row.onclick = () => {
        selected = term;
        for (const button of entries.children) button.setAttribute('aria-pressed', String(button === row));
        showDetail(words.find(([item]) => item === term));
        if (matchMedia('(max-width: 720px)').matches) detail.focus();
      };
      return row;
    }));
    detail.hidden = !active;
    if (active) showDetail(active);
    status.textContent = words.length ? words.length + ' từ và cụm từ' : 'Không tìm thấy từ phù hợp.';
    for (const button of groups.children) button.setAttribute('aria-pressed', String(button.value === currentGroup && !value));
    groupSelect.value = currentGroup;
  }

  function selectGroup(name) {
    currentGroup = name;
    search.value = '';
    entries.closest('.word-panel').scrollTop = 0;
    render();
  }

  try {
    const response = await fetch('/bee-library-food.json?v=ipa1');
    if (!response.ok) throw new Error();
    library = await response.json();
  } catch {
    status.textContent = 'Chưa tải được thư viện. Hãy thử tải lại trang.';
    detail.hidden = true;
    return;
  }
  currentGroup = library.groups.find(group => group.terms.some(([word]) => selected === word))?.name || '';
  for (const name of ['', ...library.groups.map(group => group.name)]) {
    const button = element('button', name || 'Tất cả');
    button.value = name;
    button.onclick = () => selectGroup(name);
    groups.append(button);
    groupSelect.add(new Option(name || 'Tất cả', name));
  }
  groupSelect.onchange = () => selectGroup(groupSelect.value);
  search.value = query.get('q') || '';
  search.addEventListener('input', render);
  render();
  try {
    const response = await fetch('/api/bee-clips');
    if (!response.ok) throw new Error();
    for (const lesson of await response.json()) {
      if (lesson.topics?.includes(library.topic) && lesson.clips?.length) clips.set(lesson.phrase, lesson.clips);
    }
    clipStatus = 'ready';
  } catch {
    clipStatus = 'unavailable';
  }
  render();
})();
