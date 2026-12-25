(() => {
  if (window.__materialiousCleanLayerV2) return;
  window.__materialiousCleanLayerV2 = true;
  const root = document.documentElement;
  const rates = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];
  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];
  const text = element => (element?.innerText || element?.textContent || '').replace(/\s+/g, ' ').trim();
  const normalized = value => (value || '').replace(/[\u2013\u2014]/g, '-').replace(/\s+/g, ' ').trim().toLowerCase();
  const fmt = seconds => {
    if (!Number.isFinite(seconds)) return '0:00';
    const h = Math.floor(seconds / 3600); const m = Math.floor((seconds % 3600) / 60); const s = Math.floor(seconds % 60);
    return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
  };
  const icon = {
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" stroke="none" d="M8 5v14l11-7z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" stroke="none" d="M7 5h4v14H7zm6 0h4v14h-4z"/></svg>',
    volume: '<svg viewBox="0 0 24 24"><path d="M4 10v4h4l5 4V6L8 10z"/><path d="M16 9a4 4 0 0 1 0 6"/><path d="M18.7 6.4a8 8 0 0 1 0 11.2"/></svg>',
    mute: '<svg viewBox="0 0 24 24"><path d="M4 10v4h4l5 4V6L8 10z"/><path d="m17 10 4 4m0-4-4 4"/></svg>',
    captions: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M8 11h3m-3 3h3m2-3h3m-3 3h3"/></svg>',
    settings: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.1 2.1-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5v.2h-3v-.2a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1-2.1-2.1.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H5v-3h.2a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1 2.1-2.1.1.1a1.7 1.7 0 0 0 1.9.3 1.7 1.7 0 0 0 1-1.5V4h3v.2a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1 2.1 2.1-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.5 1h.2v3h-.2a1.7 1.7 0 0 0-1.4 1.1z"/></svg>',
    fullscreen: '<svg viewBox="0 0 24 24"><path d="M8 3H3v5m13-5h5v5M8 21H3v-5m13 5h5v-5"/></svg>',
    pip: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><rect x="12" y="12" width="6" height="4" rx=".6"/></svg>',
    loop: '<svg viewBox="0 0 24 24"><path d="M17 2l3 3-3 3"/><path d="M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3"/><path d="M20 13v2a4 4 0 0 1-4 4H4"/></svg>',
    up: '<svg viewBox="0 0 24 24"><path d="M7 10v11H4V10h3zm2 11V10l4-7c.6-1 2-1.1 2.5-.2.2.3.2.7.1 1.1L14 10h5.3c1.2 0 1.9 1 1.6 2.1l-1.4 7A2 2 0 0 1 17.6 21H9z"/></svg>',
    down: '<svg viewBox="0 0 24 24"><path d="M7 14V3H4v11h3zm2-11v11l4 7c.6 1 2 1.1 2.5.2.2-.3.2-.7.1-1.1L14 14h5.3c1.2 0 1.9-1 1.6-2.1l-1.4-7A2 2 0 0 0 17.6 3H9z"/></svg>'
  };
  let toastTimer;
  function toast(message) {
    let node = $('.clean-toast');
    if (!node) { node = document.createElement('div'); node.className = 'clean-toast'; document.body.append(node); }
    node.textContent = message; node.classList.add('is-visible'); clearTimeout(toastTimer);
    toastTimer = setTimeout(() => node.classList.remove('is-visible'), 1500);
  }
  function button(label, markup, className = 'clean-control') {
    const node = document.createElement('button'); node.type = 'button'; node.className = className; node.title = label; node.setAttribute('aria-label', label); node.innerHTML = markup; return node;
  }
  function findMainTitle(main) {
    const wanted = normalized(document.title);
    return $$('h1,h2,.video-title', main).find(node => normalized(text(node)).includes(wanted)) || $$('*', main).find(node => normalized(text(node)) === wanted) || $('h1,h2', main);
  }
  function setAutoplayOff(video) { if (video) { video.autoplay = false; video.removeAttribute('autoplay'); } }
  function toggleCaptions(video, control) {
    const tracks = [...(video.textTracks || [])];
    const active = tracks.some(track => track.mode === 'showing');
    if (tracks.length) tracks.forEach(track => { track.mode = active ? 'disabled' : (track.kind === 'captions' || track.kind === 'subtitles' ? 'showing' : track.mode); });
    else {
      const legacy = $$('#player-container button').find(node => !node.closest('.clean-player-ui') && /caption|subtitle|closed_caption/i.test(`${text(node)} ${node.getAttribute('aria-label') || ''} ${node.title || ''}`));
      legacy?.click();
    }
    control.classList.toggle('is-active', !active);
    toast(active ? 'Captions off' : 'Captions on');
  }
  function buildPlayer(player, video) {
    if (player.dataset.cleanPlayer === 'v2') return;
    player.dataset.cleanPlayer = 'v2'; player.classList.add('clean-player-ready'); setAutoplayOff(video);
    const ui = document.createElement('div'); ui.className = 'clean-player-ui';
    ui.innerHTML = '<div class="clean-progress-wrap"><input class="clean-progress" type="range" min="0" max="1000" value="0" aria-label="Seek"><div class="clean-speed-wrap"><output class="clean-speed-bubble">1\u00d7</output><input class="clean-speed-range" type="range" min="0" max="8" step="1" value="3" aria-label="Playback speed"></div></div><div class="clean-control-row"><button type="button" class="clean-control clean-play" aria-label="Play"></button><button type="button" class="clean-control clean-mute" aria-label="Mute"></button><span class="clean-time">0:00 / 0:00</span><span class="clean-control-spacer"></span><button type="button" class="clean-control clean-speed-button" aria-label="Playback speed">1\u00d7</button><button type="button" class="clean-control clean-cc" aria-label="Captions"></button><button type="button" class="clean-control clean-gear" aria-label="Player settings"></button><button type="button" class="clean-control clean-fullscreen" aria-label="Fullscreen"></button></div><div class="clean-player-menu"><button type="button" data-clean-quality><span>Quality</span><b>Auto</b></button><label><span>Caption language</span><select class="clean-caption-language"></select></label><button type="button" data-clean-caption-style><span>Caption appearance</span><b>Standard</b></button><button type="button" data-clean-pip><span>Picture in Picture</span></button><button type="button" data-clean-loop><span>Loop</span><b>Off</b></button></div>';
    player.append(ui);
    const play = $('.clean-play', ui), mute = $('.clean-mute', ui), progress = $('.clean-progress', ui), time = $('.clean-time', ui), speedButton = $('.clean-speed-button', ui), speedWrap = $('.clean-speed-wrap', ui), speedRange = $('.clean-speed-range', ui), speedBubble = $('.clean-speed-bubble', ui), cc = $('.clean-cc', ui), gear = $('.clean-gear', ui), menu = $('.clean-player-menu', ui), fullscreen = $('.clean-fullscreen', ui);
    play.innerHTML = icon.play; mute.innerHTML = icon.volume; cc.innerHTML = icon.captions; gear.innerHTML = icon.settings; fullscreen.innerHTML = icon.fullscreen;
    const update = () => { const duration = video.duration || 0; const progressValue = duration ? Math.round((video.currentTime / duration) * 1000) : 0; progress.value = String(progressValue); progress.style.setProperty('--clean-progress', `${progressValue / 10}%`); time.textContent = `${fmt(video.currentTime)} / ${fmt(duration)}`; play.innerHTML = video.paused ? icon.play : icon.pause; play.setAttribute('aria-label', video.paused ? 'Play' : 'Pause'); mute.innerHTML = video.muted ? icon.mute : icon.volume; mute.setAttribute('aria-label', video.muted ? 'Unmute' : 'Mute'); };
    video.addEventListener('timeupdate', update); video.addEventListener('durationchange', update); video.addEventListener('play', update); video.addEventListener('pause', update); video.addEventListener('volumechange', update); update();
    play.addEventListener('click', () => video.paused ? video.play().catch(() => {}) : video.pause());
    mute.addEventListener('click', () => { if (video.muted) { video.volume = 1; video.muted = false; } else video.muted = true; });
    progress.addEventListener('input', () => { if (Number.isFinite(video.duration)) video.currentTime = (Number(progress.value) / 1000) * video.duration; });
    let speedOpenedByPointer = false;
    const setRate = index => { const value = rates[Number(index)] || 1; const rateIndex = rates.indexOf(value); video.playbackRate = value; speedButton.textContent = `${value}\u00d7`; speedBubble.textContent = `${value}\u00d7`; speedRange.value = String(rateIndex); speedRange.style.setProperty('--clean-speed', `${(rateIndex / (rates.length - 1)) * 100}%`); };
    setRate(rates.indexOf(video.playbackRate) >= 0 ? rates.indexOf(video.playbackRate) : 3);
    speedRange.addEventListener('input', () => setRate(speedRange.value));
    speedButton.addEventListener('pointerdown', () => { speedOpenedByPointer = true; speedWrap.classList.add('is-open'); });
    speedButton.addEventListener('pointerup', () => setTimeout(() => { speedOpenedByPointer = false; }, 0));
    speedButton.addEventListener('click', () => { if (!speedOpenedByPointer) speedWrap.classList.toggle('is-open'); });
    document.addEventListener('pointerdown', event => { if (!ui.contains(event.target)) { speedWrap.classList.remove('is-open'); menu.classList.remove('is-open'); } });
    cc.addEventListener('click', () => toggleCaptions(video, cc));
    gear.addEventListener('click', () => menu.classList.toggle('is-open'));
    fullscreen.addEventListener('click', () => { if (document.fullscreenElement) document.exitFullscreen?.(); else player.requestFullscreen?.(); });
    $('[data-clean-quality]', menu).addEventListener('click', () => { const height = video.videoHeight ? `${video.videoHeight}p` : 'Auto'; toast(`Quality: ${height}`); });
    const language = $('.clean-caption-language', menu); const tracks = [...(video.textTracks || [])].filter(track => track.kind === 'captions' || track.kind === 'subtitles'); language.innerHTML = '<option value="">Original</option>' + tracks.map((track, index) => `<option value="${index}">${track.language || track.label || `Track ${index + 1}`}</option>`).join('');
    language.addEventListener('change', () => { tracks.forEach((track, index) => { track.mode = language.value === String(index) ? 'showing' : 'disabled'; }); });
    $('[data-clean-caption-style]', menu).addEventListener('click', event => { root.classList.toggle('clean-high-contrast-captions'); event.currentTarget.querySelector('b').textContent = root.classList.contains('clean-high-contrast-captions') ? 'High contrast' : 'Standard'; });
    $('[data-clean-pip]', menu).addEventListener('click', () => { if (document.pictureInPictureElement) document.exitPictureInPicture?.(); else video.requestPictureInPicture?.().catch(() => toast('Picture in Picture is unavailable')); });
    const loop = $('[data-clean-loop]', menu); loop.addEventListener('click', () => { video.loop = !video.loop; loop.querySelector('b').textContent = video.loop ? 'On' : 'Off'; });
  }
  function buildMetadata(main) {
    const title = findMainTitle(main); if (title && !title.dataset.cleanMainTitle) {
      title.dataset.cleanMainTitle = 'true'; title.title = 'Copy YouTube link';
      title.addEventListener('click', async event => { if (event.target.closest('a,button')) return; const id = location.pathname.split('/').filter(Boolean).pop(); const url = `https://www.youtube.com/watch?v=${encodeURIComponent(id || '')}`; try { await navigator.clipboard.writeText(url); toast('Copied YouTube link'); } catch { toast(url); } });
    }
    const author = $('.video-author', main); if (!author) return;
    const legacySubscribe = $$('button', author).find(node => /^subscribe$/i.test(text(node))); if (legacySubscribe) legacySubscribe.classList.add('clean-legacy-subscribe');
    const channel = $('.author-text,.author-link-inner', author) || author.querySelector('a:not(:has(button))');
    if (channel && !channel.dataset.cleanChannelName) {
      channel.dataset.cleanChannelName = 'true'; const key = `clean-subscribe:${normalized(text(channel))}`;
      const paint = () => channel.dataset.cleanSubscribed = localStorage.getItem(key) === 'true' ? 'true' : 'false'; paint();
      channel.addEventListener('click', event => { event.preventDefault(); event.stopPropagation(); const subscribed = localStorage.getItem(key) === 'true'; localStorage.setItem(key, subscribed ? 'false' : 'true'); paint(); toast(subscribed ? 'Unsubscribed' : 'Subscribed'); });
    }
    const reactionKey = `clean-reaction:${location.pathname}`;
    const readCounts = () => (text($('.video-likes', main)).match(/\d+(?:\.\d+)?[KMB]?/gi) || []);
    let toolbar = $('.clean-reactions', main);
    if (!toolbar) {
      toolbar = document.createElement('div'); toolbar.className = 'clean-reactions';
      const selected = localStorage.getItem(reactionKey) || '';
      [['up', 'Like'], ['down', 'Dislike']].forEach(([kind, label]) => {
        const control = document.createElement('button'); control.type = 'button'; control.className = 'clean-reaction'; control.dataset.cleanReaction = kind; control.setAttribute('aria-label', label); control.innerHTML = `${icon[kind]}<span class="clean-reaction-count">0</span>`;
        control.classList.toggle('is-active', selected === kind);
        control.addEventListener('click', () => {
          const wasActive = control.classList.contains('is-active');
          $$('.clean-reaction', toolbar).forEach(other => other.classList.remove('is-active'));
          if (wasActive) { localStorage.removeItem(reactionKey); toast(`${label} removed`); }
          else { control.classList.add('is-active'); localStorage.setItem(reactionKey, kind); toast(`${label} saved locally`); }
        });
        toolbar.append(control);
      });
      author.append(toolbar);
    }
    const counts = readCounts();
    $$('.clean-reaction-count', toolbar).forEach((count, index) => { if (counts[index]) count.textContent = counts[index]; });
  }
  function buildContent(main, video) {
    const description = $('#description', main)?.closest('details'); const comments = $('#comment-section', main)?.closest('details');
    if (description) { description.open = true; description.dataset.cleanDescription = 'true'; }
    if (comments) { comments.open = true; comments.dataset.cleanComments = 'true'; }
    if (description && !$('.clean-content-tabs', main)) {
      const tabs = document.createElement('div'); tabs.className = 'clean-content-tabs'; tabs.innerHTML = '<button type="button" class="clean-tab is-active">Description</button><button type="button" class="clean-tab">Transcript</button>';
      const transcript = document.createElement('section'); transcript.className = 'clean-transcript'; transcript.innerHTML = '<input class="clean-transcript-search" type="search" placeholder="Search transcript"><div class="clean-transcript-results"></div>';
      description.before(tabs); description.after(transcript); const [descriptionTab, transcriptTab] = $$('.clean-tab', tabs); const results = $('.clean-transcript-results', transcript);
      const renderTranscript = () => { const cues = [...(video?.textTracks || [])].flatMap(track => [...(track.cues || [])]); results.innerHTML = cues.length ? cues.map(cue => `<button type="button" class="clean-transcript-row" data-time="${cue.startTime}"><span class="clean-transcript-time">${fmt(cue.startTime)}</span><span>${cue.text}</span></button>`).join('') : '<p class="secondary-text">Captions are not available for this video.</p>'; $$('.clean-transcript-row', results).forEach(row => row.addEventListener('click', () => { if (video) video.currentTime = Number(row.dataset.time); })); };
      descriptionTab.addEventListener('click', () => { description.hidden = false; transcript.classList.remove('is-active'); descriptionTab.classList.add('is-active'); transcriptTab.classList.remove('is-active'); });
      transcriptTab.addEventListener('click', () => { renderTranscript(); description.hidden = true; transcript.classList.add('is-active'); transcriptTab.classList.add('is-active'); descriptionTab.classList.remove('is-active'); });
      $('.clean-transcript-search', transcript).addEventListener('input', event => { const query = event.target.value.toLowerCase(); $$('.clean-transcript-row', results).forEach(row => row.hidden = !text(row).toLowerCase().includes(query)); });
    }
    if (comments) {
      $$('.comment', comments).forEach(comment => { if (comment.dataset.cleanComment) return; comment.dataset.cleanComment = 'true'; const candidates = $$('p,div,span', comment).filter(node => node.children.length === 0 && text(node).length > 120); const body = candidates.sort((a, b) => text(b).length - text(a).length)[0]; if (!body) return; body.classList.add('clean-comment-body'); requestAnimationFrame(() => { if (body.scrollHeight > body.clientHeight + 4) { const more = document.createElement('button'); more.type = 'button'; more.className = 'clean-comment-more'; more.textContent = '\u2026 more'; more.addEventListener('click', () => { body.classList.add('is-expanded'); more.remove(); }); body.after(more); } }); });
    }
  }
  function buildUpNext(main) {
    let existing = $('.clean-up-next', main);
    const cards = $$('.thumbnail-container', main).filter(card => !card.closest('.clean-up-next'));
    let aside = existing;
    if (!aside) {
      aside = document.createElement('aside'); aside.className = 'clean-up-next'; aside.setAttribute('aria-label', 'Up next');
      aside.innerHTML = '<h2>Up next</h2><div class="clean-up-next-list"></div>';
      main.append(aside);
    }
    if (!cards.length) { root.dataset.cleanHasUpnext = 'true'; return true; }
    const sourceList = cards[0].closest('.playlist-list');
    const list = $('.clean-up-next-list', aside);
    cards.forEach(card => list.append(card));
    if (sourceList && !sourceList.closest('.clean-up-next')) sourceList.classList.add('clean-upnext-source');
    root.dataset.cleanHasUpnext = 'true'; return true;
  }
  function initWatch() {
    const player = $('#player-container'); const main = $('#main-content'); if (!player || !main || !location.pathname.includes('/watch/')) return false;
    root.dataset.cleanLayer = 'v2'; root.dataset.cleanWatch = 'true';
    buildUpNext(main);
    const video = $('video', player); if (video) { setAutoplayOff(video); buildPlayer(player, video); buildContent(main, video); }
    buildMetadata(main); return true;
  }
  function refresh() { if (!initWatch()) { delete root.dataset.cleanWatch; root.dataset.cleanLayer = 'v2'; } }
  let pending; new MutationObserver(() => { clearTimeout(pending); pending = setTimeout(refresh, 120); }).observe(document.documentElement, { childList: true, subtree: true });
  ['pushState','replaceState'].forEach(method => { const original = history[method]; history[method] = function () { const result = original.apply(this, arguments); setTimeout(refresh, 0); return result; }; });
  addEventListener('popstate', refresh); if (document.readyState === 'loading') addEventListener('DOMContentLoaded', refresh, { once: true }); else refresh();
})();