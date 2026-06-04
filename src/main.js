import './style.css';

// State Management
let state = {
  servers: [],
  selectedServerId: '',
  activeTab: 'items',
  searchQuery: '',
  selectedItemType: '',
  serverData: null,
  loading: false
};

// Item Type Mapping
const ITEM_TYPES = {
  0: "Áo",
  1: "Quần",
  2: "Găng tay",
  3: "Giày",
  4: "Rada",
  5: "Cải trang",
  29: "Bùa/Buff",
  30: "Thú cưỡi",
  31: "Mảnh giáp",
  12: "Sao pha lê",
  13: "Ngọc rồng",
  14: "Vật phẩm nhiệm vụ",
  16: "Đá nâng cấp",
  22: "Vệ tinh",
  99: "Vật phẩm khác"
};

// DOM References
const elements = {
  serverSelect: document.getElementById('server-select'),
  navItems: document.querySelectorAll('.nav-item'),
  searchInput: document.getElementById('search-input'),
  itemTypeSelect: document.getElementById('item-type-select'),
  itemTypeFilterContainer: document.getElementById('item-type-filter-container'),
  loadingOverlay: document.getElementById('loading-overlay'),
  dataContainer: document.getElementById('data-container'),
  classesContainer: document.getElementById('classes-container'),
  detailModal: document.getElementById('detail-modal'),
  modalTitle: document.getElementById('modal-title'),
  modalIdBadge: document.getElementById('modal-id-badge'),
  modalBodyContent: document.getElementById('modal-body-content'),
  modalCloseBtn: document.getElementById('modal-close-btn'),
  menuToggle: document.querySelector('.menu-toggle'),
  sidebar: document.querySelector('.sidebar')
};

// Initialize Application
async function init() {
  setupEventListeners();
  populateItemTypeFilter();
  await loadServers();
}

// Event Listeners Setup
function setupEventListeners() {
  // Navigation Tabs
  elements.navItems.forEach(item => {
    item.addEventListener('click', (e) => {
      e.preventDefault();
      elements.navItems.forEach(el => el.classList.remove('active'));
      item.classList.add('active');
      
      const tab = item.getAttribute('data-tab');
      switchTab(tab);
      
      // Close sidebar on mobile
      elements.sidebar.classList.remove('active');
    });
  });

  // Server Select
  elements.serverSelect.addEventListener('change', async (e) => {
    state.selectedServerId = e.target.value;
    if (state.selectedServerId) {
      // Save select to local storage
      localStorage.setItem('selectedServerId', state.selectedServerId);
      // Update URL hash without reload
      window.location.hash = `#${state.activeTab}/${state.selectedServerId}`;
      await loadServerData(state.selectedServerId);
    }
  });

  // Search Input (Debounced)
  let searchTimeout;
  elements.searchInput.addEventListener('input', (e) => {
    clearTimeout(searchTimeout);
    searchTimeout = setTimeout(() => {
      state.searchQuery = e.target.value.toLowerCase().trim();
      renderCurrentTab();
    }, 200);
  });

  // Item Type Filter
  elements.itemTypeSelect.addEventListener('change', (e) => {
    state.selectedItemType = e.target.value;
    renderCurrentTab();
  });

  // Modal Close
  elements.modalCloseBtn.addEventListener('click', closeModal);
  document.querySelector('.modal-overlay').addEventListener('click', closeModal);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
  });

  // Mobile Menu Toggle
  elements.menuToggle.addEventListener('click', () => {
    elements.sidebar.classList.toggle('active');
  });
}

// Tab Switching
function switchTab(tab) {
  state.activeTab = tab;
  
  // Show/Hide filter inputs based on active tab
  if (tab === 'items') {
    elements.itemTypeFilterContainer.classList.remove('hidden');
  } else {
    elements.itemTypeFilterContainer.classList.add('hidden');
  }

  if (tab === 'classes') {
    elements.dataContainer.classList.add('hidden');
    elements.classesContainer.classList.remove('hidden');
  } else {
    elements.dataContainer.classList.remove('hidden');
    elements.classesContainer.classList.add('hidden');
  }

  // Update hash
  if (state.selectedServerId) {
    window.location.hash = `#${tab}/${state.selectedServerId}`;
  }

  renderCurrentTab();
}

// Load Server List
async function loadServers() {
  try {
    const res = await fetch('Data/servers.json');
    if (!res.ok) throw new Error("Không thể tải danh sách máy chủ");
    state.servers = await res.json();
    
    // Populate select
    elements.serverSelect.innerHTML = state.servers.map(srv => 
      `<option value="${srv.id}">${srv.name}</option>`
    ).join('');
    
    // Determine default server
    let defaultSrv = state.servers[0]?.id;
    
    // 1. From URL hash (#tab/serverId)
    const hash = window.location.hash;
    if (hash && hash.startsWith('#')) {
      const parts = hash.substring(1).split('/');
      if (parts[0]) {
        const tabEl = document.querySelector(`.nav-item[data-tab="${parts[0]}"]`);
        if (tabEl) {
          elements.navItems.forEach(el => el.classList.remove('active'));
          tabEl.classList.add('active');
          state.activeTab = parts[0];
          if (parts[0] === 'items') elements.itemTypeFilterContainer.classList.remove('hidden');
          else elements.itemTypeFilterContainer.classList.add('hidden');
        }
      }
      if (parts[1] && state.servers.some(s => s.id === parts[1])) {
        defaultSrv = parts[1];
      }
    } else {
      // 2. From Local Storage
      const storedSrv = localStorage.getItem('selectedServerId');
      if (storedSrv && state.servers.some(s => s.id === storedSrv)) {
        defaultSrv = storedSrv;
      }
    }
    
    elements.serverSelect.value = defaultSrv;
    state.selectedServerId = defaultSrv;
    
    await loadServerData(defaultSrv);
  } catch (err) {
    console.error(err);
    elements.serverSelect.innerHTML = `<option value="">Lỗi tải máy chủ</option>`;
  }
}

// Load Game Data for Server
async function loadServerData(serverId) {
  showLoading(true);
  try {
    const res = await fetch(`Data/${serverId}/all_data.json`);
    if (!res.ok) throw new Error(`Không thấy dữ liệu all_data.json cho máy chủ ${serverId}`);
    state.serverData = await res.json();
    showLoading(false);
    renderCurrentTab();
  } catch (err) {
    console.error(err);
    // Try sample fallback if server failed
    showLoading(false);
    elements.dataContainer.innerHTML = `
      <div class="loading-container">
        <i class="fa-solid fa-triangle-exclamation" style="font-size: 40px; color: var(--danger)"></i>
        <p class="loading-text">Lỗi: Chưa có dữ liệu cho máy chủ này hoặc file bị thiếu.</p>
        <p style="font-size:12px;color:var(--text-muted);">Hãy chạy bản game headless để xuất dữ liệu all_data.json lên thư mục này.</p>
      </div>
    `;
  }
}

// Render Controller
function renderCurrentTab() {
  if (!state.serverData) return;
  
  switch (state.activeTab) {
    case 'items':
      renderItems();
      break;
    case 'mobs':
      renderMobs();
      break;
    case 'npcs':
      renderNpcs();
      break;
    case 'maps':
      renderMaps();
      break;
    case 'classes':
      renderClasses();
      break;
    case 'more':
      renderMore();
      break;
  }
}

// Populate Item Type Filter Dropdown
function populateItemTypeFilter() {
  elements.itemTypeSelect.innerHTML = '<option value="">Tất cả loại vật phẩm</option>' + 
    Object.entries(ITEM_TYPES).map(([id, name]) => 
      `<option value="${id}">${name} (Type ${id})</option>`
    ).join('');
}

// Render Item Templates
function renderItems() {
  const items = state.serverData.itemTemplates || [];
  
  // Filter
  const filtered = items.filter(item => {
    if (!item) return false;
    const matchesSearch = item.name.toLowerCase().includes(state.searchQuery) || 
                          item.id.toString().includes(state.searchQuery);
    const matchesType = !state.selectedItemType || item.type.toString() === state.selectedItemType;
    return matchesSearch && matchesType;
  });

  if (filtered.length === 0) {
    elements.dataContainer.innerHTML = '<div class="loading-text" style="grid-column: 1/-1; text-align: center; padding: 40px;">Không tìm thấy vật phẩm nào</div>';
    return;
  }

  elements.dataContainer.innerHTML = filtered.map(item => {
    const typeLabel = ITEM_TYPES[item.type] || `Loại ${item.type}`;
    const desc = item.description ? item.description.replace(/\\n/g, '<br/>') : 'Không có mô tả';
    const genderLabel = item.gender === 0 ? "Trái Đất" : item.gender === 1 ? "Namếc" : item.gender === 2 ? "Xayda" : "Mọi phái";
    
    return `
      <div class="data-card" data-item-id="${item.id}">
        <div class="card-header">
          <h3 class="card-title">${item.name}</h3>
          <span class="badge">ID: ${item.id}</span>
        </div>
        <div class="card-body">
          <p><strong>Loại:</strong> <span class="card-type">${typeLabel}</span></p>
          <p><strong>Phái:</strong> ${genderLabel}</p>
          <p class="desc-text">${desc}</p>
        </div>
        <div class="card-footer">
          <span>Icon: ${item.iconID}</span>
          <span>Bảo hiểm: ${item.strRequire || 0}</span>
        </div>
      </div>
    `;
  }).join('');

  // Add click handlers for detail modal
  elements.dataContainer.querySelectorAll('.data-card').forEach(card => {
    card.addEventListener('click', () => {
      const id = parseInt(card.getAttribute('data-item-id'));
      const item = items.find(i => i.id === id);
      if (item) showItemDetail(item);
    });
  });
}

// Render Monster Templates
function renderMobs() {
  const mobs = state.serverData.monsterTemplates || [];
  
  // Filter
  const filtered = mobs.filter(mob => {
    if (!mob) return false;
    return mob.name.toLowerCase().includes(state.searchQuery) || 
           mob.id.toString().includes(state.searchQuery);
  });

  if (filtered.length === 0) {
    elements.dataContainer.innerHTML = '<div class="loading-text" style="grid-column: 1/-1; text-align: center; padding: 40px;">Không tìm thấy quái vật nào</div>';
    return;
  }

  elements.dataContainer.innerHTML = filtered.map(mob => {
    return `
      <div class="data-card select-none">
        <div class="card-header">
          <h3 class="card-title">${mob.name}</h3>
          <span class="badge">ID: ${mob.id}</span>
        </div>
        <div class="card-body">
          <p><strong>Máu (HP):</strong> ${mob.hp ? mob.hp.toLocaleString() : 'Chưa cập nhật'}</p>
          <p><strong>Cấp độ (Level):</strong> ${mob.level || 1}</p>
        </div>
        <div class="card-footer">
          <span>Icon: ${mob.id}</span>
          <span>Phạm vi: ${mob.rangeMove || 0}</span>
        </div>
      </div>
    `;
  }).join('');
}

// Render NPC Templates
function renderNpcs() {
  const npcs = state.serverData.npcTemplates || [];
  
  // Filter
  const filtered = npcs.filter(npc => {
    if (!npc) return false;
    return npc.name.toLowerCase().includes(state.searchQuery) || 
           npc.id.toString().includes(state.searchQuery);
  });

  if (filtered.length === 0) {
    elements.dataContainer.innerHTML = '<div class="loading-text" style="grid-column: 1/-1; text-align: center; padding: 40px;">Không tìm thấy NPC nào</div>';
    return;
  }

  elements.dataContainer.innerHTML = filtered.map(npc => {
    return `
      <div class="data-card">
        <div class="card-header">
          <h3 class="card-title">${npc.name}</h3>
          <span class="badge">ID: ${npc.id}</span>
        </div>
        <div class="card-body">
          <p><strong>Mẫu đầu:</strong> ${npc.head || 0}</p>
          <p><strong>Mẫu thân:</strong> ${npc.body || 0}</p>
          <p><strong>Mẫu chân:</strong> ${npc.leg || 0}</p>
        </div>
        <div class="card-footer">
          <span>Mẫu vẽ: ${npc.id}</span>
        </div>
      </div>
    `;
  }).join('');
}

// Render Maps
function renderMaps() {
  const maps = state.serverData.maps || {};
  
  // Convert dict to list
  const mapList = Object.entries(maps).map(([id, name]) => ({ id: parseInt(id), name }));
  
  // Filter
  const filtered = mapList.filter(map => {
    return map.name.toLowerCase().includes(state.searchQuery) || 
           map.id.toString().includes(state.searchQuery);
  });

  if (filtered.length === 0) {
    elements.dataContainer.innerHTML = '<div class="loading-text" style="grid-column: 1/-1; text-align: center; padding: 40px;">Không tìm thấy bản đồ nào</div>';
    return;
  }

  // Display maps as long rows
  elements.dataContainer.innerHTML = filtered.map(map => {
    return `
      <div class="map-row" style="grid-column: 1/-1;">
        <span class="map-name">${map.name}</span>
        <span class="badge">Map ID: ${map.id}</span>
      </div>
    `;
  }).join('');
}

// Render Classes and Skills
function renderClasses() {
  const classes = state.serverData.nClasses || [];
  
  if (classes.length === 0) {
    elements.classesContainer.innerHTML = '<div class="loading-text" style="text-align: center; padding: 40px;">Không tìm thấy thông tin môn phái</div>';
    return;
  }

  elements.classesContainer.innerHTML = classes.map(cls => {
    const skillTemplates = cls.skillTemplates || [];
    
    return `
      <div class="class-card">
        <div class="class-header">
          <h2 class="class-name">${cls.name}</h2>
        </div>
        
        <div class="skills-grid">
          ${skillTemplates.map(st => {
            const skills = st.skills || [];
            const maxLvl = skills.length;
            const desc = st.description ? st.description.replace(/\\n/g, '<br/>') : 'Không có mô tả';
            
            return `
              <div class="skill-card">
                <div class="skill-title">${st.name}</div>
                <div class="skill-desc">${desc}</div>
                <div style="font-size:11px;color:var(--text-muted);margin-top:auto;">
                  <span>Cấp tối đa: ${maxLvl}</span> | <span>Icon ID: ${st.iconId}</span>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }).join('');
}

// Render More (Other metadata)
function renderMore() {
  const data = state.serverData;
  const partsCount = data.parts ? data.parts.length : 0;
  const efsCount = data.effectCharPaints ? data.effectCharPaints.length : 0;
  const dartsCount = data.darts ? data.darts.length : 0;
  const arrowsCount = data.arrowPaints ? data.arrowPaints.length : 0;
  const sksCount = data.skillPaints ? data.skillPaints.length : 0;

  elements.dataContainer.innerHTML = `
    <div class="data-card" style="grid-column: 1/-1;">
      <div class="card-header">
        <h3 class="card-title"><i class="fa-solid fa-server" style="color:var(--primary)"></i> Thông Tin Dữ Liệu Tải</h3>
      </div>
      <div class="card-body" style="font-size:15px; gap:16px;">
        <p>Đây là tổng hợp các thành phần dữ liệu đồ họa, hiệu ứng được xuất từ client máy chủ:</p>
        <div style="display:grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap:16px; margin-top:12px;">
          <div class="map-row"><span class="map-name">Mảnh ghép bộ phận (Parts)</span><span class="badge">${partsCount}</span></div>
          <div class="map-row"><span class="map-name">Hiệu ứng nhân vật (Effects)</span><span class="badge">${efsCount}</span></div>
          <div class="map-row"><span class="map-name">Mảnh phi tiêu (Darts)</span><span class="badge">${dartsCount}</span></div>
          <div class="map-row"><span class="map-name">Vẽ mũi tên (Arrows)</span><span class="badge">${arrowsCount}</span></div>
          <div class="map-row"><span class="map-name">Chiêu thức (Skill Paints)</span><span class="badge">${sksCount}</span></div>
        </div>
      </div>
    </div>
  `;
}

// Show Item Detail Modal
function showItemDetail(item) {
  elements.modalTitle.textContent = item.name;
  elements.modalIdBadge.textContent = `ID: ${item.id}`;
  
  // Format options
  const options = item.itemOption || [];
  let optionsHtml = '';
  
  if (options.length > 0) {
    optionsHtml = `
      <div class="detail-section">
        <div class="detail-label"><i class="fa-solid fa-tags" style="color:var(--primary)"></i> Chỉ số thuộc tính</div>
        <div class="option-list">
          ${options.map(opt => {
            // Find option template name
            const optTemplate = state.serverData.itemOptionTemplates?.find(ot => ot.id === opt.optionTemplate.id);
            const optName = optTemplate ? optTemplate.name.replace(/#/, opt.param) : `Chỉ số ${opt.optionTemplate.id} (Tham số: ${opt.param})`;
            return `
              <div class="option-item">
                <span class="option-name">${optName}</span>
                <span class="option-val">+${opt.param}</span>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  const typeLabel = ITEM_TYPES[item.type] || `Loại ${item.type}`;
  const genderLabel = item.gender === 0 ? "Trái Đất" : item.gender === 1 ? "Namếc" : item.gender === 2 ? "Xayda" : "Mọi môn phái";

  elements.modalBodyContent.innerHTML = `
    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 24px;">
      <div class="option-item"><span class="option-name">Phân loại</span><span class="option-val" style="color:var(--text-main)">${typeLabel}</span></div>
      <div class="option-item"><span class="option-name">Đại bản doanh</span><span class="option-val" style="color:var(--text-main)">${genderLabel}</span></div>
      <div class="option-item"><span class="option-name">Icon ID</span><span class="option-val" style="color:var(--text-main)">${item.iconID}</span></div>
      <div class="option-item"><span class="option-name">Sức mạnh yêu cầu</span><span class="option-val" style="color:var(--text-main)">${item.strRequire ? item.strRequire.toLocaleString() : 0}</span></div>
    </div>
    
    ${optionsHtml}
    
    <div class="detail-section" style="margin-top: 24px;">
      <div class="detail-label"><i class="fa-solid fa-circle-info" style="color:var(--primary)"></i> Mô tả vật phẩm</div>
      <div class="detail-value">${item.description ? item.description.replace(/\\n/g, '\n') : 'Không có mô tả bổ sung.'}</div>
    </div>
  `;
  
  elements.detailModal.classList.remove('hidden');
}

// Close Modal
function closeModal() {
  elements.detailModal.classList.add('hidden');
}

// Helper Functions
function showLoading(show) {
  state.loading = show;
  if (show) {
    elements.loadingOverlay.classList.remove('hidden');
    elements.dataContainer.classList.add('hidden');
    elements.classesContainer.classList.add('hidden');
  } else {
    elements.loadingOverlay.classList.add('hidden');
  }
}

// Boot application
init();
