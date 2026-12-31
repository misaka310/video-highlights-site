// 文字たち: 用語の一覧を、歩く文字と意味の欄に組み替える。JSがなければ一覧のまま読める。
(() => {
'use strict';
const dl = document.querySelector('.moji dl');
const crowd = document.createElement('div'), words = document.createElement('ul'), meaning = document.createElement('div');
crowd.className = 'crowd'; words.className = 'words'; meaning.className = 'meaning';
meaning.setAttribute('aria-live', 'polite');
const h = document.createElement('h3'), p = document.createElement('p');
meaning.append(h, p);
const buttons = [...dl.children].map(row => {
  const [dt, dd] = row.children, li = document.createElement('li'), b = document.createElement('button');
  b.type = 'button';
  b.setAttribute('aria-label', dt.textContent);
  [...dt.textContent].forEach((c, n) => {
    const i = document.createElement('i');
    i.textContent = c; i.style.setProperty('--n', n); b.append(i);
  });
  b.addEventListener('click', () => {
    buttons.forEach(x => x.setAttribute('aria-pressed', x === b));
    h.textContent = dt.textContent; p.textContent = dd.textContent;
  });
  li.append(b); words.append(li);
  return b;
});
crowd.append(words, meaning);
dl.replaceWith(crowd);
buttons[0].click();
// いつも誰かがくねくねしている
let seen = false;
const moving = new Map();
function clearMoving() {
  for (const b of moving.keys()) b.classList.remove('go');
  moving.clear();
}
function startWord() {
  if (!seen || document.hidden) return;
  const choices = buttons.filter(b => !moving.has(b) && b.getAttribute('aria-pressed') !== 'true');
  if (!choices.length) return;
  const b = choices[Math.floor(Math.random() * choices.length)];
  moving.set(b, 0);
  b.classList.add('go');
}
words.addEventListener('animationiteration', e => {
  const b = e.target.closest('button');
  if (!moving.has(b) || e.target !== b.firstElementChild || e.animationName !== 'crawl') return;
  const loops = moving.get(b) + 1;
  if (loops < 3) { moving.set(b, loops); return; }
  b.classList.remove('go');
  moving.delete(b);
  startWord();
});
function resumeVisible() {
  clearMoving();
  if (seen && !document.hidden) for (let i = 0; i < 3; i++) startWord();
}
new IntersectionObserver(([e]) => { seen = e.isIntersecting; resumeVisible(); }).observe(words);
document.addEventListener('visibilitychange', resumeVisible);
})();

// バイバイじゃんけん
(() => {
'use strict';
const box = document.querySelector('.janken'), out = box.querySelector('.result');
const names = ['グー', 'チョキ', 'パー'], hands = [...box.querySelectorAll('button')];
let timer = 0;
box.hidden = false;
hands.forEach((b, me) => b.addEventListener('click', () => {
  hands.forEach(x => x.setAttribute('aria-pressed', x === b));
  clearTimeout(timer);
  out.textContent = 'じゃんけん、';
  timer = setTimeout(() => {
    if (Math.random() < .25) { out.textContent = '（手を出す前に、配信が終わった）'; return; }
    const her = Math.floor(Math.random() * 3), r = (her - me + 3) % 3;
    out.textContent = `${names[her]}。${['あいこ', 'あなたの勝ち', 'あなたの負け'][r]}。おやすみなさい。`;
  }, 700);
}));
})();
