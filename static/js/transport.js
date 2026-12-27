function clock(seconds) {
  return [Math.floor(seconds / 60), Math.floor(seconds % 60)]
    .map(n => String(n).padStart(2, '0')).join(':');
}

export function setupTransport(lesson) {
  const audio = lesson.querySelector('audio');
  const button = lesson.querySelector('.listen');
  const range = lesson.querySelector('input');
  const bars = lesson.querySelectorAll('i');
  const error = lesson.querySelector('.audio-error');
  const timer = lesson.querySelector('.timer');
  button.onclick = () => {
    if (!audio.paused) return audio.pause();
    error.hidden = true;
    if (audio.error) audio.load();
    audio.play().catch(e => {
      if (e.name !== 'AbortError') error.hidden = false;
    });
  };
  audio.onplay = audio.onpause = () => {
    button.firstElementChild.hidden = !audio.paused;
    button.lastElementChild.hidden = audio.paused;
    button.setAttribute('aria-label', audio.paused ? 'تشغيل' : 'إيقاف مؤقت');
  };
  audio.onwaiting = () => button.classList.add('waiting');
  audio.onplaying = () => button.classList.remove('waiting');
  audio.addEventListener('pause', () => button.classList.remove('waiting'));
  audio.onloadedmetadata = () => {
    range.disabled = false;
    timer.lastElementChild.textContent = clock(audio.duration);
  };
  range.oninput = () => audio.currentTime = audio.duration * range.value / range.max;
  audio.ontimeupdate = () => {
    const fraction = audio.currentTime / audio.duration || 0;
    range.value = fraction * range.max;
    range.setAttribute('aria-valuetext', clock(audio.currentTime));
    timer.firstElementChild.textContent = clock(audio.currentTime);
    bars.forEach((bar, i) => bar.classList.toggle('played', i < fraction * bars.length));
  };
  audio.addEventListener('emptied', () => {
    range.disabled = true;
    timer.lastElementChild.textContent = '--:--';
    audio.ontimeupdate();
  });
  audio.addEventListener('error', () => {
    button.classList.remove('waiting');
    error.hidden = false;
  });
}
