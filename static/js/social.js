(() => {
  const lessonTitles = new Map();
  const number = new Intl.NumberFormat('ar-EG');
  const date = new Intl.DateTimeFormat('ar-EG', {dateStyle:'long'});
  const relative = new Intl.RelativeTimeFormat('ar-EG', {numeric:'auto'});

  async function loadFeed(section, render) {
    const dialog = section.querySelector('dialog');
    dialog.querySelector('button').onclick = () => dialog.close();
    dialog.onclick = event => {
      if (event.target === dialog) dialog.close();
    };
    try {
      const response = await fetch(section.dataset.workerUrl);
      if (!response.ok) throw new Error('HTTP ' + response.status);
      if (render(section, await response.json(), dialog)) return;
    } catch (error) {
      console.warn('Feed unavailable:', section.id, error);
    }
    section.querySelector('.feed-link').hidden = false;
  }

  function playVideo(videoId, title) {
    const dialog = document.querySelector('.video-dialog');
    const screen = dialog.querySelector('.video-screen');
    dialog.onclose = () => screen.replaceChildren();
    document.querySelectorAll('.player audio').forEach(audio => audio.pause());
    const frame = document.createElement('iframe');
    frame.title = title;
    frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.src = 'https://www.youtube-nocookie.com/embed/' + videoId + '?autoplay=1&rel=0';
    screen.replaceChildren(frame);
    dialog.querySelector('h3').textContent = title;
    dialog.querySelector('a').href = 'https://www.youtube.com/watch?v=' + videoId;
    dialog.showModal();
  }

  function renderVideos(section, data) {
    const videos = data.videos?.filter(video => /^[\w-]{11}$/.test(video.videoId));
    if (!videos?.length) return false;
    const shelf = section.querySelector('.video-shelf');
    const list = shelf.querySelector('.video-list');
    for (const [index, video] of videos.entries()) {
      const card = section.querySelector('template').content.firstElementChild.cloneNode(true);
      // Split only the channel's "series 07 (topic)" format. Keep other titles intact.
      const title = video.title.trim();
      const parts = title.match(/^(.+?)\s+([0-9٠-٩]+)\s*\((.+)\)$/u);
      if (parts) {
        const series = card.querySelector('.video-series');
        const episode = parts[2].replace(/[0-9]/g, digit => number.format(digit));
        series.textContent = parts[1] + '  ·  الدرس ' + episode;
        series.hidden = false;
      }
      card.querySelector('.video-name').textContent = parts ? parts[3].trim().replace(/\s*\/\s*/g, ' / ') : title;
      const [published, views] = card.querySelectorAll('.video-details span span');
      const age = /^(\d+) (minute|hour|day|week|month|year)s? ago$/.exec(video.publishedTime);
      published.textContent = age ? relative.format(-Number(age[1]), age[2]) : video.publishedTime;
      if (!published.textContent) published.parentElement.hidden = true;
      if (video.views != null && video.views !== '') {
        const count = Number(video.views);
        views.textContent = (Number.isFinite(count) ? number.format(count) : video.views) + ' مشاهدة';
      } else views.parentElement.hidden = true;

      lessonTitles.set(video.videoId, title);
      card.onclick = () => playVideo(video.videoId, title);
      if (index === 0) {
        card.classList.add('video-feature');
        shelf.prepend(card);
      } else {
        list.appendChild(card);
      }
    }
    list.hidden = videos.length === 1;
    shelf.hidden = false;
    return true;
  }

  function renderPosts(section, {tweets = [], pinned, profile}, dialog) {
    const posts = pinned ? [pinned, ...tweets.filter(post => post.id !== pinned.id)] : tweets;
    if (!posts.length) return false;
    const panel = section.querySelector('.tweet-panel');
    const track = section.querySelector('.tweet-carousel');
    const previous = section.querySelector('#tweet-nav-prev');
    const next = section.querySelector('#tweet-nav-next');
    const counter = section.querySelector('#tweet-nav-counter');
    const template = section.querySelector('template').content.firstElementChild;

    const head = panel.querySelector('.post-head');
    const avatar = head.querySelector('img');
    avatar.onerror = () => {
      avatar.onerror = null;
      avatar.src = '/images/emblem.svg';
    };
    avatar.src = profile?.imageUrl || '/images/emblem.svg';
    head.querySelector('strong').textContent = profile?.name || 'إبراهيم بن سيف الزعابي';
    head.querySelector('bdi').textContent = profile?.handle || '@ebrahimuae1';

    for (const post of posts) {
      const card = template.cloneNode(true);
      card.inert = true;
      const text = post.text || '';
      const repost = /^RT by @\w+:\s*/;
      const label = card.querySelector('.post-label');
      if (post === pinned || repost.test(text)) {
        label.textContent = post === pinned ? 'تغريدة مثبّتة' : 'أعاد الشيخ نشرها';
        label.hidden = false;
      }

      const youtube = /https:\/\/(?:youtu\.be\/|(?:www\.)?youtube\.com\/watch\?v=)([\w-]{11})\S*(?:\s+عبر @YouTube)?/i;
      const video = text.match(youtube);
      const caption = text.replace(repost, '').replace(youtube, '').replaceAll('&quot;', '"').trim();
      if (video && !repost.test(text)) {
        const lesson = card.querySelector('.shared-lesson');
        lesson.dataset.videoId = video[1];
        lesson.querySelector('.shared-title').textContent = caption || 'شاهد الدرس';
        lesson.onclick = () => playVideo(video[1], lesson.querySelector('.shared-title').textContent);
        lesson.hidden = false;
      } else {
        const quote = card.querySelector('blockquote');
        quote.textContent = caption;
        quote.hidden = false;
      }
      track.appendChild(card);
    }

    let current = 0;
    panel.querySelector('.read-post').onclick = () => {
      const post = posts[current];
      const full = dialog.querySelector('.post-full');
      const original = document.createElement('blockquote');
      original.textContent = (post.text || '').replaceAll('&quot;', '"');
      full.replaceChildren(head.cloneNode(true), original);
      dialog.querySelector('a').href = 'https://x.com/ebrahimuae1/status/' + encodeURIComponent(post.id);
      dialog.showModal();
    };
    function select(index) {
      if (index < 0 || index >= posts.length) return;
      track.children[current].inert = true;
      current = index;
      const published = new Date(posts[current].datetime);
      head.querySelector('time').textContent = isNaN(published) ? '' : date.format(published);
      track.children[current].inert = false;
      track.style.transform = 'translateX(' + (current * 100) + '%)';
      counter.textContent = number.format(current + 1) + ' من ' + number.format(posts.length);
      previous.disabled = current === 0;
      next.disabled = current === posts.length - 1;
    }
    previous.onclick = () => select(current - 1);
    next.onclick = () => select(current + 1);
    panel.onkeydown = event => {
      if (event.key === 'ArrowLeft') select(current + 1);
      if (event.key === 'ArrowRight') select(current - 1);
    };
    let start;
    track.addEventListener('touchstart', event => {
      start = event.touches.length === 1 ? event.touches[0] : null;
    }, {passive:true});
    track.addEventListener('touchend', event => {
      if (!start) return;
      const end = event.changedTouches[0];
      const dx = end.clientX - start.clientX;
      if (Math.abs(dx) > Math.max(45, Math.abs(end.clientY - start.clientY))) select(current + Math.sign(dx));
      start = null;
    }, {passive:true});
    select(0);
    panel.hidden = false;
    return true;
  }

  // Both feeds render independently. Expand truncated lesson names when both are ready.
  Promise.all([
    loadFeed(document.querySelector('#videos'), renderVideos),
    loadFeed(document.querySelector('#tweet-widget'), renderPosts)
  ]).then(() => {
    document.querySelectorAll('.shared-lesson[data-video-id]').forEach(lesson => {
      const title = lessonTitles.get(lesson.dataset.videoId);
      if (!title) return;
      const caption = lesson.querySelector('.shared-title');
      const prefix = caption.textContent.replace(/(\.{2,}|…)$/, '').trim();
      if (title.startsWith(prefix)) caption.textContent = title;
    });
  });
})();
