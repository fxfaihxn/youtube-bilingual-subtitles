const defaults = {size:100, opacity:65, x:0.5, y:0.88};
const el = id => document.getElementById(id);
function draw(s) {
  el('enabled').checked = s.enabled;
  for (const k of ['size','opacity']) el(k).value = s[k];
  el('scale').value = s.size+'%';
  el('alpha').value = s.opacity+'%';
  el('preview').style.cssText = 'background:rgba(0,0,0,'+s.opacity/100+');font-size:'+16*s.size/100+'px';
}
chrome.storage.local.get({...defaults,enabled:true}).then(s => {
  draw(s);
  for (const k of ['enabled','size','opacity']) el(k).oninput = e => {
    s[k] = k==='enabled' ? e.target.checked : +e.target.value;
    draw(s);
    chrome.storage.local.set({[k]:s[k]});
  };
  el('reset').onclick = () => {
    draw(Object.assign(s,defaults));
    chrome.storage.local.set(defaults);
  };
});
