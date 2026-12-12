// ==========================================
// ПОДКЛЮЧЕНИЕ К SUPABASE (БЕЗ /rest/v1/ В КОНЦЕ!)
// ==========================================
const SUPABASE_URL = 'https://jbkshkhvyzosfxkverwt.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_PmrkzDfPBZCQPCF_ADf3Bw_EUsuOnhy';
// ==========================================

const HEADERS = {
  'apikey': SUPABASE_ANON_KEY,
  'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
  'Content-Type': 'application/json',
  'Prefer': 'return=representation'
};

let currentSeller = null;
let allProducts = [];
let showingMyOnly = false;
let isAdmin = localStorage.getItem('bereket_admin') === 'true';

async function safeFetch(url, options = {}, retries = 3) {
  for (let i = 0; i < retries; i++) {
    try {
      return await fetch(url, options);
    } catch (err) {
      if (i === retries - 1) throw err;
      await new Promise(res => setTimeout(res, 700));
    }
  }
}

function applyAdminUI() {
  if (isAdmin) {
    document.getElementById('adminBadge').style.display = 'inline-block';
    document.getElementById('adminSellersBtn').style.display = 'inline-block';
  }
}

// Переключение вкладок "Регистрация" и "Войти в аккаунт"
function switchAuthTab(tab) {
  const regSec = document.getElementById('regSection');
  const loginSec = document.getElementById('loginSection');
  const tabReg = document.getElementById('tabRegBtn');
  const tabLogin = document.getElementById('tabLoginBtn');

  if (tab === 'reg') {
    regSec.style.display = 'block';
    loginSec.style.display = 'none';
    tabReg.classList.add('active');
    tabLogin.classList.remove('active');
  } else {
    regSec.style.display = 'none';
    loginSec.style.display = 'block';
    tabReg.classList.remove('active');
    tabLogin.classList.add('active');
  }
}

// 1. Проверка регистрации, заморозки и обнуления при загрузке страницы
window.addEventListener('DOMContentLoaded', async () => {
  applyAdminUI();
  const savedRaw = localStorage.getItem('bereket_seller');

  if (savedRaw && savedRaw !== 'undefined' && savedRaw !== 'null') {
    try {
      const parsed = JSON.parse(savedRaw);
      if (parsed && parsed.id) {
        const statusRes = await safeFetch(`${SUPABASE_URL}/rest/v1/sellers?id=eq.${parsed.id}&select=*`, {
          headers: HEADERS
        });
        const freshData = await statusRes.json();

        // Если аккаунт был ОБНУЛЁН админом (записи больше нет в базе) — сбрасываем локальную сессию и просим регистрацию заново
        if (Array.isArray(freshData) && freshData.length === 0) {
          localStorage.removeItem('bereket_seller');
          currentSeller = null;
          document.getElementById('headerSellerInfo').textContent = 'Аккаунт обнулён';
          document.getElementById('regModal').classList.add('active');
          await loadProducts();
          return;
        }

        if (Array.isArray(freshData) && freshData.length > 0) {
          currentSeller = freshData[0];
          localStorage.setItem('bereket_seller', JSON.stringify(currentSeller));

          if (currentSeller.is_frozen && !isAdmin) {
            document.getElementById('frozenScreen').style.display = 'flex';
            return;
          }
        } else {
          currentSeller = parsed;
        }

        updateHeaderInfo();
        document.getElementById('regModal').classList.remove('active');
        await loadProducts();
        return;
      }
    } catch (e) {
      localStorage.removeItem('bereket_seller');
    }
  }

  document.getElementById('regModal').classList.add('active');
  await loadProducts();
});

function updateHeaderInfo() {
  if (currentSeller) {
    document.getElementById('headerSellerInfo').textContent =
      `Отдел: ${currentSeller.department} | ${currentSeller.first_name} ${currentSeller.last_name}`;
  }
}
// 2А. Регистрация новой точки (с паролем)
document.getElementById('regForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('regSubmitBtn');
  const errBox = document.getElementById('regError');
  errBox.style.display = 'none';
  btn.disabled = true;
  btn.textContent = 'Проверка данных...';

  const department = document.getElementById('regDept').value.trim().toUpperCase();
  const phone = document.getElementById('regPhone').value.trim();
  const first_name = document.getElementById('regFirstName').value.trim();
  const last_name = document.getElementById('regLastName').value.trim();
  const password = document.getElementById('regPassword').value.trim();

  try {
    const query = `or=(department.ilike.${encodeURIComponent(department)},phone.eq.${encodeURIComponent(phone)},last_name.ilike.${encodeURIComponent(last_name)})`;
    const checkRes = await safeFetch(`${SUPABASE_URL}/rest/v1/sellers?select=*&${query}`, { headers: HEADERS });
    const existing = await checkRes.json();

    if (Array.isArray(existing) && existing.length > 0) {
      let reason = 'Эти данные уже заняты! Если это ваш аккаунт — перейдите во вкладку «Войти в аккаунт».';
      if (existing.some(s => s.department.toUpperCase() === department)) reason = 'Этот номер отдела уже занят!';
      else if (existing.some(s => s.phone === phone)) reason = 'Этот номер телефона уже зарегистрирован!';
      else if (existing.some(s => s.last_name.toLowerCase() === last_name.toLowerCase())) reason = 'Эта фамилия уже зарегистрирована!';

      errBox.textContent = '⛔ ' + reason;
      errBox.style.display = 'block';
      btn.disabled = false;
      btn.textContent = 'Создать и войти';
      return;
    }

    const insertRes = await safeFetch(`${SUPABASE_URL}/rest/v1/sellers`, {
      method: 'POST',
      headers: HEADERS,
      body: JSON.stringify({ department, phone, first_name, last_name, password, is_frozen: false })
    });

    if (!insertRes.ok) {
      const errData = await insertRes.json();
      throw new Error(errData.message || 'Ошибка регистрации');
    }

    let newSeller = null;
    try {
      const resJson = await insertRes.json();
      if (Array.isArray(resJson) && resJson.length > 0) newSeller = resJson[0];
    } catch (_) {}

    if (!newSeller) {
      const fetchCreated = await safeFetch(`${SUPABASE_URL}/rest/v1/sellers?phone=eq.${encodeURIComponent(phone)}&select=*`, { headers: HEADERS });
      const createdList = await fetchCreated.json();
      newSeller = createdList[0];
    }

    localStorage.setItem('bereket_seller', JSON.stringify(newSeller));
    currentSeller = newSeller;
    updateHeaderInfo();
    document.getElementById('regModal').classList.remove('active');
    await loadProducts();
  } catch (err) {
    errBox.textContent = 'Ошибка: ' + err.message;
    errBox.style.display = 'block';
    btn.disabled = false;
    btn.textContent = 'Создать и войти';
  }
});

// 2Б. Вход в уже существующий аккаунт по паролю (с другого или того же устройства)
document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('loginSubmitBtn');
  const errBox = document.getElementById('loginError');
  errBox.style.display = 'none';
  btn.disabled = true;
  btn.textContent = 'Вход...';

  const identifier = document.getElementById('loginIdentifier').value.trim();
  const password = document.getElementById('loginPassword').value.trim();

  try {
    const query = `or=(phone.eq.${encodeURIComponent(identifier)},department.ilike.${encodeURIComponent(identifier)})`;
    const res = await safeFetch(`${SUPABASE_URL}/rest/v1/sellers?select=*&${query}`, { headers: HEADERS });
    const found = await res.json();

    if (!Array.isArray(found) || found.length === 0) {
      throw new Error('Аккаунт с таким телефоном или отделом не найден');
    }

    const seller = found[0];
    if (seller.password !== password) {
      throw new Error('Неверный пароль от аккаунта');
    }

    localStorage.setItem('bereket_seller', JSON.stringify(seller));
    currentSeller = seller;

    if (currentSeller.is_frozen && !isAdmin) {
      document.getElementById('regModal').classList.remove('active');
      document.getElementById('frozenScreen').style.display = 'flex';
      return;
    }

    updateHeaderInfo();
    document.getElementById('regModal').classList.remove('active');
    await loadProducts();
  } catch (err) {
    errBox.textContent = '⛔ ' + err.message;
    errBox.style.display = 'block';
  } finally {
    btn.disabled = false;
    btn.textContent = 'Войти в свой отдел';
  }
});

// 3. Управление модалками и счётчиком символов
function openAddModal() {
  if (!currentSeller && !isAdmin) {
    document.getElementById('regModal').classList.add('active');
    return;
  }
  document.getElementById('addModal').classList.add('active');
}

function closeAddModal() {
  document.getElementById('addModal').classList.remove('active');
}

function updateCounter(inputId, counterId) {
  const len = document.getElementById(inputId).value.length;
  document.getElementById(counterId).textContent = len;
}

async function uploadDevicePhoto(file) {
  const fileExt = file.name.split('.').pop();
  const fileName = `${Date.now()}_${Math.random().toString(36).substring(2)}.${fileExt}`;

  const uploadRes = await safeFetch(`${SUPABASE_URL}/storage/v1/object/Devices/${fileName}`, {
    method: 'POST',
    headers: {
      'apikey': SUPABASE_ANON_KEY,
      'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
      'Content-Type': file.type
    },
    body: file
  });

  if (!uploadRes.ok) {
    const upErr = await uploadRes.json();
    throw new Error(upErr.message || 'Не удалось загрузить фото');
  }

  return `${SUPABASE_URL}/storage/v1/object/public/Devices/${fileName}`;
}

// 4. Публикация нового товара
document.getElementById('addForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('addSubmitBtn');
  const errBox = document.getElementById('addError');
  errBox.style.display = 'none';
  btn.disabled = true;
  btn.textContent = 'Загрузка фото...';

  try {
    const file = document.getElementById('prodImage').files[0];
    const title = document.getElementById('prodTitle').value.trim();
    const condition = document.getElementById('prodCondition').value;
    const description = document.getElementById('prodDesc').value.trim().slice(0, 40);

    const imageUrl = await uploadDevicePhoto(file);

    const prodRes = await safeFetch(`${SUPABASE_URL}/rest/v1/products`, {
      method: 'POST',
      headers: HEADERS,
      body: JSON.stringify({
        seller_id: currentSeller ? currentSeller.id : null,
        title,
        condition,
        description,
        image_url: imageUrl
      })
    });

    if (!prodRes.ok) {
      const pErr = await prodRes.json();
      throw new Error(pErr.message || 'Ошибка сохранения товара');
    }

    document.getElementById('addForm').reset();
    updateCounter('prodDesc', 'charCount');
    closeAddModal();
    await loadProducts();
  } catch (err) {
    errBox.textContent = 'Ошибка: ' + err.message;
    errBox.style.display = 'block';
  } finally {
    btn.disabled = false;
    btn.textContent = 'Опубликовать';
  }
});

// 5. Переключение режима "Мои товары"
function toggleMyProducts() {
  if (!currentSeller) {
    document.getElementById('regModal').classList.add('active');
    return;
  }

  showingMyOnly = !showingMyOnly;
  const btn = document.getElementById('myProductsBtn');
  const banner = document.getElementById('viewModeBanner');

  if (showingMyOnly) {
    btn.classList.add('active-filter');
    btn.textContent = '🌐 Все товары';
    banner.style.display = 'flex';
  } else {
    btn.classList.remove('active-filter');
    btn.textContent = '📦 Мои товары';
    banner.style.display = 'none';
  }

  filterProducts();
}
// 6. Редактирование товара
function openEditModal(id) {
  const product = allProducts.find(p => p.id === id);
  if (!product) return;

  document.getElementById('editProdId').value = product.id;
  document.getElementById('editOldImageUrl').value = product.image_url;
  document.getElementById('editProdTitle').value = product.title;
  document.getElementById('editProdCondition').value = product.condition;
  document.getElementById('editProdDesc').value = product.description || '';
  document.getElementById('editProdImage').value = '';
  updateCounter('editProdDesc', 'editCharCount');

  document.getElementById('editModal').classList.add('active');
}

function closeEditModal() {
  document.getElementById('editModal').classList.remove('active');
}

document.getElementById('editForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('editSubmitBtn');
  const errBox = document.getElementById('editError');
  errBox.style.display = 'none';
  btn.disabled = true;
  btn.textContent = 'Сохранение...';

  try {
    const id = document.getElementById('editProdId').value;
    let imageUrl = document.getElementById('editOldImageUrl').value;
    const newFile = document.getElementById('editProdImage').files[0];

    if (newFile) {
      btn.textContent = 'Загрузка нового фото...';
      imageUrl = await uploadDevicePhoto(newFile);
    }

    const title = document.getElementById('editProdTitle').value.trim();
    const condition = document.getElementById('editProdCondition').value;
    const description = document.getElementById('editProdDesc').value.trim().slice(0, 40);

    const patchRes = await safeFetch(`${SUPABASE_URL}/rest/v1/products?id=eq.${id}`, {
      method: 'PATCH',
      headers: HEADERS,
      body: JSON.stringify({
        title,
        condition,
        description,
        image_url: imageUrl
      })
    });

    if (!patchRes.ok) {
      const errData = await patchRes.json();
      throw new Error(errData.message || 'Не удалось обновить товар');
    }

    closeEditModal();
    await loadProducts();
  } catch (err) {
    errBox.textContent = 'Ошибка: ' + err.message;
    errBox.style.display = 'block';
  } finally {
    btn.disabled = false;
    btn.textContent = 'Сохранить изменения';
  }
});

// 7. Снятие товара с продажи
async function deleteProduct(id, title) {
  if (!confirm(`Снять с продажи «${title}»? Товар удалится с витрины.`)) return;

  try {
    const delRes = await safeFetch(`${SUPABASE_URL}/rest/v1/products?id=eq.${id}`, {
      method: 'DELETE',
      headers: HEADERS
    });

    if (!delRes.ok) {
      throw new Error('Ошибка при удалении товара');
    }

    await loadProducts();
  } catch (err) {
    alert('Ошибка: ' + err.message);
  }
}

// 8. Список продавцов, заморозка и ОБНУЛЕНИЕ аккаунта (только для админа)
async function openSellersModal() {
  if (!isAdmin) return;
  document.getElementById('sellersModal').classList.add('active');
  const container = document.getElementById('sellersList');
  container.innerHTML = 'Загрузка списка...';

  try {
    const res = await safeFetch(`${SUPABASE_URL}/rest/v1/sellers?select=*&order=created_at.desc`, {
      headers: HEADERS
    });
    const sellers = await res.json();
    document.getElementById('sellersCount').textContent = sellers.length;

    if (sellers.length === 0) {
      container.innerHTML = '<p style="color: var(--text-muted);">Пока никто не зарегистрировался.</p>';
      return;
    }

    container.innerHTML = '';
    sellers.forEach(s => {
      const isFrozen = Boolean(s.is_frozen);
      const freezeBtnHtml = isFrozen
        ? `<button class="btn-unfreeze" onclick="toggleFreezeSeller('${s.id}', false, '${s.department}')">🔥 Разморозить</button>`
        : `<button class="btn-freeze" onclick="toggleFreezeSeller('${s.id}', true, '${s.department}')">❄️ Заморозить</button>`;

      const row = document.createElement('div');
      row.className = 'seller-row';
      if (isFrozen) row.style.borderColor = '#00f3ff';

      row.innerHTML = `
        <div class="seller-row-info">
          <strong>📍 Отдел: ${s.department}</strong> — ${s.first_name} ${s.last_name}
          ${isFrozen ? '<span style="color: #00f3ff; font-weight: bold;"> [ЗАМОРОЖЕН]</span>' : ''}<br>
          📞 <a href="tel:${s.phone}">${s.phone}</a> | 🔑 Пароль: <span style="color: #94a3b8;">${s.password || '—'}</span>
        </div>
        <div class="seller-actions">
          ${freezeBtnHtml}
          <button class="btn-reset-acc" onclick="resetSellerAccount('${s.id}', '${s.department}', '${s.first_name} ${s.last_name}')">🔄 Обнулить</button>
        </div>
      `;
      container.appendChild(row);
    });
  } catch (err) {
    container.innerHTML = `<p style="color: #ff4d4d;">Ошибка загрузки: ${err.message}</p>`;
  }
}

async function toggleFreezeSeller(id, freezeState, dept) {
  if (!isAdmin) return;
  const actionText = freezeState ? `Заморозить отдел ${dept}?` : `Разморозить отдел ${dept}?`;
  if (!confirm(actionText)) return;

  try {
    const res = await safeFetch(`${SUPABASE_URL}/rest/v1/sellers?id=eq.${id}`, {
      method: 'PATCH',
      headers: HEADERS,
      body: JSON.stringify({ is_frozen: freezeState })
    });

    if (!res.ok) throw new Error('Не удалось изменить статус заморозки');
    await openSellersModal();
    await loadProducts();
  } catch (err) {
    alert('Ошибка: ' + err.message);
  }
}

// Полное обнуление аккаунта: удаляет продавца и его товары, освобождает отдел/телефон/фамилию и сбрасывает вход у пользователя
async function resetSellerAccount(id, dept, fullName) {
  if (!isAdmin) return;
  if (!confirm(`ОБНУЛИТЬ аккаунт отдела ${dept} (${fullName})?\n\nВсе его товары удалятся, отдел/телефон/фамилия станут снова свободны, а при следующем заходе у пользователя снова попросит регистрацию.`)) return;

  try {
    // Удаляем запись продавца (товары удалятся автоматически благодаря ON DELETE CASCADE)
    const res = await safeFetch(`${SUPABASE_URL}/rest/v1/sellers?id=eq.${id}`, {
      method: 'DELETE',
      headers: HEADERS
    });

    if (!res.ok) throw new Error('Не удалось обнулить аккаунт');

    // Если админ обнулил сам свой тестовый аккаунт — сразу сбрасываем его локально
    if (currentSeller && currentSeller.id === id) {
      localStorage.removeItem('bereket_seller');
      currentSeller = null;
      document.getElementById('headerSellerInfo').textContent = 'Аккаунт обнулён';
      closeSellersModal();
      document.getElementById('regModal').classList.add('active');
    } else {
      await openSellersModal();
    }

    await loadProducts();
  } catch (err) {
    alert('Ошибка: ' + err.message);
  }
}

function closeSellersModal() {
  document.getElementById('sellersModal').classList.remove('active');
}

// 9. Загрузка и отрисовка витрины товаров
async function loadProducts() {
  try {
    const res = await safeFetch(`${SUPABASE_URL}/rest/v1/products?select=*,sellers(department,phone,first_name,last_name,is_frozen)&order=created_at.desc`, {
      headers: HEADERS
    });
    const data = await res.json();
    if (Array.isArray(data)) {
      allProducts = data;
      filterProducts();
    }
  } catch (err) {
    console.error('Ошибка загрузки товаров:', err);
  }
}

function renderProducts(list) {
  const grid = document.getElementById('productsGrid');
  grid.innerHTML = '';

  if (list.length === 0) {
    grid.innerHTML = showingMyOnly
      ? '<p style="color: var(--text-muted);">У вас пока нет выставленных девайсов.</p>'
      : '<p style="color: var(--text-muted);">Пока нет выставленных девайсов. Будьте первым!</p>';
    return;
  }

  list.forEach(item => {
    const s = item.sellers || {};
    const canManage = isAdmin || (currentSeller && item.seller_id === currentSeller.id);

    const ownerControls = canManage ? `
      <div class="owner-actions">
        <button class="btn-edit" onclick="openEditModal('${item.id}')">✏️ Изменить</button>
        <button class="btn-delete" onclick="deleteProduct('${item.id}', '${item.title.replace(/'/g, "\\'")}')">🗑️ Снять с продажи</button>
      </div>` : '';

    const card = document.createElement('div');
    card.className = 'card';
    card.innerHTML = `
      <img src="${item.image_url}" alt="${item.title}" class="card-img">
      <div class="card-body">
        <span class="badge-condition">${item.condition}</span>
        <div class="card-title">${item.title}</div>
        <div class="card-desc">${item.description || 'Без доп. описания'}</div>
        <div class="seller-box">
          <span class="seller-dept">📍 Отдел: ${s.department || '—'}</span>
          <span>👤 ${s.first_name || ''} ${s.last_name || ''}</span>
          <span>📞 <a href="tel:${s.phone}" class="seller-phone">${s.phone || '—'}</a></span>
        </div>
        ${ownerControls}
      </div>
    `;
    grid.appendChild(card);
  });
}

// Живой поиск с учётом вкладки "Мои товары" и статуса заморозки
function filterProducts() {
  const q = document.getElementById('searchInput').value.toLowerCase();
  let list = allProducts;

  if (!isAdmin) {
    list = list.filter(p => !(p.sellers && p.sellers.is_frozen));
  }

  if (showingMyOnly && currentSeller) {
    list = list.filter(p => p.seller_id === currentSeller.id);
  }

  const filtered = list.filter(p =>
    p.title.toLowerCase().includes(q) ||
    (p.sellers && p.sellers.department.toLowerCase().includes(q))
  );
  renderProducts(filtered);
}
