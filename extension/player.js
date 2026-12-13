(() => {
  const settings = {enabled:true,size:100,opacity:65,x:.5,y:.88};
  let player, video, source, pending, drag, messageUntil = 0;
  let translatedRows = [], en = [], zh = [], key = '', id = '', ready = false;
  const host = document.createElement('div');
  host.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:55;overflow:hidden';
  const root = host.attachShadow({mode:'closed'});
  root.innerHTML = `<style>
    div{position:absolute;box-sizing:border-box;text-align:center;color:white;font:600 20px/1.28 Arial,"Microsoft YaHei",sans-serif;
      border-radius:.35em;padding:.16em .5em;text-shadow:0 1px 3px #000,0 0 4px #000;overflow-wrap:anywhere;text-wrap:balance}
    #box{max-width:92%;width:max-content;pointer-events:auto;cursor:grab;touch-action:none;user-select:none}
    #box:active{cursor:grabbing}
    #zh{display:block;color:#ffe493;font-size:.88em;font-weight:500}
    #note{top:8%;left:50%;transform:translateX(-50%);font-size:15px;background:#111d}
    [hidden]{display:none!important}
  </style><div id="box" hidden><span lang="en"></span><span id="zh" lang="zh-Hans"></span></div><div id="note" hidden></div>`;
  const box = root.querySelector('#box'), note = root.querySelector('#note');
  const style = document.createElement('style');
  style.textContent = '#movie_player.dual-reading .ytp-caption-window-container{visibility:hidden!important}';
  const clamp = (n,max) => Math.max(0,Math.min(max,n));
  function layout() {
    const w = player.clientWidth, h = player.clientHeight;
    let size = Math.max(13,Math.min(w/39,h/19,46))*settings.size/100;
    box.style.background = 'rgba(0,0,0,'+settings.opacity/100+')';
    box.style.fontSize = size+'px';
    while (box.offsetHeight > h*.42 && size > 12) box.style.fontSize = (--size)+'px';
    box.style.left = clamp(w*settings.x-box.offsetWidth/2,w-box.offsetWidth)+'px';
    const margin = player.classList.contains('ytp-autohide') ? 6 : Math.min(68,h*.18);
    box.style.top = clamp(h*settings.y-box.offsetHeight,h-box.offsetHeight-margin)+'px';
  }
  box.onpointerdown = e => {
    if (e.button !== 0) return;
    e.stopPropagation();
    box.setPointerCapture(e.pointerId);
    const r = box.getBoundingClientRect();
    drag = [e.clientX-r.left-r.width/2,e.clientY-r.bottom];
  };
  box.onpointermove = e => {
    if (!drag) return;
    const r = player.getBoundingClientRect();
    settings.x = clamp((e.clientX-r.left-drag[0])/r.width,1);
    settings.y = clamp((e.clientY-r.top-drag[1])/r.height,1);
    layout();
  };
  box.onlostpointercapture = () => {
    drag = null;
    chrome.storage.local.set({x:settings.x,y:settings.y});
  };
  for (const type of ['click','dblclick','mousedown','mouseup','pointerup']) box.addEventListener(type,e=>e.stopPropagation());
  function notify(msg) {
    note.textContent = msg;
    messageUntil = Date.now()+4200;
  }
  function clear() {
    pending?.abort();
    pending = null;
    key = '';
    translatedRows = en = zh = [];
    messageUntil = 0;
    player?.classList.remove('dual-reading');
    box.hidden = note.hidden = true;
  }
  async function track(url, translated, signal) {
    const u = new URL(url);
    u.searchParams.set('fmt','json3');
    u.searchParams.delete('tlang');
    if (translated) u.searchParams.set('tlang','zh-Hans');
    const res = await fetch(u,{signal:AbortSignal.any([signal,AbortSignal.timeout(12000)])});
    if (!res.ok) throw Error();
    const rows = parseTrack(await res.json());
    if (!rows.length) throw Error();
    return rows;
  }
  function load() {
    if (!source || key === source.href || !settings.enabled || !ready) return;
    clear();
    key = source.href;
    pending = new AbortController();
    const signal = pending.signal;
    track(source,false,signal).then(rows=>{
      if (!signal.aborted) { en = sentences(rows); zh = align(en,translatedRows); }
    }).catch(()=>{if (!signal.aborted) notify('无法读取英文轨道，已保留原生字幕');});
    track(source,true,signal).then(rows=>{
      if (!signal.aborted) { translatedRows = sentences(rows,true); zh = align(en,translatedRows); }
    }).catch(()=>{if (!signal.aborted) notify('简体中文翻译暂不可用，仅显示英文');});
  }
  function syncVideo() {
    const next = new URL(location.href).searchParams.get('v');
    if (id !== next) {clear(); source = null; id = next;}
  }
  function observe(entries) {
    syncVideo();
    for (const entry of entries) {
      if (!id || !entry.name.includes('/api/timedtext')) continue;
      const u = new URL(entry.name);
      if (u.origin !== location.origin || u.pathname !== '/api/timedtext' || u.searchParams.get('v') !== id) continue;
      if (!/^en(-|$)/i.test(u.searchParams.get('lang'))) {
        clear(); source = null; continue;
      }
      // Ignore our JSON3 replays, including translated responses.
      if (source && u.searchParams.get('fmt')==='json3' &&
          ['lang','kind','name','expire','pot'].every(k=>u.searchParams.get(k)===source.searchParams.get(k))) continue;
      source = u;
      load();
    }
  }
  new PerformanceObserver(list=>observe(list.getEntries())).observe({type:'resource',buffered:true});
  chrome.storage.local.get(settings).then(values=>{
    Object.assign(settings,values); ready = true; load();
  });
  chrome.storage.onChanged.addListener((changes,area)=>{
    if (area !== 'local') return;
    for (const k of Object.keys(settings)) if (changes[k]) settings[k] = changes[k].newValue;
    if (!settings.enabled) clear(); else load();
    last = '';
  });
  let last = '';
  setInterval(()=>{
    syncVideo();
    const p = document.getElementById('movie_player');
    if (p !== player) {
      player?.classList.remove('dual-reading');
      player = p;
    }
    if (!player) return;
    video = player.querySelector('video.html5-main-video');
    const on = id && settings.enabled && video && !player.matches('.ad-showing,.ad-interrupting') &&
      player.querySelector('.ytp-subtitles-button')?.getAttribute('aria-pressed') === 'true';
    if (host.parentNode !== player) player.append(host);
    if (!style.isConnected) document.head.append(style);
    note.hidden = !on || Date.now()>messageUntil;
    const t = video?.currentTime*1000;
    const english = on && activeLine(en,t);
    const chinese = english && activeLine(zh,t);
    player.classList.toggle('dual-reading',!!english);
    box.hidden = !english;
    if (!english) {last='';return;}
    const stamp = [english,chinese,player.clientWidth,player.clientHeight,player.classList.contains('ytp-autohide')].join('|');
    if (stamp !== last) {
      box.firstElementChild.textContent = english;
      box.lastElementChild.textContent = chinese;
      layout(); last = stamp;
    }
  },80);
})();

