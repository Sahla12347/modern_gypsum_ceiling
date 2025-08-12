/* script.js
   Handles planner and dashboard. Implements:
   - dd/mm/yyyy inputs stored as ISO
   - Gantt timeline in planner
   - Dashboard timelines per gypsum/paint team (auto-scale)
   - Teams management, Other option, add/delete teams
   - Progress bars for gypsum/paint teams (numbers inside)
*/

/* Storage keys */
const STORAGE_PROJECTS = 'modern_gypsum_projects_v2';
const STORAGE_TEAMS = 'modern_gypsum_teams_v2';

/* debounce */
function debounce(fn, delay=300) {
  let t;
  return function(...args) {
    clearTimeout(t);
    t = setTimeout(() => fn.apply(this, args), delay);
  };
}

/* Data helpers */
function loadProjects() {
  try {
    const raw = localStorage.getItem(STORAGE_PROJECTS);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch (e) {
    console.error('loadProjects parse failed', e);
    return [];
  }
}
function saveProjects(projects) {
  localStorage.setItem(STORAGE_PROJECTS, JSON.stringify(projects));
}

function loadTeams() {
  try {
    const raw = localStorage.getItem(STORAGE_TEAMS);
    if (!raw) return defaultTeams();
    return JSON.parse(raw);
  } catch (e) {
    console.error('loadTeams parse failed', e);
    return defaultTeams();
  }
}
function saveTeams(teams) {
  localStorage.setItem(STORAGE_TEAMS, JSON.stringify(teams));
}

function defaultTeams() {
  return ['Gypsum Team', 'Paint Team', 'AC', 'Wiring', 'Plumbing', 'Other'];
}

function makeDefaultProject() {
  return {
    id: UUID(),
    name: 'Default Modern Gypsum Project',
    areas: [
      {
        id: UUID(),
        name: 'Living Room Ceiling',
        tasks: [
          { id: UUID(), team: 'Gypsum Team', startDate: isoFromDDMMYYYY('01/08/2025'), endDate: isoFromDDMMYYYY('05/08/2025'), notes:'Prep & base', completed:false },
          { id: UUID(), team: 'Paint Team', startDate: isoFromDDMMYYYY('07/08/2025'), endDate: isoFromDDMMYYYY('10/08/2025'), notes:'Primer & finish', completed:false }
        ]
      }
    ]
  };
}

function ensureInitialData() {
  let projects = loadProjects();
  if (!projects || projects.length === 0) {
    projects = [makeDefaultProject()];
    saveProjects(projects);
  }
  let teams = loadTeams();
  if (!teams || teams.length === 0) {
    teams = defaultTeams();
    saveTeams(teams);
  }
  return { projects, teams };
}

/* Planner logic */
function runPlannerPage() {
  const projectSelect = document.getElementById('project-select');
  const newProjectBtn = document.getElementById('new-project');
  const deleteProjectBtn = document.getElementById('delete-project');
  const projectTitleEl = document.getElementById('project-title');
  const projectSubEl = document.getElementById('project-sub');
  const addAreaBtn = document.getElementById('add-area');
  const areasContainer = document.getElementById('areas-container');
  const viewButtons = document.querySelectorAll('.view-btn');
  const viewOutput = document.getElementById('view-output');
  const downloadBtn = document.getElementById('download-page');

  let { projects, teams } = ensureInitialData();
  let currentProjectId = projects[0].id;
  const debSave = debounce(() => { saveProjects(projects); }, 400);

  function renderProjectSelect() {
    projectSelect.innerHTML = '';
    projects.forEach(p => {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = p.name;
      if (p.id === currentProjectId) opt.selected = true;
      projectSelect.appendChild(opt);
    });
  }

  function findProject() { return projects.find(p => p.id === currentProjectId); }
  function countTasks(project) { let c=0; (project.areas||[]).forEach(a=>c+=(a.tasks||[]).length); return c; }

  function renderAreas() {
    const project = findProject();
    if (!project) return;
    projectTitleEl.textContent = project.name;
    projectSubEl.textContent = `${project.areas.length} area(s) • ${countTasks(project)} task(s)`;

    areasContainer.innerHTML = '';
    (project.areas||[]).forEach(area => {
      const areaEl = document.createElement('div'); areaEl.className='area'; areaEl.dataset.areaId = area.id;
      const header = document.createElement('div'); header.className='area-header';
      const left = document.createElement('div'); left.className='area-title';
      const areaInput = document.createElement('input'); areaInput.type='text'; areaInput.value=area.name||''; areaInput.placeholder='Area name...';
      areaInput.addEventListener('input', e=> { area.name = e.target.value; debSave(); renderGanttView(); });
      left.appendChild(areaInput); header.appendChild(left);

      const rightBtns = document.createElement('div'); rightBtns.className='btn-group';
      const addTaskBtn = document.createElement('button'); addTaskBtn.className='btn'; addTaskBtn.textContent='Add New Task';
      addTaskBtn.addEventListener('click', ()=> { area.tasks = area.tasks || []; area.tasks.push({ id: UUID(), team: 'Gypsum Team', startDate:'', endDate:'', notes:'', completed:false }); debSave(); renderAreas(); renderActiveView(); });
      const delAreaBtn = document.createElement('button'); delAreaBtn.className='btn danger'; delAreaBtn.textContent='Delete Area';
      delAreaBtn.addEventListener('click', ()=> { if(!confirm(`Delete area "${area.name}"?`)) return; const idx = project.areas.findIndex(a=>a.id===area.id); if(idx>=0) project.areas.splice(idx,1); debSave(); renderAreas(); renderActiveView(); });
      rightBtns.appendChild(addTaskBtn); rightBtns.appendChild(delAreaBtn); header.appendChild(rightBtns);

      areaEl.appendChild(header);

      const tasksWrap = document.createElement('div'); tasksWrap.className='tasks';
      (area.tasks||[]).forEach(task => {
        const row = document.createElement('div'); row.className='task-row'; row.dataset.taskId = task.id;

        const teamContainer = document.createElement('div'); teamContainer.style.display='flex'; teamContainer.style.gap='6px'; teamContainer.style.alignItems='center';
        const teamSelect = document.createElement('select'); teamSelect.className='team-select';
        refreshTeamOptions(teamSelect, task.team);
        teamSelect.addEventListener('change', (e) => {
          const val = e.target.value;
          if (val === 'Other') {
            const input = document.createElement('input'); input.type='text'; input.placeholder='Custom team name...'; input.value='';
            input.addEventListener('blur', ()=>{ const name = input.value.trim(); if(!name) { task.team='Gypsum Team'; } else { if(!teams.includes(name)){ teams.push(name); saveTeams(teams); } task.team = name; } debSave(); renderAreas(); renderActiveView(); });
            teamContainer.replaceChild(input, teamSelect); setTimeout(()=>input.focus(),50); return;
          } else {
            task.team = val; if(!teams.includes(val)){ teams.push(val); saveTeams(teams); } debSave(); renderActiveView();
          }
        });
        teamContainer.appendChild(teamSelect);

        const startInput = document.createElement('input'); startInput.type='text'; startInput.placeholder='dd/mm/yyyy'; startInput.value = task.startDate ? ddmmFromISO(task.startDate) : '';
        startInput.addEventListener('change', (e)=> { const iso = isoFromDDMMYYYY(e.target.value); if(!iso){ task.startDate=''; e.target.classList.add('invalid'); } else { task.startDate = iso; e.target.classList.remove('invalid'); } debSave(); renderActiveView(); });

        const endInput = document.createElement('input'); endInput.type='text'; endInput.placeholder='dd/mm/yyyy'; endInput.value = task.endDate ? ddmmFromISO(task.endDate) : '';
        endInput.addEventListener('change', (e)=> { const iso = isoFromDDMMYYYY(e.target.value); if(!iso){ task.endDate=''; e.target.classList.add('invalid'); } else { task.endDate = iso; e.target.classList.remove('invalid'); } debSave(); renderActiveView(); });

        const notesInput = document.createElement('input'); notesInput.type='text'; notesInput.placeholder='Notes (optional)'; notesInput.value = task.notes || ''; notesInput.addEventListener('input', e=> { task.notes = e.target.value; debSave(); });

        const actions = document.createElement('div'); actions.style.display='flex'; actions.style.gap='8px'; actions.style.alignItems='center';
        const compLabel = document.createElement('label'); compLabel.style.display='flex'; compLabel.style.alignItems='center'; compLabel.style.gap='6px';
        const compCheck = document.createElement('input'); compCheck.type='checkbox'; compCheck.checked = !!task.completed; compCheck.addEventListener('change', (e)=> { task.completed = !!e.target.checked; debSave(); renderActiveView(); });
        const compText = document.createElement('span'); compText.className='small muted'; compText.textContent='Done'; compLabel.appendChild(compCheck); compLabel.appendChild(compText);
        const deleteTaskBtn = document.createElement('button'); deleteTaskBtn.className='task-delete'; deleteTaskBtn.textContent='Delete'; deleteTaskBtn.addEventListener('click', ()=>{ if(!confirm('Delete this task?')) return; const idx=(area.tasks||[]).findIndex(t=>t.id===task.id); if(idx>=0) area.tasks.splice(idx,1); debSave(); renderAreas(); renderActiveView(); });
        actions.appendChild(compLabel); actions.appendChild(deleteTaskBtn);

        row.appendChild(teamContainer); row.appendChild(startInput); row.appendChild(endInput); row.appendChild(notesInput); row.appendChild(actions);
        tasksWrap.appendChild(row);
      });

      areaEl.appendChild(tasksWrap);
      areasContainer.appendChild(areaEl);
    });
  }

  function refreshTeamOptions(selectEl, selected) {
    selectEl.innerHTML = '';
    teams = loadTeams();
    const ordered = [...teams];
    ordered.sort((a,b)=> {
      if(/^Gypsum/i.test(a)) return -1;
      if(/^Gypsum/i.test(b)) return 1;
      if(/^Paint/i.test(a)) return -1;
      if(/^Paint/i.test(b)) return 1;
      return a.localeCompare(b);
    });
    ordered.forEach(t=> { const o=document.createElement('option'); o.value=t; o.textContent=t; if(t===selected) o.selected=true; selectEl.appendChild(o); });
    if(!ordered.includes('Other')) { const o=document.createElement('option'); o.value='Other'; o.textContent='Other'; selectEl.appendChild(o); }
    if(selected && !ordered.includes(selected)) { const custom = document.createElement('option'); custom.value=selected; custom.textContent=selected; custom.selected=true; selectEl.insertBefore(custom, selectEl.lastChild); }
  }

  /* Gantt view */
  function renderGanttView() {
    const project = findProject();
    viewOutput.innerHTML = '';
    const container = document.createElement('div'); container.className='gantt';
    const head = document.createElement('div'); head.className='gantt-head';
    const title = document.createElement('div'); title.innerHTML = `<strong>${project.name}</strong>`; head.appendChild(title);

    const teamFilter = document.createElement('select'); teamFilter.className='select';
    const allOpt = document.createElement('option'); allOpt.value='__all'; allOpt.textContent='All teams'; teamFilter.appendChild(allOpt);
    const distinctTeams = Array.from(new Set(collectProjectTeams(project)));
    distinctTeams.forEach(t=>{ const o=document.createElement('option'); o.value=t; o.textContent=t; teamFilter.appendChild(o); });
    teamFilter.addEventListener('change', ()=> drawGanttGrid(teamFilter.value));
    head.appendChild(teamFilter);
    container.appendChild(head);

    const timeline = document.createElement('div'); timeline.className='gantt-timeline';
    const grid = document.createElement('div'); grid.className='gantt-grid'; timeline.appendChild(grid); container.appendChild(timeline);
    viewOutput.appendChild(container);
    drawGanttGrid('__all');

    function collectAllTasks() {
      const rows = [];
      (project.areas||[]).forEach(area => (area.tasks||[]).forEach(task => rows.push(Object.assign({},task,{areaName:area.name}))));
      return rows;
    }

    function collectProjectTeams(proj) { const set=new Set(); (proj.areas||[]).forEach(a => (a.tasks||[]).forEach(t=>set.add(t.team||'Other'))); return Array.from(set); }

    function drawGanttGrid(filterTeam) {
      grid.innerHTML='';
      const tasks = collectAllTasks().filter(t => { if(filterTeam==='__all') return true; return t.team === filterTeam; });
      const withDates = tasks.filter(t=>t.startDate||t.endDate);
      if(withDates.length===0){ grid.innerHTML = '<div class="muted small center" style="padding:20px">No dated tasks to show in Gantt.</div>'; return; }

      const starts = withDates.map(t=> t.startDate? new Date(t.startDate): null).filter(Boolean);
      const ends = withDates.map(t=> t.endDate? new Date(t.endDate): null).filter(Boolean);
      const minStart = starts.length? new Date(Math.min(...starts.map(d=>d.getTime()))): new Date();
      const maxEnd = ends.length? new Date(Math.max(...ends.map(d=>d.getTime()))): new Date(minStart.getTime()+7*24*3600*1000);
      if(maxEnd.getTime()===minStart.getTime()) maxEnd.setDate(maxEnd.getDate()+3);
      const rangeDays = Math.ceil((maxEnd.getTime()-minStart.getTime())/(24*3600*1000))+1;
      const dayWidth = Math.max(12, Math.min(32, Math.floor(900 / rangeDays)));
      const totalWidth = dayWidth * rangeDays;
      grid.style.minWidth = (Math.max(totalWidth,800)) + 'px';

      const ticks = document.createElement('div'); ticks.style.display='flex'; ticks.style.gap='0'; ticks.style.marginBottom='8px';
      for(let i=0;i<rangeDays;i++){ const d=new Date(minStart.getTime()+i*24*3600*1000); const tick=document.createElement('div'); tick.style.minWidth=dayWidth+'px'; tick.style.textAlign='center'; tick.style.fontSize='11px'; tick.style.color='var(--muted)'; tick.textContent = ddmmFromISO(d); ticks.appendChild(tick); }
      grid.appendChild(ticks);

      tasks.forEach(t => {
        const rowWrap = document.createElement('div'); rowWrap.className='gantt-row';
        const label = document.createElement('div'); label.className='gantt-label';
        label.innerHTML = `${t.team}<div class="small muted">${t.areaName || ''}${t.notes? ' • '+t.notes:''}${t.completed? ' • ✓':''}</div>`;
        const barWrap = document.createElement('div'); barWrap.className='gantt-bar-wrap';

        if(t.startDate || t.endDate){
          const s = t.startDate? new Date(t.startDate): minStart;
          const e = t.endDate? new Date(t.endDate): s;
          const offsetDays = Math.round((s.getTime()-minStart.getTime())/(24*3600*1000));
          const lengthDays = Math.max(1, Math.round((e.getTime()-s.getTime())/(24*3600*1000))+1);
          const left = (offsetDays * dayWidth);
          const width = (lengthDays * dayWidth);

          const bar = document.createElement('div'); bar.className='gantt-bar'; bar.style.left = left+'px'; bar.style.width = width+'px';
          const color = teamColorForName(t.team); bar.style.background = color; bar.style.borderColor = shadeColor(color, -8);
          bar.textContent = (t.completed ? '✓ ' : '') + (t.team + ' • ' + (t.areaName||''));
          bar.title = `${t.team} • ${t.areaName||''}\n${ddmmFromISO(t.startDate)} → ${ddmmFromISO(t.endDate)}\n${t.notes || ''}`;
          barWrap.appendChild(bar);
        }

        rowWrap.appendChild(label); rowWrap.appendChild(barWrap); grid.appendChild(rowWrap);
      });
    }
  }

  /* Calendar view (planner unchanged monthly style but highlighting tasks) */
  function renderCalendarView() {
    const project = findProject();
    viewOutput.innerHTML='';
    const wrapper = document.createElement('div'); wrapper.className='calendars-grid';
    const now = new Date(); const year = now.getFullYear(); const month = now.getMonth();
    const first = new Date(year,month,1); const last = new Date(year,month+1,0); const startWeekday = first.getDay(); const totalDays = last.getDate();
    const cal = document.createElement('div'); cal.className='calendar'; const title = document.createElement('h3'); title.textContent = `${project.name} — ${first.toLocaleString(undefined,{month:'long'})} ${year}`; cal.appendChild(title);
    const weekdays = document.createElement('div'); weekdays.className='weekdays'; ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].forEach(d=>{ const el=document.createElement('div'); el.textContent=d; weekdays.appendChild(el); }); cal.appendChild(weekdays);
    const daysGrid = document.createElement('div'); daysGrid.className='days';
    for(let i=0;i<startWeekday;i++){ const e=document.createElement('div'); e.className='day'; daysGrid.appendChild(e); }
    const allTasks = []; (project.areas||[]).forEach(a=> (a.tasks||[]).forEach(t=> allTasks.push(Object.assign({},t,{areaName:a.name}))));
    for(let d=1;d<=totalDays;d++){
      const dayEl = document.createElement('div'); dayEl.className='day';
      const dayISO = isoFromDDMMYYYY(ddmmFromISO(new Date(year,month,d)));
      dayEl.dataset.date = dayISO;
      const num = document.createElement('div'); num.className='date-num'; num.textContent = d; dayEl.appendChild(num);
      const tasksHere = allTasks.filter(t=>{
        if(!t.startDate && !t.endDate) return false;
        const s = t.startDate ? new Date(t.startDate) : null;
        const e = t.endDate ? new Date(t.endDate) : null;
        const cur = new Date(dayISO);
        if (s && e) return cur >= new Date(s.getFullYear(),s.getMonth(),s.getDate()) && cur <= new Date(e.getFullYear(),e.getMonth(),e.getDate());
        if (s && !e) return cur >= s;
        if (!s && e) return cur <= e;
        return false;
      });
      if(tasksHere.length){
        dayEl.classList.add('highlight');
        tasksHere.slice(0,4).forEach(th => { const dot = document.createElement('div'); dot.className='dot'; dot.style.background = teamColorForName(th.team); dayEl.appendChild(dot); });
        dayEl.addEventListener('click', ()=> showTaskPopup(tasksHere, ddmmFromISO(dayISO)));
      }
      daysGrid.appendChild(dayEl);
    }
    cal.appendChild(daysGrid); wrapper.appendChild(cal); viewOutput.appendChild(wrapper);
  }

  function showTaskPopup(tasks, dateDDMM) {
    const existing = document.getElementById('task-popup'); if(existing) existing.remove();
    const popup = document.createElement('div'); popup.className='popup'; popup.id='task-popup';
    const close = document.createElement('button'); close.className='close'; close.textContent='×'; close.addEventListener('click', ()=> popup.remove()); popup.appendChild(close);
    const h = document.createElement('h4'); h.textContent = `Tasks on ${dateDDMM}`; popup.appendChild(h);
    const list = document.createElement('div');
    tasks.forEach(t=>{ const el=document.createElement('div'); el.className='small'; el.style.padding='8px'; el.style.borderBottom='1px solid #f1f4f8'; el.innerHTML = `<div style="display:flex;gap:8px;align-items:center"><span class="legend-swatch" style="background:${teamColorForName(t.team)}"></span><strong>${t.team}</strong> <span class="muted small">• ${t.areaName||''}</span></div><div class="muted small">${t.notes? t.notes + ' • ' : ''}${t.completed? 'Completed':''}</div>`; list.appendChild(el); });
    popup.appendChild(list); document.body.appendChild(popup);
  }

  /* Teams / Legend view */
  function renderTeamsView() {
    viewOutput.innerHTML = '';
    const wrap = document.createElement('div'); wrap.className='legend';
    const title = document.createElement('div'); title.innerHTML = '<strong>Teams & Colors</strong><div class="muted small">Add or remove teams here. "Other" is reserved for quick task entry.</div>'; title.style.marginBottom='8px'; wrap.appendChild(title);
    teams = loadTeams();
    const list = document.createElement('div'); list.style.display='grid'; list.style.gridTemplateColumns='repeat(auto-fit,minmax(200px,1fr))'; list.style.gap='10px';
    teams.forEach(t=>{ const item=document.createElement('div'); item.className='legend-item'; const color = teamColorForName(t); item.innerHTML = `<div style="display:flex;align-items:center;justify-content:space-between"><div style="display:flex;align-items:center;gap:8px"><span class="legend-swatch" style="background:${color}"></span><strong>${t}</strong></div><div style="display:flex;gap:8px"><button class="btn" data-edit="${t}">Edit</button><button class="btn danger" data-delete="${t}">Delete</button></div></div><div class="muted small" style="margin-top:8px">Color: ${color}</div>`; list.appendChild(item); });
    wrap.appendChild(list);
    const addWrap = document.createElement('div'); addWrap.style.marginTop='12px'; addWrap.style.display='flex'; addWrap.style.gap='8px';
    const input = document.createElement('input'); input.type='text'; input.placeholder='New team name (e.g., Gypsum X)'; input.className='select';
    const addBtn = document.createElement('button'); addBtn.className='btn primary'; addBtn.textContent='Add Team';
    addBtn.addEventListener('click', ()=>{ const name = input.value.trim(); if(!name) return alert('Enter team name'); if(teams.includes(name)) return alert('Team exists'); teams.push(name); saveTeams(teams); input.value=''; renderTeamsView(); });
    addWrap.appendChild(input); addWrap.appendChild(addBtn); wrap.appendChild(addWrap);
    viewOutput.appendChild(wrap);

    wrap.addEventListener('click', (e)=>{
      const edit = e.target.getAttribute('data-edit'); const del = e.target.getAttribute('data-delete');
      if(edit){ const newName = prompt('Rename team:', edit); if(!newName) return; teams = loadTeams(); const idx = teams.indexOf(edit); if(idx>=0) teams[idx]=newName; saveTeams(teams); projects = loadProjects(); projects.forEach(p=> (p.areas||[]).forEach(a=> (a.tasks||[]).forEach(t=> { if(t.team===edit) t.team=newName; }))); saveProjects(projects); renderAreas(); renderActiveView(); renderTeamsView(); }
      else if(del){ if(del === 'Other') return alert('Cannot delete "Other".'); if(!confirm(`Delete team "${del}"?`)) return; teams = loadTeams().filter(x=>x !== del); saveTeams(teams); renderTeamsView(); renderAreas(); }
    });
  }

  /* Helpers */
  function teamColorForName(name) {
    if(!name) return '#ddd';
    const ln = name.toLowerCase();
    if(/gypsum/i.test(ln)) return 'var(--gypsum)';
    if(/paint/i.test(ln)) return 'var(--paint)';
    if(/ac/i.test(ln)) return 'var(--ac)';
    if(/wiring/i.test(ln)) return 'var(--wiring)';
    if(/plumb/i.test(ln) || /plumbing/i.test(ln)) return 'var(--plumb)';
    return detColor(name);
  }

  function shadeColor(hex, percent) {
    try {
      let c = hex;
      if(c.startsWith('var(')) {
        const varName = c.slice(4,c.length-1).trim();
        const styles = getComputedStyle(document.documentElement);
        const resolved = styles.getPropertyValue(varName).trim();
        if(resolved) c = resolved;
      }
      if(!c.startsWith('#')) return c;
      const num = parseInt(c.slice(1),16);
      let r = (num >> 16) + percent;
      let g = ((num >> 8) & 0x00FF) + percent;
      let b = (num & 0x0000FF) + percent;
      r = Math.max(0, Math.min(255, r));
      g = Math.max(0, Math.min(255, g));
      b = Math.max(0, Math.min(255, b));
      return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
    } catch(e){ return hex; }
  }

  function collectProjectTeams(proj) {
    const set = new Set();
    (proj.areas||[]).forEach(a=> (a.tasks||[]).forEach(t=> set.add(t.team||'Other')));
    return Array.from(set);
  }

  /* Persistence & wiring */
  function persistAll() { saveProjects(projects); }

  /* Event wiring */
  projectSelect.addEventListener('change', (e)=>{ currentProjectId = e.target.value; renderAreas(); renderActiveView(); });

  newProjectBtn.addEventListener('click', ()=>{ const name = prompt('New project name:', `Project ${projects.length+1}`); if(!name) return; const p={ id: UUID(), name, areas: [] }; projects.push(p); saveProjects(projects); currentProjectId = p.id; renderProjectSelect(); renderAreas(); renderActiveView(); });

  deleteProjectBtn.addEventListener('click', ()=>{ const proj = findProject(); if(!proj) return; if(!confirm(`Delete project "${proj.name}"?`)) return; projects = projects.filter(p=>p.id !== proj.id); if(projects.length===0){ projects=[makeDefaultProject()]; } saveProjects(projects); currentProjectId = projects[0].id; renderProjectSelect(); renderAreas(); renderActiveView(); });

  addAreaBtn.addEventListener('click', ()=>{ const project = findProject(); if(!project) return; const name = prompt('Area name:', `Area ${project.areas.length+1}`); if(!name) return; project.areas = project.areas || []; project.areas.push({ id: UUID(), name, tasks: [] }); saveProjects(projects); renderAreas(); renderActiveView(); });

  viewButtons.forEach(b=>{ b.addEventListener('click', ()=>{ viewButtons.forEach(x=>x.classList.remove('active')); b.classList.add('active'); renderActiveView(); }); });

  downloadBtn.addEventListener('click', ()=> downloadImage(document.body, `planner-${Date.now()}.png`) );

  // initial rendering helpers used by handlers
  function renderProjectSelect(){ projectSelect.innerHTML=''; projects.forEach(p=>{ const opt=document.createElement('option'); opt.value=p.id; opt.textContent=p.name; if(p.id===currentProjectId) opt.selected=true; projectSelect.appendChild(opt); }); }
  function findProject(){ return projects.find(p=>p.id===currentProjectId); }

  // start
  renderProjectSelect(); renderAreas(); const def = document.querySelector('.view-btn[data-view="gantt"]'); if(def) def.classList.add('active'); renderActiveView();

  window.addEventListener('storage', (e)=>{
    if(e.key === STORAGE_PROJECTS){ projects = loadProjects(); if(!projects.find(p=>p.id===currentProjectId)) currentProjectId = projects[0]?.id || projects[0]; renderProjectSelect(); renderAreas(); renderActiveView(); }
    else if(e.key === STORAGE_TEAMS){ teams = loadTeams(); renderAreas(); renderActiveView(); }
  });

  // helper referenced before defined - define at end
  function renderActiveView() {
    const active = document.querySelector('.view-btn.active');
    const view = active ? active.dataset.view : 'gantt';
    if(view === 'gantt') renderGanttView();
    else if(view === 'calendars') renderCalendarView();
    else if(view === 'teams') renderTeamsView();
  }
}

/* Dashboard logic */
function runDashboardPage() {
  const container = document.getElementById('calendars-container');
  const downloadBtn = document.getElementById('download-dashboard');
  let projects = loadProjects();
  let teams = loadTeams();

  function collectTeamTasksAllProjects() {
    const map = {};
    projects.forEach(p=> { (p.areas||[]).forEach(a=> { (a.tasks||[]).forEach(t=> { const team = t.team || 'Other'; if(!map[team]) map[team]=[]; map[team].push(Object.assign({}, t, { areaName: a.name, projectName: p.name })); }); }); });
    return map;
  }

  function filterDashboardTeamNames(allTeamMap) {
    return Object.keys(allTeamMap).filter(n => /gypsum|paint/i.test(n));
  }

  function buildTeamTimeline(teamName, tasks) {
    const dated = tasks.filter(t => t.startDate || t.endDate);
    if(dated.length === 0) {
      const emptyWrap = document.createElement('div'); emptyWrap.className='calendar'; emptyWrap.innerHTML = `<h3>${teamName}</h3><div class="muted small">No dated tasks for this team.</div>`; return emptyWrap;
    }
    const starts = dated.map(t=> t.startDate ? new Date(t.startDate) : null).filter(Boolean);
    const ends = dated.map(t=> t.endDate ? new Date(t.endDate) : null).filter(Boolean);
    const minStart = starts.length ? new Date(Math.min(...starts.map(d=>d.getTime()))) : new Date();
    const maxEnd = ends.length ? new Date(Math.max(...ends.map(d=>d.getTime()))) : new Date(minStart.getTime()+7*24*3600*1000);
    if(maxEnd.getTime()===minStart.getTime()) maxEnd.setDate(maxEnd.getDate()+3);
    const rangeDays = Math.ceil((maxEnd.getTime() - minStart.getTime())/(24*3600*1000)) + 1;
    const dayWidth = Math.max(8, Math.min(28, Math.floor(1000 / Math.max(rangeDays,10))));
    const totalWidth = dayWidth * rangeDays;

    const wrap = document.createElement('div'); wrap.className='calendar';
    const title = document.createElement('h3'); title.textContent = `${teamName} — ${ddmmFromISO(minStart)} → ${ddmmFromISO(maxEnd)}`;
    wrap.appendChild(title);

    const canvasWrap = document.createElement('div'); canvasWrap.style.overflow='auto';
    const canvas = document.createElement('div'); canvas.style.minWidth = Math.max(totalWidth,800)+'px'; canvas.style.padding='8px'; canvas.className='gantt-timeline';

    const ticks = document.createElement('div'); ticks.style.display='flex';
    for(let i=0;i<rangeDays;i++){ const d=new Date(minStart.getTime() + i*24*3600*1000); const tick=document.createElement('div'); tick.style.minWidth = dayWidth + 'px'; tick.style.textAlign='center'; tick.style.fontSize='11px'; tick.style.color='var(--muted)'; tick.textContent = ddmmFromISO(d); ticks.appendChild(tick); }
    canvas.appendChild(ticks);

    const tasksByProject = {};
    tasks.forEach(t=>{ const pname = t.projectName || 'Project'; tasksByProject[pname] = tasksByProject[pname] || []; tasksByProject[pname].push(t); });

    Object.keys(tasksByProject).forEach(pname => {
      const row = document.createElement('div'); row.style.display='flex'; row.style.alignItems='center'; row.style.gap='8px'; row.style.padding='10px 0'; row.style.borderBottom='1px dashed #f1f4f8';
      const label = document.createElement('div'); label.style.minWidth='160px'; label.style.fontWeight='700'; label.textContent = pname;
      const barZone = document.createElement('div'); barZone.style.flex='1'; barZone.style.position='relative'; barZone.style.height='44px';
      tasksByProject[pname].forEach(t => {
        if(!t.startDate && !t.endDate) return;
        const s = t.startDate ? new Date(t.startDate) : minStart;
        const e = t.endDate ? new Date(t.endDate) : s;
        const offsetDays = Math.round((s.getTime()-minStart.getTime())/(24*3600*1000));
        const lengthDays = Math.max(1, Math.round((e.getTime()-s.getTime())/(24*3600*1000))+1);
        const left = offsetDays * dayWidth; const width = lengthDays * dayWidth;
        const bar = document.createElement('div'); bar.style.position='absolute'; bar.style.left = left+'px'; bar.style.top = (Math.random()*6+6)+'px'; bar.style.width = width+'px'; bar.style.height='16px';
        const projColor = detColor(pname); bar.style.background = projColor; bar.style.borderRadius='8px'; bar.style.boxShadow='0 6px 18px rgba(9,10,25,0.06)';
        bar.title = `${t.team} • ${t.areaName || ''}\n${ddmmFromISO(t.startDate)} → ${ddmmFromISO(t.endDate)}\n${t.notes||''}`;
        const lab = document.createElement('div'); lab.style.position='absolute'; lab.style.left='8px'; lab.style.top='-2px'; lab.style.fontSize='11px'; lab.style.fontWeight='700'; lab.style.color='#04202b'; lab.textContent = t.team;
        bar.appendChild(lab); barZone.appendChild(bar);
      });
      row.appendChild(label); row.appendChild(barZone); canvas.appendChild(row);
    });

    canvasWrap.appendChild(canvas); wrap.appendChild(canvasWrap);

    // compute progress for this team (only based on gypsum & paint tasks)
    const teamTasks = tasks.filter(t => /gypsum|paint/i.test(t.team || ''));
    const total = teamTasks.length;
    const completed = teamTasks.filter(t => t.completed).length;
    const percent = total === 0 ? 0 : Math.round((completed/total)*100);

    const progressWrap = document.createElement('div'); progressWrap.className = 'progress-wrap';
    const barOuter = document.createElement('div'); barOuter.className='progress-bar';
    const fill = document.createElement('div'); fill.className='progress-fill';
    fill.style.width = percent + '%';
    // color code
    if(percent >= 80) fill.style.background = '#34d399'; else if(percent >=50) fill.style.background = '#fbbf24'; else fill.style.background = '#fb7185';
    const label = document.createElement('div'); label.className='progress-label'; label.textContent = percent + '%';
    barOuter.appendChild(fill); barOuter.appendChild(label); progressWrap.appendChild(barOuter);
    wrap.appendChild(progressWrap);

    return wrap;
  }

  function renderDashboard() {
    container.innerHTML = '';
    projects = loadProjects(); teams = loadTeams();
    const allTeamMap = collectTeamTasksAllProjects();
    const showTeams = filterDashboardTeamNames(allTeamMap).sort((a,b)=>a.localeCompare(b));
    if(showTeams.length === 0) { container.innerHTML = '<div class="muted small">No gypsum/paint teams found across projects.</div>'; return; }
    const grid = document.createElement('div'); grid.className='calendars-grid';
    showTeams.forEach(teamName => { const tasks = allTeamMap[teamName] || []; const cal = buildTeamTimeline(teamName, tasks); grid.appendChild(cal); });
    container.appendChild(grid);
  }

  downloadBtn && downloadBtn.addEventListener('click', () => downloadImage(document.body, `dashboard-${Date.now()}.png`));

  renderDashboard();
  window.addEventListener('storage', (e) => { if(e.key === STORAGE_PROJECTS || e.key === STORAGE_TEAMS) renderDashboard(); });
}

/* Bootstrap */
document.addEventListener('DOMContentLoaded', () => {
  if(document.getElementById('project-select')) {
    const init = ensureInitialData();
    window.projects = init.projects; window.teams = init.teams;
    // expose projects var for shared use
    window.projects = loadProjects();
    window.teams = loadTeams();
    runPlannerPage();
  } else if(document.getElementById('calendars-container')) {
    const init = ensureInitialData();
    window.projects = init.projects; window.teams = init.teams;
    runDashboardPage();
  }
});
