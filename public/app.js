let token = localStorage.getItem('token') || '';
let photos = []; // { file, url }
let allMatches = [];
let currentMatchIndex = 0;
let guestMode = false;
let selectedHobbies = [];
let currentChatUserId = null;
let chatPollTimer = null;

const allHobbies = [
  '电影', '音乐', '阅读', '旅行', '摄影', '运动', '健身', '跑步',
  '游泳', '羽毛球', '篮球', '足球', '网球', '乒乓球', '滑板', '瑜伽',
  '游戏', '动漫', '桌游', '剧本杀', '烘焙', '烹饪', '咖啡', '美食',
  '宠物', '植物', '手工', '绘画', '书法', '吉他', '钢琴', '唱歌',
  '露营', '徒步', '骑行', '钓鱼', '滑雪', '潜水', '攀岩', '冲浪',
  '编程', '科技', '设计', '写作', '哲学', '天文', '历史', '心理学'
];

const $ = (id) => document.getElementById(id);
const views = ['landing', 'register', 'login', 'forgot', 'home', 'matches'];

const roleMap = {
  undergraduate: '本科生',
  graduate: '研究生',
  alumni: '校友',
  both: '研究生+校友'
};

const statusMap = {
  in_school: '在校',
  internship: '异地实习',
  thesis_outside: '异地毕设',
  research_assignment: '分院/外派科研',
  working: '工作'
};

// ── 游客虚拟身份 ──
const guestProfiles = [
  { nickname: '陈同学', gender: 'male', birth_year: 2001, campus_or_institute: '计算机科学与技术学院', grade: '研二', current_status: 'research_assignment', current_city: '宁波', target_cities: '杭州,宁波', future_cities: '杭州', meet_frequency: 'biweekly', max_travel_hours: 3, relationship_goal: '认真恋爱', accepts_long_distance: 1, hobbies: '编程,游戏,健身,电影', bio: '在宁波研究院做科研，每两周回杭州一次，希望找到理解异地节奏的人。' },
  { nickname: '林同学', gender: 'female', birth_year: 2002, campus_or_institute: '医学院', grade: '研一', current_status: 'internship', current_city: '温州', target_cities: '杭州,温州', future_cities: '杭州', meet_frequency: 'monthly', max_travel_hours: 4, relationship_goal: '长期关系', accepts_long_distance: 1, hobbies: '阅读,瑜伽,烘焙,摄影', bio: '温州实习中，每月回杭一次，想找一个愿意慢慢了解的人。' },
  { nickname: '王同学', gender: 'male', birth_year: 2000, campus_or_institute: '电气工程学院', grade: '博三', current_status: 'thesis_outside', current_city: '南京', target_cities: '杭州,南京', future_cities: '杭州,南京', meet_frequency: 'monthly', max_travel_hours: 5, relationship_goal: '认真恋爱', accepts_long_distance: 1, hobbies: '天文,骑行,吉他,科技', bio: '在南京做毕设，毕业后回杭州，希望先建立联系。' },
  { nickname: '张同学', gender: 'female', birth_year: 2001, campus_or_institute: '管理学院', grade: '研三', current_status: 'research_assignment', current_city: '深圳', target_cities: '杭州,深圳', future_cities: '杭州', meet_frequency: 'monthly', max_travel_hours: 5, relationship_goal: '先了解再说', accepts_long_distance: 1, hobbies: '旅行,美食,绘画,桌游', bio: '深圳研究院交换半年，很想念杭州，期待认识同城的校友。' },
  { nickname: '李同学', gender: 'male', birth_year: 1999, campus_or_institute: '航空航天学院', grade: '已毕业', current_status: 'working', current_city: '上海', target_cities: '杭州,上海', future_cities: '杭州', meet_frequency: 'weekly', max_travel_hours: 2, relationship_goal: '长期关系', accepts_long_distance: 0, hobbies: '篮球,露营,电影,咖啡', bio: '毕业后来上海工作，周末经常回杭州，希望找杭州或上海的人。' }
];

// ── 游客虚拟匹配 ──
const guestVirtualMatches = [
  { user_id: 'g1', nickname: '苏婉清', role: 'graduate', campus_or_institute: '生命科学学院', grade: '研二', birth_year: 2000, current_status: 'research_assignment', current_city: '嘉兴', target_cities: '杭州,嘉兴', future_cities: '杭州', meet_frequency: 'biweekly', max_travel_hours: 2, relationship_goal: '认真恋爱', accepts_long_distance: 1, hobbies: '植物,阅读,跑步,手工', bio: '在嘉兴分院做生物实验，双周回杭，喜欢安静的周末。', score: 88, flags: { same_city: false, cross_city_reachable: true, hangzhou_overlap: true, time_overlap: true }, email_masked: 'sw***@zju.edu.cn', avatar: '/images/avatar_suwanqing.png' },
  { user_id: 'g2', nickname: '陆远舟', role: 'alumni', campus_or_institute: '计算机科学与技术学院', grade: '已毕业', birth_year: 1998, current_status: 'working', current_city: '上海', target_cities: '杭州,上海', future_cities: '杭州', meet_frequency: 'weekly', max_travel_hours: 2, relationship_goal: '长期关系', accepts_long_distance: 1, hobbies: '游戏,电影,健身,美食', bio: '毕业后在上海做开发，每周五晚高铁回杭州，雷打不动。', score: 85, flags: { same_city: false, cross_city_reachable: true, hangzhou_overlap: true, time_overlap: true }, email_masked: 'ly***@alumni.zju.edu.cn', avatar: '/images/avatar_luyuanzhou.png' },
  { user_id: 'g3', nickname: '沈知意', role: 'graduate', campus_or_institute: '光华法学院', grade: '博一', birth_year: 1999, current_status: 'thesis_outside', current_city: '宁波', target_cities: '杭州,宁波', future_cities: '杭州', meet_frequency: 'monthly', max_travel_hours: 3, relationship_goal: '认真恋爱', accepts_long_distance: 1, hobbies: '阅读,写作,哲学,瑜伽', bio: '在宁波写论文，每月回杭见导师，希望找一个也在长三角的人。', score: 82, flags: { same_city: false, cross_city_reachable: true, hangzhou_overlap: true }, email_masked: 'sz***@zju.edu.cn', avatar: '/images/avatar_shenzhiyi.png' },
  { user_id: 'g4', nickname: '顾晨曦', role: 'graduate', campus_or_institute: '电气工程学院', grade: '研三', birth_year: 2001, current_status: 'in_school', current_city: '杭州', target_cities: '杭州', future_cities: '', meet_frequency: 'weekly', max_travel_hours: 1, relationship_goal: '长期关系', accepts_long_distance: 1, hobbies: '音乐,钢琴,咖啡,电影', bio: '本部研究生，想找一个即使异地也能坚持沟通的人。', score: 76, flags: { same_city: true, time_overlap: true }, email_masked: 'gc***@zju.edu.cn', avatar: '/images/avatar_guchenxi.png' },
  { user_id: 'g5', nickname: '叶清禾', role: 'undergraduate', campus_or_institute: '经济学院', grade: '大三', birth_year: 2003, current_status: 'internship', current_city: '金华', target_cities: '杭州,金华', future_cities: '杭州', meet_frequency: 'biweekly', max_travel_hours: 3, relationship_goal: '先了解再说', accepts_long_distance: 0, hobbies: '旅行,摄影,绘画,美食', bio: '金华实习中，双周回杭，喜欢旅行和摄影。', score: 73, flags: { cross_city_reachable: true, hangzhou_overlap: true }, email_masked: 'yq***@zju.edu.cn', avatar: '/images/avatar_yeqinghe.png' },
  { user_id: 'g6', nickname: '方逸飞', role: 'graduate', campus_or_institute: '建筑工程学院', grade: '博二', birth_year: 1997, current_status: 'research_assignment', current_city: '苏州', target_cities: '杭州,苏州', future_cities: '杭州', meet_frequency: 'monthly', max_travel_hours: 3, relationship_goal: '认真恋爱', accepts_long_distance: 1, hobbies: '设计,骑行,露营,科技', bio: '苏州联合培养，每月回杭汇报，高铁一小时很方便。', score: 70, flags: { cross_city_reachable: true, hangzhou_overlap: true }, email_masked: 'fy***@zju.edu.cn', avatar: '/images/avatar_fangyifei.png' }
];

function showView(name) {
  const overlayViews = ['mutual', 'chatlist', 'chat'];
  views.forEach((v) => {
    const el = $(`view-${v}`);
    if (!el) return;
    el.classList.toggle('active', v === name);
  });
  // Close overlays when switching main views
  if (!overlayViews.includes(name)) {
    overlayViews.forEach((v) => {
      const el = $(`view-${v}`);
      if (el) el.classList.remove('active');
    });
  }
}

function showOverlay(name) {
  const el = $(`view-${name}`);
  if (el) el.classList.add('active');
}

function hideOverlay(name) {
  const el = $(`view-${name}`);
  if (el) el.classList.remove('active');
}

function hideAllOverlays() {
  ['mutual', 'chatlist', 'chat'].forEach((v) => hideOverlay(v));
}

function setText(id, msg) {
  const el = $(id);
  if (el) el.textContent = msg || '';
}

function roleLabel(role) {
  return roleMap[role] || role || '未知';
}

function statusLabel(status) {
  return statusMap[status] || status || '未填写';
}

function formatDate(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toISOString().slice(0, 10);
}

async function api(path, method = 'GET', body) {
  const resp = await fetch(path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });

  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.error || 'Request failed');
  }
  return data;
}

function setHomeMode(mode) {
  const authArea = $('authArea');
  if (mode === 'auth') {
    authArea.classList.remove('hidden');
  } else {
    authArea.classList.add('hidden');
  }
}

function getRandomGuestPersona() {
  return guestProfiles[Math.floor(Math.random() * guestProfiles.length)];
}

function hideGuestIdentityModal() {
  const modal = $('guestIdentityModal');
  if (modal) modal.classList.add('hidden');
}

function showGuestIdentityModal() {
  const persona = getRandomGuestPersona();
  setText('guestIdentityName', persona.nickname);
  setText('guestIdentityMeta', `${persona.current_city} · ${roleLabel('graduate')} · ${statusLabel(persona.current_status)}`);
  setText('guestIdentityDesc', persona.bio);
  const modal = $('guestIdentityModal');
  if (modal) modal.classList.remove('hidden');
}

/* ── Searchable Select ── */
function initSearchableSelects() {
  document.querySelectorAll('.searchable-select').forEach((wrapper) => {
    const input = wrapper.querySelector('.select-input');
    const dropdown = wrapper.querySelector('.select-dropdown');
    const options = dropdown.querySelectorAll('.select-option');
    let highlighted = -1;

    function openDropdown() {
      wrapper.classList.add('open');
      options.forEach((o) => (o.style.display = ''));
      highlighted = -1;
      clearHighlight();
    }

    function closeDropdown() {
      wrapper.classList.remove('open');
      clearHighlight();
    }

    function clearHighlight() {
      options.forEach((o) => o.classList.remove('highlighted'));
    }

    function filterOptions(query) {
      const q = query.toLowerCase();
      let anyVisible = false;
      options.forEach((o) => {
        const text = o.textContent.toLowerCase();
        const value = (o.dataset.value || '').toLowerCase();
        const match = text.includes(q) || value.includes(q);
        o.style.display = match ? '' : 'none';
        if (match) anyVisible = true;
      });
      return anyVisible;
    }

    input.addEventListener('focus', () => {
      openDropdown();
    });

    input.addEventListener('input', () => {
      filterOptions(input.value);
      wrapper.classList.add('open');
    });

    input.addEventListener('keydown', (e) => {
      const visible = [...options].filter((o) => o.style.display !== 'none');
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        highlighted = Math.min(highlighted + 1, visible.length - 1);
        clearHighlight();
        if (visible[highlighted]) visible[highlighted].classList.add('highlighted');
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        highlighted = Math.max(highlighted - 1, 0);
        clearHighlight();
        if (visible[highlighted]) visible[highlighted].classList.add('highlighted');
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (visible[highlighted]) {
          selectOption(visible[highlighted]);
        }
      } else if (e.key === 'Escape') {
        closeDropdown();
        input.blur();
      }
    });

    options.forEach((opt) => {
      opt.addEventListener('mousedown', (e) => {
        e.preventDefault();
        selectOption(opt);
      });
    });

    function selectOption(opt) {
      input.value = opt.textContent;
      input.dataset.value = opt.dataset.value;
      closeDropdown();
    }

    document.addEventListener('click', (e) => {
      if (!wrapper.contains(e.target)) {
        closeDropdown();
      }
    });
  });
}

/* ── Hobby Multi-Select ── */
function renderHobbyDropdown(query) {
  const dropdown = $('hobbyDropdown');
  const q = (query || '').toLowerCase();
  const filtered = q ? allHobbies.filter((h) => h.includes(q)) : allHobbies;

  dropdown.innerHTML = filtered.map((h) => {
    const sel = selectedHobbies.includes(h) ? ' selected' : '';
    return `<div class="hobby-option${sel}" data-value="${h}">${h}</div>`;
  }).join('');

  dropdown.querySelectorAll('.hobby-option').forEach((opt) => {
    opt.addEventListener('mousedown', (e) => {
      e.preventDefault();
      toggleHobby(opt.dataset.value);
    });
  });
}

function renderHobbyTags() {
  const container = $('hobbyTags');
  container.innerHTML = selectedHobbies.map((h) =>
    `<span class="hobby-tag">${h}<button class="hobby-tag-remove" data-value="${h}">&times;</button></span>`
  ).join('');

  container.querySelectorAll('.hobby-tag-remove').forEach((btn) => {
    btn.addEventListener('click', () => toggleHobby(btn.dataset.value));
  });
}

function toggleHobby(value) {
  const idx = selectedHobbies.indexOf(value);
  if (idx >= 0) {
    selectedHobbies.splice(idx, 1);
  } else {
    selectedHobbies.push(value);
  }
  renderHobbyTags();
  renderHobbyDropdown($('hobbyInput').value);
}

function initHobbySelect() {
  const input = $('hobbyInput');
  const dropdown = $('hobbyDropdown');

  input.addEventListener('focus', () => {
    renderHobbyDropdown(input.value);
    dropdown.classList.add('open');
  });

  input.addEventListener('input', () => {
    renderHobbyDropdown(input.value);
    dropdown.classList.add('open');
  });

  input.addEventListener('blur', () => {
    setTimeout(() => dropdown.classList.remove('open'), 150);
  });
}

/* ── Avatar ── */
function initAvatar() {
  const wrapper = $('avatarWrapper');
  const fileInput = $('avatarInput');
  const preview = $('avatarPreview');
  const placeholder = $('avatarPlaceholder');

  wrapper.addEventListener('click', () => fileInput.click());

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('avatar', file);
    try {
      const resp = await fetch('/api/upload/avatar', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error);
      preview.src = data.url;
      preview.classList.remove('hidden');
      placeholder.classList.add('hidden');
    } catch (err) {
      setText('authState', '头像上传失败: ' + err.message);
    }
    fileInput.value = '';
  });
}

/* ── Photo Wall ── */
function renderPhotoWall() {
  const wall = $('photoWall');
  wall.innerHTML = '';

  photos.forEach((url, i) => {
    const div = document.createElement('div');
    div.className = 'photo-item';
    div.innerHTML = `
      <img src="${url}" alt="照片${i + 1}" />
      <button class="photo-remove" data-url="${url}">&times;</button>
    `;
    wall.appendChild(div);
  });

  if (photos.length < 6) {
    const label = document.createElement('label');
    label.className = 'photo-add';
    label.id = 'photoAddBtn';
    label.innerHTML = `
      <span>+</span>
      <small>添加照片</small>
      <input type="file" id="photoInput" accept="image/*" multiple hidden />
    `;
    wall.appendChild(label);

    $('photoInput').addEventListener('change', async (e) => {
      const files = [...e.target.files];
      if (!files.length) return;
      const fd = new FormData();
      files.slice(0, 6 - photos.length).forEach((f) => fd.append('photos', f));
      try {
        const resp = await fetch('/api/upload/photos', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: fd
        });
        const data = await resp.json();
        if (!resp.ok) throw new Error(data.error);
        photos = data.photos;
        renderPhotoWall();
      } catch (err) {
        setText('authState', '照片上传失败: ' + err.message);
      }
      e.target.value = '';
    });
  }

  wall.querySelectorAll('.photo-remove').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const url = btn.dataset.url;
      const filename = url.split('/').pop();
      try {
        const resp = await fetch(`/api/upload/photos/${filename}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` }
        });
        const data = await resp.json();
        if (!resp.ok) throw new Error(data.error);
        photos = data.photos;
        renderPhotoWall();
      } catch (err) {
        setText('authState', '删除失败: ' + err.message);
      }
    });
  });
}

function initPhotoWall() {
  // initialized on first render via loadMe
}

/* ── Profile Fill / Collect ── */
function setSearchableValue(id, value, displayMap) {
  const el = $(id);
  if (!el) return;
  if (displayMap && displayMap[value]) {
    el.value = displayMap[value];
  } else {
    el.value = value || '';
  }
  el.dataset.value = value || '';
}

function getSearchableValue(id) {
  const el = $(id);
  if (!el) return '';
  return el.dataset.value || el.value.trim();
}

function fillProfile(p) {
  $('nickname').value = p.nickname || '';
  setSearchableValue('gender', p.gender, { male: '男', female: '女' });
  $('birthYear').value = p.birth_year || '';
  setSearchableValue('institute', p.campus_or_institute);
  setSearchableValue('grade', p.grade);
  setSearchableValue('currentStatus', p.current_status, statusMap);
  setSearchableValue('city', p.current_city);
  $('futureCities').value = p.future_cities || '';
  $('targetCities').value = p.target_cities || '';
  setSearchableValue('meetFrequency', p.meet_frequency, {
    weekly: '每周可见面',
    biweekly: '双周可见面',
    monthly: '每月可见面',
    flexible: '弹性安排'
  });
  $('maxTravelHours').value = p.max_travel_hours ?? '';
  setSearchableValue('goal', p.relationship_goal);
  setSearchableValue('longDistance', p.accepts_long_distance === 0 ? '0' : '1', {
    '1': '接受异地',
    '0': '不接受异地'
  });
  $('bio').value = p.bio || '';

  // hobbies
  if (typeof p.hobbies === 'string' && p.hobbies) {
    selectedHobbies = p.hobbies.split(',').map((h) => h.trim()).filter(Boolean);
  } else if (Array.isArray(p.hobbies)) {
    selectedHobbies = [...p.hobbies];
  } else {
    selectedHobbies = [];
  }
  renderHobbyTags();
}

function collectProfilePayload() {
  const birthYearValue = Number($('birthYear').value);
  const maxTravelHoursValue = Number($('maxTravelHours').value);

  return {
    nickname: $('nickname').value.trim(),
    gender: getSearchableValue('gender'),
    birth_year: Number.isNaN(birthYearValue) ? null : birthYearValue,
    campus_or_institute: getSearchableValue('institute'),
    grade: getSearchableValue('grade'),
    current_status: getSearchableValue('currentStatus'),
    current_city: getSearchableValue('city'),
    future_cities: $('futureCities').value.trim(),
    target_cities: $('targetCities').value.trim(),
    meet_frequency: getSearchableValue('meetFrequency'),
    availability_slots: '',
    max_travel_hours: Number.isNaN(maxTravelHoursValue) ? null : maxTravelHoursValue,
    next_hangzhou_date: null,
    relationship_goal: getSearchableValue('goal'),
    accepts_long_distance: getSearchableValue('longDistance') === '1',
    bio: $('bio').value.trim(),
    hobbies: selectedHobbies.join(',')
  };
}

function goHomeAsGuest() {
  guestMode = true;

  // 随机选一个虚拟身份
  const profile = guestProfiles[Math.floor(Math.random() * guestProfiles.length)];

  // 填充资料页
  fillProfile({
    ...profile,
    next_hangzhou_date: null
  });

  // 清空头像和照片（游客没有）
  const preview = $('avatarPreview');
  const placeholder = $('avatarPlaceholder');
  preview.classList.add('hidden');
  placeholder.classList.remove('hidden');
  photos = [];
  renderPhotoWall();

  // 更新状态栏
  setText('homeTitle', '我的资料 · 游客模式');
  setText('authState', `游客身份：${profile.nickname}（${roleLabel(profile.current_status === 'research_assignment' ? 'graduate' : 'undergraduate')} · ${profile.current_city}）`);
  setHomeMode('auth');
  $('btnLogout').textContent = '退出游客';

  // 显示身份弹窗
  setText('guestIdentityName', `${profile.nickname}${profile.grade ? `（${profile.grade}）` : ''}`);
  setText('guestIdentityMeta', `${profile.current_city} · ${roleLabel('graduate')} · ${statusLabel(profile.current_status)}`);
  setText('guestIdentityDesc', profile.bio);
  const modal = $('guestIdentityModal');
  modal.classList.remove('hidden');

  // 弹窗确认后进入匹配页
  $('guestIdentityOk').onclick = () => {
    modal.classList.add('hidden');
    showGuestMatches();
  };
}

function showGuestMatches() {
  allMatches = [...guestVirtualMatches];
  currentMatchIndex = 0;
  setText('matchCount', String(allMatches.length));
  setText('matchPanelTitle', '发现 · 游客模式');
  $('guestMatchCta').classList.remove('hidden');
  $('matchNav').classList.add('hidden');
  showView('matches');
  renderCurrentMatch();
}

async function loadMe() {
  const data = await api('/api/me');
  const p = data.profile || {};
  fillProfile(p);

  // load avatar
  const preview = $('avatarPreview');
  const placeholder = $('avatarPlaceholder');
  if (p.avatar) {
    preview.src = p.avatar;
    preview.classList.remove('hidden');
    placeholder.classList.add('hidden');
  }

  // load photos
  photos = Array.isArray(p.photos) ? p.photos : [];
  renderPhotoWall();

  setText('homeTitle', '我的资料');
  setText('authState', `已登录: ${data.user.email}（${roleLabel(data.user.role)}）`);
  setHomeMode('auth');
  showView('home');
}

/* ── Match Page ── */
async function loadMatches() {
  $('guestMatchCta').classList.add('hidden');
  setText('matchPanelTitle', '发现');
  try {
    const data = await api('/api/matches');
    allMatches = data.matches || [];
    currentMatchIndex = 0;
    setText('matchCount', String(allMatches.length));
    renderCurrentMatch();
  } catch (err) {
    allMatches = [];
    setText('matchCount', '0');
    $('matchCardArea').innerHTML = `<div class="match-empty">暂无推荐，完善资料可获得更多匹配。</div>`;
    $('matchActions').classList.add('hidden');
  }
}

function renderCurrentMatch() {
  const area = $('matchCardArea');
  const actions = $('matchActions');

  if (!allMatches.length) {
    area.innerHTML = '<div class="match-empty">暂无推荐，完善资料可获得更多匹配。</div>';
    actions.classList.add('hidden');
    return;
  }

  if (currentMatchIndex >= allMatches.length) {
    area.innerHTML = '<div class="match-empty">已看完所有推荐，明天再来吧。</div>';
    actions.classList.add('hidden');
    return;
  }

  const m = allMatches[currentMatchIndex];
  actions.classList.remove('hidden');

  const tags = [];
  if (m.flags?.same_city) tags.push('同城');
  if (m.flags?.cross_city_reachable) tags.push('可通勤');
  if (m.flags?.hangzhou_overlap) tags.push('近期返杭');
  if (m.flags?.time_overlap) tags.push('时间匹配');
  if (!tags.length) tags.push('推荐');
  if (m.accepts_long_distance) tags.push('接受异地');

  const tagsHtml = tags.map((t) => `<span class="tag">${t}</span>`).join('');

  // 年龄
  const age = m.birth_year ? new Date().getFullYear() - m.birth_year : null;
  const ageStr = age ? `${age}岁` : '';

  // 头像：真实用户用 avatar，游客用渐变占位
  const photoHtml = m.avatar
    ? `<img class="match-card-photo" src="${m.avatar}" alt="${m.nickname || '用户'}" />`
    : `<div class="match-card-photo" style="display:flex;align-items:center;justify-content:center;font-size:48px;color:rgba(100,120,200,0.3);font-weight:800">${(m.nickname || '?')[0]}</div>`;

  const meetFreqMap = { weekly: '每周', biweekly: '双周', monthly: '每月', flexible: '弹性' };

  area.innerHTML = `
    <div class="match-card">
      ${photoHtml}
      <div class="match-card-body">
        <div class="match-card-top">
          <div>
            <h3 class="match-card-name">${m.nickname || '未命名用户'}${m.grade ? ` · ${m.grade}` : ''}</h3>
            <p class="match-card-sub">${ageStr ? ageStr + ' · ' : ''}${roleLabel(m.role)} · ${m.campus_or_institute || '未填写学院'}</p>
          </div>
          <span class="match-card-score">匹配分 ${m.score}</span>
        </div>
        <div class="match-card-tags">${tagsHtml}</div>
        <div class="match-card-info">
          <div class="info-item"><strong>在</strong> ${m.current_city || '-'} · ${statusLabel(m.current_status)}</div>
          <div class="info-item"><strong>想去</strong> ${m.target_cities || '-'}</div>
          <div class="info-item"><strong>见面</strong> ${meetFreqMap[m.meet_frequency] || m.meet_frequency || '-'} · 可接受${m.max_travel_hours ?? '-'}h通勤</div>
          <div class="info-item"><strong>找</strong> ${m.relationship_goal || '-'}</div>
        </div>
        ${(() => {
          const hobbies = m.hobbies ? (typeof m.hobbies === 'string' ? m.hobbies.split(',').filter(Boolean) : m.hobbies) : [];
          return hobbies.length ? `<div class="match-card-hobbies">${hobbies.map((h) => `<span class="hobby-tag-mini">${h}</span>`).join('')}</div>` : '';
        })()}
        ${m.bio ? `<p class="match-card-bio">${m.bio}</p>` : ''}
      </div>
    </div>
  `;
}

async function passCurrentMatch() {
  if (currentMatchIndex >= allMatches.length) return;
  const m = allMatches[currentMatchIndex];
  if (!guestMode) {
    try {
      await api(`/api/pass/${m.user_id}`, 'POST');
    } catch (_err) {}
  }
  currentMatchIndex++;
  renderCurrentMatch();
}

function showMatches() {
  showView('matches');
  if (guestMode) {
    showGuestMatches();
  } else {
    $('matchNav').classList.remove('hidden');
    loadMatches();
  }
}

/* ── Mutual Matches ── */
async function loadMutualLikes() {
  try {
    const data = await api('/api/mutual-likes');
    const matches = data.matches || [];
    setText('mutualCount', String(matches.length));
    const container = $('mutualList');

    if (!matches.length) {
      container.innerHTML = '<div class="match-empty">还没有互相喜欢的人，去发现页面看看吧。</div>';
      return;
    }

    container.innerHTML = matches.map((m) => {
      const age = m.birth_year ? new Date().getFullYear() - m.birth_year : '';
      const avatarHtml = m.avatar
        ? `<div class="mutual-avatar"><img src="${m.avatar}" alt="${m.nickname}" /></div>`
        : `<div class="mutual-avatar">${(m.nickname || '?')[0]}</div>`;
      return `
        <div class="mutual-item" data-userid="${m.user_id}" data-name="${m.nickname || ''}" data-meta="${age ? age + '岁 · ' : ''}${roleLabel(m.role)} · ${m.current_city || ''}">
          ${avatarHtml}
          <div class="mutual-info">
            <strong>${m.nickname || '未命名用户'}${m.grade ? ' · ' + m.grade : ''}</strong>
            <small>${m.campus_institute || m.campus_or_institute || ''} · ${m.current_city || ''}</small>
          </div>
          <button class="mutual-chat-btn" data-userid="${m.user_id}" data-name="${m.nickname || ''}">聊天</button>
        </div>
      `;
    }).join('');

    container.querySelectorAll('.mutual-chat-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        openChat(Number(btn.dataset.userid), btn.dataset.name);
      });
    });

    container.querySelectorAll('.mutual-item').forEach((item) => {
      item.addEventListener('click', () => {
        openChat(Number(item.dataset.userid), item.dataset.name);
      });
    });
  } catch (err) {
    setText('mutualCount', '0');
    $('mutualList').innerHTML = `<div class="match-empty">${err.message}</div>`;
  }
}

/* ── Chat ── */
function formatChatTime(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const diffMs = now - d;
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const time = d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
  if (diffDays === 0) return time;
  if (diffDays === 1) return '昨天 ' + time;
  return d.toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' }) + ' ' + time;
}

async function loadConversations() {
  try {
    const data = await api('/api/conversations');
    const convs = data.conversations || [];
    const container = $('chatListContent');

    if (!convs.length) {
      container.innerHTML = '<div class="match-empty">暂无消息，互相喜欢后即可聊天。</div>';
      return;
    }

    container.innerHTML = convs.map((c) => {
      const avatarHtml = c.avatar
        ? `<div class="chat-list-avatar"><img src="${c.avatar}" alt="${c.nickname}" /></div>`
        : `<div class="chat-list-avatar">${(c.nickname || '?')[0]}</div>`;
      const unreadHtml = c.unread_count > 0
        ? `<span class="chat-unread-badge">${c.unread_count > 99 ? '99+' : c.unread_count}</span>`
        : '';
      return `
        <div class="chat-list-item" data-userid="${c.user_id}" data-name="${c.nickname || ''}">
          ${avatarHtml}
          <div class="chat-list-info">
            <div class="chat-list-name">${c.nickname || c.email_masked}</div>
            <div class="chat-list-preview">${c.last_message || ''}</div>
          </div>
          <div class="chat-list-meta">
            <span class="chat-list-time">${formatChatTime(c.last_message_at)}</span>
            ${unreadHtml}
          </div>
        </div>
      `;
    }).join('');

    container.querySelectorAll('.chat-list-item').forEach((item) => {
      item.addEventListener('click', () => {
        openChat(Number(item.dataset.userid), item.dataset.name);
      });
    });
  } catch (err) {
    $('chatListContent').innerHTML = `<div class="match-empty">${err.message}</div>`;
  }
}

async function openChat(userId, nickname) {
  if (guestMode) {
    setText('authState', '游客模式下无法聊天，请注册后使用。');
    return;
  }
  currentChatUserId = userId;
  setText('chatPartnerName', nickname || '用户');
  setText('chatPartnerMeta', '');
  $('chatMessages').innerHTML = '<div class="match-empty">加载中...</div>';
  showOverlay('chat');
  hideOverlay('mutual');
  hideOverlay('chatlist');
  await loadChatMessages(userId);
  startChatPolling();
}

async function loadChatMessages(userId) {
  try {
    const data = await api(`/api/messages/${userId}?limit=50`);
    const messages = data.messages || [];
    renderChatMessages(messages);
  } catch (err) {
    $('chatMessages').innerHTML = `<div class="match-empty">${err.message}</div>`;
  }
}

function renderChatMessages(messages) {
  const container = $('chatMessages');
  if (!messages.length) {
    container.innerHTML = '<div class="match-empty">发送第一条消息吧！</div>';
    return;
  }

  container.innerHTML = messages.map((m) => {
    const isSent = m.from_user_id !== currentChatUserId;
    return `
      <div class="chat-bubble ${isSent ? 'sent' : 'received'}">
        ${escapeHtml(m.content)}
        <span class="bubble-time">${formatChatTime(m.created_at)}</span>
      </div>
    `;
  }).join('');

  container.scrollTop = container.scrollHeight;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

async function sendMessage() {
  const input = $('chatInput');
  const content = input.value.trim();
  if (!content || !currentChatUserId) return;

  input.value = '';
  try {
    await api('/api/messages', 'POST', { to_user_id: currentChatUserId, content });
    await loadChatMessages(currentChatUserId);
  } catch (err) {
    setText('authState', '发送失败: ' + err.message);
  }
}

function startChatPolling() {
  stopChatPolling();
  chatPollTimer = setInterval(async () => {
    if (!currentChatUserId) return;
    try {
      const data = await api(`/api/messages/${currentChatUserId}?limit=50`);
      renderChatMessages(data.messages || []);
    } catch (_e) {}
  }, 5000);
}

function stopChatPolling() {
  if (chatPollTimer) {
    clearInterval(chatPollTimer);
    chatPollTimer = null;
  }
}

function closeChat() {
  currentChatUserId = null;
  stopChatPolling();
  hideOverlay('chat');
}

/* ── Login Mode Tabs ── */
function switchLoginMode(mode) {
  const pwdForm = $('loginPwdForm');
  const codeForm = $('loginCodeForm');
  const tabPwd = $('tabPwdLogin');
  const tabCode = $('tabCodeLogin');

  if (mode === 'code') {
    pwdForm.classList.add('hidden');
    codeForm.classList.remove('hidden');
    tabPwd.classList.remove('active');
    tabCode.classList.add('active');
  } else {
    pwdForm.classList.remove('hidden');
    codeForm.classList.add('hidden');
    tabPwd.classList.add('active');
    tabCode.classList.remove('active');
  }
}

function bindEvents() {
  $('goRegister').onclick = () => showView('register');
  $('goLogin').onclick = () => showView('login');
  $('goGuest').onclick = () => goHomeAsGuest();

  $('guestGoRegister').onclick = () => {
    guestMode = false;
    showView('register');
  };
  $('guestGoLogin').onclick = () => {
    guestMode = false;
    showView('login');
  };

  // Login mode tabs
  $('tabPwdLogin').onclick = () => switchLoginMode('password');
  $('tabCodeLogin').onclick = () => switchLoginMode('code');

  // Verification code login
  $('btnLoginCode').onclick = async () => {
    try {
      const email = $('loginCodeEmail').value.trim();
      const data = await api('/api/auth/request-code', 'POST', { email });
      const text = data.dev_code ? `开发验证码: ${data.dev_code}` : '验证码已发送，请查收邮箱。';
      setText('loginCodeHint', text);
    } catch (err) {
      setText('loginCodeHint', err.message);
    }
  };

  $('btnLoginWithCode').onclick = async () => {
    try {
      const payload = {
        email: $('loginCodeEmail').value.trim(),
        code: $('loginCodeInput').value.trim()
      };
      const data = await api('/api/auth/login-code', 'POST', payload);
      token = data.token;
      localStorage.setItem('token', token);
      hideGuestIdentityModal();
      setText('loginCodeHint', '登录成功，正在进入主页...');
      await loadMe();
    } catch (err) {
      setText('loginCodeHint', err.message);
    }
  };

  // Forgot password
  $('goForgot').onclick = (e) => {
    e.preventDefault();
    showView('forgot');
  };

  $('btnForgotCode').onclick = async () => {
    try {
      const email = $('forgotEmail').value.trim();
      const data = await api('/api/auth/request-code', 'POST', { email });
      const text = data.dev_code ? `开发验证码: ${data.dev_code}` : '验证码已发送，请查收邮箱。';
      setText('forgotHint', text);
    } catch (err) {
      setText('forgotHint', err.message);
    }
  };

  $('btnResetPassword').onclick = async () => {
    try {
      const payload = {
        email: $('forgotEmail').value.trim(),
        code: $('forgotCode').value.trim(),
        new_password: $('forgotNewPassword').value
      };
      await api('/api/auth/reset-password', 'POST', payload);
      setText('forgotHint', '密码重置成功，请登录。');
      setTimeout(() => showView('login'), 1500);
    } catch (err) {
      setText('forgotHint', err.message);
    }
  };

  $('guestIdentityModal').onclick = (evt) => {
    if (evt.target.id === 'guestIdentityModal') hideGuestIdentityModal();
  };

  document.querySelectorAll('[data-back="landing"]').forEach((btn) => {
    btn.onclick = () => {
      hideGuestIdentityModal();
      showView('landing');
    };
  });

  document.querySelectorAll('[data-back="home"]').forEach((btn) => {
    btn.onclick = () => showView('home');
  });

  $('btnCode').onclick = async () => {
    try {
      const email = $('regEmail').value.trim();
      const data = await api('/api/auth/request-code', 'POST', { email });
      const text = data.dev_code ? `开发验证码: ${data.dev_code}` : '验证码已发送，请查收邮箱。';
      setText('regHint', text);
    } catch (err) {
      setText('regHint', err.message);
    }
  };

  $('btnRegister').onclick = async () => {
    try {
      const payload = {
        email: $('regEmail').value.trim(),
        code: $('regCode').value.trim(),
        password: $('regPassword').value,
        role: $('regRole').value
      };

      const data = await api('/api/auth/verify-code', 'POST', payload);
      token = data.token;
      localStorage.setItem('token', token);
      hideGuestIdentityModal();
      setText('regHint', '注册成功，正在进入主页...');
      await loadMe();
    } catch (err) {
      setText('regHint', err.message);
    }
  };

  $('btnLogin').onclick = async () => {
    try {
      const payload = {
        email: $('loginEmail').value.trim(),
        password: $('loginPassword').value
      };
      const data = await api('/api/auth/login', 'POST', payload);
      token = data.token;
      localStorage.setItem('token', token);
      hideGuestIdentityModal();
      setText('loginHint', '登录成功，正在进入主页...');
      await loadMe();
    } catch (err) {
      setText('loginHint', err.message);
    }
  };

  $('btnSaveProfile').onclick = async () => {
    if (guestMode) {
      showGuestMatches();
      return;
    }
    try {
      const payload = collectProfilePayload();
      await api('/api/me/profile', 'PUT', payload);
      showMatches();
    } catch (err) {
      setText('authState', err.message);
    }
  };

  $('btnPass').onclick = () => passCurrentMatch();

  $('btnLike').onclick = async () => {
    if (currentMatchIndex >= allMatches.length) return;
    const m = allMatches[currentMatchIndex];
    if (!guestMode) {
      try {
        const data = await api(`/api/like/${m.user_id}`, 'POST');
        if (data.mutual) {
          setText('authState', `与 ${m.nickname || '对方'} 互相喜欢！可以开始聊天了。`);
        }
      } catch (_err) {}
    }
    currentMatchIndex++;
    renderCurrentMatch();
  };

  $('btnBackProfile').onclick = () => {
    if (guestMode) {
      setText('homeTitle', '我的资料 · 游客模式');
      setHomeMode('auth');
    }
    showView('home');
  };

  // Mutual matches & Chat
  $('goMutual').onclick = async () => {
    showOverlay('mutual');
    await loadMutualLikes();
  };

  $('goChatList').onclick = async () => {
    showOverlay('chatlist');
    await loadConversations();
  };

  $('btnBackChat').onclick = () => closeChat();

  $('btnSendMsg').onclick = () => sendMessage();

  $('chatInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });

  // Back buttons for overlays
  document.querySelectorAll('[data-back="matches"]').forEach((btn) => {
    btn.onclick = () => hideAllOverlays();
  });

  document.querySelectorAll('[data-back="login"]').forEach((btn) => {
    btn.onclick = () => showView('login');
  });

  $('btnLogout').onclick = () => {
    token = '';
    guestMode = false;
    allMatches = [];
    currentMatchIndex = 0;
    localStorage.removeItem('token');
    hideGuestIdentityModal();
    setText('loginHint', '');
    setText('regHint', '');
    $('btnLogout').textContent = '退出';
    showView('landing');
  };
}

async function init() {
  bindEvents();
  initSearchableSelects();
  initHobbySelect();
  initAvatar();
  initPhotoWall();

  if (!token) {
    showView('landing');
    return;
  }

  try {
    await loadMe();
  } catch (_err) {
    token = '';
    localStorage.removeItem('token');
    showView('landing');
  }
}

init();
