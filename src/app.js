const icons = {
  book:'<path d="M12 7C9 5 5 5 3 6v13c3-1 6-1 9 1 3-2 6-2 9-1V6c-2-1-6-1-9 1v13"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  prompt:'<path d="m8 7-5 5 5 5m8-10 5 5-5 5m-3-13-2 16"/>',
  checklist:'<path d="m3 6 2 2 4-4m-6 9 2 2 4-4m3-5h9m-9 7h9m-9 6h9M4 20h2"/>',
  note:'<path d="M6 3h9l4 4v14H6zM14 3v5h5M9 12h7m-7 4h7"/>',
  star:'<path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  cloud:'<path d="M7 18h11a4 4 0 0 0 0-8 6 6 0 0 0-11-1 4.5 4.5 0 0 0 0 9Z"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
  copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 5V4H4v12h1"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>'
};
const icon = name => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[name]+'</svg>';
const $ = selector => document.querySelector(selector);
const escape = value => String(value ?? '').replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
const types = {prompt:'Prompt',checklist:'Checklist',note:'Note'};
const categories = {all:['All entries','grid'],prompt:['Prompts','prompt'],checklist:['Checklists','checklist'],note:['Notes','note'],star:['Starred','star']};
const seeds = [
  {id:'repo-audit',type:'checklist',title:'Audit a GitHub project before running it',summary:'Review an unfamiliar repository before installing dependencies or loading secrets.',steps:['Confirm the repository owner, intended branch or tag, and license.','Read the README, manifests, lockfiles, setup scripts, Dockerfiles, and CI workflows before executing commands.','Review install hooks, external downloads, and configuration for risky defaults or secret handling.','Identify public routes and review authentication, authorization, data access, and dependency advisories.','Record findings with file references and flag unverified deployment controls.','After reviewing the risks, start in an isolated environment with disposable credentials and test data.'],starred:true},
  {id:'drizzle',type:'checklist',title:'Set up Drizzle ORM',summary:'A repeatable path from project setup to a reviewed database migration.',steps:['Identify the database dialect, driver, and package manager.','Locate the schema and drizzle.config file, or create them using the project’s conventions.','Set the database connection string in the local environment and keep it out of source control.','Update the schema and generate a migration using the project’s Drizzle commands.','Review the generated SQL for destructive changes and test it against a disposable database.','Apply the migration through the project’s normal deployment process and verify the result.'],starred:false},
  {id:'hermes',type:'prompt',title:'Hermes security review',summary:'Pair your audit skill with web-app-security and request one evidence-based report.',body:'Use my audit skill to review this repository. Use web-app-security for the web controls. Review source, configuration, and existing tests. Report verified, missing, and unverified controls with evidence and prioritized fixes. Check ownership and tenant boundaries. Keep the review read-only.',starred:true},
  {id:'onboarding',type:'prompt',title:'Understand an unfamiliar codebase',summary:'Get an architecture map and find the commands the project actually uses.',body:'Read this repository and summarize its purpose, entry points, data flow, dependencies, and test commands. Cite the relevant files. Identify anything that needs verification before setup. Keep the review read-only.',starred:false},
  {id:'migrations',type:'note',title:'Migration decisions',summary:'A home for database details worth keeping handy.',body:'Record the database dialect, schema location, migration folder, and the command this project uses to apply migrations.',starred:false},
  {id:'handoff',type:'note',title:'Project handoff notes',summary:'Keep links, decisions, and open questions together.',body:'Project links\nKey decisions\nOpen questions\nNext action',starred:false}
].map(entry => ({summary:'',body:'',steps:[],checked:[],updated:0,...entry}));
const localKey = 'sefer-bottega.entries.v1';
const configKey = 'sefer-bottega.firebase.v1';
function readLocal(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
let localEntries = readLocal(localKey, seeds);
let entries = localEntries;
let filter = 'all';
let backend;
let workspace;
let unsubscribe;
let authUnsubscribe;
let ready = false;
let syncError = '';
let toastTimer;
const dialog = $('#dialog');
function announce(message) {
  $('#toast').textContent = message;
  $('#toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('#toast').classList.remove('show'), 3200);
}
function visibleEntries() {
  const term = $('#search').value.trim().toLowerCase();
  return entries.filter(entry => (filter === 'all' || (filter === 'star' ? entry.starred : entry.type === filter)) &&
    [entry.title,entry.summary,entry.body,...entry.steps].join(' ').toLowerCase().includes(term))
    .sort((a,b) => b.updated - a.updated);
}
function render() {
  $('#nav').innerHTML = Object.entries(categories).map(([key,[label,symbol]]) => {
    const total = entries.filter(entry => key === 'all' || (key === 'star' ? entry.starred : entry.type === key)).length;
    return '<button class="nav-btn '+(filter===key?'active':'')+'" data-filter="'+key+'" aria-pressed="'+(filter===key)+'">'+icon(symbol)+escape(label)+'<small>'+total+'</small></button>';
  }).join('');
  $('#heading').textContent = $('#crumb').textContent = categories[filter][0];
  const visible = visibleEntries();
  $('#count').textContent = visible.length + (visible.length === 1 ? ' entry' : ' entries');
  $('#sync-state').textContent = workspace ? (syncError ? 'Sync needs attention' : ready ? 'Cloud library connected' : 'Connecting…') : 'Stored on this device';
  $('#cards').innerHTML = visible.length ? visible.map((entry,i) =>
    '<article class="card" style="--i:'+Math.min(i,8)+'" data-id="'+escape(entry.id)+'"><div class="card-top"><span class="pill '+entry.type+'">'+icon(entry.type)+types[entry.type]+'</span><button class="icon-btn" data-action="star" aria-label="Star '+escape(entry.title)+'" aria-pressed="'+entry.starred+'">'+icon('star')+'</button></div><button class="entry-title" data-action="open">'+escape(entry.title)+'</button><p>'+escape(entry.summary || entry.body || entry.steps[0])+'</p><div class="card-foot"><span>'+(entry.type==='checklist'?entry.checked.length+' / '+entry.steps.length+' steps':entry.updated?new Date(entry.updated).toLocaleDateString(undefined,{month:'short',day:'numeric'}):'Starter entry')+'</span><button class="icon-btn" data-action="'+(entry.type==='checklist'?'open':'copy')+'" aria-label="'+(entry.type==='checklist'?'Open checklist':'Copy entry')+'">'+icon(entry.type==='checklist'?'checklist':'copy')+'</button></div></article>').join('') :
    '<div class="empty">'+(workspace&&!ready&&!syncError?'Loading your cloud library…':syncError&&workspace?'Cloud library unavailable. Check Firebase sync.':$('#search').value?'No entries match your search.':'No entries here yet.')+'</div>';
}
async function change(entry, remove=false) {
  if (workspace) {
    if (!ready || syncError) throw new Error('The cloud library is unavailable.');
    const ref = backend.db.doc(workspace,entry.id);
    if (remove) await backend.db.deleteDoc(ref);
    else await backend.db.setDoc(ref,entry);
  } else {
    const next = localEntries.some(item => item.id === entry.id)
      ? localEntries.flatMap(item => item.id === entry.id ? (remove?[]:[entry]) : [item])
      : [...localEntries,entry];
    localStorage.setItem(localKey,JSON.stringify(next));
    entries = localEntries = next;
    render();
  }
}
function panel(title, body) {
  $('#dialog-body').innerHTML = '<div class="dialog-head"><h2 id="dialog-title">'+escape(title)+'</h2><button class="icon-btn" id="close" aria-label="Close">'+icon('close')+'</button></div>'+body;
  dialog.setAttribute('aria-labelledby','dialog-title');
  $('#close').onclick = () => dialog.close();
  if (!dialog.open) dialog.showModal();
}
async function copy(entry) {
  try {
    await navigator.clipboard.writeText(entry.type==='checklist'?entry.steps.map(step=>'• '+step).join('\n'):entry.body || entry.summary);
    announce('Copied to clipboard');
  } catch { announce('Clipboard unavailable. Open the entry to select its text.'); }
}
function view(id, fallback) {
  const entry = entries.find(item => item.id===id) ?? fallback;
  if (!entry) return;
  panel(entry.title,'<span class="pill '+entry.type+'">'+icon(entry.type)+types[entry.type]+'</span>'+
    (entry.summary?'<p class="hint">'+escape(entry.summary)+'</p>':'')+
    (entry.type==='checklist'?'<ul class="steps">'+entry.steps.map((step,i)=>'<li><label><input type="checkbox" value="'+i+'" '+(entry.checked.includes(i)?'checked':'')+'><span>'+escape(step)+'</span></label></li>').join('')+'</ul>':'<p class="entry-body">'+escape(entry.body)+'</p>')+
    '<div class="dialog-actions"><button class="primary" id="copy">'+icon('copy')+' Copy</button><button class="secondary" id="edit">Edit</button><button class="danger" id="remove">Delete</button></div>');
  $('#copy').onclick = () => copy(entry);
  $('#edit').onclick = () => editor(entry);
  $('#remove').onclick = () => {
    panel('Delete entry?', '<p class="hint">'+escape(entry.title)+'</p><div class="dialog-actions"><button class="danger" id="confirm-delete">Delete entry</button><button class="secondary" id="cancel-delete">Cancel</button></div>');
    $('#cancel-delete').onclick = () => view(id,entry);
    $('#confirm-delete').onclick = async event => {
      event.currentTarget.disabled = true;
      try { await change(entry,true); dialog.close(); announce('Entry deleted'); }
      catch (error) { event.target.disabled = false; announce(error.message); }
    };
  };
  let checked = entry.checked;
  dialog.querySelector('.steps')?.addEventListener('change',async event => {
    const input = event.target;
    const previous = checked;
    checked = input.checked ? [...checked,Number(input.value)] : checked.filter(i=>i!==Number(input.value));
    const inputs = dialog.querySelectorAll('.steps input');
    inputs.forEach(control=>{control.disabled=true;});
    try { await change({...entry,checked}); }
    catch (error) { checked = previous; input.checked = !input.checked; announce(error.message); }
    finally { inputs.forEach(control=>{control.disabled=false;}); }
  });
}
function editor(entry) {
  const type = entry?.type ?? (types[filter]?filter:'prompt');
  panel(entry?'Edit entry':'New entry','<form id="editor"><label>Type<select name="type">'+Object.entries(types).map(([key,label])=>'<option value="'+key+'" '+(type===key?'selected':'')+'>'+label+'</option>').join('')+'</select></label><label>Title<input name="title" required maxlength="120" value="'+escape(entry?.title)+'"></label><label>Short description<input name="summary" maxlength="240" value="'+escape(entry?.summary)+'"></label><label><span id="body-label"></span><textarea name="body" rows="6" maxlength="20000" required></textarea></label><div class="dialog-actions"><button class="primary" type="submit">Save entry</button><button class="secondary" type="button" id="cancel">Cancel</button></div><div class="message" role="status"></div></form>');
  const form = $('#editor');
  const drafts = {
    text: entry?.body ?? '',
    steps: entry?.steps.join('\n') ?? ''
  };
  let previousKind = type==='checklist'?'steps':'text';
  function updateLabel() {
    const isChecklist = form.elements.type.value==='checklist';
    $('#body-label').textContent = isChecklist?'Steps (one per line)':'Content';
    form.elements.body.placeholder = isChecklist?'Review the README\nCheck the project configuration':'Write or paste your entry…';
    form.elements.body.value = drafts[previousKind];
  }
  updateLabel();
  form.elements.type.onchange = () => {
    drafts[previousKind] = form.elements.body.value;
    previousKind = form.elements.type.value==='checklist'?'steps':'text';
    updateLabel();
  };
  $('#cancel').onclick = () => entry ? view(entry.id,entry) : dialog.close();
  form.onsubmit = async event => {
    event.preventDefault();
    const fields = new FormData(form);
    const value = fields.get('body').trim();
    const selected = fields.get('type');
    const title = fields.get('title').trim();
    const message = form.querySelector('.message');
    if (!title || !value) { message.textContent = 'Enter a title and content.'; return; }
    const steps = selected==='checklist'?value.split('\n').map(step=>step.trim()).filter(Boolean):[];
    if (steps.length > 500) { message.textContent = 'Use 500 steps or fewer.'; return; }
    const checked = JSON.stringify(steps)===JSON.stringify(entry?.steps)?entry.checked:[];
    const saved = {id:entry?.id??crypto.randomUUID(),title,type:selected,summary:fields.get('summary').trim(),body:selected==='checklist'?'':value,steps,checked,starred:entry?.starred??false,updated:Date.now()};
    const button = form.querySelector('[type=submit]');
    button.disabled = true;
    try {
      await change(saved);
      if(!entry && filter!=='all' && filter!==selected) filter=selected;
      if(!entry) $('#search').value='';
      render(); dialog.close(); announce('Entry saved');
    } catch (error) { message.textContent=error.message; button.disabled=false; }
  };
}
const firebaseVersion = 'https://www.gstatic.com/firebasejs/11.10.0/';
async function connect(config) {
  if (backend) return backend;
  const [app, auth, db] = await Promise.all(['firebase-app.js','firebase-auth.js','firebase-firestore.js'].map(file=>import(firebaseVersion+file)));
  const instance = app.initializeApp(config,'sefer-bottega');
  const identity = auth.getAuth(instance);
  backend = {app,instance,auth,db,identity,store:db.getFirestore(instance)};
  authUnsubscribe = auth.onAuthStateChanged(identity,user => {
    unsubscribe?.();
    unsubscribe = undefined;
    ready = false;
    syncError = '';
    workspace = user ? db.collection(backend.store,'users',user.uid,'entries') : undefined;
    entries = workspace ? [] : localEntries;
    render();
    if (workspace) {
      unsubscribe = db.onSnapshot(workspace,snapshot=>{
        entries = snapshot.docs.map(doc=>({...doc.data(),id:doc.id}));
        ready = true;
        render();
      },error=>{
        syncError = error.message;
        render();
        announce('Firebase could not load your library. Check Firestore and its rules.');
      });
    }
  });
  return backend;
}
function syncPanel() {
  const config = readLocal(configKey,null);
  if (backend?.identity.currentUser) {
    panel('Firebase sync','<p class="hint">Signed in as '+escape(backend.identity.currentUser.email)+'. Your local library stays available when you sign out.</p><div class="dialog-actions"><button class="primary" id="import-local">Copy local entries to cloud</button><button class="secondary" id="sign-out">Sign out</button></div><div class="message" role="status">'+escape(syncError)+'</div>');
    $('#sign-out').onclick = async () => {
      try { await backend.auth.signOut(backend.identity); dialog.close(); announce('Using your local library'); } catch(error) { $('.message').textContent=error.message; }
    };
    $('#import-local').onclick = async event => {
      const button = event.currentTarget;
      const message = $('.message');
      if (!ready || syncError) { message.textContent='Wait for the cloud library to connect.'; return; }
      button.disabled = true;
      try {
        let count = 0;
        for (const entry of localEntries) {
          const ref = backend.db.doc(workspace,entry.id);
          const copied = await backend.db.runTransaction(backend.store,async transaction=>{
            if ((await transaction.get(ref)).exists()) return false;
            transaction.set(ref,entry);
            return true;
          });
          if (copied) count++;
        }
        message.textContent = count ? count+' entries copied.' : 'All local entries already exist in the cloud.';
      } catch(error) { message.textContent=error.message; }
      finally { button.disabled=false; }
    };
    return;
  }
  panel('Firebase sync','<p class="hint">Connect your Firebase web app to use the same library on different devices. Enable Email/Password sign-in, create your account, and deploy the Firestore rules included with the source.</p><form id="firebase-form"><label>Firebase web app config (JSON)<textarea name="config" spellcheck="false" required placeholder=\'{"apiKey":"…","authDomain":"…","projectId":"…","appId":"…"}\'>'+escape(config?JSON.stringify(config,null,2):'')+'</textarea></label><label>Email<input name="email" type="email" autocomplete="username" required></label><label>Password<input name="password" type="password" autocomplete="current-password" required></label><div class="dialog-actions"><button type="submit" class="primary">Connect and sign in</button></div><div class="message" role="status"></div></form>');
  const form = $('#firebase-form');
  if (backend) form.elements.config.readOnly = true;
  form.onsubmit = async event => {
    event.preventDefault();
    const fields = new FormData(form);
    const message = form.querySelector('.message');
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      const parsed = JSON.parse(fields.get('config'));
      if (!['apiKey','authDomain','projectId','appId'].every(key=>typeof parsed?.[key]==='string'&&parsed[key].trim())) throw new Error('Enter the apiKey, authDomain, projectId, and appId from Firebase.');
      const project = Object.fromEntries(['apiKey','authDomain','projectId','appId'].map(key=>[key,parsed[key].trim()]));
      if (backend && JSON.stringify(backend.instance.options)!==JSON.stringify(project)) throw new Error('Reload before connecting a different Firebase project.');
      const connected = await connect(project);
      await connected.auth.signInWithEmailAndPassword(connected.identity,fields.get('email'),fields.get('password'));
      localStorage.setItem(configKey,JSON.stringify(project));
      dialog.close(); announce('Signed in to Firebase');
    } catch(error) {
      message.textContent = error.message;
      if (backend && !backend.identity.currentUser && !config) {
        authUnsubscribe?.();
        await backend.app.deleteApp(backend.instance);
        backend = undefined;
      }
      button.disabled = false;
    }
  };
}
document.querySelectorAll('[data-icon]').forEach(node=>{node.innerHTML=icon(node.dataset.icon);});
$('#add').onclick = () => editor();
$('#sync').onclick = syncPanel;
$('#search').addEventListener('input',render);
$('#nav').onclick = event => {
  const button = event.target.closest('[data-filter]');
  if (button) { filter=button.dataset.filter; render(); $('#nav').querySelector('.active').focus(); }
};
$('#cards').onclick = async event => {
  const button=event.target.closest('[data-action]');
  if (!button) return;
  const entry=entries.find(item=>item.id===button.closest('[data-id]').dataset.id);
  if (!entry) return;
  if (button.dataset.action==='open') view(entry.id);
  if (button.dataset.action==='copy') copy(entry);
  if (button.dataset.action==='star') {
    button.disabled = true;
    try { await change({...entry,starred:!entry.starred}); }
    catch(error) { announce(error.message); }
    finally { button.disabled=false; }
  }
};
document.addEventListener('keydown',event=>{
  if (event.key==='/' && !dialog.open && !event.target.matches('input,textarea,select,[contenteditable]')) {
    event.preventDefault(); $('#search').focus();
  }
});
render();
const savedConfig = readLocal(configKey,null);
if (savedConfig) connect(savedConfig).catch(()=>announce('Firebase could not start. Your local entries are available.'));
