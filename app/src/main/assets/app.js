'use strict';
const $ = id => document.getElementById(id);
const D = '一二三四五六日', KEY = 'courseweek.saved.v1', MS = 86400000;
const defaultMonday='2026-08-31';
function node(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;}
function action(text,cls,fn){const e=node('button',cls,text);e.onclick=fn;return e;}
function dateValue(s){return new Date(s+'T12:00:00');}
function ymd(date){return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');}
function isoDay(date){return (date.getDay()+6)%7+1;}
function datePlus(s,n){const d=dateValue(s);d.setDate(d.getDate()+n);return d;}
function dayDiff(a,b){return Math.round((dateValue(a)-dateValue(b))/MS);}
function pretty(d){return (d.getMonth()+1)+'月'+d.getDate()+'日';}
function validMonday(s){return /^\d{4}-\d{2}-\d{2}$/.test(s) && ymd(dateValue(s))===s && isoDay(dateValue(s))===1;}
function valid(c){return c && typeof c.name==='string' && c.name.trim() && c.name.length<=200 &&
  typeof c.room==='string' && typeof c.teacher==='string' && Number.isInteger(c.day) && c.day>=1 && c.day<=7 &&
  Number.isInteger(c.start) && Number.isInteger(c.end) && c.start>=1 && c.end<=24 && c.start<=c.end &&
  Array.isArray(c.weeks) && c.weeks.length && c.weeks.every(w=>Number.isInteger(w)&&w>=1&&w<=40);}
let saved={monday:defaultMonday,courses:[],manual:[],stamp:0};
try {
  const data=JSON.parse(localStorage.getItem(KEY));
  if(data && validMonday(data.monday) && Array.isArray(data.courses) && data.courses.every(valid)){
    const manual=Array.isArray(data.manual)?data.manual.filter(valid):[];
    saved={...data,manual};
  }
} catch(_){}
let demo=false,mode='weekly',selected=isoDay(new Date()),week=1,timeout;
const examples=[
  {name:'电力电子技术',room:'教学楼 A203',teacher:'',day:1,start:1,end:2,weeks:Array.from({length:20},(_,i)=>i+1)},
  {name:'电力系统分析',room:'教学楼 B305',teacher:'',day:1,start:5,end:6,weeks:Array.from({length:20},(_,i)=>i+1)},
  {name:'电机与拖动实验',room:'电机实验室',teacher:'',day:3,start:3,end:4,weeks:[1,3,5,7,9,11,13,15,17,19]},
  {name:'自动控制原理',room:'教学楼 A310',teacher:'',day:5,start:1,end:2,weeks:Array.from({length:20},(_,i)=>i+1)}
];
function currentWeek(){return Math.floor(dayDiff(ymd(new Date()),saved.monday)/7)+1;}
function clamp(v){return Math.max(1,Math.min(40,v));}
week=clamp(currentWeek());
function notify(text){
  clearTimeout(timeout);
  $('notice').classList.remove('on');$('sheetNotice').classList.remove('on');
  const area=$('sheet').open?$('sheetNotice'):$('notice');
  area.textContent=text;area.classList.add('on');timeout=setTimeout(()=>area.classList.remove('on'),3000);
}
function persist(value){try{localStorage.setItem(KEY,JSON.stringify(value));saved=value;return true;}catch(_){notify('手机存储写入失败，请检查可用空间。');return false;}}
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
let pageMotion, glowMotion, sheetMotion;
function animatePage(direction=1){
  if(reducedMotion.matches || !$('home').animate)return;
  pageMotion?.cancel();glowMotion?.cancel();
  pageMotion=$('agenda').animate([
    {opacity:.25,transform:'translateX('+(direction*18)+'px) scale(.985)',filter:'blur(5px)'},
    {opacity:1,transform:'none',filter:'blur(0)'}
  ],{duration:330,easing:'cubic-bezier(.22,.8,.24,1)'});
  glowMotion=$('sceneGlow').animate([
    {opacity:0},{opacity:1,offset:.3},{opacity:0}
  ],{duration:430,easing:'ease-out'});
}
function sheet(title){
  const dialog=$('sheet'),body=$('sheetContent');
  $('sheetTitle').textContent=title;
  $('sheetNotice').classList.remove('on');
  body.replaceChildren();
  const alreadyOpen=dialog.open;
  if(!alreadyOpen)dialog.showModal();
  dialog.scrollTop=0;
  if(!reducedMotion.matches && dialog.animate){
    sheetMotion?.cancel();
    sheetMotion=(alreadyOpen?body:dialog).animate([
      {opacity:.4,transform:'translateY('+(alreadyOpen?10:36)+'px)'},
      {opacity:1,transform:'none'}
    ],{duration:270,easing:'cubic-bezier(.22,.8,.24,1)'});
  }
  return body;
}
function close(){if($('sheet').open)$('sheet').close();}
function courseText(c){return '周'+D[c.day-1]+' · 第 '+c.start+(c.end===c.start?'':'–'+c.end)+' 节';}
function periodText(c){
  const a=c.weeks;
  if(a.length>=3 && a.slice(1).every((w,i)=>w===a[i]+2))
    return '第 '+a[0]+'–'+a[a.length-1]+' 周（'+(a[0]%2?'单':'双')+'周）';
  return '第 '+CourseParser.label(a)+' 周';
}
// 常州大学教务处《上课时间节次表》2025-08-28，自 25-26-1 学期起执行。
const bells=['08:00 08:40','08:45 09:25','09:45 10:25','10:35 11:15','11:20 12:00','13:30 14:10','14:15 14:55','15:15 15:55','16:00 16:40','18:30 19:10','19:15 19:55','20:05 20:45'].map(x=>x.split(' '));
function clockRange(c){return bells[c.start-1] && bells[c.end-1] ? bells[c.start-1][0]+'–'+bells[c.end-1][1] : '时间待确认';}
function showCourse(c){
  const body=sheet(c.name);
  for(const text of [clockRange(c),courseText(c),periodText(c),c.room||'教室待定',c.teacher && '授课教师 '+c.teacher])if(text)body.append(node('p','detail',text));
  if(!demo && saved.manual.includes(c)){
    body.append(action('编辑课程','primary full',()=>manualEditor(c)),action('删除课程','line full',()=>{
      const confirm=sheet('删除这门自定义课程？');
      confirm.append(node('p','detail',c.name),action('确认删除','danger full',()=>{
        if(persist({...saved,manual:saved.manual.filter(item=>item!==c)})){close();render();notify('已删除课程');}
      }),action('取消','line full',()=>showCourse(c)));
    }));
  }
}
function manualEditor(existing){
  const body=sheet(existing?'编辑课程':'添加课程'),form=node('form','editor');
  const field=(label,input)=>{
    const wrap=node('label','field',label);wrap.append(input);form.append(wrap);
    return input;
  };
  const textField=(label,value,maxLength,placeholder='')=>{
    const input=node('input');input.value=value;input.maxLength=maxLength;input.placeholder=placeholder;
    return field(label,input);
  };
  const name=textField('课程名称',existing?.name||'',200);name.required=true;
  const day=field('星期',node('select'));
  day.setAttribute('aria-label','星期');
  Array.from(D,(letter,i)=>{const opt=node('option','','周'+letter);opt.value=i+1;day.append(opt);});
  day.value=existing?.day||selected;
  const period=(label,value)=>{
    const input=node('input');input.type='number';input.min=1;input.max=24;input.step=1;input.required=true;input.value=value;
    return field(label,input);
  };
  const start=period('开始节次',existing?.start||1),end=period('结束节次',existing?.end||1);
  const weeks=textField('上课周次',existing?.weeks.join(',')||String(clamp(week)),160,'例如 1-16 或 1-16双周');
  weeks.required=true;
  form.append(node('p','help','可填 1–40 周，支持 1-16、1,3,5 和 1-16双周。'));
  const room=textField('教室（选填）',existing?.room||'',150),teacher=textField('教师（选填）',existing?.teacher||'',150);
  let mondayInput;
  if(!saved.courses.length && !saved.manual.length){
    const [label,input]=dateField(saved.monday);
    form.append(label);
    mondayInput=input;
  }
  const submit=node('button','primary full','保存课程');submit.type='submit';
  form.append(submit);body.append(form);
  form.onsubmit=event=>{
    event.preventDefault();
    const course={name:name.value.trim(),room:room.value.trim(),teacher:teacher.value.trim(),
      day:Number(day.value),start:start.valueAsNumber,end:end.valueAsNumber,weeks:CourseParser.weeks(weeks.value)};
    const monday=mondayInput?mondayInput.value:saved.monday;
    if(!name.value.trim()){notify('请输入课程名称');name.focus();return;}
    if(course.start>course.end){notify('结束节次不能早于开始节次');end.focus();return;}
    if(!course.weeks.length){notify('请输入有效的上课周次');weeks.focus();return;}
    if(!validMonday(monday)){notify('第 1 教学周日期必须是周一');return;}
    if(!valid(course))return;
    const manual=existing?saved.manual.map(item=>item===existing?course:item):[...saved.manual,course];
    if(!persist({...saved,monday,manual}))return;
    demo=false;selected=course.day;
    if(!course.weeks.includes(week))week=course.weeks[0];
    close();render();animatePage();notify('课程已保存');
  };
}
function card(c){
  const el=action('','meeting',()=>showCourse(c));
  el.append(node('b','clock',clockRange(c)),node('span','period','第 '+c.start+(c.start===c.end?'':'–'+c.end)+' 节'),node('strong','subject',c.name),node('span','room','教室 · '+(c.room||'待定')));
  return el;
}
function selectedDate(){return ymd(datePlus(saved.monday,(week-1)*7+selected-1));}
function taskKey(){return 'courseweek.tasks.'+selectedDate();}
function dayTasks(){try{return JSON.parse(localStorage.getItem(taskKey()))||[];}catch(_){return [];}}
function saveTasks(list){
  try{localStorage.setItem(taskKey(),JSON.stringify(list));renderTasks();return true;}
  catch(_){notify('待办保存失败，请检查可用空间');return false;}
}
let taskDate='';
function renderTasks(){
  const date=selectedDate();
  if(taskDate!==date){$('taskText').value='';taskDate=date;}
  $('tasks').hidden=mode==='weekly'||demo;
  if($('tasks').hidden)return;
  const list=dayTasks(), area=$('taskList');area.replaceChildren();
  $('taskTitle').textContent=date===ymd(new Date())?'今日待办':'当日待办';
  $('taskCount').textContent=list.length?'已完成 '+list.filter(t=>t.done).length+' / '+list.length:'';
  list.forEach((t,index)=>{
    const row=node('div','taskrow'),label=node('label'),box=node('input');box.type='checkbox';box.checked=t.done;
    box.onchange=()=>{if(!saveTasks(list.map((v,i)=>i===index?{...v,done:box.checked}:v)))box.checked=t.done;};
    label.append(box,node('span',t.done?'finished':'',t.text));
    const remove=action('×','remove',()=>saveTasks(list.filter((_,i)=>i!==index)));remove.setAttribute('aria-label','删除待办 '+t.text);
    row.append(label,remove);area.append(row);
  });
}
$('addTask').onsubmit=e=>{e.preventDefault();const input=$('taskText'),text=input.value.trim();if(!text){input.focus();return;}
  if(saveTasks([...dayTasks(),{text,done:false}]))input.value='';
};
function weekGrid(courses){
  const wrap=node('div','gridwrap'), table=node('table','weekgrid'), header=table.createTHead().insertRow();
  table.setAttribute('aria-label','第 '+week+' 教学周课表');
  const first=node('th','timeHeader','节次');first.scope='col';header.append(first);
  const today=ymd(new Date());
  for(let day=1;day<=7;day++){
    const date=datePlus(saved.monday,(week-1)*7+day-1), isToday=ymd(date)===today;
    const th=node('th',isToday?'todayColumn':'');th.scope='col';
    const button=action('周'+D[day-1],'day',()=>{
      selected=day;mode='daily';render();animatePage();
    });
    button.setAttribute('aria-label',pretty(date)+' 周'+D[day-1]+'的课程');
    if(isToday)button.setAttribute('aria-current','date');
    button.append(node('b','',date.getDate()));th.append(button);header.append(th);
  }
  const body=table.createTBody(),limit=Math.max(9,...courses.map(c=>c.end));
  table.style.setProperty('--visible-rows',Math.min(limit,12));
  const remaining=Array(8).fill(0);
  function activeAt(day,period){return courses.filter(c=>c.day===day && c.start<=period && c.end>=period);}
  for(let period=1;period<=limit;period++){
    const row=body.insertRow(), head=node('th','timeSlot');head.scope='row';
    head.append(node('b','',period));
    for(const time of bells[period-1]||[])head.append(node('span','',time));
    row.append(head);
    for(let d=1;d<=7;d++){
      if(remaining[d]>=period)continue;
      const entries=activeAt(d,period), td=row.insertCell();
      if(!entries.length)continue;
      if(entries.length>1)td.classList.add('overlap');
      let until=period;
      while(until<limit){const next=activeAt(d,until+1);if(next.length!==entries.length || next.some((c,i)=>c!==entries[i]))break;until++;}
      remaining[d]=until;td.rowSpan=until-period+1;
      for(const course of entries){
        const button=action('','gridcourse tone'+((course.name.codePointAt(0)+course.name.length)%4),()=>showCourse(course));
        button.append(node('strong','',course.name));
        if(course.room)button.append(node('small','',course.room));
        td.append(button);
      }
    }
  }
  wrap.append(table);return wrap;
}
function render(){
  const dayDate=datePlus(saved.monday,(week-1)*7+selected-1);
  $('prev').disabled=week<=1;$('next').disabled=week>=40;
  const weekly=mode==='weekly';
  const today=selectedDate()===ymd(new Date()), prefix=today?'今天':'当天';
  $('daily').classList.toggle('on',!weekly&&today);$('weekly').classList.toggle('on',weekly);
  $('daily').setAttribute('aria-pressed',String(!weekly&&today));$('weekly').setAttribute('aria-pressed',String(weekly));
  $('browse').hidden=!weekly;
  const list=$('agenda');list.replaceChildren();
  const data=demo?examples:[...saved.courses,...saved.manual];
  const count=data.filter(c=>c.day===selected && c.weeks.includes(week)).length;
  $('scheduleTitle').textContent=(demo?'示例 · ':'')+(weekly?'第 '+week+' 教学周':count?prefix+'有 '+count+' 堂课':prefix+'没课');
  $('scheduleDate').textContent=weekly
    ? pretty(datePlus(saved.monday,(week-1)*7))+' – '+pretty(datePlus(saved.monday,(week-1)*7+6))
    : pretty(dayDate)+' · 星期'+D[selected-1]+(week>=1&&week<=40?' · 第 '+week+' 周':' · 学期外');
  const shown=data.filter(c=>c.weeks.includes(week) && (weekly || c.day===selected)).sort((a,b)=>a.day-b.day || a.start-b.start);
  if(!data.length){
    const box=node('div','empty');box.append(node('strong','','还没有课程'),node('p','','可手动添加，也可以导入学校课表。'),action('导入课表','firstimport',importMenu),action('查看示例','',()=>{demo=true;week=1;selected=1;render();animatePage();}));list.append(box);
  } else {
    if(!shown.length){const el=node('div','empty');el.append(node('strong','',weekly?'这一周没有课程安排':'这一天没有课程安排'));list.append(el);}
    if(!weekly)for(const c of shown)list.append(card(c));
  }
  if(weekly)list.append(weekGrid(shown));
  renderTasks();
}
function option(label,detail,fn){const b=action(label,'option',fn);b.append(node('small','',detail));return b;}
function portal(entry){if(window.CourseApp){close();CourseApp.openSchool(entry);}else notify('请在安卓 App 内连接教务系统。');}
function importMenu(){
  const b=sheet('导入学校课表');b.append(node('p','help','登录后进入「教务管理系统」，打开个人学期课表。出现识别数量后，点「核对课表」。'));
  b.append(option('一网通办','学校统一身份认证入口',()=>portal('sso')),option('学校 WebVPN','校外访问时，从这里进入一网通办',()=>portal('vpn')),option('校园网直达','你提供的 219.230.159.132 入口（HTTP）',()=>portal('ip')));
  b.append(node('p','note','需要输入密码时，建议使用学校的 HTTPS 统一认证页。'));
  b.append(option('导入已保存的课表网页','选择含完整课表的 .html 或 .htm 文件',()=>{if(window.CourseApp)CourseApp.pickFile();else{const f=node('input');f.type='file';f.accept='.htm,.html';f.onchange=async()=>{if(f.files[0])importHTML(await f.files[0].text());};f.click();}}));
}
function dateField(value){
  const box=node('label','field','第 1 教学周的周一');const input=node('input');input.type='date';input.value=value;box.append(input);return [box,input];
}
const DEFAULT_COLOR='#eaf3ed', COLOR_KEY='courseweek.background.color';
function applyColor(color){
  document.documentElement.style.setProperty('--wall-color',color);
}
function savedColor(){
  try {return localStorage.getItem(COLOR_KEY)||DEFAULT_COLOR;}catch(_){return DEFAULT_COLOR;}
}
function wallpaperChanged(revision){
  const image=$('wallpaper');
  image.hidden=!revision;
  if(revision)image.src='wallpaper.jpg?v='+encodeURIComponent(revision);
  else image.removeAttribute('src');
}
function appearance(){
  const body=sheet('课表背景'),color=node('input');color.type='color';color.value=savedColor();
  const label=node('label','field swatch','背景颜色');label.append(color);
  color.oninput=()=>{
    try {localStorage.setItem(COLOR_KEY,color.value);applyColor(color.value);}
    catch(_){notify('背景颜色保存失败');}
  };
  body.append(option('从相册选图','将照片用作课表背景',()=>window.CourseApp?.pickWallpaper()),label,
    action('移除背景图片','line full',()=>window.CourseApp?.clearWallpaper()),
    action('恢复默认颜色','line full',()=>{color.value=DEFAULT_COLOR;color.oninput();}));
}
function settings(){
  const b=sheet('设置'), [field,input]=dateField(saved.monday);
  b.append(option('从教务系统导入',saved.stamp?'最近导入 '+new Date(saved.stamp).toLocaleString('zh-CN'):'导入个人学期课表',importMenu));
  b.append(option('课表背景','自定义图片和颜色',appearance));
  b.append(option('检查更新','当前版本 '+(window.CourseApp?.versionName()||'1.4'),()=>{if(window.CourseApp)CourseApp.checkUpdate();else notify('请在安卓 App 内检查更新');}));
  b.append(field,node('p','help','根据开学周的周一计算当前教学周。换学期时可以修改。'));
  b.append(action('保存设置','primary full',()=>{if(!validMonday(input.value)){notify('请选择星期一');return;}if(persist({...saved,monday:input.value})){week=mode==='weekly'?clamp(currentWeek()):currentWeek();selected=isoDay(new Date());close();render();}}));
  if(demo)b.append(action('退出示例','line full',()=>{demo=false;mode='weekly';week=clamp(currentWeek());selected=isoDay(new Date());close();render();}));
}
function reviewImported(raw,fromPortal=false){
  let result;try{result=JSON.parse(raw);}catch(_){notify('无法读取识别结果');return;}
  const items=(Array.isArray(result.courses)?result.courses:[]).filter(valid);
  const problems=(Array.isArray(result.issues)?result.issues:[]).filter(x=>typeof x==='string');
  const b=sheet(items.length?'核对课表':'当前页面未识别到课表');
  if(!items.length){
    b.append(node('p','help','请确认选择的是完整学期课表，表格应包含星期、节次及周次。已导入的课程会保留。'));
    if(problems.length)b.append(node('p','warn','未识别的内容 · '+problems.slice(0,3).join('；')));
    b.append(action('重新选择入口','line full',importMenu));return;
  }
  b.append(node('p','help','识别到 '+new Set(items.map(c=>c.name)).size+' 门课，共 '+items.length+' 个上课安排。请核对教室、节次和单双周。'));
  const [field,input]=dateField(saved.monday);b.append(field);
  if(saved.courses.length)b.append(node('p','warn','保存后，本次导入将替换上次导入的课程。手动添加的课程会保留。'));
  let ack;
  if(problems.length){
    const details=node('details');details.append(node('summary','','有 '+problems.length+' 项未识别，点此查看'));
    problems.forEach(p=>details.append(node('p','note',p)));b.append(details);
    const wrap=node('label','check');ack=node('input');ack.type='checkbox';wrap.append(ack,document.createTextNode('我已核对遗漏项，只保存已识别的安排'));b.append(wrap);
  }
  for(const c of items){const x=node('div','reviewItem');x.append(node('b','',c.name),node('p','',courseText(c)+' · '+(c.room||'教室待定')),node('p','',periodText(c)));b.append(x);}
  const save=action('保存到我的课表','primary full',()=>{if(!validMonday(input.value)){notify('请选择第 1 周的星期一');return;}if(ack&&!ack.checked)return;
    if(!persist({...saved,monday:input.value,courses:items,stamp:Date.now()}))return;
    demo=false;selected=isoDay(new Date());week=clamp(currentWeek());mode='weekly';close();render();notify('课表已保存，可以离线查看。');
  });
  if(ack){save.disabled=true;ack.onchange=()=>save.disabled=!ack.checked;}
  b.append(save);if(fromPortal)b.append(action('返回学校网页','line full',()=>portal('resume')));
}
function importHTML(raw){
  const doc=new DOMParser().parseFromString(raw,'text/html');
  reviewImported(JSON.stringify(CourseParser.inspect(doc)));
}
function backInApp(){
  if($('sheet').open){close();return true;}
  if(demo||mode==='daily'){
    if(demo){demo=false;week=clamp(currentWeek());selected=isoDay(new Date());}
    mode='weekly';week=clamp(week);render();animatePage();return true;
  }
  return false;
}
Object.assign(window,{importHTML,reviewImported,backInApp,wallpaperChanged});
$('close').onclick=close;$('settings').onclick=settings;
$('addCourse').onclick=()=>manualEditor();
$('daily').onclick=()=>{week=currentWeek();selected=isoDay(new Date());mode='daily';render();animatePage(-1);};
$('weekly').onclick=()=>{mode='weekly';week=clamp(week);render();animatePage();};
$('prev').onclick=()=>{week=clamp(week-1);render();animatePage(-1);};$('next').onclick=()=>{week=clamp(week+1);render();animatePage();};
let lastDay=ymd(new Date());
function refreshDate(){
  const today=ymd(new Date());
  if(today===lastDay)return;
  const previousWeek=Math.floor(dayDiff(lastDay,saved.monday)/7)+1;
  if(!demo && (mode==='weekly'?week===clamp(previousWeek):selectedDate()===lastDay)){
    selected=isoDay(new Date());week=mode==='weekly'?clamp(currentWeek()):currentWeek();
  }
  lastDay=today;render();
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshDate();});
setInterval(refreshDate,30000);
$('wallpaper').onerror=()=>$('wallpaper').hidden=true;
applyColor(savedColor());
wallpaperChanged(window.CourseApp?.wallpaperRevision());
const welcome=$('welcome');
welcome.addEventListener('animationend',event=>{if(event.target===welcome)welcome.hidden=true;});
render();
