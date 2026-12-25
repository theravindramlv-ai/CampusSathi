const TOKEN_KEY = 'campussaathi_token';
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const authView = document.getElementById('authView');
const dashboardView = document.getElementById('dashboardView');
const logoutBtn = document.getElementById('logoutBtn');

const loginTab = document.getElementById('loginTab');
const signupTab = document.getElementById('signupTab');
const loginForm = document.getElementById('loginForm');
const signupForm = document.getElementById('signupForm');
const authError = document.getElementById('authError');
const authSuccess = document.getElementById('authSuccess');

const profileForm = document.getElementById('profileForm');
const profileMsg = document.getElementById('profileMsg');
const learnSkillForm = document.getElementById('learnSkillForm');
const teachSkillForm = document.getElementById('teachSkillForm');
const availabilityForm = document.getElementById('availabilityForm');
const refreshMatchesBtn = document.getElementById('refreshMatchesBtn');
const connMsg = document.getElementById('connMsg');
const sessionForm = document.getElementById('sessionForm');

let campusLocationsCache = [];
let connectionsByPeerId = new Map();

function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

async function apiFetch(url, options = {}) {
  const token = getToken();
  const headers = { ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body) headers['Content-Type'] = 'application/json';
  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'Request failed');
    err.status = res.status;
    throw err;
  }
  return data;
}

function showMessage(el, text, isError = false) {
  if (!text) {
    el.classList.add('hidden');
    el.textContent = '';
    return;
  }
  el.textContent = text;
  el.classList.remove('hidden', 'error', 'success');
  el.classList.add(isError ? 'error' : 'success');
}

function setAuthMessage(el, text) {
  authError.classList.add('hidden');
  authSuccess.classList.add('hidden');
  if (text) {
    el.textContent = text;
    el.classList.remove('hidden');
  }
}

function setMode(mode) {
  setAuthMessage(authError, '');
  if (mode === 'login') {
    loginTab.classList.add('active');
    signupTab.classList.remove('active');
    loginForm.classList.remove('hidden');
    signupForm.classList.add('hidden');
  } else {
    signupTab.classList.add('active');
    loginTab.classList.remove('active');
    signupForm.classList.remove('hidden');
    loginForm.classList.add('hidden');
  }
}

loginTab.addEventListener('click', () => setMode('login'));
signupTab.addEventListener('click', () => setMode('signup'));

function renderHeaderAndProfile(student) {
  document.getElementById('welcomeHeading').textContent = `Welcome, ${student.full_name}!`;
  document.getElementById('studentMeta').textContent =
    `${student.department} • Year ${student.academic_year} • ${student.email}`;

  const avatarEl = document.getElementById('studentAvatar');
  if (avatarEl) {
    avatarEl.textContent = student.full_name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join('');
  }

  document.getElementById('profName').value = student.full_name || '';
  document.getElementById('profDept').value = student.department || '';
  document.getElementById('profYear').value = String(student.academic_year || 1);
  document.getElementById('profBio').value = student.bio || '';
  document.getElementById('profBuildGoal').value = student.build_goal || '';
}

function renderSkillChips(containerId, skills) {
  const el = document.getElementById(containerId);
  el.innerHTML = '';

  if (!skills.length) {
    const empty = document.createElement('span');
    empty.className = 'empty-note';
    empty.textContent = 'None added yet.';
    el.appendChild(empty);
    return;
  }

  skills.forEach((s) => {
    const chip = document.createElement('span');
    chip.className = 'chip chip-editable';

    const label = document.createElement('span');
    label.textContent = s.name;

    const lvl = document.createElement('span');
    lvl.className = 'chip-level';
    lvl.textContent = `Lv ${s.proficiency}`;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip-remove';
    btn.title = 'Remove';
    btn.textContent = '×';
    btn.addEventListener('click', async () => {
      try {
        await apiFetch(`/api/profile/skills/${s.id}`, { method: 'DELETE' });
        await loadFullProfile();
      } catch (err) {
        showMessage(profileMsg, err.message, true);
      }
    });

    chip.append(label, lvl, btn);
    el.appendChild(chip);
  });
}

function formatTime(t) {
  const [hh, mm] = String(t).split(':');
  const h = Number(hh);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${h12}:${mm} ${suffix}`;
}

function renderAvailability(slots) {
  const el = document.getElementById('availabilityList');
  el.innerHTML = '';

  if (!slots.length) {
    const li = document.createElement('li');
    li.className = 'empty-note';
    li.textContent = 'No time slots added yet.';
    el.appendChild(li);
    return;
  }

  slots.forEach((slot) => {
    const li = document.createElement('li');
    li.className = 'slot-item';

    const info = document.createElement('div');
    const day = document.createElement('strong');
    day.textContent = DAY_NAMES[slot.day_of_week] || 'Day';
    const time = document.createElement('small');
    time.textContent = `${formatTime(slot.start_time)} – ${formatTime(slot.end_time)}`;
    info.append(day, time);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'slot-remove';
    btn.title = 'Remove slot';
    btn.textContent = '×';
    btn.addEventListener('click', async () => {
      try {
        await apiFetch(`/api/profile/availability/${slot.id}`, { method: 'DELETE' });
        await loadFullProfile();
      } catch (err) {
        showMessage(profileMsg, err.message, true);
      }
    });

    li.append(info, btn);
    el.appendChild(li);
  });
}

async function loadCatalog() {
  const learnSelect = document.getElementById('learnSkillSelect');
  const teachSelect = document.getElementById('teachSkillSelect');
  const locationsEl = document.getElementById('locationsList');

  try {
    const [{ skills }, { locations }] = await Promise.all([
      apiFetch('/api/skills'),
      apiFetch('/api/locations'),
    ]);

    const populateSelect = (selectEl) => {
      selectEl.innerHTML = '<option value="">Select a skill...</option>';
      skills.forEach((s) => {
        const opt = document.createElement('option');
        opt.value = String(s.id);
        opt.textContent = s.name;
        selectEl.appendChild(opt);
      });
    };

    populateSelect(learnSelect);
    populateSelect(teachSelect);

    locationsEl.innerHTML = '';
    campusLocationsCache = locations;
    const sessionLocSelect = document.getElementById('sessionLocationSelect');
    if (sessionLocSelect) {
      sessionLocSelect.innerHTML = '';
      locations.forEach((loc) => {
        const opt = document.createElement('option');
        opt.value = String(loc.id);
        opt.textContent = loc.name;
        sessionLocSelect.appendChild(opt);
      });
    }

    locations.forEach((loc) => {
      const li = document.createElement('li');
      const strong = document.createElement('strong');
      strong.textContent = loc.name;
      const small = document.createElement('small');
      small.textContent = `${loc.building} — ${loc.description}`;
      li.append(strong, small);
      locationsEl.appendChild(li);
    });
  } catch {
    locationsEl.textContent = 'Could not load campus locations.';
  }
}

async function loadMatches() {
  const container = document.getElementById('matchesList');
  if (!container) return;

  try {
    const { matches, meta } = await apiFetch('/api/matches');
    latestCounts.matches = matches.length;
    updateOrbitCoreStats();
    container.innerHTML = '';

    if (!matches.length) {
      const empty = document.createElement('div');
      empty.className = 'match-empty';
      empty.textContent =
        meta.myLearnCount === 0 && meta.myTeachCount === 0
          ? 'Add skills under "Learn" and "Teach" below to discover compatible campus peers!'
          : 'No overlapping matches yet — try adding another skill or availability slot.';
      container.appendChild(empty);
      return;
    }

    matches.forEach((m) => {
      const card = document.createElement('article');
      card.className = 'match-card';

      // Header row
      const head = document.createElement('div');
      head.className = 'match-head';

      const idWrap = document.createElement('div');
      idWrap.className = 'match-identity';

      const avatar = document.createElement('div');
      avatar.className = 'match-avatar';
      avatar.textContent = m.student.full_name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((p) => p[0].toUpperCase())
        .join('');

      const nameBlock = document.createElement('div');
      const name = document.createElement('div');
      name.className = 'match-name';
      name.textContent = m.student.full_name;
      const metaText = document.createElement('div');
      metaText.className = 'match-meta';
      metaText.textContent = `${m.student.department} • Year ${m.student.academic_year}`;
      nameBlock.append(name, metaText);

      idWrap.append(avatar, nameBlock);

      const score = document.createElement('span');
      score.className = 'score-pill';
      score.textContent = `${m.score} pts`;

      head.append(idWrap, score);
      card.appendChild(head);

      if (m.isMutual) {
        const mutual = document.createElement('span');
        mutual.className = 'mutual-tag';
        mutual.textContent = '★ Mutual Skill Swap';
        card.appendChild(mutual);
      }

      if (m.student.bio) {
        const bio = document.createElement('p');
        bio.className = 'match-bio';
        bio.textContent = m.student.bio;
        card.appendChild(bio);
      }

      if (m.theyCanTeachYou.length) {
        const sec = document.createElement('div');
        const lbl = document.createElement('div');
        lbl.className = 'match-section-label';
        lbl.textContent = 'Can teach you';
        const chips = document.createElement('div');
        chips.className = 'match-chips';
        m.theyCanTeachYou.forEach((s) => {
          const c = document.createElement('span');
          c.className = 'match-chip match-chip-teach';
          c.textContent = `${s.name} (Lv ${s.proficiency})`;
          chips.appendChild(c);
        });
        sec.append(lbl, chips);
        card.appendChild(sec);
      }

      if (m.youCanTeachThem.length) {
        const sec = document.createElement('div');
        const lbl = document.createElement('div');
        lbl.className = 'match-section-label';
        lbl.textContent = 'Wants to learn from you';
        const chips = document.createElement('div');
        chips.className = 'match-chips';
        m.youCanTeachThem.forEach((s) => {
          const c = document.createElement('span');
          c.className = 'match-chip match-chip-swap';
          c.textContent = s.name;
          chips.appendChild(c);
        });
        sec.append(lbl, chips);
        card.appendChild(sec);
      }

      if (m.sharedSlots.length) {
        const slotDiv = document.createElement('div');
        slotDiv.className = 'match-slots';
        const first = m.sharedSlots[0];
        const extra = m.sharedSlots.length > 1 ? ` (+${m.sharedSlots.length - 1} more)` : '';
        slotDiv.textContent = `Shared time: ${DAY_NAMES[first.day_of_week]} ${formatTime(first.start_time)}–${formatTime(first.end_time)}${extra}`;
        card.appendChild(slotDiv);
      }

      // Connect button / status pill
      const actionRow = document.createElement('div');
      actionRow.className = 'match-action-row';
      const existingConn = connectionsByPeerId.get(m.student.id);

      if (existingConn) {
        const pill = document.createElement('span');
        pill.className = `conn-status-pill conn-status-${existingConn.status}`;
        if (existingConn.status === 'pending') {
          pill.textContent =
            existingConn.direction === 'sent' ? 'Request Sent' : 'Reply in Connections';
        } else if (existingConn.status === 'accepted') {
          pill.textContent = 'Connected ✓';
        } else {
          pill.textContent = existingConn.status;
        }
        actionRow.appendChild(pill);
      } else {
        const connectBtn = document.createElement('button');
        connectBtn.type = 'button';
        connectBtn.className = 'btn-connect';
        connectBtn.textContent = 'Connect';
        connectBtn.addEventListener('click', async () => {
          showMessage(connMsg, '');
          try {
            await apiFetch('/api/connections', {
              method: 'POST',
              body: JSON.stringify({
                receiverId: m.student.id,
                message: 'Hi! Would love to learn together on CampusSaathi.',
              }),
            });
            showMessage(connMsg, `Connection request sent to ${m.student.full_name}!`, false);
            await loadConnectionsAndSessions();
            await loadMatches();
          } catch (err) {
            showMessage(connMsg, err.message, true);
          }
        });
        actionRow.appendChild(connectBtn);
      }

      card.appendChild(actionRow);
      container.appendChild(card);
    });
  } catch {
    container.innerHTML = '<div class="match-empty">Could not load matches right now.</div>';
  }
}

async function loadConnectionsAndSessions() {
  const connEl = document.getElementById('connectionsList');
  const sessEl = document.getElementById('sessionsList');
  const sessHint = document.getElementById('sessionHint');
  const sessConnSelect = document.getElementById('sessionConnSelect');
  if (!connEl || !sessEl) return;

  const [{ connections }, { sessions }] = await Promise.all([
    apiFetch('/api/connections'),
    apiFetch('/api/sessions'),
  ]);

  connectionsByPeerId = new Map(connections.map((c) => [c.peer.id, c]));

  // Render connections
  connEl.innerHTML = '';
  if (!connections.length) {
    const li = document.createElement('li');
    li.className = 'empty-note';
    li.textContent = 'No connections yet — click Connect on a match card above.';
    connEl.appendChild(li);
  } else {
    connections.forEach((c) => {
      const li = document.createElement('li');
      li.className = 'item-row';

      const head = document.createElement('div');
      head.className = 'item-head';
      const title = document.createElement('strong');
      title.textContent = c.peer.full_name;
      const badge = document.createElement('span');
      badge.className = `conn-status-pill conn-status-${c.status}`;
      badge.textContent = c.status;
      head.append(title, badge);

      const meta = document.createElement('small');
      meta.textContent = `${c.peer.department} • Year ${c.peer.academic_year} (${c.direction})`;

      li.append(head, meta);

      if (c.status === 'pending') {
        const actions = document.createElement('div');
        actions.className = 'item-actions';

        if (c.direction === 'received') {
          const acceptBtn = document.createElement('button');
          acceptBtn.type = 'button';
          acceptBtn.className = 'btn-mini btn-mini-primary';
          acceptBtn.textContent = 'Accept';
          acceptBtn.addEventListener('click', () => updateConnection(c.id, 'accept'));

          const declineBtn = document.createElement('button');
          declineBtn.type = 'button';
          declineBtn.className = 'btn-mini btn-mini-danger';
          declineBtn.textContent = 'Decline';
          declineBtn.addEventListener('click', () => updateConnection(c.id, 'decline'));

          actions.append(acceptBtn, declineBtn);
        } else {
          const cancelBtn = document.createElement('button');
          cancelBtn.type = 'button';
          cancelBtn.className = 'btn-mini btn-mini-danger';
          cancelBtn.textContent = 'Cancel Request';
          cancelBtn.addEventListener('click', () => updateConnection(c.id, 'cancel'));
          actions.appendChild(cancelBtn);
        }
        li.appendChild(actions);
      }

      connEl.appendChild(li);
    });
  }

  // Toggle session form based on accepted connections
  const accepted = connections.filter((c) => c.status === 'accepted');
  if (accepted.length) {
    sessionForm.classList.remove('hidden');
    sessHint.classList.add('hidden');
    sessConnSelect.innerHTML = '';
    accepted.forEach((c) => {
      const opt = document.createElement('option');
      opt.value = String(c.id);
      opt.textContent = `Meet with ${c.peer.full_name}`;
      sessConnSelect.appendChild(opt);
    });
  } else {
    sessionForm.classList.add('hidden');
    sessHint.classList.remove('hidden');
  }

  // Render sessions
  sessEl.innerHTML = '';
  if (!sessions.length) {
    const li = document.createElement('li');
    li.className = 'empty-note';
    li.textContent = 'No sessions scheduled yet.';
    sessEl.appendChild(li);
    return;
  }

  sessions.forEach((s) => {
    const li = document.createElement('li');
    li.className = 'item-row';

    const head = document.createElement('div');
    head.className = 'item-head';
    const title = document.createElement('strong');
    title.textContent = s.topic;
    const badge = document.createElement('span');
    badge.className = `conn-status-pill conn-status-${s.status}`;
    badge.textContent = s.status;
    head.append(title, badge);

    const when = new Date(s.scheduled_at).toLocaleString([], {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
    const meta = document.createElement('small');
    meta.textContent = `With ${s.peer_name} • ${when} (${s.duration_mins}m) • ${s.location_name || 'Campus'}`;

    li.append(head, meta);

    if (s.status === 'proposed' || s.status === 'confirmed') {
      const actions = document.createElement('div');
      actions.className = 'item-actions';
      if (s.status === 'proposed') {
        const confirmBtn = document.createElement('button');
        confirmBtn.type = 'button';
        confirmBtn.className = 'btn-mini btn-mini-primary';
        confirmBtn.textContent = 'Confirm';
        confirmBtn.addEventListener('click', () => updateSession(s.id, 'confirmed'));
        actions.appendChild(confirmBtn);
      }
      const doneBtn = document.createElement('button');
      doneBtn.type = 'button';
      doneBtn.className = 'btn-mini';
      doneBtn.textContent = 'Mark Done';
      doneBtn.addEventListener('click', () => updateSession(s.id, 'completed'));

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'btn-mini btn-mini-danger';
      cancelBtn.textContent = 'Cancel';
      cancelBtn.addEventListener('click', () => updateSession(s.id, 'cancelled'));

      actions.append(doneBtn, cancelBtn);
      li.appendChild(actions);
    }

    sessEl.appendChild(li);
  });
}

async function updateConnection(id, action) {
  showMessage(connMsg, '');
  try {
    await apiFetch(`/api/connections/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ action }),
    });
    await loadConnectionsAndSessions();
    await loadMatches();
  } catch (err) {
    showMessage(connMsg, err.message, true);
  }
}

async function updateSession(id, status) {
  showMessage(connMsg, '');
  try {
    await apiFetch(`/api/sessions/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    await loadConnectionsAndSessions();
  } catch (err) {
    showMessage(connMsg, err.message, true);
  }
}

sessionForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  showMessage(connMsg, '');
  try {
    await apiFetch('/api/sessions', {
      method: 'POST',
      body: JSON.stringify({
        connectionId: Number(document.getElementById('sessionConnSelect').value),
        locationId: Number(document.getElementById('sessionLocationSelect').value),
        topic: document.getElementById('sessionTopic').value.trim(),
        scheduledAt: new Date(document.getElementById('sessionDateTime').value).toISOString(),
        durationMins: Number(document.getElementById('sessionDuration').value),
      }),
    });
    sessionForm.reset();
    showMessage(connMsg, 'Session scheduled!', false);
    await loadConnectionsAndSessions();
  } catch (err) {
    showMessage(connMsg, err.message, true);
  }
});

async function loadFullProfile() {
  const data = await apiFetch('/api/profile/me');
  renderHeaderAndProfile(data.student);
  renderSkillChips('learnSkillsList', data.learnSkills);
  renderSkillChips('teachSkillsList', data.teachSkills);
  renderAvailability(data.availability);
  await loadConnectionsAndSessions();
  await loadMatches();
}

refreshMatchesBtn.addEventListener('click', loadMatches);

async function enterDashboard() {
  authView.classList.add('hidden');
  dashboardView.classList.remove('hidden');
  logoutBtn.classList.remove('hidden');
  showMessage(profileMsg, '');
  setOrbit(activeOrbit);
  await Promise.all([loadCatalog(), loadFullProfile(), loadProjects(), loadMarathons()]);
}

function renderAuth() {
  dashboardView.classList.add('hidden');
  logoutBtn.classList.add('hidden');
  authView.classList.remove('hidden');
}

// Auth form handlers
loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  setAuthMessage(authError, '');
  try {
    const data = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: document.getElementById('loginEmail').value.trim(),
        password: document.getElementById('loginPassword').value,
      }),
    });
    localStorage.setItem(TOKEN_KEY, data.token);
    loginForm.reset();
    await enterDashboard();
  } catch (err) {
    setAuthMessage(authError, err.message);
  }
});

signupForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  setAuthMessage(authError, '');
  try {
    const data = await apiFetch('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        fullName: document.getElementById('signupName').value.trim(),
        email: document.getElementById('signupEmail').value.trim(),
        department: document.getElementById('signupDept').value.trim(),
        academicYear: Number(document.getElementById('signupYear').value),
        password: document.getElementById('signupPassword').value,
      }),
    });
    localStorage.setItem(TOKEN_KEY, data.token);
    signupForm.reset();
    await enterDashboard();
  } catch (err) {
    setAuthMessage(authError, err.message);
  }
});

// Profile save handler
profileForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  showMessage(profileMsg, '');
  try {
    const data = await apiFetch('/api/profile/me', {
      method: 'PUT',
      body: JSON.stringify({
        fullName: document.getElementById('profName').value.trim(),
        department: document.getElementById('profDept').value.trim(),
        academicYear: Number(document.getElementById('profYear').value),
        bio: document.getElementById('profBio').value.trim(),
        buildGoal: document.getElementById('profBuildGoal').value.trim(),
      }),
    });
    renderHeaderAndProfile(data.student);
    showMessage(profileMsg, 'Profile saved!', false);
  } catch (err) {
    showMessage(profileMsg, err.message, true);
  }
});

// Add learn / teach skills
async function handleAddSkill(kind, selectId, levelId) {
  showMessage(profileMsg, '');
  const skillId = Number(document.getElementById(selectId).value);
  const proficiency = Number(document.getElementById(levelId).value);
  if (!skillId) return;
  try {
    await apiFetch('/api/profile/skills', {
      method: 'POST',
      body: JSON.stringify({ skillId, kind, proficiency }),
    });
    document.getElementById(selectId).value = '';
    await loadFullProfile();
  } catch (err) {
    showMessage(profileMsg, err.message, true);
  }
}

learnSkillForm.addEventListener('submit', (e) => {
  e.preventDefault();
  handleAddSkill('learn', 'learnSkillSelect', 'learnSkillLevel');
});

teachSkillForm.addEventListener('submit', (e) => {
  e.preventDefault();
  handleAddSkill('teach', 'teachSkillSelect', 'teachSkillLevel');
});

// Add availability slot
availabilityForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  showMessage(profileMsg, '');
  try {
    await apiFetch('/api/profile/availability', {
      method: 'POST',
      body: JSON.stringify({
        dayOfWeek: Number(document.getElementById('availDay').value),
        startTime: document.getElementById('availStart').value,
        endTime: document.getElementById('availEnd').value,
      }),
    });
    await loadFullProfile();
  } catch (err) {
    showMessage(profileMsg, err.message, true);
  }
});

logoutBtn.addEventListener('click', () => {
  localStorage.removeItem(TOKEN_KEY);
  const faviconEl = document.getElementById('appFavicon');
  if (faviconEl) faviconEl.href = 'assets/campussaathi-logo.jpg';
  renderAuth();
  setMode('login');
});

async function bootstrap() {
  if (!getToken()) return renderAuth();
  try {
    await enterDashboard();
  } catch {
    localStorage.removeItem(TOKEN_KEY);
    renderAuth();
  }
}

// ===== Animated Orbital Circle Hub + Project Collab + Skill Marathons (v2) =====
const ORBIT_META = {
  projects: {
    label: 'Project Collab',
    panelId: 'orbitProjects',
    favicon: 'assets/project-collab.jpg',
  },
  marathons: {
    label: 'Skill Marathon',
    panelId: 'orbitMarathons',
    favicon: 'assets/skill-marathon.jpg',
  },
  matches: {
    label: 'Peer Matches',
    panelId: 'orbitMatches',
    favicon: 'assets/campussaathi-logo.jpg',
  },
  profile: {
    label: 'My Skills',
    panelId: 'orbitProfile',
    favicon: 'assets/campussaathi-logo.jpg',
  },
};

let activeOrbit = 'projects';
let activeStageFilter = 'all';
let activeProjStatusFilter = 'all';
let allProjectsCache = [];
let allMarathonsCache = [];
let latestCounts = { projects: 0, marathons: 0, matches: 0 };

function showToast(text, isError = false) {
  const root = document.getElementById('toastRoot');
  if (!root || !text) return;
  const el = document.createElement('div');
  el.className = `toast ${isError ? 'toast-error' : 'toast-success'}`;
  el.textContent = text;
  root.appendChild(el);
  setTimeout(() => {
    el.classList.add('toast-out');
    setTimeout(() => el.remove(), 240);
  }, 3200);
}

function timeAgo(iso) {
  const diffSec = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000));
  if (diffSec < 60) return 'just now';
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const days = Math.floor(hr / 24);
  return `${days}d ago`;
}

function updateOrbitCoreStats() {
  const coreStat = document.getElementById('orbitCoreStat');
  const pCount = document.getElementById('projectsNodeCount');
  const mCount = document.getElementById('marathonsNodeCount');
  const matchCount = document.getElementById('matchesNodeCount');
  if (coreStat) coreStat.textContent = `${latestCounts.projects} projects • ${latestCounts.marathons} sprints`;
  if (pCount) pCount.textContent = `${latestCounts.projects} live`;
  if (mCount) mCount.textContent = `${latestCounts.marathons} active`;
  if (matchCount) matchCount.textContent = latestCounts.matches ? `${latestCounts.matches} ranked` : 'Campus peers';
}

function setOrbit(key) {
  const meta = ORBIT_META[key];
  if (!meta) return;
  activeOrbit = key;

  const stage = document.getElementById('orbitStage');
  if (stage) stage.dataset.active = key;

  document.querySelectorAll('.orbit-node').forEach((btn) => {
    const isSelected = btn.dataset.orbit === key;
    btn.classList.toggle('active', isSelected);
    btn.setAttribute('aria-pressed', String(isSelected));
  });
  document.querySelectorAll('.orbit-panel').forEach((panel) => {
    panel.classList.toggle('hidden', panel.id !== meta.panelId);
  });

  const coreLabel = document.getElementById('orbitCoreLabel');
  if (coreLabel) coreLabel.textContent = meta.label;

  const faviconEl = document.getElementById('appFavicon');
  if (faviconEl) faviconEl.href = meta.favicon;
}

document.querySelectorAll('.orbit-node').forEach((btn) => {
  btn.addEventListener('click', () => setOrbit(btn.dataset.orbit));
});

// WhatsApp SVG icon helper
function createWhatsAppLink(url, label = 'Discuss on WhatsApp') {
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.className = 'btn-whatsapp';
  a.innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.5 14.1c-.2.6-1.3 1.2-1.8 1.3-.5.1-1.1.1-1.8-.1-.4-.1-1-.3-1.7-.6-3-1.3-4.9-4.3-5-4.5-.2-.2-1.2-1.6-1.2-3s.7-2.1 1-2.4c.3-.3.6-.4.8-.4h.6c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .6l-.4.5-.3.4c-.1.1-.2.3-.1.5.2.3.8 1.3 1.7 2.1 1.1 1 2.1 1.3 2.4 1.4.3.1.5.1.7-.1l.7-.8c.2-.2.4-.2.6-.1l1.9.9c.3.1.4.2.5.4.1.2.1.8-.1 1.4z"/></svg>`;
  const span = document.createElement('span');
  span.textContent = label;
  a.appendChild(span);
  return a;
}

function getInitials(name) {
  return String(name || 'S')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}

// ----- Project Collaboration -----
const toggleProjectFormBtn = document.getElementById('toggleProjectFormBtn');
const projectForm = document.getElementById('projectForm');
const projectMsg = document.getElementById('projectMsg');
const projectSearch = document.getElementById('projectSearch');

if (toggleProjectFormBtn && projectForm) {
  toggleProjectFormBtn.addEventListener('click', () => {
    projectForm.classList.toggle('hidden');
  });

  projectForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    showMessage(projectMsg, '');
    try {
      await apiFetch('/api/projects', {
        method: 'POST',
        body: JSON.stringify({
          title: document.getElementById('projTitle').value.trim(),
          techStack: document.getElementById('projTech').value.trim(),
          description: document.getElementById('projDesc').value.trim(),
          whatsappNumber: document.getElementById('projWhatsapp').value.trim(),
        }),
      });
      projectForm.reset();
      projectForm.classList.add('hidden');
      showToast('Project published! Peers can join & message you on WhatsApp.');
      await loadProjects();
    } catch (err) {
      showMessage(projectMsg, err.message, true);
      showToast(err.message, true);
    }
  });
}

if (projectSearch) {
  projectSearch.addEventListener('input', renderProjectsGrid);
}

document.querySelectorAll('.status-pill').forEach((pill) => {
  pill.addEventListener('click', () => {
    activeProjStatusFilter = pill.dataset.projStatus;
    document.querySelectorAll('.status-pill').forEach((el) => {
      el.classList.toggle('active', el.dataset.projStatus === activeProjStatusFilter);
    });
    renderProjectsGrid();
  });
});

function renderProjectsGrid() {
  const grid = document.getElementById('projectsGrid');
  if (!grid) return;

  const q = (projectSearch ? projectSearch.value : '').trim().toLowerCase();
  const filtered = allProjectsCache.filter((p) => {
    const statusOk = activeProjStatusFilter === 'all' || p.status === activeProjStatusFilter;
    const hay = `${p.title} ${p.description} ${p.tech_stack.join(' ')} ${p.creator.full_name}`.toLowerCase();
    return statusOk && (!q || hay.includes(q));
  });

  grid.innerHTML = '';
  if (!filtered.length) {
    grid.innerHTML = '<div class="match-empty">No matching projects found — try another tech keyword or click "+ Post Project".</div>';
    return;
  }

  filtered.forEach((p) => {
    const card = document.createElement('article');
    card.className = 'collab-card';

    const head = document.createElement('div');
    head.className = 'item-head';
    const title = document.createElement('h3');
    title.className = 'collab-title';
    title.textContent = p.title;
    const status = document.createElement('span');
    const pillTone = p.status === 'open' ? 'accepted' : p.status === 'completed' ? 'completed' : 'pending';
    status.className = `conn-status-pill conn-status-${pillTone}`;
    status.textContent = p.status.replace('_', ' ');
    head.append(title, status);

    const meta = document.createElement('small');
    meta.className = 'match-meta';
    meta.textContent = `By ${p.creator.full_name} • ${p.creator.department} (Yr ${p.creator.academic_year})`;

    const desc = document.createElement('p');
    desc.className = 'collab-desc';
    desc.textContent = p.description;

    const techWrap = document.createElement('div');
    techWrap.className = 'match-chips';
    p.tech_stack.forEach((tech) => {
      const chip = document.createElement('span');
      chip.className = 'match-chip match-chip-teach';
      chip.textContent = tech;
      techWrap.appendChild(chip);
    });

    const memWrap = document.createElement('div');
    memWrap.className = 'member-stack';
    const avRow = document.createElement('div');
    avRow.className = 'avatar-row';
    p.members.slice(0, 5).forEach((m) => {
      const av = document.createElement('span');
      av.className = 'mini-avatar';
      av.title = `${m.full_name} (${m.role})`;
      av.textContent = getInitials(m.full_name);
      avRow.appendChild(av);
    });
    const memText = document.createElement('small');
    memText.className = 'match-meta';
    memText.textContent = `${p.members.length} collaborator${p.members.length === 1 ? '' : 's'}`;
    memWrap.append(avRow, memText);

    const actions = document.createElement('div');
    actions.className = 'collab-actions';

    if (p.isCreator) {
      const statusSel = document.createElement('select');
      statusSel.className = 'status-select';
      statusSel.title = 'Update project status';
      [
        ['open', 'Open'],
        ['in_progress', 'In Progress'],
        ['completed', 'Completed'],
      ].forEach(([val, lbl]) => {
        const opt = document.createElement('option');
        opt.value = val;
        opt.textContent = lbl;
        if (p.status === val) opt.selected = true;
        statusSel.appendChild(opt);
      });
      statusSel.addEventListener('change', async () => {
        try {
          await apiFetch(`/api/projects/${p.id}`, {
            method: 'PATCH',
            body: JSON.stringify({ status: statusSel.value }),
          });
          showToast('Project status updated.');
          await loadProjects();
        } catch (err) {
          showToast(err.message, true);
        }
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-mini btn-mini-danger';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', async () => {
        if (!confirm(`Delete "${p.title}"?`)) return;
        try {
          await apiFetch(`/api/projects/${p.id}`, { method: 'DELETE' });
          showToast('Project deleted.');
          await loadProjects();
        } catch (err) {
          showToast(err.message, true);
        }
      });

      actions.append(statusSel, delBtn);
    } else if (p.isMember) {
      const leaveBtn = document.createElement('button');
      leaveBtn.type = 'button';
      leaveBtn.className = 'btn-mini btn-mini-danger';
      leaveBtn.textContent = 'Leave Team';
      leaveBtn.addEventListener('click', async () => {
        try {
          await apiFetch(`/api/projects/${p.id}/join`, { method: 'DELETE' });
          showToast(`Left "${p.title}".`);
          await loadProjects();
        } catch (err) {
          showToast(err.message, true);
        }
      });
      actions.appendChild(leaveBtn);
    } else {
      const roleSelect = document.createElement('select');
      roleSelect.className = 'role-select';
      roleSelect.ariaLabel = 'Choose your role';
      ['Frontend', 'Backend', 'Full Stack', 'UI/UX', 'ML / Data', 'Docs & QA'].forEach((r) => {
        const opt = document.createElement('option');
        opt.value = r;
        opt.textContent = r;
        roleSelect.appendChild(opt);
      });

      const joinBtn = document.createElement('button');
      joinBtn.type = 'button';
      joinBtn.className = 'btn-connect';
      joinBtn.textContent = 'Join';
      joinBtn.addEventListener('click', async () => {
        try {
          await apiFetch(`/api/projects/${p.id}/join`, {
            method: 'POST',
            body: JSON.stringify({ role: roleSelect.value }),
          });
          showToast(`Joined "${p.title}" as ${roleSelect.value}!`);
          await loadProjects();
        } catch (err) {
          showToast(err.message, true);
        }
      });
      actions.append(roleSelect, joinBtn);
    }

    if (p.hasWhatsApp && p.whatsappUrl) {
      actions.appendChild(createWhatsAppLink(p.whatsappUrl, 'WhatsApp'));
    }

    card.append(head, meta, desc, techWrap, memWrap, actions);
    grid.appendChild(card);
  });
}

async function loadProjects() {
  const grid = document.getElementById('projectsGrid');
  if (!grid) return;

  try {
    const { projects } = await apiFetch('/api/projects');
    allProjectsCache = projects;
    latestCounts.projects = projects.length;
    updateOrbitCoreStats();
    renderProjectsGrid();
  } catch {
    grid.innerHTML = '<div class="match-empty">Could not load projects right now.</div>';
  }
}

// ----- Skill Marathon -----
const toggleMarathonFormBtn = document.getElementById('toggleMarathonFormBtn');
const marathonForm = document.getElementById('marathonForm');
const marathonMsg = document.getElementById('marathonMsg');
const marathonSearch = document.getElementById('marathonSearch');

if (toggleMarathonFormBtn && marathonForm) {
  toggleMarathonFormBtn.addEventListener('click', () => {
    marathonForm.classList.toggle('hidden');
  });

  marathonForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    showMessage(marathonMsg, '');
    try {
      await apiFetch('/api/marathons', {
        method: 'POST',
        body: JSON.stringify({
          title: document.getElementById('marTitle').value.trim(),
          skillName: document.getElementById('marSkill').value.trim(),
          stage: document.getElementById('marStage').value,
          goal: document.getElementById('marGoal').value.trim(),
          durationDays: Number(document.getElementById('marDuration').value),
          whatsappNumber: document.getElementById('marWhatsapp').value.trim(),
        }),
      });
      marathonForm.reset();
      marathonForm.classList.add('hidden');
      showToast('Skill Marathon launched! Same-stage peers can join now.');
      await loadMarathons();
    } catch (err) {
      showMessage(marathonMsg, err.message, true);
      showToast(err.message, true);
    }
  });
}

if (marathonSearch) {
  marathonSearch.addEventListener('input', renderMarathonsGrid);
}

document.querySelectorAll('.stage-pill').forEach((pill) => {
  pill.addEventListener('click', async () => {
    activeStageFilter = pill.dataset.stage;
    document.querySelectorAll('.stage-pill').forEach((el) => {
      el.classList.toggle('active', el.dataset.stage === activeStageFilter);
    });
    renderMarathonsGrid();
  });
});

// References global #ringGrad defined once in index.html (no duplicate SVG IDs)
function createProgressRing(percent) {
  const wrap = document.createElement('div');
  wrap.className = 'ring-wrap';
  const r = 30;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = c - (clamped / 100) * c;
  wrap.innerHTML = `
    <svg class="progress-ring" viewBox="0 0 72 72" aria-hidden="true">
      <circle class="ring-bg" cx="36" cy="36" r="${r}" />
      <circle class="ring-fill" cx="36" cy="36" r="${r}" stroke-dasharray="${c}" stroke-dashoffset="${offset}" />
    </svg>
    <span class="ring-label">${clamped}%</span>
  `;
  return wrap;
}

function renderMarathonsGrid() {
  const grid = document.getElementById('marathonsGrid');
  if (!grid) return;

  const q = (marathonSearch ? marathonSearch.value : '').trim().toLowerCase();
  const filtered = allMarathonsCache.filter((m) => {
    const stageOk = activeStageFilter === 'all' || m.stage === activeStageFilter;
    const hay = `${m.title} ${m.skill_name} ${m.goal} ${m.stage}`.toLowerCase();
    return stageOk && (!q || hay.includes(q));
  });

  grid.innerHTML = '';
  if (!filtered.length) {
    grid.innerHTML = '<div class="match-empty">No marathons match this filter yet — launch one above!</div>';
    return;
  }

  filtered.forEach((m) => {
    const card = document.createElement('article');
    card.className = 'marathon-card';

    const top = document.createElement('div');
    top.className = 'marathon-top';
    const ringPct = m.isJoined ? m.myProgress : m.avgProgress;
    const ring = createProgressRing(ringPct);

    const info = document.createElement('div');
    const stageBadge = document.createElement('span');
    stageBadge.className = `stage-badge stage-${m.stage}`;
    stageBadge.textContent = `${m.stage} • ${m.duration_days}d`;
    const title = document.createElement('h3');
    title.className = 'collab-title';
    title.textContent = m.title;
    const skillMeta = document.createElement('small');
    skillMeta.className = 'match-meta';
    skillMeta.textContent = `${m.skill_name} • ${m.participants.length} peer${m.participants.length === 1 ? '' : 's'} at this stage`;
    info.append(stageBadge, title, skillMeta);

    top.append(ring, info);

    const goal = document.createElement('p');
    goal.className = 'collab-desc';
    goal.textContent = m.goal;

    card.append(top, goal);

    // Same-Stage Pace Tracker
    if (m.participants.length) {
      const tracker = document.createElement('div');
      tracker.className = 'pace-tracker';
      m.participants.slice(0, 4).forEach((p) => {
        const row = document.createElement('div');
        row.className = 'pace-row';

        const nameWrap = document.createElement('span');
        nameWrap.className = 'pace-name';
        const av = document.createElement('span');
        av.className = 'pace-avatar';
        av.textContent = getInitials(p.full_name);
        nameWrap.append(av, document.createTextNode(p.full_name.split(' ')[0]));

        const bar = document.createElement('div');
        bar.className = 'pace-bar';
        const fill = document.createElement('div');
        fill.className = 'pace-fill';
        fill.style.width = `${Math.max(4, p.progress_pct)}%`;
        bar.appendChild(fill);

        const pct = document.createElement('span');
        pct.className = 'pace-pct';
        pct.textContent = `${p.progress_pct}%`;

        row.append(nameWrap, bar, pct);
        tracker.appendChild(row);
      });
      card.appendChild(tracker);
    }

    // Interactive progress ring slider if joined
    if (m.isJoined) {
      const ctrl = document.createElement('div');
      ctrl.className = 'progress-control';
      const lbl = document.createElement('span');
      lbl.textContent = 'My pace:';
      const slider = document.createElement('input');
      slider.type = 'range';
      slider.min = '0';
      slider.max = '100';
      slider.step = '5';
      slider.value = String(m.myProgress);
      const valSpan = document.createElement('strong');
      valSpan.textContent = `${m.myProgress}%`;

      slider.addEventListener('input', () => {
        valSpan.textContent = `${slider.value}%`;
      });
      slider.addEventListener('change', async () => {
        try {
          await apiFetch(`/api/marathons/${m.id}/progress`, {
            method: 'PATCH',
            body: JSON.stringify({ progressPct: Number(slider.value) }),
          });
          showToast(`Progress updated to ${slider.value}%!`);
          await loadMarathons();
        } catch (err) {
          showToast(err.message, true);
        }
      });
      ctrl.append(lbl, slider, valSpan);
      card.appendChild(ctrl);
    }

    // Same-stage discussion notes with relative timestamps
    const notesBox = document.createElement('div');
    notesBox.className = 'notes-box';
    if (m.notes.length) {
      m.notes.slice(-3).forEach((n) => {
        const item = document.createElement('div');
        item.className = 'note-item';
        const who = document.createElement('strong');
        who.textContent = `${n.full_name.split(' ')[0]}: `;
        const ts = document.createElement('span');
        ts.className = 'note-time';
        ts.textContent = timeAgo(n.created_at);
        item.append(who, document.createTextNode(n.message), ts);
        notesBox.appendChild(item);
      });
    } else {
      const emptyNote = document.createElement('span');
      emptyNote.className = 'empty-note';
      emptyNote.textContent = 'No check-ins yet — say hi after joining!';
      notesBox.appendChild(emptyNote);
    }

    if (m.isJoined) {
      const noteForm = document.createElement('form');
      noteForm.className = 'note-form';
      const noteInput = document.createElement('input');
      noteInput.type = 'text';
      noteInput.placeholder = 'Share today’s progress or doubt...';
      noteInput.required = true;
      const sendBtn = document.createElement('button');
      sendBtn.type = 'submit';
      sendBtn.className = 'btn-mini btn-mini-primary';
      sendBtn.textContent = 'Post';
      noteForm.append(noteInput, sendBtn);
      noteForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const msg = noteInput.value.trim();
        if (!msg) return;
        try {
          await apiFetch(`/api/marathons/${m.id}/notes`, {
            method: 'POST',
            body: JSON.stringify({ message: msg }),
          });
          showToast('Check-in posted!');
          await loadMarathons();
        } catch (err) {
          showToast(err.message, true);
        }
      });
      notesBox.appendChild(noteForm);
    }
    card.appendChild(notesBox);

    // Action buttons
    const actions = document.createElement('div');
    actions.className = 'collab-actions';
    if (m.isCreator) {
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-mini btn-mini-danger';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', async () => {
        if (!confirm(`Delete marathon "${m.title}"?`)) return;
        try {
          await apiFetch(`/api/marathons/${m.id}`, { method: 'DELETE' });
          showToast('Marathon deleted.');
          await loadMarathons();
        } catch (err) {
          showToast(err.message, true);
        }
      });
      actions.appendChild(delBtn);
    } else if (m.isJoined) {
      const leaveBtn = document.createElement('button');
      leaveBtn.type = 'button';
      leaveBtn.className = 'btn-mini btn-mini-danger';
      leaveBtn.textContent = 'Leave';
      leaveBtn.addEventListener('click', async () => {
        try {
          await apiFetch(`/api/marathons/${m.id}/join`, { method: 'DELETE' });
          showToast(`Left "${m.title}".`);
          await loadMarathons();
        } catch (err) {
          showToast(err.message, true);
        }
      });
      actions.appendChild(leaveBtn);
    } else {
      const joinBtn = document.createElement('button');
      joinBtn.type = 'button';
      joinBtn.className = 'btn-connect';
      joinBtn.textContent = 'Join Marathon';
      joinBtn.addEventListener('click', async () => {
        try {
          await apiFetch(`/api/marathons/${m.id}/join`, { method: 'POST' });
          showToast(`Joined "${m.title}" — learn together!`);
          await loadMarathons();
        } catch (err) {
          showToast(err.message, true);
        }
      });
      actions.appendChild(joinBtn);
    }
    if (m.hasWhatsApp && m.whatsappUrl) {
      actions.appendChild(createWhatsAppLink(m.whatsappUrl, 'WhatsApp'));
    }
    card.appendChild(actions);

    grid.appendChild(card);
  });
}

async function loadMarathons() {
  const grid = document.getElementById('marathonsGrid');
  if (!grid) return;

  try {
    const { marathons } = await apiFetch('/api/marathons');
    allMarathonsCache = marathons;
    latestCounts.marathons = marathons.length;
    updateOrbitCoreStats();
    renderMarathonsGrid();
  } catch {
    grid.innerHTML = '<div class="match-empty">Could not load marathons right now.</div>';
  }
}

// Boot the app once all orbit & v2 handlers are initialized
bootstrap();

// ===== Obsidian Night Theme Toggle =====
const THEME_KEY = 'campussaathi_theme';
const themeToggle = document.getElementById('themeToggle');
const themeLabel = document.getElementById('themeLabel');

function syncThemeLabel() {
  if (!themeLabel) return;
  const isDark = document.documentElement.dataset.theme === 'dark';
  themeLabel.textContent = isDark ? 'Day' : 'Night';
  if (themeToggle) {
    themeToggle.setAttribute('aria-pressed', String(isDark));
    themeToggle.title = isDark ? 'Switch to Day theme' : 'Switch to Night theme';
  }
}

syncThemeLabel();

if (themeToggle) {
  themeToggle.addEventListener('click', () => {
    const isDark = document.documentElement.dataset.theme === 'dark';
    const next = isDark ? 'light' : 'dark';
    document.documentElement.dataset.theme = next === 'dark' ? 'dark' : '';
    localStorage.setItem(THEME_KEY, next);
    syncThemeLabel();
  });
}
