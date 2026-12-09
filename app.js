// ==========================================
// ПОДКЛЮЧЕНИЕ К SUPABASE
// ==========================================
const SUPABASE_URL = 'https://jb+ks+hk+hv+yz+os+fx+kv+er+wt.su+pa+ba+se.co';
const SUPABASE_ANON_KEY = 'sb_publishable_PmrkzdFPBZCQPCF_Adf3Bw_EUsuOnhy';
// ==========================================

const HEADERS = {
  'apikey': SUPABASE_ANON_KEY,
  'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
  'Content-Type': 'application/json',
  'Prefer': 'return=representation'
};

// Умный fetch с автоповтором (спасает при слабом 4G в подвале Берекет Гранда)
async function safeFetch(url, options = {}, retries = 3) {
  for (let i = 0; i < retries; i++) {
    try {
      const response = await fetch(url, options);
      return response;
    } catch (err) {
      if (i === retries - 1) throw err;
      await new Promise(res => setTimeout(res, 800)); // ждём 0.8 сек и повторяем
    }
  }
}


let currentSeller = null;
let allProducts = [];

// 1. Проверка регистрации при загрузке страницы (автовход со 2-го раза)
window.addEventListener('DOMContentLoaded', async () => {
  const savedRaw = localStorage.getItem('bereket_seller');

  if (savedRaw && savedRaw !== 'undefined' && savedRaw !== 'null') {
    try {
      const parsed = JSON.parse(savedRaw);
      if (parsed && parsed.id) {
        currentSeller = parsed;
        updateHeaderInfo();
        document.getElementById('regModal').classList.remove('active');
        await loadProducts();
        return; // Автовход выполнен, окно регистрации не показываем
      }
    } catch (e) {
      localStorage.removeItem('bereket_seller');
    }
  }

  // Показываем окно регистрации только при самом первом входе
  document.getElementById('regModal').classList.add('active');
  await loadProducts();
});

function updateHeaderInfo() {
  if (currentSeller) {
    document.getElementById('headerSellerInfo').textContent =
      `Отдел: ${currentSeller.department} | ${currentSeller.first_name} ${currentSeller.last_name}`;
  }
}

// 2. Регистрация с проверкой уникальности и железным сохранением входа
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

  try {
    // Проверяем, не заняты ли отдел, телефон или фамилия с другого устройства
    const query = `or=(department.ilike.${encodeURIComponent(department)},phone.eq.${encodeURIComponent(phone)},last_name.ilike.${encodeURIComponent(last_name)})`;
    const checkRes = await fetch(`${SUPABASE_URL}/rest/v1/sellers?select=*&${query}`, { headers: HEADERS });
    const existing = await checkRes.json();

    if (Array.isArray(existing) && existing.length > 0) {
      let reason = 'Эти данные уже зарегистрированы с другого устройства!';
      if (existing.some(s => s.department.toUpperCase() === department)) reason = 'Этот номер отдела уже занят!';
      else if (existing.some(s => s.phone === phone)) reason = 'Этот номер телефона уже зарегистрирован!';
      else if (existing.some(s => s.last_name.toLowerCase() === last_name.toLowerCase())) reason = 'Эта фамилия уже зарегистрирована!';

      errBox.textContent = '⛔ ' + reason;
      errBox.style.display = 'block';
      btn.disabled = false;
      btn.textContent = 'Войти в маркет';
      return;
    }

    // Сохраняем нового продавца в Supabase
    const insertRes = await fetch(`${SUPABASE_URL}/rest/v1/sellers`, {
      method: 'POST',
      headers: HEADERS,
      body: JSON.stringify({ department, phone, first_name, last_name })
    });

    if (!insertRes.ok) {
      const errData = await insertRes.json();
      throw new Error(errData.message || 'Ошибка регистрации');
    }

    // Надёжно получаем созданную запись продавца
    let newSeller = null;
    try {
      const resJson = await insertRes.json();
      if (Array.isArray(resJson) && resJson.length > 0) newSeller = resJson[0];
    } catch (_) {}

    if (!newSeller) {
      const fetchCreated = await fetch(`${SUPABASE_URL}/rest/v1/sellers?phone=eq.${encodeURIComponent(phone)}&select=*`, { headers: HEADERS });
      const createdList = await fetchCreated.json();
      newSeller = createdList[0];
    }

    // Запоминаем устройство в localStorage, чтобы больше не просить регистрацию
    localStorage.setItem('bereket_seller', JSON.stringify(newSeller));
    currentSeller = newSeller;
    updateHeaderInfo();
    document.getElementById('regModal').classList.remove('active');
  } catch (err) {
    errBox.textContent = 'Ошибка: ' + err.message;
    errBox.style.display = 'block';
    btn.disabled = false;
    btn.textContent = 'Войти в маркет';
  }
});

// 3. Управление модалкой товара и счётчиком 40 символов
function openAddModal() {
  if (!currentSeller) {
    document.getElementById('regModal').classList.add('active');
    return;
  }
  document.getElementById('addModal').classList.add('active');
}

function closeAddModal() {
  document.getElementById('addModal').classList.remove('active');
}

function updateCounter() {
  const len = document.getElementById('prodDesc').value.length;
  document.getElementById('charCount').textContent = len;
}

// 4. Загрузка фото и публикация товара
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

    const fileExt = file.name.split('.').pop();
    const fileName = `${Date.now()}_${Math.random().toString(36).substring(2)}.${fileExt}`;

    // Загружаем файл в бакет Devices напрямую
    const uploadRes = await fetch(`${SUPABASE_URL}/storage/v1/object/Devices/${fileName}`, {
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
      throw new Error(upErr.message || 'Не удалось загрузить фото в бакет Devices');
    }

    const imageUrl = `${SUPABASE_URL}/storage/v1/object/public/Devices/${fileName}`;

    // Сохраняем товар в таблицу products
    const prodRes = await fetch(`${SUPABASE_URL}/rest/v1/products`, {
      method: 'POST',
      headers: HEADERS,
      body: JSON.stringify({
        seller_id: currentSeller.id,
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
    updateCounter();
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

// 5. Загрузка и отрисовка витрины товаров
async function loadProducts() {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/products?select=*,sellers(department,phone,first_name,last_name)&order=created_at.desc`, {
      headers: HEADERS
    });
    const data = await res.json();
    if (Array.isArray(data)) {
      allProducts = data;
      renderProducts(allProducts);
    }
  } catch (err) {
    console.error('Ошибка загрузки товаров:', err);
  }
}

function renderProducts(list) {
  const grid = document.getElementById('productsGrid');
  grid.innerHTML = '';

  if (list.length === 0) {
    grid.innerHTML = '<p style="color: var(--text-muted);">Пока нет выставленных девайсов. Будьте первым!</p>';
    return;
  }

  list.forEach(item => {
    const s = item.sellers || {};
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
      </div>
    `;
    grid.appendChild(card);
  });
}

// Живой поиск по названию или отделу
function filterProducts() {
  const q = document.getElementById('searchInput').value.toLowerCase();
  const filtered = allProducts.filter(p =>
    p.title.toLowerCase().includes(q) ||
    (p.sellers && p.sellers.department.toLowerCase().includes(q))
  );
  renderProducts(filtered);
}
