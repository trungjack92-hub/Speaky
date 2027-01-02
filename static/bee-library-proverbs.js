const sayings = [
  {
    type: 'tuc-ngu',
    quote: 'Ăn quả nhớ kẻ trồng cây.',
    meaning: 'Khi hưởng thành quả, hãy nhớ đến người đã bỏ công tạo ra nó.',
    english: 'Remember those who made it possible.',
  },
  {
    type: 'tuc-ngu',
    quote: 'Uống nước nhớ nguồn.',
    meaning: 'Biết ơn cội nguồn và những người đi trước.',
    english: 'Remember where you came from.',
  },
  {
    type: 'tuc-ngu',
    quote: 'Ăn trông nồi, ngồi trông hướng.',
    meaning: 'Khi ăn cùng người khác, chú ý phép tắc và biết nhường phần.',
    english: 'Mind your manners and leave enough for others.',
  },
  {
    type: 'tuc-ngu',
    words: ['food'],
    quote: 'Có thực mới vực được đạo.',
    meaning: 'Nhu cầu cơ bản như ăn uống cần được đáp ứng để có sức làm việc khác.',
    english: 'You can’t work on an empty stomach.',
  },
  {
    type: 'tuc-ngu',
    quote: 'Đói cho sạch, rách cho thơm.',
    meaning: 'Dù túng thiếu vẫn giữ nếp sống sạch sẽ và lòng tự trọng.',
    english: 'Stay honest and dignified even in hard times.',
  },
  {
    type: 'tuc-ngu',
    words: ['food'],
    quote: 'Một miếng khi đói bằng một gói khi no.',
    meaning: 'Một sự giúp đỡ nhỏ đúng lúc có thể quý hơn món quà lớn khi đã đủ đầy.',
    english: 'A little help at the right time means a lot.',
  },
  {
    type: 'tuc-ngu',
    quote: 'Ăn chậm no lâu, cày sâu tốt lúa.',
    meaning: 'Khuyên ăn uống từ tốn và làm việc chăm chút để đạt kết quả tốt.',
    english: 'Do things with care and you’ll get better results.',
  },
  {
    type: 'tuc-ngu',
    quote: 'Đói ăn rau, đau uống thuốc.',
    meaning: 'Tùy hoàn cảnh mà dùng thứ phù hợp với nhu cầu trước mắt.',
    english: 'Choose what suits the need at hand.',
  },
  {
    type: 'tuc-ngu',
    words: ['simmer'],
    quote: 'Cơm sôi bớt lửa.',
    meaning: 'Khi tình hình căng lên, hãy hạ giọng hoặc nhường một bước để tránh xung đột.',
    english: 'Turn down the heat when tempers rise.',
  },
  {
    type: 'tuc-ngu',
    quote: 'Ăn có nhai, nói có nghĩ.',
    meaning: 'Cần cân nhắc trước khi nói, cũng như cần nhai kỹ khi ăn.',
    english: 'Think before you speak.',
  },
  {
    type: 'ca-dao',
    words: ['tasty', 'delicious'],
    quote: 'Râu tôm nấu với ruột bầu,\nChồng chan vợ húp gật đầu khen ngon.',
    meaning: 'Bữa ăn đạm bạc vẫn ngon khi vợ chồng hòa thuận và biết quý những gì mình có.',
    english: 'Even a simple meal tastes good when shared with someone you love.',
  },
  {
    type: 'ca-dao',
    words: ['food'],
    quote: 'Anh đi anh nhớ quê nhà,\nNhớ canh rau muống, nhớ cà dầm tương.\nNhớ ai dãi nắng dầm sương,\nNhớ ai tát nước bên đường hôm nao.',
    meaning: 'Món ăn dân dã gợi nỗi nhớ quê nhà và nhớ người thân thương.',
    english: 'The taste of home brings back memories of the people we miss.',
  },
  {
    type: 'ca-dao',
    quote: 'Ai ơi bưng bát cơm đầy,\nDẻo thơm một hạt, đắng cay muôn phần.',
    meaning: 'Nhắc người ăn trân trọng công sức và nhọc nhằn đằng sau từng hạt gạo.',
    english: 'Every grain of rice takes hard work to grow.',
  },
  {
    type: 'ca-dao',
    words: ['salty', 'ginger', 'spicy'],
    quote: 'Muối ba năm muối đang còn mặn,\nGừng chín tháng gừng hãy còn cay.\nĐôi ta nghĩa nặng tình dày,\nCó xa nhau đi nữa cũng ba vạn sáu ngàn ngày mới xa.',
    meaning: 'Mượn vị mặn của muối và vị cay của gừng để nói về tình nghĩa bền lâu.',
    english: 'Salt stays salty and ginger stays hot. In the same way, deep affection can last.',
  },
  {
    type: 'tuc-ngu',
    words: ['ginger', 'spicy'],
    quote: 'Gừng càng già càng cay.',
    meaning: 'Gừng già thường cay hơn. Nghĩa bóng nói rằng người từng trải có thể càng thêm sắc sảo.',
    english: 'With age comes experience and sharpness.',
  },
  {
    type: 'ca-dao',
    words: ['rotten', 'salty'],
    quote: 'Cá không ăn muối cá ươn,\nCon cãi cha mẹ trăm đường con hư.',
    meaning: 'Câu xưa dùng hình ảnh cá không ướp muối dễ ươn để khuyên con cái nghe lời cha mẹ.',
    english: 'Just as salt preserves fish, parental advice can help guide children.',
  },
];

export const relatedWords = new Set(sayings.flatMap(saying => saying.words || []));

const normalize = text => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd').trim();

function node(tag, text, className) {
  const element = document.createElement(tag);
  element.textContent = text;
  if (className) element.className = className;
  return element;
}

export function loadProverbs() {
  const query = document.querySelector('#proverb-search');
  const type = document.querySelector('#proverb-type');
  const list = document.querySelector('#proverb-list');
  const status = document.querySelector('#proverb-status');
  const word = new URLSearchParams(location.search).get('word');
  const scopedWord = relatedWords.has(word) ? word : null;
  if (scopedWord) {
    const scope = document.querySelector('#proverb-scope');
    const overview = node('a', 'Xem tất cả câu');
    overview.href = '/bee-library.html?tab=proverbs';
    const back = node('a', 'Về từ ' + scopedWord);
    back.href = '/bee-library.html?' + new URLSearchParams({q: scopedWord});
    scope.append(node('strong', 'Các câu liên quan đến ' + scopedWord), back, overview);
    scope.hidden = false;
  }
  function render() {
    const term = normalize(query.value);
    const filtered = sayings.filter(saying => (!scopedWord || saying.words?.includes(scopedWord)) && (!type.value || type.value === saying.type)
      && normalize([saying.quote, saying.meaning, saying.english].join(' ')).includes(term));
    status.textContent = filtered.length ? filtered.length + ' câu' : 'Không tìm thấy câu phù hợp.';
    list.replaceChildren(...filtered.map(saying => {
      const card = document.createElement('article');
      const english = node('p', saying.english, 'proverb-english');
      english.lang = 'en';
      card.append(
        node('span', saying.type === 'ca-dao' ? 'Ca dao' : 'Tục ngữ', 'saying-type'),
        node('h2', saying.quote, 'saying-quote'),
        node('p', saying.meaning, 'saying-meaning'),
        node('p', 'Diễn ý tiếng Anh', 'saying-english-label'),
        english,
      );
      return card;
    }));
  }
  query.addEventListener('input', render);
  type.addEventListener('change', render);
  render();
}
