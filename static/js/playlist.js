import { setupTransport } from './transport.js';

// Keep the MP3 links usable on their own when scripting is unavailable.
document.querySelectorAll('.recordings').forEach(group => {
  const deck = group.querySelector('.deck');
  const audio = deck.querySelector('audio');
  const links = [...group.querySelectorAll('.track-list a')];
  const status = deck.querySelector('[role="status"]');
  const digits = new Intl.NumberFormat('ar-EG');
  const pace = deck.querySelector('select');
  setupTransport(deck);
  pace.onchange = () => {
    audio.defaultPlaybackRate = audio.playbackRate = Number(pace.value);
  };
  let current = 0;

  function select(index) {
    audio.pause();
    links[current].removeAttribute('aria-current');
    links[current].classList.remove('playing');
    current = (index + links.length) % links.length;
    const link = links[current];
    link.setAttribute('aria-current', 'true');
    deck.querySelector('h2').textContent = link.querySelector('.track-title').textContent;
    deck.querySelector('.position').textContent = digits.format(current + 1) + ' من ' + digits.format(links.length);
    status.hidden = true;
    status.querySelector('a').href = link.href;
    deck.querySelector('.open-track').href = link.href;
    audio.preload = 'metadata';
    audio.src = link.href;
  }

  function play(index) {
    if (index !== current || audio.error) select(index);
    deck.querySelector('.listen').click();
  }

  audio.addEventListener('play', () => links[current].classList.add('playing'));
  audio.addEventListener('pause', () => links[current].classList.remove('playing'));
  audio.addEventListener('error', () => links[current].classList.remove('playing'));
  links.forEach((link, index) => {
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (index === current && !audio.paused) audio.pause();
      else play(index);
    });
  });
  deck.querySelector('.previous').onclick = () => play(current - 1);
  deck.querySelector('.next').onclick = () => play(current + 1);
  if (links.length === 1) {
    deck.querySelectorAll('.player-nav button').forEach(button => button.hidden = true);
  }
  select(0);
  deck.hidden = false;
});
