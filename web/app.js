window.open=()=>null;document.addEventListener('click',event=>{const link=event.target.closest&&event.target.closest('a[target="_blank"]');if(link)event.preventDefault()},true);
const state={files:[],active:0,tiers:[tier(128,128),tier(256,256)],sync:true};
function tier(width,height){return{width,height,margin:0,zoom:1,offset_x:0,offset_y:0,sync:true}}
const $=s=>document.querySelector(s), tiersEl=$('#tiers'), template=$('#tierTemplate');
function status(text,error=false){const el=$('#status');el.textContent=text;el.classList.toggle('error',error)}
function checker(ctx,w,h){ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);const s=16;for(let y=0;y<h;y+=s)for(let x=0;x<w;x+=s)if((x/s+y/s)%2===0){ctx.fillStyle='#e8ebee';ctx.fillRect(x,y,s,s)}}
function alphaBounds(img){const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(img,0,0);const d=x.getImageData(0,0,c.width,c.height).data;let l=c.width,t=c.height,r=-1,b=-1;for(let y=0;y<c.height;y++)for(let xx=0;xx<c.width;xx++)if(d[(y*c.width+xx)*4+3]){l=Math.min(l,xx);r=Math.max(r,xx);t=Math.min(t,y);b=Math.max(b,y)}return r<0?[0,0,c.width,c.height]:[l,t,r-l+1,b-t+1]}
function draw(card,t){const c=card.querySelector('canvas'),ctx=c.getContext('2d'),file=state.files[state.active];checker(ctx,c.width,c.height);const scale=Math.min((c.width-24)/t.width,(c.height-24)/t.height),ow=t.width*scale,oh=t.height*scale,ox=(c.width-ow)/2,oy=(c.height-oh)/2;ctx.strokeStyle='#aeb5bd';ctx.strokeRect(ox,oy,ow,oh);if(!file){ctx.fillStyle='#77818c';ctx.textAlign='center';ctx.font='16px Microsoft YaHei UI';ctx.fillText('拖入图片后显示预览',c.width/2,c.height/2);return}const img=file.image;if(!img.complete)return;const [sx,sy,sw,sh]=file.bounds||(file.bounds=alphaBounds(img)),fit=Math.min((t.width-2*t.margin)/sw,(t.height-2*t.margin)/sh)*t.zoom,dw=sw*fit*scale,dh=sh*fit*scale,dx=ox+(ow-dw)/2+t.offset_x*scale,dy=oy+(oh-dh)/2+t.offset_y*scale;ctx.save();ctx.beginPath();ctx.rect(ox,oy,ow,oh);ctx.clip();ctx.drawImage(img,sx,sy,sw,sh,dx,dy,dw,dh);ctx.restore()}
function refreshTierCards(){[...tiersEl.children].forEach((card,i)=>{const t=state.tiers[i];card.querySelector('.zoom').value=t.zoom*100;card.querySelector('output').value=`${Math.round(t.zoom*100)}%`;draw(card,t)})}
function renderTiers(){tiersEl.innerHTML='';state.tiers.forEach((t,i)=>{const card=template.content.firstElementChild.cloneNode(true);card.querySelector('.tier-name').textContent=`档位 ${i+1}`;card.querySelector('.tier-size').textContent=`${t.width} × ${t.height}`;const syncBox=card.querySelector('.tier-sync input');syncBox.checked=t.sync!==false;syncBox.onchange=()=>t.sync=syncBox.checked;for(const key of ['width','height','margin']){const input=card.querySelector('.'+key);input.value=t[key];input.oninput=()=>{t[key]=Math.max(key==='margin'?0:1,+input.value||0);card.querySelector('.tier-size').textContent=`${t.width} × ${t.height}`;draw(card,t)}}const zoom=card.querySelector('.zoom');zoom.value=t.zoom*100;zoom.oninput=()=>applyTransform(i,{zoom:+zoom.value/100});card.querySelector('.reset').onclick=()=>applyTransform(i,{zoom:1,offset_x:0,offset_y:0});card.querySelector('.remove').onclick=()=>{if(state.tiers.length===1)return status('至少保留一个输出档位',true);state.tiers.splice(i,1);renderTiers()};let drag=null;const canvas=card.querySelector('canvas');canvas.onpointerdown=e=>{drag={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId)};canvas.onpointermove=e=>{if(!drag)return;const dx=(e.clientX-drag.x)*t.width/canvas.clientWidth,dy=(e.clientY-drag.y)*t.height/canvas.clientHeight;drag.x=e.clientX;drag.y=e.clientY;applyTransform(i,{offset_x:t.offset_x+dx,offset_y:t.offset_y+dy},false)};canvas.onpointerup=canvas.onpointercancel=()=>{drag=null;refreshTierCards()};canvas.onwheel=e=>{e.preventDefault();applyTransform(i,{zoom:Math.max(.05,Math.min(4,t.zoom*(e.deltaY<0?1.08:1/1.08)))})};tiersEl.append(card);draw(card,t)})}
function applyTransform(index,change,rebuild=false){const source=state.tiers[index],old={...source};Object.assign(source,change);if(state.sync&&source.sync!==false)state.tiers.forEach((t,i)=>{if(i===index||t.sync===false)return;if(change.zoom!=null)t.zoom=Math.max(.05,Math.min(4,t.zoom*(change.zoom/old.zoom)));if(change.offset_x!=null)t.offset_x+=(change.offset_x-old.offset_x)*t.width/source.width;if(change.offset_y!=null)t.offset_y+=(change.offset_y-old.offset_y)*t.height/source.height});if(rebuild)renderTiers();else refreshTierCards()}
function renderFiles(){const el=$('#fileList');el.innerHTML='';$('#fileCount').textContent=state.files.length;if(!state.files.length)el.innerHTML='<div class="empty-list">尚未添加图片</div>';state.files.forEach((f,i)=>{const row=document.createElement('div');row.className='file-item '+(i===state.active?'active':'');row.innerHTML=`<strong title="${f.path}">${f.name}</strong><span>${f.width} × ${f.height}</span><button title="移除">×</button>`;row.onclick=()=>{state.active=i;renderFiles();renderTiers();status(`当前：${f.name} · ${f.width} × ${f.height}`)};const removeButton=row.querySelector('button');removeButton.onclick=e=>{e.stopPropagation();removeFile(f,removeButton)};el.append(row)})}
async function removeFile(file, button) {
  button.disabled = true;
  try {
    await pywebview.api.remove_file(file.index);
  } catch {
    button.disabled = false;
    status('移除图片失败，请重试', true);
    return;
  }
  const index = state.files.indexOf(file);
  if (index < 0) return;
  state.files.splice(index, 1);
  if (index < state.active) state.active--;
  state.active = Math.max(0, Math.min(state.active, state.files.length - 1));
  renderFiles();
  renderTiers();
}
function acceptItems(items){for(const item of items||[]){item.image=new Image();item.image.src=item.url;item.image.onload=()=>renderTiers();state.files.push(item)}renderFiles();renderTiers();status(items?.length?`已载入 ${state.files.length} 张图片`:'未选择图片')}
async function chooseImages(){if(!window.pywebview)return status('桌面宿主尚未就绪',true);acceptItems(await pywebview.api.choose_images())}
async function chooseFolder(){if(!window.pywebview)return status('桌面宿主尚未就绪',true);acceptItems(await pywebview.api.choose_folder())}
window.acceptNativeDrop=items=>acceptItems(items);
window.nativeDropFailed=()=>status('无法读取拖入内容，请使用“选择图片”或“选择文件夹”',true);
$('#chooseBtn').onclick=$('#dropZone').onclick=chooseImages;
$('#chooseFolderBtn').onclick=chooseFolder;
document.ondragover=e=>{e.preventDefault();$('#dropZone').classList.add('dragging')};document.ondragleave=()=>$('#dropZone').classList.remove('dragging');
$('#sync').onchange=e=>state.sync=e.target.checked;$('#addTier').onclick=()=>{state.tiers.push(tier(512,512));renderTiers()};document.querySelectorAll('[data-token]').forEach(b=>b.onclick=()=>{$('#template').value+=b.dataset.token});
$('#exportBtn').onclick=async()=>{if(!state.files.length)return status('请先添加图片',true);const folder=$('#folder').value.trim(),nameTemplate=$('#template').value.trim();if(!folder||!nameTemplate)return status('输出文件夹和命名模板不能为空',true);status('正在导出…');const result=await pywebview.api.export_all({indices:state.files.map(f=>f.index),tiers:state.tiers,folder,template:nameTemplate,format:$('#format').value});if(!result.ok)return status('导出失败：'+result.error,true);status(`导出完成：${result.count} 个文件`);if(confirm(`已导出 ${result.count} 个文件。\n是否打开输出文件夹？`))pywebview.api.open_folder(result.folder)};
window.addEventListener('pywebviewready',()=>status('桌面宿主已就绪'));window.addEventListener('DOMContentLoaded',async()=>{renderTiers();const session=new URLSearchParams(location.search).get('session');try{const config=await fetch('/app-config').then(r=>r.json());$('#versionLabel').textContent=config.versionLabel;$('#authorLabel').textContent=config.author;document.title=`${config.displayName} ${config.versionLabel}`}catch{}requestAnimationFrame(()=>requestAnimationFrame(()=>fetch('/first-frame',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sessionId:session})}))) });
