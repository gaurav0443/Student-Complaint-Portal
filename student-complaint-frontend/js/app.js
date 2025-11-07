// Full frontend prototype adapted to optionally call backend API when window.API_BASE is set.
// If API_BASE is empty, the app uses localStorage as a mock backend.
(function () {
  // ---- API helper
  const API = (function(){
    const base = (typeof window !== 'undefined' && window.API_BASE) ? window.API_BASE : '';
    const tokenKey = 'scp_token';
    function getToken(){ return sessionStorage.getItem(tokenKey); }
    function setToken(t){ if(t) sessionStorage.setItem(tokenKey,t); }
    async function request(path, opts={}) {
      if (!base) throw new Error('No API base configured');
      const headers = opts.headers || {};
      headers['Content-Type'] = 'application/json';
      if (getToken()) headers['Authorization'] = 'Bearer ' + getToken();
      const res = await fetch(base + path, Object.assign({}, opts, { headers }));
      if (!res.ok) {
        const err = await res.json().catch(()=>({ error: 'Unknown error' }));
        const e = new Error(err.error || 'Request failed');
        e.payload = err;
        throw e;
      }
      return res.json();
    }
    return { base, request, getToken, setToken };
  })();

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const root = document.getElementById('appRoot');
  const yearSpan = document.getElementById('year');
  yearSpan.textContent = new Date().getFullYear();

  const authModalEl = document.getElementById('authModal');
  const authModal = new bootstrap.Modal(authModalEl);

  let currentUser = sessionStorage.getItem('scp_currentUser') || null;

  const LS_USERS = 'scp_users_v1';
  const LS_COMPLAINTS = 'scp_complaints_v1';
  function seedIfEmpty() {
    if (!localStorage.getItem(LS_USERS)) {
      const users = [
        { email: 'student@uni.edu', password: 'student', role: 'student', name: 'Sam Student' },
        { email: 'admin@uni.edu', password: 'admin', role: 'admin', name: 'Admin User' }
      ];
      localStorage.setItem(LS_USERS, JSON.stringify(users));
    }
    if (!localStorage.getItem(LS_COMPLAINTS)) {
      const complaints = [
        createComplaintObject('student@uni.edu','Academic','Exam seating issue','Seating arrangement was changed last minute causing confusion.', false),
        createComplaintObject('student@uni.edu','Hostel','Water leakage','Continuous leak in 3rd floor washroom', true)
      ];
      localStorage.setItem(LS_COMPLAINTS, JSON.stringify(complaints));
    }
  }

  function uid(prefix='id'){ return prefix + '_' + Math.random().toString(36).slice(2,9); }
  function createComplaintObject(email, category, title, description, anonymous=false){
    return {
      id: uid('cmp'),
      title,
      category,
      description,
      anonymous: !!anonymous,
      author: anonymous ? null : email,
      createdAt: new Date().toISOString(),
      status: 'Submitted',
      timeline: [
        { tag: 'Submitted', time: new Date().toISOString(), note: 'Complaint submitted by user' }
      ],
      assignedTo: null,
      priority: 'Normal',
      attachments: []
    };
  }

  function readUsers(){ return JSON.parse(localStorage.getItem(LS_USERS) || '[]'); }
  function writeUsers(u){ localStorage.setItem(LS_USERS, JSON.stringify(u)); }
  function readComplaints(){ return JSON.parse(localStorage.getItem(LS_COMPLAINTS) || '[]'); }
  function writeComplaints(c){ localStorage.setItem(LS_COMPLAINTS, JSON.stringify(c)); }

  // Auth functions
  function showAuth(mode='login'){
    $('#authModalTitle').textContent = mode === 'login' ? 'Login' : 'Register';
    $('#authPasswordWrap').style.display = 'block';
    $('#authEmail').value = '';
    $('#authPassword').value = '';
    $('#authForm').onsubmit = (e) => {
      e.preventDefault();
      const email = $('#authEmail').value.trim();
      const password = $('#authPassword').value;
      if (mode === 'login') return doLogin(email, password);
      return doRegister(email, password);
    };
    authModal.show();
  }

  async function doLogin(email, password){
    if (API && API.base) {
      try {
        const data = await API.request('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
        API.setToken(data.token);
        currentUser = data.user.email;
        sessionStorage.setItem('scp_currentUser', currentUser);
        authModal.hide();
        renderApp();
        return;
      } catch (err) {
        alert('Login failed: ' + (err.payload?.error || err.message));
        return;
      }
    }
    const users = readUsers();
    const u = users.find(x => x.email.toLowerCase() === email.toLowerCase() && x.password === password);
    if (!u) { alert('Invalid login. Try student@uni.edu / student or admin@uni.edu / admin'); return; }
    currentUser = u.email;
    sessionStorage.setItem('scp_currentUser', currentUser);
    authModal.hide();
    renderApp();
  }

  async function doRegister(email, password){
    if (API && API.base) {
      try {
        const data = await API.request('/api/auth/register', { method: 'POST', body: JSON.stringify({ email, password, name: email.split('@')[0] }) });
        API.setToken(data.token);
        alert('Registered and logged in via API');
        currentUser = data.user.email;
        sessionStorage.setItem('scp_currentUser', currentUser);
        authModal.hide();
        renderApp();
        return;
      } catch (err) {
        alert('Register failed: ' + (err.payload?.error || err.message));
        return;
      }
    }
    const users = readUsers();
    if (users.find(x => x.email.toLowerCase() === email.toLowerCase())) { alert('Email already exists. Try login.'); return; }
    users.push({ email, password, role: 'student', name: email.split('@')[0] });
    writeUsers(users);
    alert('Registered! Now login.');
    authModal.hide();
  }

  function logout(){
    currentUser = null;
    sessionStorage.removeItem('scp_currentUser');
    sessionStorage.removeItem('scp_token');
    renderApp();
  }

  async function renderApp(){
    seedIfEmpty();
    if (!currentUser) return renderLanding();
    const users = readUsers();
    const user = users.find(u => u.email === currentUser) || { email: currentUser, name: currentUser, role: 'student' };
    if (user.role === 'admin') return renderAdminDashboard(user);
    return renderStudentDashboard(user);
  }

  function renderLanding(){
    root.innerHTML = `
      <div class="row align-items-center gy-4">
        <div class="col-lg-7">
          <div class="card card-compact p-4 header-hero">
            <div class="row g-0">
              <div class="col-md-8 p-4">
                <h2 class="mb-2">Simplifying Student Grievance Management</h2>
                <p class="small-note">A modern, transparent platform to submit and track complaints. Anonymous submission available.</p>
                <ul>
                  <li>Real-time status tracking</li>
                  <li>Anonymous submission option</li>
                  <li>Admin dashboard & analytics</li>
                </ul>
                <div class="mt-3">
                  <button id="ctaRegister" class="btn btn-primary me-2">Get Started</button>
                  <button id="ctaDemo" class="btn btn-outline-secondary">Demo Student</button>
                </div>
              </div>
              <div class="col-md-4 d-none d-md-block p-3">
                <img src="assets/hero.jpg" class="img-fluid rounded" alt="hero">
              </div>
            </div>
          </div>
        </div>

        <div class="col-lg-5">
          <div class="card card-compact p-3">
            <h6 class="mb-3">Why choose our portal?</h6>
            <div class="mb-2">Transparent tracking & automated routing.</div>
            <div class="mb-2">Mobile-friendly + Multi-language ready.</div>
            <div class="small text-muted">Prototype stores data locally in your browser (localStorage) until connected to API.</div>
          </div>

          <div class="card card-compact p-3 mt-3">
            <h6 class="mb-3">Quick Links</h6>
            <div>
              <button id="btnDemoStudent" class="btn btn-sm btn-outline-primary me-2">Open Student Demo</button>
              <button id="btnDemoAdmin" class="btn btn-sm btn-outline-secondary">Open Admin Demo</button>
            </div>
          </div>
        </div>
      </div>
    `;

    $('#ctaRegister').onclick = () => showAuth('register');
    $('#ctaDemo').onclick = () => {
      currentUser = 'student@uni.edu';
      sessionStorage.setItem('scp_currentUser', currentUser);
      renderApp();
    };
    $('#btnDemoStudent').onclick = $('#ctaDemo').onclick;
    $('#btnDemoAdmin').onclick = () => {
      currentUser = 'admin@uni.edu';
      sessionStorage.setItem('scp_currentUser', currentUser);
      renderApp();
    };

    $('#btnOpenLogin').onclick = () => showAuth('login');
    $('#btnOpenRegister').onclick = () => showAuth('register');
  }

  async function renderStudentDashboard(user){
    const complaints = (API && API.base) ? await (async()=>{ try{return await API.request('/api/complaints'); }catch(e){ alert('Failed to fetch complaints: '+(e.payload?.error||e.message)); return []; } })() : readComplaints();
    const recentHtml = complaints
      .filter(c=> c.author === user.email || c.anonymous)
      .slice().reverse().map(c => `
        <div class="card mb-2 p-3">
          <div class="d-flex justify-content-between align-items-start">
            <div>
              <div class="fw-semibold">${escapeHtml(c.title)}</div>
              <div class="small text-muted">${escapeHtml(c.category)} • ${new Date(c.createdAt).toLocaleString()}</div>
            </div>
            <div>
              <span class="status-pill bg-light border text-muted">${escapeHtml(c.status)}</span>
            </div>
          </div>
          <div class="mt-2 small-note">${escapeHtml((c.description||'').slice(0,120))}${(c.description||'').length>120? '...' : ''}</div>
          <div class="mt-2">
            <button class="btn btn-sm btn-outline-primary me-2" data-action="view" data-id="${c._id||c.id}"><i class="fa fa-eye"></i> View</button>
            ${c.status !== 'Resolved' ? `<button class="btn btn-sm btn-outline-secondary" data-action="withdraw" data-id="${c._id||c.id}">Withdraw</button>` : ''}
          </div>
        </div>`).join('') || '<div class="text-muted small">No complaints yet. Submit one from the form.</div>';

    root.innerHTML = `
      <div class="d-flex mb-3 justify-content-between align-items-center">
        <div>
          <h4 class="mb-0">Welcome, ${escapeHtml(user.name || user.email)}</h4>
          <div class="small text-muted">Student Dashboard</div>
        </div>
        <div>
          <button id="btnNewComplaint" class="btn btn-success me-2"><i class="fa fa-plus"></i> New Complaint</button>
          <button id="btnLogout" class="btn btn-outline-secondary">Logout</button>
        </div>
      </div>

      <div class="row g-3">
        <div class="col-lg-4">
          <div class="card card-compact p-3">
            <h6>Submit Complaint</h6>
            <form id="formComplaint">
              <div class="mb-2">
                <label class="form-label">Category</label>
                <select id="cpCategory" class="form-select" required>
                  <option>Academic</option>
                  <option>Exam</option>
                  <option>Hostel</option>
                  <option>Fees</option>
                  <option>Other</option>
                </select>
              </div>
              <div class="mb-2">
                <label class="form-label">Title</label>
                <input id="cpTitle" class="form-control" required maxlength="100"/>
              </div>
              <div class="mb-2">
                <label class="form-label">Description</label>
                <textarea id="cpDesc" rows="4" class="form-control" required></textarea>
              </div>
              <div class="form-check mb-2">
                <input class="form-check-input" type="checkbox" id="cpAnonymous" />
                <label class="form-check-label">Submit anonymously</label>
              </div>
              <div class="d-grid">
                <button class="btn btn-primary" type="submit">Submit Complaint</button>
              </div>
            </form>
          </div>

          <div class="card card-compact p-3 mt-3">
            <h6>Quick Stats</h6>
            <div class="small-note">Total complaints (all): ${readComplaints().length}</div>
            <div class="small-note">Your complaints: ${readComplaints().filter(c=>c.author===user.email).length}</div>
          </div>
        </div>

        <div class="col-lg-8">
          <div class="card card-compact p-3">
            <h6>Recent Complaints</h6>
            <div id="complaintList">${recentHtml}</div>
          </div>

          <div class="card card-compact p-3 mt-3">
            <h6>How tracking works</h6>
            <ol class="small-note">
              <li>Submit complaint → it is auto-routed to department</li>
              <li>Admin reviews and changes status</li>
              <li>You receive updates (prototype shows timeline)</li>
            </ol>
          </div>
        </div>
      </div>
    `;

    $('#btnLogout').onclick = logout;
    $('#btnNewComplaint').onclick = () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      $('#cpTitle').focus();
    };

    $('#formComplaint').onsubmit = async (e) => {
      e.preventDefault();
      const category = $('#cpCategory').value;
      const title = $('#cpTitle').value.trim();
      const desc = $('#cpDesc').value.trim();
      const anon = $('#cpAnonymous').checked;
      if (API && API.base) {
        try {
          const payload = { title, category, description: desc, anonymous: anon };
          await API.request('/api/complaints', { method: 'POST', body: JSON.stringify(payload) });
          alert('Complaint submitted via API.');
          renderApp();
          return;
        } catch (err) {
          alert('Submit failed: ' + (err.payload?.error || err.message));
          return;
        }
      }
      const obj = createComplaintObject(user.email, category, title, desc, anon);
      const complaints = readComplaints();
      complaints.push(obj);
      writeComplaints(complaints);
      alert('Complaint submitted. You can view it in Recent Complaints.');
      renderApp();
    };

    $$('#complaintList [data-action]').forEach(btn => btn.onclick = (ev) => {
      const id = btn.getAttribute('data-id');
      const action = btn.getAttribute('data-action');
      if (action === 'view') return showComplaintDetail(id);
      if (action === 'withdraw') {
        if (!confirm('Withdraw this complaint?')) return;
        withdrawComplaint(id);
      }
    });
  }

  async function withdrawComplaint(id){
    if (API && API.base) {
      try {
        await API.request('/api/complaints/'+id, { method: 'DELETE' });
        alert('Complaint withdrawn via API');
        renderApp();
        return;
      } catch (err) {
        alert('Delete failed: '+(err.payload?.error||err.message));
        return;
      }
    }
    const complaints = readComplaints();
    const idx = complaints.findIndex(c=>c.id===id);
    if (idx === -1) return alert('Not found');
    complaints.splice(idx,1);
    writeComplaints(complaints);
    alert('Complaint withdrawn');
    renderApp();
  }

  async function showComplaintDetail(id){
    const c = (API && API.base) ? await (async()=>{ try{return await API.request('/api/complaints/'+id);}catch(e){ alert('Failed to load complaint: '+(e.payload?.error||e.message)); return null; } })() : readComplaints().find(x=>x.id===id);
    if (!c) return alert('Complaint not found');
    const timelineHtml = (c.timeline || []).map(t => `
      <div class="timeline-item">
        <div class="fw-semibold">${escapeHtml(t.tag)}</div>
        <div class="small-note">${new Date(t.time).toLocaleString()} • ${escapeHtml(t.note || '')}</div>
      </div>
    `).join('');
    root.innerHTML = `
      <div class="d-flex mb-3 justify-content-between align-items-center">
        <h5 class="mb-0">${escapeHtml(c.title)}</h5>
        <div>
          <button id="backToDash" class="btn btn-outline-secondary btn-sm me-2">Back</button>
          <button id="btnLogout2" class="btn btn-outline-secondary btn-sm">Logout</button>
        </div>
      </div>

      <div class="row g-3">
        <div class="col-lg-8">
          <div class="card card-compact p-3">
            <div class="small text-muted">${escapeHtml(c.category)} • ${new Date(c.createdAt).toLocaleString()}</div>
            <div class="mt-2">${escapeHtml(c.description)}</div>
            <div class="mt-3">
              <span class="status-pill bg-light border">${escapeHtml(c.status)}</span>
            </div>
          </div>

          <div class="card card-compact p-3 mt-3">
            <h6>Status Timeline</h6>
            ${timelineHtml}
          </div>
        </div>

        <div class="col-lg-4">
          <div class="card card-compact p-3">
            <h6>Meta</h6>
            <div class="small-note">Anonymous: ${c.anonymous ? 'Yes' : 'No'}</div>
            <div class="small-note">Assigned to: ${c.assignedTo || 'N/A'}</div>
            <div class="small-note">Priority: ${c.priority}</div>
            <div class="mt-3">
              <button id="btnBack" class="btn btn-outline-primary btn-sm">Back</button>
            </div>
          </div>
        </div>
      </div>
    `;
    $('#backToDash').onclick = renderApp;
    $('#btnBack').onclick = renderApp;
    $('#btnLogout2').onclick = logout;
  }

  async function renderAdminDashboard(user){
    const complaints = (API && API.base) ? await (async()=>{ try{return await API.request('/api/complaints'); }catch(e){ alert('Failed to fetch complaints: '+(e.payload?.error||e.message)); return []; } })() : readComplaints();
    const counts = complaints.reduce((acc,c)=>{
      acc[c.status] = (acc[c.status] || 0) + 1;
      acc.total = (acc.total || 0) + 1;
      acc.byCategory = acc.byCategory || {};
      acc.byCategory[c.category] = (acc.byCategory[c.category] || 0) + 1;
      return acc;
    }, {});
    const statusCards = ['Submitted','Under Review','Processing','Resolved'].map(s => `
      <div class="col">
        <div class="card p-3 text-center card-compact">
          <div class="h5 mb-0">${counts[s] || 0}</div>
          <div class="small-note">${s}</div>
        </div>
      </div>`).join('');

    const listHtml = complaints.slice().reverse().map(c => `
      <tr>
        <td>${escapeHtml(c._id||c.id)}</td>
        <td>${escapeHtml(c.title)}</td>
        <td>${escapeHtml(c.category)}</td>
        <td>${c.anonymous ? 'Yes' : escapeHtml((c.author&&c.author.email) || c.author || '—')}</td>
        <td>${escapeHtml(c.status)}</td>
        <td>
          <button class="btn btn-sm btn-outline-primary me-1" data-act="view" data-id="${c._id||c.id}">View</button>
          <button class="btn btn-sm btn-success me-1" data-act="resolve" data-id="${c._id||c.id}">Mark Resolved</button>
          <button class="btn btn-sm btn-secondary" data-act="assign" data-id="${c._id||c.id}">Assign</button>
        </td>
      </tr>
    `).join('');

    root.innerHTML = `
      <div class="d-flex mb-3 justify-content-between align-items-center">
        <div>
          <h4 class="mb-0">Admin Dashboard</h4>
          <div class="small text-muted">Hello, ${escapeHtml(user.name || user.email)}</div>
        </div>
        <div>
          <button id="btnLogoutAdmin" class="btn btn-outline-secondary">Logout</button>
        </div>
      </div>

      <div class="row g-3 mb-3">
        ${statusCards}
      </div>

      <div class="card card-compact p-3">
        <h6 class="mb-3">All Complaints</h6>
        <div class="table-responsive">
          <table class="table table-sm">
            <thead>
              <tr>
                <th>ID</th><th>Title</th><th>Category</th><th>Author</th><th>Status</th><th>Actions</th>
              </tr>
            </thead>
            <tbody id="adminList">${listHtml}</tbody>
          </table>
        </div>
      </div>
    `;

    $('#btnLogoutAdmin').onclick = logout;

    $$('#adminList [data-act]').forEach(b => b.onclick = async (ev) => {
      const id = b.getAttribute('data-id');
      const act = b.getAttribute('data-act');
      if (act === 'view') return showAdminComplaint(id);
      if (act === 'resolve') return adminMarkResolved(id);
      if (act === 'assign') return adminAssign(id);
    });
  }

  async function showAdminComplaint(id){
    const c = (API && API.base) ? await (async()=>{ try{return await API.request('/api/complaints/'+id);}catch(e){ alert('Failed to load complaint: '+(e.payload?.error||e.message)); return null; } })() : readComplaints().find(x=>x.id===id);
    if (!c) return alert('Not found');
    root.innerHTML = `
      <div class="d-flex mb-3 justify-content-between align-items-center">
        <div>
          <h5>Complaint: ${escapeHtml(c.title)}</h5>
          <div class="small-note">ID: ${escapeHtml(c._id||c.id)}</div>
        </div>
        <div>
          <button id="btnAdminBack" class="btn btn-outline-secondary">Back</button>
        </div>
      </div>

      <div class="row g-3">
        <div class="col-lg-8">
          <div class="card p-3 card-compact">
            <div class="small-note">${escapeHtml(c.category)} • ${new Date(c.createdAt).toLocaleString()}</div>
            <div class="mt-2">${escapeHtml(c.description)}</div>

            <div class="mt-3">
              <label class="form-label">Add timeline note</label>
              <textarea id="adminNote" class="form-control" rows="2"></textarea>
              <div class="mt-2 d-flex gap-2">
                <select id="adminStatus" class="form-select" style="max-width:220px;">
                  <option>Under Review</option>
                  <option>Processing</option>
                  <option>Resolved</option>
                </select>
                <button id="btnAddNote" class="btn btn-primary">Save</button>
              </div>
            </div>
          </div>
        </div>

        <div class="col-lg-4">
          <div class="card p-3 card-compact">
            <div class="small-note">Anonymous: ${c.anonymous ? 'Yes' : escapeHtml((c.author&&c.author.email) || c.author || '—')}</div>
            <div class="small-note">Status: ${escapeHtml(c.status)}</div>
            <div class="mt-3">
              <button id="btnResolve" class="btn btn-success w-100 mb-2">Mark Resolved</button>
              <button id="btnBack2" class="btn btn-outline-secondary w-100">Back</button>
            </div>
          </div>
        </div>
      </div>
    `;

    $('#btnAdminBack').onclick = () => renderApp();
    $('#btnBack2').onclick = () => renderApp();
    $('#btnResolve').onclick = () => {
      adminMarkResolved(id);
    };
    $('#btnAddNote').onclick = async () => {
      const note = $('#adminNote').value.trim();
      const status = $('#adminStatus').value;
      if (!note) return alert('Add a note');
      if (API && API.base) {
        try {
          await API.request('/api/complaints/'+id, { method: 'PUT', body: JSON.stringify({ status, note }) });
          alert('Saved via API');
          renderApp();
          return;
        } catch (err) {
          alert('Save failed: '+(err.payload?.error||err.message));
          return;
        }
      }
      const complaints = readComplaints();
      const idx = complaints.findIndex(x=>x.id===id);
      complaints[idx].timeline.push({ tag: status, time: new Date().toISOString(), note });
      complaints[idx].status = status;
      writeComplaints(complaints);
      alert('Saved');
      renderApp();
    };
  }

  async function adminMarkResolved(id){
    if (API && API.base) {
      try {
        await API.request('/api/complaints/'+id, { method: 'PUT', body: JSON.stringify({ status: 'Resolved', note: 'Marked resolved by admin' }) });
        alert('Marked Resolved via API');
        renderApp();
        return;
      } catch (err) {
        alert('Operation failed: '+(err.payload?.error||err.message));
        return;
      }
    }
    const complaints = readComplaints();
    const idx = complaints.findIndex(x=>x.id===id);
    if (idx === -1) return alert('Not found');
    complaints[idx].status = 'Resolved';
    complaints[idx].timeline.push({ tag:'Resolved', time: new Date().toISOString(), note:'Marked resolved by admin' });
    writeComplaints(complaints);
    alert('Marked Resolved');
    renderApp();
  }

  async function adminAssign(id){
    if (API && API.base) {
      const name = prompt('Assign to (enter admin name/email):','dept@uni.edu');
      if (!name) return;
      try {
        await API.request('/api/complaints/'+id, { method: 'PUT', body: JSON.stringify({ assignTo: name, note: 'Assigned to '+name }) });
        alert('Assigned via API');
        renderApp();
        return;
      } catch (err) {
        alert('Operation failed: '+(err.payload?.error||err.message));
        return;
      }
    }
    const complaints = readComplaints();
    const idx = complaints.findIndex(x=>x.id===id);
    if (idx === -1) return alert('Not found');
    const name = prompt('Assign to (enter admin name/email):','dept@uni.edu');
    if (!name) return;
    complaints[idx].assignedTo = name;
    complaints[idx].timeline.push({ tag:'Assigned', time: new Date().toISOString(), note:`Assigned to ${name}`});
    writeComplaints(complaints);
    renderApp();
  }

  function escapeHtml(s){ return String(s||'').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

  document.getElementById('btnOpenLogin').addEventListener('click', ()=> showAuth('login'));
  document.getElementById('btnOpenRegister').addEventListener('click', ()=> showAuth('register'));

  seedIfEmpty();
  renderApp();
})();
