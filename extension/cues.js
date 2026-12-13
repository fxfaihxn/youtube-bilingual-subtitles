function parseTrack(data) {
  const rows = [];
  for (const e of data.events || []) {
    const start = e.tStartMs;
    if (!Number.isFinite(start) || !e.segs?.some(s=>s.utf8?.trim())) continue;
    let text = '';
    const marks = [];
    for (const seg of e.segs) {
      if (Number.isFinite(seg.tOffsetMs)) marks.push([text.length,start+seg.tOffsetMs]);
      text += seg.utf8 || '';
    }
    const prev = rows.at(-1);
    if (prev && prev.start === start) {
      prev.text += ' ' + text;
      continue;
    }
    if (prev) prev.end = Math.min(prev.end, start);
    rows.push({start, end:start + (e.dDurationMs || 4000), text, marks});
  }
  return rows;
}

// Keep word timestamps when available. Translated tracks often only time whole cues.
function sentences(rows, chinese=false) {
  const result = [];
  let pending;
  function finish() {
    if (pending) result.push(pending);
    pending = null;
  }
  for (const {start,end,text,marks=[]} of rows) {
    if (pending && start-pending.end>1400) finish();
    const stops = chinese ? /[。！？!?]+[”’」』）"]*|\.+(?=\s|$)/gu :
      /[.!?]+["'”’)]*(?=\s|$)/gu;
    let from=0, time=start;
    function append(to, terminal) {
      const raw=text.slice(from,to);
      const part=raw.replace(/\[(?:music|音乐)\]/gi,' ').replace(/\s+/g,' ').trim();
      const next=text.slice(to).search(/\S/);
      const mark=next<0 ? null : marks.find(([pos,ms])=>pos>=to && pos<=to+next && ms>time && ms<end);
      const until=next<0 ? end : mark?.[1] ?? Math.max(time,start+(end-start)*(to+next)/text.length);
      if (part) {
        if (!pending) pending={start:time,end:until,text:''};
        pending.text=(pending.text+' '+part).trim().replace(/\s+([,.:;!?，。！？、；：])/g,'$1');
        if (chinese) pending.text=pending.text.replace(/(?<=[\p{Script=Han}，。：！？、])\s+(?=[\p{Script=Han}])/gu,'');
        pending.end=until;
        if (terminal) finish();
      }
      from=to;
      time=until;
    }
    for (const match of text.matchAll(stops)) {
      const to=match.index+match[0].length;
      if (match[0]==='.' && /(?:\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|vs|e\.g|i\.e)|(?:\b[A-Z]\.)+[A-Z]|\b[A-Z])\.$/i.test(text.slice(0,to))) continue;
      append(to,true);
    }
    if (from<text.length) append(text.length,false);
  }
  finish();
  return result;
}

// Snap each translation boundary to its nearest English sentence boundary.
function align(en,zh) {
  let j=0;
  return en.map((line,i)=>{
    const parts=[];
    const next=en[i+1];
    while (j<zh.length) {
      const z=zh[j];
      if (next && (z.start+z.end)/2 >= (line.end+next.start)/2) break;
      if (z.end>line.start-400 && z.start<line.end+400) parts.push(z.text);
      j++;
    }
    return {...line,text:parts.join('')};
  });
}
function activeLine(rows, time) {
  let lo = 0, hi = rows.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (rows[mid].start <= time) lo = mid + 1;
    else hi = mid;
  }
  const row = rows[lo-1];
  return row && time < row.end ? row.text : '';
}
if (typeof module !== 'undefined') module.exports = {parseTrack, activeLine, sentences, align};

