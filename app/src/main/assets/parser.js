/* Parse visible timetable cells. No requests, login fields or browser storage are accessed. */
globalThis.CourseParser = (() => {
  const digits = '一二三四五六日';
  const clean = s => String(s || '').normalize('NFKC').replace(/\u00a0/g, ' ').trim();
  function day(s) {
    const m = clean(s).match(/^(?:星期|礼拜|周)?\s*([一二三四五六日天1-7])(?:\s*[（(].*|\s*\d+[/.月-].*|\s*)$/);
    return m ? (Number(m[1]) || (m[1] === '天' ? 7 : digits.indexOf(m[1]) + 1)) : 0;
  }
  function periods(s) {
    const m = clean(s).match(/^(?:第\s*)?(\d{1,2})(?:\s*[-~～至、,]\s*(\d{1,2}))?\s*节?$/);
    if (!m) return null;
    const a = +m[1], b = +(m[2] || a);
    return 1 <= a && a <= b && b <= 24 ? [a,b] : null;
  }
  function weeks(input) {
    let s = clean(input).replace(/星期[一二三四五六日天]/g,'').replace(/[—–~～至]/g,'-')
      .replace(/[，、]/g,',').replace(/[(){}\s第周]/g,'').replace(/[,/]+$/,'');
    const mode = s.includes('单') ? 1 : s.includes('双') ? 2 : 0;
    if (s.includes('单') && s.includes('双')) return [];
    s = s.replace(/[单双]/g,'');
    if (!/^\d{1,2}(?:-\d{1,2})?(?:,\d{1,2}(?:-\d{1,2})?)*$/.test(s)) return [];
    const found = new Set();
    for (const part of s.split(',')) {
      const [a, end] = part.split('-').map(Number), b = end ?? a;
      if (a < 1 || b < a || b > 40) return [];
      for (let i=a; i<=b; i++) if (!mode || (mode===1 ? i%2===1 : i%2===0)) found.add(i);
    }
    return [...found].sort((a,b)=>a-b);
  }
  function label(list) {
    const out = [];
    for (let i=0;i<list.length;i++) {
      const a=list[i];
      while (list[i+1]===list[i]+1) i++;
      out.push(a===list[i] ? String(a) : a+'–'+list[i]);
    }
    return out.join('、');
  }
  function cellText(el) {
    const copy=el.cloneNode(true);
    copy.querySelectorAll('script,style,table,input,select,button,[hidden]').forEach(x=>x.remove());
    copy.querySelectorAll('br,hr').forEach(x=>x.replaceWith('\n'));
    copy.querySelectorAll('div,p,li').forEach(x=>x.append('\n'));
    return clean(copy.textContent);
  }
  function matrix(table) {
    const rows=Array.from(table.rows).slice(0,180), grid=[];
    rows.forEach((row,r)=>{
      const line = grid[r] ||= []; let c=0;
      for (const el of row.cells) {
        while (line[c]) c++;
        const rs=Math.min(el.rowSpan || (rows.length-r), rows.length-r);
        const cs=Math.min(el.colSpan || 1, 40-c);
        if (cs < 1) break;
        const slot={ text: cellText(el), row:r, col:c, span:rs };
        for(let v=0;v<rs;v++) for(let h=0;h<cs;h++) (grid[r+v] ||= [])[c+h]=slot;
        c+=cs;
      }
    });
    return grid;
  }
  function parseBlock(raw) {
    const fields=raw.slice(), weekText=fields.pop();
    if (!fields.length) return null;
    let rangeText=weekText;
    if (/^[(]?[单双]周?[)]?$/.test(fields.at(-1))) rangeText=fields.pop()+rangeText;
    const range=weeks(rangeText);
    if (!range.length || !fields.length) return null;
    let name=fields.shift().replace(/^(?:课程名称|课程名)\s*[:：]\s*/,''), teacher='';
    const locations=[];
    for(const p of fields) {
      if(/^(?:教师|老师|任课教师)\s*[:：]/.test(p)) teacher=p.split(/[:：]/).slice(1).join(':').trim();
      else locations.push(p.replace(/^(?:教室|地点|上课地点)\s*[:：]\s*/,''));
    }
    let room=locations.join(' / ');
    if (!room) {
      const loc=name.match(/^(.+?)\s+((?:[A-Za-z][\w-]*\d|[\u4e00-\u9fff]{1,10}(?:楼|馆|场|室))[^\s]*)$/);
      if(loc){name=loc[1];room=loc[2];}
    }
    if (!name || name.length>120 || /^[-/\d\s]+$/.test(name)) return null;
    return {name,room,teacher,weeks:range};
  }
  function addCell(t,position,records,issues) {
    if(!t || /^[-—/\s]+$/.test(t)) return;
    const fields=[];
    const tokens=clean(t).split(/[/\n|]+/).map(clean).filter(Boolean);
    for(let i=0;i<tokens.length;i++) {
      let token=tokens[i].replace(/^(?:周次|上课周数)\s*[:：]\s*/,'');
      if(!weeks(token).length) {
        const inline=token.match(/^(.+?)\s+((?:[(]?[单双]周?[)]?\s*)?(?:第\s*)?\d[\d\s,、，~～至—–()周单双-]*)$/);
        if(!inline || !weeks(inline[2]).length){fields.push(token);continue;}
        fields.push(inline[1]); token=inline[2];
      }
      if (/^[(]?[单双]周?[)]?$/.test(tokens[i+1] || '')) token+=tokens[++i];
      const course=parseBlock([...fields,token]);
      if(course){records.push({...course,...position});fields.length=0;}
      else fields.push(token);
    }
    if(fields.length) issues.push('周'+digits[position.day-1]+' 第'+position.start+'节 · '+fields.join(' / ').slice(0,110));
  }
  function parseTables(doc, live=false) {
    const records=[],issues=[];
    for(const table of doc.querySelectorAll('table')) {
      if(live && !table.getClientRects().length) continue;
      if(table.rows.length<2 || table.rows.length>180 || !/(星期|周[一二三四五六日天]|节次|课程名称|礼拜)/.test(table.textContent)) continue;
      const rows=matrix(table);
      for(let r=0;r<rows.length;r++) {
        const heads=rows[r].map(x=>x?.text || '');
        // Course lists are accepted only if weekday, periods and weeks are independent columns.
        const index=re=>heads.findIndex(s=>re.test(s));
        const n=index(/^(课程名称|课程名)$/), d=index(/^(星期|星期几|周几|上课星期)$/), p=index(/^(节次|上课节次)$/), w=index(/^(周次|上课周次|上课周数|起止周)$/);
        if([n,d,p,w].every(i=>i>=0)) {
          const loc=index(/^(教室|地点|上课地点|上课教室)$/), who=index(/^(任课教师|上课教师|教师)$/);
          for (const row of rows.slice(r+1)) {
            const get=i=>row[i]?.text || '', days=day(get(d)), slot=periods(get(p)), ws=weeks(get(w));
            if(!get(n)) continue;
            if(days && slot && ws.length) records.push({name:get(n),room:get(loc),teacher:get(who),day:days,start:slot[0],end:slot[1],weeks:ws});
            else issues.push(get(n)+' · '+[get(d),get(p),get(w)].join(' '));
          }
          break;
        }
        const dayColumns=heads.map(day);
        if(new Set(dayColumns.filter(Boolean)).size<4 || !heads.some(s=>/[一二三四五六日天]/.test(s))) continue;
        for(let rr=r+1;rr<rows.length;rr++) {
          const row=rows[rr], before=row.slice(0,dayColumns.findIndex(Boolean));
          const slot=before.map(c=>periods(c?.text)).filter(Boolean).at(-1);
          if(!slot) continue;
          for(let c=0;c<dayColumns.length;c++) {
            if(dayColumns[c] && row[c]) addCell(row[c].text,{day:dayColumns[c],start:slot[0],end:slot[1]},records,issues);
          }
        }
        break;
      }
    }
    return {records,issues};
  }
  function merge(records) {
    const groups=new Map();
    for(const r of records) {
      const key=JSON.stringify([r.name,r.room,r.teacher,r.day,r.weeks]);
      if(!groups.has(key)) groups.set(key,[]);
      groups.get(key).push(r);
    }
    const all=[];
    for(const g of groups.values()) {
      g.sort((a,b)=>a.start-b.start || a.end-b.end);
      let current;
      for(const r of g) {
        if(current && r.start<=current.end+1) current.end=Math.max(current.end,r.end);
        else {current={...r};all.push(current);}
      }
    }
    return all.sort((a,b)=>a.day-b.day || a.start-b.start || a.name.localeCompare(b.name,'zh-CN'));
  }
  function inspect(doc, live=false) {
    const records=[], issues=[], frames=[], visited=new Set();
    function visit(d,level) {
      if(!d || level>4 || visited.has(d)) return;
      visited.add(d);
      const found=parseTables(d,live);
      records.push(...found.records); issues.push(...found.issues);
      if(!live) return;
      for(const el of d.querySelectorAll('iframe,frame')) {
        if(!el.getClientRects().length) continue;
        try { if(el.contentDocument?.documentElement) {visit(el.contentDocument,level+1);continue;} } catch (_) {}
        if(el.src && /^https?:/.test(el.src)) frames.push(el.src);
      }
    }
    visit(doc,0);
    return {courses:merge(records),issues:[...new Set(issues)].slice(0,200),frames:[...new Set(frames)].slice(0,10)};
  }
  return {inspect,weeks,label};
})();
