const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {parseTrack,activeLine,sentences,align} = require('./extension/cues');
const data = text=>({events:[{tStartMs:100,dDurationMs:2000,segs:[{utf8:text}]},{tStartMs:800,dDurationMs:300,segs:[{utf8:'end'}]}]});
const rows = parseTrack(data('hello'));
assert.deepEqual([0,100,799,800,1100,400].map(t=>activeLine(rows,t)),['','hello','hello','end','','hello']);
const box={style:{},firstElementChild:{},lastElementChild:{},addEventListener(){}},note={};
let tick,observe,cc=true,fail=false,change;
const location={origin:'https://www.youtube.com',href:'https://www.youtube.com/watch?v=a'};
const video={currentTime:.2};
const player={clientWidth:900,clientHeight:500,append(){},matches:()=>false,classList:{remove(){},toggle(){},contains:()=>true},querySelector:q=>q.startsWith('video')?video:{getAttribute:()=>String(cc)}};
const document={head:player,getElementById:()=>player,createElement:()=>({style:{},attachShadow:()=>({querySelector:q=>q==='#box'?box:note})})};
vm.runInNewContext(fs.readFileSync('extension/player.js','utf8'),{
 document,location,URL,AbortSignal,AbortController,parseTrack,activeLine,sentences,align,
 setInterval:f=>tick=f,PerformanceObserver:class{constructor(f){observe=()=>f({getEntries:()=>[{name:location.origin+'/api/timedtext?v='+location.href.slice(-1)+'&lang=en'}]})}observe(){}},
 chrome:{storage:{local:{get:async s=>s},onChanged:{addListener:f=>change=f}}},
 fetch:async u=>{const cn=u.searchParams.has('tlang');return {ok:!(cn&&fail),json:async()=>data(cn?'你好。':'hello.')}}
});
const settle=()=>new Promise(r=>setImmediate(r));
(async()=>{
 observe();await settle();tick();
 assert.equal(box.hidden,false);
 assert.equal(box.firstElementChild.textContent,'hello.');
 assert.equal(box.lastElementChild.textContent,'你好。');
 cc=false;tick();assert.ok(box.hidden);
 cc=true;video.currentTime=2;tick();assert.ok(box.hidden);
 video.currentTime=.2;tick();assert.ok(!box.hidden);
 location.href=location.href.replace('=a','=b');tick();assert.ok(box.hidden);
 fail=true;observe();await settle();tick();
 assert.equal(box.lastElementChild.textContent,'');assert.ok(!note.hidden);
 assert.equal(box.firstElementChild.textContent,'hello.');
 change({enabled:{newValue:false}},'local');tick();assert.ok(box.hidden);
 console.log('PASS timing, seek, CC, bilingual, navigation, fallback, disable');
})();

const english=sentences(parseTrack({events:[
 {tStartMs:0,dDurationMs:2100,segs:[{utf8:"Ask Dr. Smith"}]},
 {tStartMs:2100,dDurationMs:2000,segs:[{utf8:" about 3.5."},{utf8:" Next",tOffsetMs:1300}]},
 {tStartMs:4100,dDurationMs:1000,segs:[{utf8:"question?"}]}
]}));
assert.deepEqual(english.map(r=>r.text),['Ask Dr. Smith about 3.5.','Next question?']);
assert.equal(english[1].start,3400);
const chinese=sentences([{start:0,end:2100,text:"问一下史密斯"},{start:2100,end:4100,text:"博士关于3.5的事。 下一个"},{start:4100,end:5100,text:"问题？"}],true);
assert.deepEqual(align(english,chinese).map(r=>r.text),["问一下史密斯博士关于3.5的事。","下一个问题？"]);
