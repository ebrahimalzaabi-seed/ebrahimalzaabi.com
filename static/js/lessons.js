import { setupTransport } from './transport.js';

(async () => {
  const player = document.querySelector('.player');
  const response = await fetch(player.dataset.library);
  if (!response.ok) throw new Error('Audio library unavailable');
  const groups = await response.json();
  const pool = groups.flatMap(({ base, items, titles, title, series }) =>
    items.map((file, i) => ({ url: base + '/' + file, title, series, label: titles[i] }))
  );
  if (!pool.length) throw new Error('Empty audio library');

  const template = player.querySelector('template');
  const next = player.querySelector('.next');
  // Draw without replacement so the three controls always lead to distinct recordings.
  for (let i = 0; i < 3 && pool.length; i++) {
    const [track] = pool.splice(Math.floor(Math.random() * pool.length), 1);
    const lesson = template.content.firstElementChild.cloneNode(true);
    const parts = track.label.split(' - ');
    if (parts[0] === track.title) parts.shift();
    const detail = [track.series, ...parts].filter(Boolean).join(' · ');
    lesson.querySelector('h3').textContent = track.title;
    lesson.querySelector('p').textContent = detail;
    lesson.querySelector('audio').src = track.url;
    player.querySelector('.lesson-list').append(lesson);

    const dot = document.createElement('button');
    dot.className = 'dot';
    dot.setAttribute('aria-label', [track.title, detail].filter(Boolean).join(' · '));
    dot.setAttribute('aria-pressed', 'false');
    next.before(dot);
  }

  const lessons = [...player.querySelectorAll('.lesson')];
  const dots = player.querySelectorAll('.dot');
  let current = 0;

  function select(index) {
    lessons[current].querySelector('audio').pause();
    lessons[current].hidden = true;
    dots[current].setAttribute('aria-pressed', 'false');
    current = (index + lessons.length) % lessons.length;
    lessons[current].hidden = false;
    lessons[current].querySelector('audio').preload = 'metadata';
    dots[current].setAttribute('aria-pressed', 'true');
  }

  player.querySelector('.previous').onclick = () => select(current - 1);
  next.onclick = () => select(current + 1);
  dots.forEach((dot, index) => dot.onclick = () => select(index));

  lessons.forEach(setupTransport);
  player.querySelector('.player-nav').hidden = lessons.length < 2;
  select(0);
  player.hidden = false;
})().catch(error => {
  console.error(error);
  document.querySelector('#featured-audio .library-error').hidden = false;
});
