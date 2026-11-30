
/* ================= 数据层 ================= */
const PALETTE = ['#FF6B6B','#FFA94D','#FFD43B','#69DB7C','#38BDF8','#9775FA','#F783AC'];
const STORE_KEY = 'checkin-calendar-v1';

let state = {
  tasks: [],      // {id, title, start, end?, color}  end: 从该日期起不再生效
  records: {},    // { 'YYYY-MM-DD': { taskId: true } }
  skips: {},      // { 'YYYY-MM-DD': { taskId: true } } 仅当天移除
};

function load(){
  try{
    const raw = localStorage.getItem(STORE_KEY);
    if(raw){
      const parsed = JSON.parse(raw);
      state = Object.assign(state, parsed);
      state.skips = state.skips || {};
    }
  }catch(e){}
}
function save(){
  try{ localStorage.setItem(STORE_KEY, JSON.stringify(state)); }catch(e){ alert('保存失败，请先导出备份。'); }
}

/* ================= 工具 ================= */
function pad(n){ return String(n).padStart(2,'0'); }
function keyOf(y,m,d){ return `${y}-${pad(m)}-${pad(d)}`; }
function parseKey(k){ const [y,m,d]=k.split('-').map(Number); return {y,m,d}; }
function todayKey(){ const t=new Date(); return keyOf(t.getFullYear(), t.getMonth()+1, t.getDate()); }

// 该日期当天生效的任务（开始日期 <= 当天，未结束，当天未被单独移除）
function activeTasks(dateKey){
  return state.tasks.filter(t =>
      t.start <= dateKey &&
      (!t.end || dateKey < t.end) &&
      !(state.skips[dateKey] && state.skips[dateKey][t.id])
    )
    .sort((a,b)=> a.start.localeCompare(b.start) || String(a.id).localeCompare(String(b.id)));
}
function isDone(dateKey, taskId){
  return !!(state.records[dateKey] && state.records[dateKey][taskId]);
}
function dayStats(dateKey){
  const list = activeTasks(dateKey);
  const done = list.filter(t => isDone(dateKey, t.id)).length;
  return { total: list.length, done, ratio: list.length ? done/list.length : 0 };
}

/* ================= 视图状态 ================= */
const now = new Date();
let viewYear = now.getFullYear();
let viewMonth = now.getMonth()+1;
let currentDateKey = null;   // 弹层打开的日期
let pickedColor = PALETTE[0];
let selectedDayButton;

const $ = id => document.getElementById(id);

/* ================= 月份选择器 ================= */
function initPicker(){
  const yearSel = $('yearSel'), monthSel = $('monthSel');
  yearSel.innerHTML=''; monthSel.innerHTML='';
  const cur = new Date().getFullYear();
  for(let y=cur-5; y<=cur+5; y++){
    const o=document.createElement('option'); o.value=y; o.textContent=y+'年'; yearSel.appendChild(o);
  }
  for(let m=1;m<=12;m++){
    const o=document.createElement('option'); o.value=m; o.textContent=m+'月'; monthSel.appendChild(o);
  }
  yearSel.value=viewYear; monthSel.value=viewMonth;
}
function syncPicker(){
  const years = $('yearSel');
  if(!Array.from(years.options).some(option => Number(option.value) === viewYear)){
    const option = new Option(viewYear+'年', viewYear);
    const next = Array.from(years.options).find(item => Number(item.value) > viewYear);
    years.add(option, next || null);
  }
  years.value=viewYear;
  $('monthSel').value=viewMonth;
}

/* ================= 渲染日历 ================= */
function renderCalendar(){
  syncPicker();
  const cal = $('calendar');
  cal.innerHTML='';

  const first = new Date(viewYear, viewMonth-1, 1);
  // 周一开头：getDay() 周日=0
  let lead = (first.getDay()+6)%7;
  const daysInMonth = new Date(viewYear, viewMonth, 0).getDate();

  // 前置空白占位（不显示上月日期）
  for(let i=0;i<lead;i++){
    const blank=document.createElement('div');
    blank.className='cell blank';
    cal.appendChild(blank);
  }
  for(let d=1; d<=daysInMonth; d++){
    cal.appendChild(buildCell(viewYear, viewMonth, d));
  }
  // 后置空白占位（不显示下月日期）
  const total = lead + daysInMonth;
  const tail = (7 - total%7)%7;
  for(let d=0; d<tail; d++){
    const blank=document.createElement('div');
    blank.className='cell blank';
    cal.appendChild(blank);
  }
}

// 颜色：无任务白色；有任务未完成淡红；完成越多越绿、越深
function cellBackground(stats){
  if(stats.total===0) return '#ffffff';
  const r = stats.ratio;
  const hue = Math.round(r*130);           // 0 红 -> 130 绿
  const light = Math.round(89 - 20*r);     // 89% 浅 -> 69% 深
  return `hsl(${hue}, 68%, ${light}%)`;
}

function buildCell(y,m,d){
  const dateKey = keyOf(y, m, d);
  const cell = document.createElement('button');
  cell.dataset.date = dateKey;
  cell.className = 'cell' + (dateKey===todayKey()?' today':'');
  const stats = dayStats(dateKey);
  cell.style.background = cellBackground(stats);
  cell.setAttribute('aria-label', `${dateKey}，已完成 ${stats.done} 项，共 ${stats.total} 项`);
  if(dateKey===todayKey()) cell.setAttribute('aria-current','date');

  const num = document.createElement('span');
  num.className='date-num'; num.textContent=d; cell.appendChild(num);

  if(stats.total){
    const count = document.createElement('small');
    count.textContent = `${stats.done}/${stats.total}`;
    cell.appendChild(count);
  }
  cell.addEventListener('click', ()=>{
    selectedDayButton = cell;
    openDay(dateKey);
  });
  return cell;
}

/* ================= 日期详情弹层 ================= */
function openDay(dateKey){
  currentDateKey = dateKey;
  const {y,m,d} = parseKey(dateKey);
  $('sheetTitle').textContent = `${y}年${m}月${d}日`;
  renderTaskList();
  $('dayMask').classList.add('show');
  $('daySheet').classList.add('show');
  $('app').inert = true;
  $('sheetClose').focus();
}
function closeDay(){
  $('dayMask').classList.remove('show');
  $('daySheet').classList.remove('show');
  $('app').inert = false;
  (selectedDayButton?.isConnected ? selectedDayButton : document.querySelector(`[data-date="${currentDateKey}"]`))?.focus();
}

function renderTaskList(){
  const list = $('taskList');
  list.innerHTML='';
  const tasks = activeTasks(currentDateKey);

  if(!tasks.length){
    const tip=document.createElement('div');
    tip.className='empty-tip'; tip.textContent='暂无任务';
    list.appendChild(tip);
    return;
  }

  tasks.forEach(task=>{
    const wrap=document.createElement('div');
    wrap.className='row-wrap';

    const del=document.createElement('button');
    del.className='row-delete'; del.textContent='删除';
    del.addEventListener('click', ()=>openDelDialog(task.id));


    const row=document.createElement('div');
    row.className='row' + (isDone(currentDateKey,task.id)?' done':'');

    const check=document.createElement('button');
    check.dataset.task = task.id;
    check.setAttribute('aria-label', task.title);
    check.setAttribute('aria-pressed', isDone(currentDateKey,task.id));
    check.className='check' + (isDone(currentDateKey,task.id)?' done':'');
    check.innerHTML='<svg viewBox="0 0 24 24" fill="none"><path d="M5 12.5l4.5 4.5L19 7.5" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    check.addEventListener('click', ()=>toggleDone(currentDateKey, task.id));
    row.appendChild(check);

    const chip=document.createElement('div');
    chip.className='color-chip'; chip.style.background=task.color;
    row.appendChild(chip);

    const meta=document.createElement('div');
    meta.className='meta';
    const title=document.createElement('div'); title.className='title'; title.textContent=task.title;
    const from=document.createElement('div'); from.className='from'; from.textContent='始于 '+task.start;
    meta.appendChild(title); meta.appendChild(from);
    row.appendChild(meta);

    del.setAttribute('aria-label', '删除 '+task.title);
    row.appendChild(del);
    wrap.appendChild(row);
    list.appendChild(wrap);


  });
}

function toggleDone(dateKey, taskId){
  if(!state.records[dateKey]) state.records[dateKey]={};
  state.records[dateKey][taskId] = !state.records[dateKey][taskId];
  if(!state.records[dateKey][taskId]) delete state.records[dateKey][taskId];
  save(); renderTaskList(); renderCalendar();
  Array.from($('taskList').querySelectorAll('[data-task]')).find(button => button.dataset.task === String(taskId))?.focus();
}

let pendingDeleteTaskId = null;

function openDelDialog(taskId){
  pendingDeleteTaskId = taskId;
  $('delDialog').classList.add('show');
}
function closeDelDialog(){
  pendingDeleteTaskId = null;
  $('delDialog').classList.remove('show');
}

// 仅删除今天这一条，后续日期保留
function deleteOnlyToday(){
  if(!state.skips[currentDateKey]) state.skips[currentDateKey]={};
  state.skips[currentDateKey][pendingDeleteTaskId] = true;
  if(state.records[currentDateKey]) delete state.records[currentDateKey][pendingDeleteTaskId];
  save(); closeDelDialog(); renderTaskList(); renderCalendar();
}

// 删除今天及往后全部，今天之前的记录保留
function deleteFromToday(){
  const tid = pendingDeleteTaskId;
  const t = state.tasks.find(x=>x.id===tid);
  if(t) t.end = currentDateKey;
  Object.keys(state.records).forEach(k=>{ if(k>=currentDateKey) delete state.records[k][tid]; });
  Object.keys(state.skips).forEach(k=>{ if(k>=currentDateKey) delete state.skips[k][tid]; });
  save(); closeDelDialog(); renderTaskList(); renderCalendar();
}

/* ================= 新增任务对话框 ================= */
function openAddDialog(){
  $('taskInput').value=''; pickedColor=PALETTE[0];
  renderPalette();
  $('addDialog').classList.add('show');
  setTimeout(()=>$('taskInput').focus(), 200);
}
function renderPalette(){
  const box=$('palette'); box.innerHTML='';
  PALETTE.forEach(c=>{
    const s=document.createElement('button');
    s.setAttribute('aria-label', ['红色','橙色','黄色','绿色','蓝色','紫色','粉色'][PALETTE.indexOf(c)]);
    s.setAttribute('aria-pressed', c===pickedColor);
    s.className='sw'+(c===pickedColor?' active':'');
    s.style.background=c;
    s.addEventListener('click', ()=>{ pickedColor=c; renderPalette(); box.querySelector('.active').focus(); });
    box.appendChild(s);
  });
}
function saveTask(){
  const title=$('taskInput').value.trim();
  if(!title){ alert('请输入任务内容'); return; }
  state.tasks.push({
    id: 't'+Date.now()+Math.random().toString(36).slice(2,6),
    title, start: currentDateKey, color: pickedColor
  });
  save();
  $('addDialog').classList.remove('show');
  renderTaskList(); renderCalendar();
}

/* ================= 事件绑定 ================= */
$('prevMonth').addEventListener('click', ()=>{ shiftMonth(-1); });
$('nextMonth').addEventListener('click', ()=>{ shiftMonth(1); });
function shiftMonth(delta){
  let m=viewMonth+delta, y=viewYear;
  if(m<1){m=12;y--;} if(m>12){m=1;y++;}
  viewYear=y; viewMonth=m; renderCalendar();
}
$('yearSel').addEventListener('change', e=>{ viewYear=+e.target.value; renderCalendar(); });
$('monthSel').addEventListener('change', e=>{ viewMonth=+e.target.value; renderCalendar(); });

$('sheetClose').addEventListener('click', closeDay);
$('dayMask').addEventListener('click', closeDay);
$('addTaskBtn').addEventListener('click', openAddDialog);
$('dialogCancel').addEventListener('click', ()=>$('addDialog').classList.remove('show'));
$('dialogSave').addEventListener('click', saveTask);
$('taskInput').addEventListener('keydown', e=>{ if(e.key==='Enter') saveTask(); });

$('delToday').addEventListener('click', deleteOnlyToday);
$('delFuture').addEventListener('click', deleteFromToday);
$('delCancel').addEventListener('click', closeDelDialog);

/* ================= 启动 ================= */
load();
initPicker();
renderCalendar();


function notifyUser(message){
  $('notice').textContent = message;
  $('notice').hidden = false;
}

function isObject(value){
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validDate(value){
  if(typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0,10) === value;
}

function readBackup(raw){
  const data = JSON.parse(raw);
  if(!isObject(data) || !Array.isArray(data.tasks)) throw new Error();
  const ids = new Set();
  const tasks = data.tasks.map(task => {
    if(!isObject(task) || typeof task.id !== 'string' || !/^t[a-z0-9]+$/i.test(task.id)
      || ids.has(task.id) || typeof task.title !== 'string' || !task.title.trim()
      || task.title.length > 20 || !validDate(task.start)
      || (task.end != null && (!validDate(task.end) || task.end < task.start))
      || !/^#[a-f0-9]{6}$/i.test(task.color)) throw new Error();
    ids.add(task.id);
    const { id, title, start, end, color } = task;
    return { id, title, start, end, color };
  });
  function flags(table){
    if(!isObject(table)) throw new Error();
    return Object.fromEntries(Object.entries(table).map(([day, entries]) => {
      if(!validDate(day) || !isObject(entries)) throw new Error();
      const values = Object.entries(entries);
      if(values.some(([id, value])=>!ids.has(id) || value!==true)) throw new Error();
      return [day, Object.fromEntries(values)];
    }));
  }
  return { tasks, records: flags(data.records), skips: flags(data.skips ?? {}) };
}

$('goToday').addEventListener('click', ()=>{
  const {y,m} = parseKey(todayKey());
  viewYear = y;
  viewMonth = m;
  renderCalendar();
});
$('exportData').addEventListener('click', ()=>{
  const url = URL.createObjectURL(new Blob([JSON.stringify(state,null,2)], {type:'application/json'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'checkin-calendar-' + todayKey() + '.json';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url), 1000);
});
$('importData').addEventListener('click', ()=>$('backupFile').click());
$('backupFile').addEventListener('change', async event=>{
  const file = event.target.files[0];
  event.target.value = '';
  if(!file) return;
  let next;
  try{
    if(file.size > 5_000_000) throw new Error();
    next = readBackup(await file.text());
  }catch{
    notifyUser('无法读取备份，请选择有效的打卡日历 JSON 文件。');
    return;
  }
  if(!confirm('导入会覆盖此浏览器中的任务和记录。确定继续？')) return;
  try{
    localStorage.setItem(STORE_KEY, JSON.stringify(next));
  }catch{
    notifyUser('浏览器无法保存导入的数据。');
    return;
  }
  state = next;
  renderCalendar();
  notifyUser('已恢复备份。');
});

document.addEventListener('keydown', event=>{
  const dialog = document.querySelector('.dialog.show, .sheet.show');
  const modal = document.querySelector('.dialog.show') || dialog;
  if(!modal) return;
  if(event.key === 'Escape'){
    modal.querySelector('.btn-cancel, .close').click();
  }
  if(event.key === 'Tab'){
    const controls = [...modal.querySelectorAll('button, input')];
    const first = controls[0], last = controls.at(-1);
    if(!modal.contains(document.activeElement) || (event.shiftKey ? document.activeElement===first : document.activeElement===last)){
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  }
});
const dialogObserver = new MutationObserver(()=>{
  const modal = document.querySelector('.dialog.show');
  $('daySheet').inert = Boolean(modal);
  if(modal && !modal.contains(document.activeElement)) modal.querySelector('input, button').focus();
  if(!modal && $('daySheet').classList.contains('show') && !$('daySheet').contains(document.activeElement)){
    $('addTaskBtn').focus();
  }
});
for(const id of ['addDialog','delDialog']) dialogObserver.observe($(id), {attributes:true,attributeFilter:['class']});

let installation;
window.addEventListener('beforeinstallprompt', event=>{
  event.preventDefault();
  installation = event;
  $('install').hidden = false;
});
$('install').addEventListener('click', async ()=>{
  if(!installation) return;
  const prompt = installation;
  installation = undefined;
  $('install').hidden = true;
  await prompt.prompt();
});
async function enableUpdates(){
  const worker = navigator.serviceWorker;
  const button = $('checkUpdate');
  let hadController = Boolean(worker.controller);
  let updating = false;
  worker.addEventListener('controllerchange', ()=>{
    if(hadController || updating) location.reload();
    hadController = true;
  });

  const registration = await worker.register('./sw.js', {updateViaCache:'none'});
  function showUpdate(){
    if(!registration.waiting) return;
    button.textContent = '立即更新';
    button.disabled = false;
    notifyUser('新版已下载，点击「立即更新」即可切换。');
  }
  function watchInstall(){
    const installing = registration.installing;
    if(!installing) return;
    installing.addEventListener('statechange', ()=>{
      if(installing.state==='installed' && worker.controller) showUpdate();
    });
  }
  registration.addEventListener('updatefound', watchInstall);
  watchInstall();
  showUpdate();
  button.hidden = false;
  button.addEventListener('click', async ()=>{
    button.disabled = true;
    if(registration.waiting){
      updating = true;
      button.textContent = '正在切换…';
      registration.waiting.postMessage({type:'ACTIVATE_UPDATE'});
      return;
    }
    button.textContent = '正在检查…';
    try{
      await registration.update();
      const installing = registration.installing;
      if(installing && !['installed','redundant'].includes(installing.state)){
        await new Promise(resolve=>{
          installing.addEventListener('statechange', ()=>{
            if(['installed','redundant'].includes(installing.state)) resolve();
          });
        });
      }
      if(registration.waiting) showUpdate();
      else notifyUser(installing?.state==='redundant' ? '新版下载失败，请稍后重试。' : '当前已是最新版。');
    }catch{
      notifyUser('暂时无法检查更新，请联网后重试。');
    }finally{
      button.textContent = registration.waiting ? '立即更新' : '检查更新';
      button.disabled = false;
    }
  });
}

if('serviceWorker' in navigator && location.protocol !== 'file:'){
  enableUpdates().catch(()=>notifyUser('离线缓存和应用更新暂时无法启用。'));
}
