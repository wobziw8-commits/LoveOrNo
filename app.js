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

const MAX_PRODUCTS_PER_SELLER = 15;

let currentSeller = null;
let allProducts = [];
let pendingNewProducts = [];
let showingMyOnly = false;
let showingFavOnly = false;
let selectedCategory = 'Все';
let isAdmin = localStorage.getItem('bereket_admin') === 'true';
let favoriteIds = JSON.parse(localStorage.getItem('bereket_favs') || '[]');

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
    document.getElementById('adminStatsBtn').style.display = 'inline-block';
    document.getElementById('adminReportsBtn').style.display = 'inline-block';
    document.getElementById('adminSupportBtn').style.display = 'inline-block';
    loadReportsBadge();
    loadSupportBadge();
  }
}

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

        if (Array.isArray(freshData) && freshData.length === 0) {
          localStorage.removeItem('bereket_seller');
          currentSeller = null;
          updateHeaderInfo();
          document.getElementById('regModal').classList.add('active');
          await loadProducts();
          startNewProductsWatcher();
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
        startNewProductsWatcher();
        return;
      }
    } catch (e) {
      localStorage.removeItem('bereket_seller');
    }
  }

  updateHeaderInfo();
  document.getElementById('regModal').classList.add('active');
  await loadProducts();
  startNewProductsWatcher();
});

function updateHeaderInfo() {
  const logoutBtn = document.getElementById('logoutBtn');
  if (currentSeller) {
    const vTag = currentSeller.is_verified ? ' ✔️' : '';
    document.getElementById('headerSellerInfo').textContent =
      `Отдел: ${currentSeller.department}${vTag} | ${currentSeller.first_name} ${currentSeller.last_name}`;
    if (logoutBtn) logoutBtn.style.display = 'inline-block';
  } else {
    document.getElementById('headerSellerInfo').textContent = 'Гость (не выполнен вход)';
    if (logoutBtn) logoutBtn.style.display = 'none';
  }
}

function startNewProductsWatcher() {
  setInterval(async () => {
    try {
      const res = await safeFetch(`${SUPABASE_URL}/rest/v1/products?select=*,sellers(department,phone,first_name,last_name,is_frozen,is_verified)&order=created_at.desc`, {
        headers: HEADERS
      });
      const data = await res.json();
      if (Array.isArray(data) && allProducts.length > 0) {
        const visibleNew = isAdmin ? data : data.filter(p => !(p.sellers && p.sellers.is_frozen));
        const visibleOld = isAdmin ? allProducts : allProducts.filter(p => !(p.sellers && p.sellers.is_frozen));
        if (visibleNew.length > visibleOld.length && visibleNew[0].id !== visibleOld[0]?.id) {
          pendingNewProducts = data;
          document.getElementById('newAlertToast').style.display = 'block';
        }
      }
    } catch (_) {}
  }, 20000);
}

function applyNewArrivals() {
  if (pendingNewProducts.length > 0) {
    allProducts = pendingNewProducts;
    pendingNewProducts = [];
    filterProducts();
  }
  document.getElementById('newAlertToast').style.display = 'none';
}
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
      body: JSON.stringify({ department, phone, first_name, last_name, password, is_frozen: false, is_verified: false })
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
  } finally {
    btn.disabled = false;
    btn.textContent = 'Создать и войти';
  }
});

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

function openAddModal() {
  if (!currentSeller && !isAdmin) {
    document.getElementById('regModal').classList.add('active');
    return;
  }

  if (currentSeller) {
    const myCount = allProducts.filter(p => p.seller_id === currentSeller.id).length;
    if (myCount >= MAX_PRODUCTS_PER_SELLER) {
      alert(`⛔ Лимит: 1 аккаунт может выставить максимум ${MAX_PRODUCTS_PER_SELLER} товаров.\n\nЗайдите в «Мои товары» и снимите с продажи проданные девайсы.`);
      return;
    }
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

document.getElementById('addForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('addSubmitBtn');
  const errBox = document.getElementById('addError');
  errBox.style.display = 'none';
  btn.disabled = true;
  btn.textContent = 'Проверка лимита...';

  try {
    if (currentSeller) {
      const countRes = await safeFetch(`${SUPABASE_URL}/rest/v1/products?seller_id=eq.${currentSeller.id}&select=id`, {
        headers: HEADERS
      });
      const existingProds = await countRes.json();
      if (Array.isArray(existingProds) && existingProds.length >= MAX_PRODUCTS_PER_SELLER) {
        throw new Error(`Достигнут лимит (${MAX_PRODUCTS_PER_SELLER} товаров). Удалите старые товары в «Мои товары».`);
      }
    }

    btn.textContent = 'Загрузка фото...';
    const file = document.getElementById('prodImage').files[0];
    const category = document.getElementById('prodCategory').value;
    const title = document.getElementById('prodTitle').value.trim();
    const condition = document.getElementById('prodCondition').value;
    const description = document.getElementById('prodDesc').value.trim().slice(0, 40);

    const imageUrl = await uploadDevicePhoto(file);

    const prodRes = await safeFetch(`${SUPABASE_URL}/rest/v1/products`, {
      method: 'POST',
      headers: HEADERS,
      body: JSON.stringify({
        seller_id: currentSeller ? currentSeller.id : null,
        category,
        title,
        condition,
        description,
        image_url: imageUrl,
        views: 0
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
function selectCategory(cat, btnEl) {
  selectedCategory = cat;
  document.querySelectorAll('.cat-chip').forEach(c => c.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');
  filterProducts();
}

function toggleFavorite(productId, event) {
  if (event) event.stopPropagation();
  if (favoriteIds.includes(productId)) {
    favoriteIds = favoriteIds.filter(id => id !== productId);
  } else {
    favoriteIds.push(productId);
  }
  localStorage.setItem('bereket_favs', JSON.stringify(favoriteIds));
  filterProducts();
}

function toggleFavProducts() {
  showingFavOnly = !showingFavOnly;
  if (showingFavOnly) showingMyOnly = false;
  updateViewModeUI();
  filterProducts();
}

function toggleMyProducts() {
  if (!currentSeller) {
    document.getElementById('regModal').classList.add('active');
    return;
  }
  showingMyOnly = !showingMyOnly;
  if (showingMyOnly) showingFavOnly = false;
  updateViewModeUI();
  filterProducts();
}

function resetAllViewModes() {
  showingMyOnly = false;
  showingFavOnly = false;
  updateViewModeUI();
  filterProducts();
}

function updateViewModeUI() {
  const myBtn = document.getElementById('myProductsBtn');
  const favBtn = document.getElementById('favProductsBtn');
  const banner = document.getElementById('viewModeBanner');
  const bannerText = document.getElementById('viewModeText');

  myBtn.classList.toggle('active-filter', showingMyOnly);
  favBtn.classList.toggle('active-filter', showingFavOnly);

  if (showingMyOnly) {
    banner.style.display = 'flex';
    bannerText.textContent = '📦 Показаны только ваши товары (можно редактировать или снять с продажи)';
  } else if (showingFavOnly) {
    banner.style.display = 'flex';
    bannerText.textContent = `❤️ Избранные девайсы (${favoriteIds.length} шт.)`;
  } else {
    banner.style.display = 'none';
  }
}

function openEditModal(id) {
  const product = allProducts.find(p => p.id === id);
  if (!product) return;

  document.getElementById('editProdId').value = product.id;
  document.getElementById('editOldImageUrl').value = product.image_url;
  document.getElementById('editProdCategory').value = product.category || 'Смартфоны';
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

    const category = document.getElementById('editProdCategory').value;
    const title = document.getElementById('editProdTitle').value.trim();
    const condition = document.getElementById('editProdCondition').value;
    const description = document.getElementById('editProdDesc').value.trim().slice(0, 40);

    const patchRes = await safeFetch(`${SUPABASE_URL}/rest/v1/products?id=eq.${id}`, {
      method: 'PATCH',
      headers: HEADERS,
      body: JSON.stringify({ category, title, condition, description, image_url: imageUrl })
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

async function deleteProduct(id, title) {
  if (!confirm(`Снять с продажи «${title}»? Товар удалится с витрины.`)) return;

  try {
    const delRes = await safeFetch(`${SUPABASE_URL}/rest/v1/products?id=eq.${id}`, {
      method: 'DELETE',
      headers: HEADERS
    });
    if (!delRes.ok) throw new Error('Ошибка при удалении товара');
    await loadProducts();
  } catch (err) {
    alert('Ошибка: ' + err.message);
  }
}

async function registerProductView(productId) {
  const viewedKey = `viewed_${productId}`;
  if (sessionStorage.getItem(viewedKey)) return;
  sessionStorage.setItem(viewedKey, '1');

  const prod = allProducts.find(p => p.id === productId);
  if (!prod) return;
  const newViews = (prod.views || 0) + 1;
  prod.views = newViews;

  try {
    await safeFetch(`${SUPABASE_URL}/rest/v1/products?id=eq.${productId}`, {
      method: 'PATCH',
      headers: HEADERS,
      body: JSON.stringify({ views: newViews })
    });
  } catch (_) {}
}

function selectStar(val) {
  document.getElementById('reviewRating').value = val;
  document.querySelectorAll('#starSelector span').forEach(star => {
    const starVal = Number(star.getAttribute('data-val'));
    star.classList.toggle('active', starVal <= val);
  });
}

async function openSellerProfile(sellerId) {
  if (!sellerId) return;
  document.getElementById('profileModal').classList.add('active');
  document.getElementById('reviewSellerId').value = sellerId;
  document.getElementById('reviewComment').value = '';
  updateCounter('reviewComment', 'reviewCharCount');
  selectStar(5);

  const listBox = document.getElementById('reviewsList');
  listBox.innerHTML = 'Загрузка профиля и отзывов...';

  try {
    const sellerRes = await safeFetch(`${SUPABASE_URL}/rest/v1/sellers?id=eq.${sellerId}&select=*`, { headers: HEADERS });
    const sellers = await sellerRes.json();
    if (sellers && sellers[0]) {
      const s = sellers[0];
      const vBadge = s.is_verified ? '<span class="verified-badge">✔️ Проверен</span>' : '';
      document.getElementById('profileName').innerHTML = `📍 Отдел ${s.department} — ${s.first_name} ${s.last_name} ${vBadge}`;
      document.getElementById('profileContacts').textContent = `Телефон: ${s.phone}`;
    }

    const revRes = await safeFetch(`${SUPABASE_URL}/rest/v1/reviews?seller_id=eq.${sellerId}&select=*&order=created_at.desc`, { headers: HEADERS });
    const reviews = await revRes.json();

    if (!Array.isArray(reviews) || reviews.length === 0) {
      document.getElementById('profileRatingSummary').textContent = '⭐ Нет оценок (0 отзывов)';
      listBox.innerHTML = '<p style="color: var(--text-muted);">Отзывов пока нет. Напишите первый!</p>';
      return;
    }

    const avg = (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1);
    document.getElementById('profileRatingSummary').textContent = `⭐ ${avg} / 5.0 (${reviews.length} отзывов)`;

    listBox.innerHTML = '';
    reviews.forEach(r => {
      const starsStr = '★'.repeat(r.rating) + '☆'.repeat(5 - r.rating);
      const adminDel = isAdmin ? `<button onclick="deleteReview('${r.id}', '${sellerId}')" style="background:none;border:none;color:#ff4d79;cursor:pointer;font-size:0.75rem;margin-left:8px;">[Удалить]</button>` : '';
      const div = document.createElement('div');
      div.className = 'review-item';
      div.innerHTML = `
        <div class="review-item-top">
          <span class="review-author">${r.author_name} ${adminDel}</span>
          <span class="review-stars">${starsStr}</span>
        </div>
        <div class="review-text">${r.comment}</div>
      `;
      listBox.appendChild(div);
    });
  } catch (err) {
    listBox.innerHTML = `<p style="color:#ff4d4d;">Ошибка загрузки: ${err.message}</p>`;
  }
}

function closeProfileModal() {
  document.getElementById('profileModal').classList.remove('active');
}

document.getElementById('reviewForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('reviewSubmitBtn');
  btn.disabled = true;
  btn.textContent = 'Отправка...';

  try {
    const sellerId = document.getElementById('reviewSellerId').value;
    const rating = Number(document.getElementById('reviewRating').value);
    const comment = document.getElementById('reviewComment').value.trim().slice(0, 40);

    if (currentSeller && currentSeller.id === sellerId && !isAdmin) {
      throw new Error('Нельзя оставлять отзыв самому себе');
    }

    const authorName = currentSeller
      ? `Отдел ${currentSeller.department} (${currentSeller.first_name})`
      : (isAdmin ? 'Администратор' : 'Покупатель');

    const res = await safeFetch(`${SUPABASE_URL}/rest/v1/reviews`, {
      method: 'POST',
      headers: HEADERS,
      body: JSON.stringify({ seller_id: sellerId, author_name: authorName, rating, comment })
    });

    if (!res.ok) throw new Error('Не удалось сохранить отзыв');
    await openSellerProfile(sellerId);
  } catch (err) {
    alert('⛔ ' + err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Оставить отзыв';
  }
});

async function deleteReview(reviewId, sellerId) {
  if (!isAdmin) return;
  if (!confirm('Удалить этот отзыв?')) return;
  await safeFetch(`${SUPABASE_URL}/rest/v1/reviews?id=eq.${reviewId}`, { method: 'DELETE', headers: HEADERS });
  await openSellerProfile(sellerId);
}
async function openTopSellersModal() {
  document.getElementById('topSellersModal').classList.add('active');
  const container = document.getElementById('topSellersList');
  container.innerHTML = 'Подсчёт рейтинга точек...';

  try {
    const [sellersRes, reviewsRes] = await Promise.all([
      safeFetch(`${SUPABASE_URL}/rest/v1/sellers?is_frozen=eq.false&select=*`, { headers: HEADERS }),
      safeFetch(`${SUPABASE_URL}/rest/v1/reviews?select=*`, { headers: HEADERS })
    ]);
    const sellers = await sellersRes.json();
    const reviews = await reviewsRes.json();

    const ranked = sellers.map(s => {
      const sRevs = Array.isArray(reviews) ? reviews.filter(r => r.seller_id === s.id) : [];
      const avg = sRevs.length > 0 ? (sRevs.reduce((sum, r) => sum + r.rating, 0) / sRevs.length) : 0;
      return { ...s, avgRating: avg, reviewCount: sRevs.length };
    }).sort((a, b) => (b.avgRating - a.avgRating) || (b.is_verified - a.is_verified) || (b.reviewCount - a.reviewCount));

    if (ranked.length === 0) {
      container.innerHTML = '<p style="color: var(--text-muted);">Пока нет активных точек.</p>';
      return;
    }

    container.innerHTML = '';
    ranked.forEach((s, idx) => {
      const medal = idx === 0 ? '🥇' : (idx === 1 ? '🥈' : (idx === 2 ? '🥉' : `#${idx + 1}`));
      const vBadge = s.is_verified ? '<span class="verified-badge">✔️ Проверен</span>' : '';
      const ratingStr = s.reviewCount > 0 ? `⭐ ${s.avgRating.toFixed(1)} (${s.reviewCount} отз.)` : 'Нет оценок';

      const row = document.createElement('div');
      row.className = 'seller-row';
      row.innerHTML = `
        <div class="seller-row-info">
          <strong>${medal} Отдел ${s.department}</strong> — ${s.first_name} ${s.last_name} ${vBadge}<br>
          <span style="color: #ffd700; font-weight: 700;">${ratingStr}</span>
        </div>
        <button class="btn btn-cyan btn-sm" onclick="closeTopSellersModal(); openSellerProfile('${s.id}')">Профиль</button>
      `;
      container.appendChild(row);
    });
  } catch (err) {
    container.innerHTML = `<p style="color:#ff4d4d;">Ошибка загрузки: ${err.message}</p>`;
  }
}

function closeTopSellersModal() {
  document.getElementById('topSellersModal').classList.remove('active');
}

async function openSellersModal() {
  if (!isAdmin) return;
  document.getElementById('sellersModal').classList.add('active');
  const container = document.getElementById('sellersList');
  container.innerHTML = 'Загрузка списка...';

  try {
    const res = await safeFetch(`${SUPABASE_URL}/rest/v1/sellers?select=*&order=created_at.desc`, { headers: HEADERS });
    const sellers = await res.json();
    document.getElementById('sellersCount').textContent = sellers.length;

    if (sellers.length === 0) {
      container.innerHTML = '<p style="color: var(--text-muted);">Пока никто не зарегистрировался.</p>';
      return;
    }

    container.innerHTML = '';
    sellers.forEach(s => {
      const isFrozen = Boolean(s.is_frozen);
      const isVerified = Boolean(s.is_verified);

      const verifyBtnHtml = isVerified
        ? `<button class="btn-verify" onclick="toggleVerifySeller('${s.id}', false, '${s.department}')">✖️ Снять проверку</button>`
        : `<button class="btn-verify" onclick="toggleVerifySeller('${s.id}', true, '${s.department}')">✔️ Проверен</button>`;

      const freezeBtnHtml = isFrozen
        ? `<button class="btn-unfreeze" onclick="toggleFreezeSeller('${s.id}', false, '${s.department}')">🔥 Разморозить</button>`
        : `<button class="btn-freeze" onclick="toggleFreezeSeller('${s.id}', true, '${s.department}')">❄️ Заморозить</button>`;

      const row = document.createElement('div');
      row.className = 'seller-row';
      if (isFrozen) row.style.borderColor = '#00f3ff';

      row.innerHTML = `
        <div class="seller-row-info">
          <strong>📍 Отдел: ${s.department}</strong> — ${s.first_name} ${s.last_name}
          ${isVerified ? '<span class="verified-badge">✔️ Проверен</span>' : ''}
          ${isFrozen ? '<span style="color: #00f3ff; font-weight: bold;"> [ЗАМОРОЖЕН]</span>' : ''}<br>
          📞 <a href="tel:${s.phone}">${s.phone}</a> | 🔑 Пароль: <span style="color: #94a3b8;">${s.password || '—'}</span>
        </div>
        <div class="seller-actions">
          ${verifyBtnHtml}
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

async function toggleVerifySeller(id, verifyState, dept) {
  if (!isAdmin) return;
  try {
    const res = await safeFetch(`${SUPABASE_URL}/rest/v1/sellers?id=eq.${id}`, {
      method: 'PATCH',
      headers: HEADERS,
      body: JSON.stringify({ is_verified: verifyState })
    });
    if (!res.ok) throw new Error('Не удалось обновить статус проверки');
    await openSellersModal();
    await loadProducts();
  } catch (err) {
    alert('Ошибка: ' + err.message);
  }
}

async function toggleFreezeSeller(id, freezeState, dept) {
  if (!isAdmin) return;
  if (!confirm(freezeState ? `Заморозить отдел ${dept}?` : `Разморозить отдел ${dept}?`)) return;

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

async function resetSellerAccount(id, dept, fullName) {
  if (!isAdmin) return;
  if (!confirm(`ОБНУЛИТЬ аккаунт отдела ${dept} (${fullName})?\n\nВсе товары удалятся, отдел/телефон/фамилия станут снова свободны.`)) return;

  try {
    const res = await safeFetch(`${SUPABASE_URL}/rest/v1/sellers?id=eq.${id}`, { method: 'DELETE', headers: HEADERS });
    if (!res.ok) throw new Error('Не удалось обнулить аккаунт');

    if (currentSeller && currentSeller.id === id) {
      localStorage.removeItem('bereket_seller');
      currentSeller = null;
      updateHeaderInfo();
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

async function openStatsModal() {
  if (!isAdmin) return;
  document.getElementById('statsModal').classList.add('active');
  const box = document.getElementById('statsContent');
  box.innerHTML = 'Сбор статистики...';

  try {
    const [sellersRes, reviewsRes] = await Promise.all([
      safeFetch(`${SUPABASE_URL}/rest/v1/sellers?select=id,is_verified,is_frozen`, { headers: HEADERS }),
      safeFetch(`${SUPABASE_URL}/rest/v1/reviews?select=id`, { headers: HEADERS })
    ]);
    const sellers = await sellersRes.json();
    const reviews = await reviewsRes.json();

    const totalViews = allProducts.reduce((sum, p) => sum + (p.views || 0), 0);
    const verifiedCount = Array.isArray(sellers) ? sellers.filter(s => s.is_verified).length : 0;
    const topViewed = [...allProducts].sort((a, b) => (b.views || 0) - (a.views || 0)).slice(0, 5);

    let topHtml = topViewed.map((p, i) => `
      <div class="seller-row">
        <div class="seller-row-info"><strong>#${i + 1} ${p.title}</strong> (Отдел ${p.sellers?.department || '—'})</div>
        <span style="color: var(--neon-cyan); font-weight: 700;">👁️ ${p.views || 0} просм.</span>
      </div>
    `).join('');

    box.innerHTML = `
      <div class="stats-cards">
        <div class="stat-box"><h3>${allProducts.length}</h3><p>Активных товаров</p></div>
        <div class="stat-box"><h3>${totalViews}</h3><p>Всего просмотров</p></div>
        <div class="stat-box"><h3>${Array.isArray(sellers) ? sellers.length : 0}</h3><p>Всего точек (${verifiedCount} ✔️)</p></div>
        <div class="stat-box"><h3>${Array.isArray(reviews) ? reviews.length : 0}</h3><p>Отзывов оставлено</p></div>
      </div>
      <h3 style="margin-bottom: 10px; font-size: 0.95rem; color: var(--neon-cyan);">🔥 Топ-5 популярных объявлений:</h3>
      <div class="sellers-list">${topHtml || '<p style="color:var(--text-muted);">Нет данных</p>'}</div>
    `;
  } catch (err) {
    box.innerHTML = `<p style="color:#ff4d4d;">Ошибка: ${err.message}</p>`;
  }
}

function closeStatsModal() {
  document.getElementById('statsModal').classList.remove('active');
}

async function reportProduct(productId, title) {
  const reason = prompt(`Пожаловаться на объявление «${title}».\nУкажите причину (например: фейк, неприемлемое фото, мошенник):`);
  if (!reason || !reason.trim()) return;

  try {
    const reporter = currentSeller ? `Отдел ${currentSeller.department} (${currentSeller.phone})` : 'Покупатель';
    const res = await safeFetch(`${SUPABASE_URL}/rest/v1/reports`, {
      method: 'POST',
      headers: HEADERS,
      body: JSON.stringify({ product_id: productId, reason: reason.trim(), reporter_info: reporter })
    });
    if (!res.ok) throw new Error('Не удалось отправить жалобу');
    alert('🚩 Жалоба отправлена администрации «Берекет Гранд». Спасибо!');
    if (isAdmin) loadReportsBadge();
  } catch (err) {
    alert('Ошибка: ' + err.message);
  }
}

async function loadReportsBadge() {
  try {
    const res = await safeFetch(`${SUPABASE_URL}/rest/v1/reports?select=id`, { headers: HEADERS });
    const list = await res.json();
    const badge = document.getElementById('reportsCountBadge');
    badge.textContent = Array.isArray(list) && list.length > 0 ? `(${list.length})` : '';
  } catch (_) {}
}
async function openReportsModal() {
  if (!isAdmin) return;
  document.getElementById('reportsModal').classList.add('active');
  const container = document.getElementById('reportsList');
  container.innerHTML = 'Загрузка жалоб...';

  try {
    const res = await safeFetch(`${SUPABASE_URL}/rest/v1/reports?select=*,products(id,title,seller_id,sellers(department,phone))&order=created_at.desc`, {
      headers: HEADERS
    });
    const reports = await res.json();

    if (!Array.isArray(reports) || reports.length === 0) {
      container.innerHTML = '<p style="color: var(--text-muted);">Активных жалоб нет.</p>';
      return;
    }

    container.innerHTML = '';
    reports.forEach(r => {
      const p = r.products || {};
      const row = document.createElement('div');
      row.className = 'seller-row';
      row.innerHTML = `
        <div class="seller-row-info">
          <strong>🚩 Товар: ${p.title || 'Удалён'}</strong> (Отдел ${p.sellers?.department || '—'})<br>
          <span style="color: #ff6b8b;">Причина: ${r.reason}</span><br>
          <span style="font-size: 0.78rem; color: var(--text-muted);">Отправил: ${r.reporter_info || 'Аноним'}</span>
        </div>
        <div class="seller-actions">
          ${p.id ? `<button class="btn-delete" style="padding:6px 10px;" onclick="deleteProduct('${p.id}', '${(p.title || '').replace(/'/g, "\\'")}'); closeReportsModal();">Удалить товар</button>` : ''}
          <button class="btn-edit" style="padding:6px 10px;" onclick="dismissReport('${r.id}')">Закрыть жалобу</button>
        </div>
      `;
      container.appendChild(row);
    });
  } catch (err) {
    container.innerHTML = `<p style="color:#ff4d4d;">Ошибка: ${err.message}</p>`;
  }
}

async function dismissReport(reportId) {
  await safeFetch(`${SUPABASE_URL}/rest/v1/reports?id=eq.${reportId}`, { method: 'DELETE', headers: HEADERS });
  loadReportsBadge();
  openReportsModal();
}

function closeReportsModal() {
  document.getElementById('reportsModal').classList.remove('active');
}

function logoutAccount() {
  if (!confirm('Выйти из аккаунта? Ваши товары и данные сохранятся, вы сможете войти обратно по паролю.')) return;

  localStorage.removeItem('bereket_seller');
  currentSeller = null;
  showingMyOnly = false;
  updateViewModeUI();
  updateHeaderInfo();

  document.getElementById('regForm').reset();
  document.getElementById('loginForm').reset();
  switchAuthTab('reg');
  document.getElementById('regModal').classList.add('active');
  filterProducts();
}

function openSupportModal() {
  document.getElementById('supportMessage').value = '';
  updateCounter('supportMessage', 'supportCharCount');
  document.getElementById('supportModal').classList.add('active');
}

function closeSupportModal() {
  document.getElementById('supportModal').classList.remove('active');
}

document.getElementById('supportForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('supportSubmitBtn');
  btn.disabled = true;
  btn.textContent = 'Отправка...';

  try {
    const message = document.getElementById('supportMessage').value.trim().slice(0, 100);
    if (!message) return;

    const senderInfo = currentSeller
      ? `Отдел ${currentSeller.department} (${currentSeller.first_name} ${currentSeller.last_name}, ${currentSeller.phone})`
      : (isAdmin ? 'Администратор' : 'Незарегистрированный пользователь');

    const res = await safeFetch(`${SUPABASE_URL}/rest/v1/support_messages`, {
      method: 'POST',
      headers: HEADERS,
      body: JSON.stringify({ sender_info: senderInfo, message })
    });

    if (!res.ok) throw new Error('Не удалось отправить сообщение');

    closeSupportModal();
    alert('✅ Спасибо! Ваше сообщение отправлено в Тех.Помощь.');
    if (isAdmin) loadSupportBadge();
  } catch (err) {
    alert('Ошибка: ' + err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Отправить';
  }
});
async function loadSupportBadge() {
  try {
    const res = await safeFetch(`${SUPABASE_URL}/rest/v1/support_messages?select=id`, { headers: HEADERS });
    const list = await res.json();
    const badge = document.getElementById('supportCountBadge');
    if (badge) badge.textContent = Array.isArray(list) && list.length > 0 ? `(${list.length})` : '';
  } catch (_) {}
}

async function openAdminSupportModal() {
  if (!isAdmin) return;
  document.getElementById('adminSupportModal').classList.add('active');
  const container = document.getElementById('adminSupportList');
  container.innerHTML = 'Загрузка обращений...';

  try {
    const res = await safeFetch(`${SUPABASE_URL}/rest/v1/support_messages?select=*&order=created_at.desc`, {
      headers: HEADERS
    });
    const list = await res.json();

    if (!Array.isArray(list) || list.length === 0) {
      container.innerHTML = '<p style="color: var(--text-muted);">Новых обращений нет.</p>';
      return;
    }

    container.innerHTML = '';
    list.forEach(item => {
      const row = document.createElement('div');
      row.className = 'seller-row';
      row.innerHTML = `
        <div class="seller-row-info">
          <strong style="color: var(--neon-cyan);">👤 ${item.sender_info}</strong><br>
          <span style="color: #fff;">💬 ${item.message}</span>
        </div>
        <button class="btn-delete" style="flex: 0 0 auto; padding: 6px 12px;" onclick="deleteSupportMessage('${item.id}')">Удалить</button>
      `;
      container.appendChild(row);
    });
  } catch (err) {
    container.innerHTML = `<p style="color: #ff4d4d;">Ошибка загрузки: ${err.message}</p>`;
  }
}

async function deleteSupportMessage(id) {
  if (!isAdmin) return;
  await safeFetch(`${SUPABASE_URL}/rest/v1/support_messages?id=eq.${id}`, { method: 'DELETE', headers: HEADERS });
  loadSupportBadge();
  openAdminSupportModal();
}

function closeAdminSupportModal() {
  document.getElementById('adminSupportModal').classList.remove('active');
}

async function loadProducts() {
  try {
    const res = await safeFetch(`${SUPABASE_URL}/rest/v1/products?select=*,sellers(department,phone,first_name,last_name,is_frozen,is_verified)&order=created_at.desc`, {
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
    grid.innerHTML = '<p style="color: var(--text-muted);">По выбранным фильтрам девайсов не найдено.</p>';
    return;
  }

  list.forEach(item => {
    const s = item.sellers || {};
    const canManage = isAdmin || (currentSeller && item.seller_id === currentSeller.id);
    const isFav = favoriteIds.includes(item.id);
    const vBadge = s.is_verified ? '<span class="verified-badge">✔️ Проверен</span>' : '';
    const cleanPhone = (s.phone || '').replace(/[^0-9]/g, '');
    const waLink = 'https://wa.me' + cleanPhone;

    const ownerControls = canManage ? `
      <div class="owner-actions">
        <button class="btn-edit" onclick="openEditModal('${item.id}')">✏️ Изменить</button>
        <button class="btn-delete" onclick="deleteProduct('${item.id}', '${item.title.replace(/'/g, "\\'")}')">🗑️ Снять с продажи</button>
      </div>` : '';

    const profileBtn = item.seller_id
      ? `<button type="button" class="seller-profile-link" onclick="registerProductView('${item.id}'); openSellerProfile('${item.seller_id}')">⭐ Профиль и отзывы</button>`
      : '';

    const card = document.createElement('div');
    card.className = 'card';
    card.innerHTML = `
      <div class="card-img-wrap" onclick="registerProductView('${item.id}')">
        <img src="${item.image_url}" alt="${item.title}" class="card-img">
        <button type="button" class="fav-heart-btn ${isFav ? 'active' : ''}" onclick="toggleFavorite('${item.id}', event)" title="В избранное">
          ${isFav ? '❤️' : '🤍'}
        </button>
      </div>
      <div class="card-body">
        <div class="card-meta-row">
          <span class="badge-condition">${item.condition}</span>
          <span class="badge-cat">${item.category || 'Смартфоны'}</span>
          <span class="views-counter">👁️ ${item.views || 0}</span>
        </div>
        <div class="card-title" onclick="registerProductView('${item.id}')">${item.title}</div>
        <div class="card-desc">${item.description || 'Без доп. описания'}</div>
        <div class="seller-box">
          <span class="seller-dept">📍 Отдел: ${s.department || '—'} ${vBadge}</span>
          <span>👤 ${s.first_name || ''} ${s.last_name || ''}</span>
          <span>📞 <a href="tel:${s.phone}" class="seller-phone" onclick="registerProductView('${item.id}')">${s.phone || '—'}</a></span>
          <div class="contact-actions-row">
            ${cleanPhone ? `<a href="${waLink}" target="_blank" class="btn-wa-mini" onclick="registerProductView('${item.id}')">💬 WhatsApp</a>` : ''}
            <button type="button" class="btn-report-mini" onclick="reportProduct('${item.id}', '${item.title.replace(/'/g, "\\'")}')">🚩 Жалоба</button>
          </div>
          ${profileBtn}
        </div>
        ${ownerControls}
      </div>
    `;
    grid.appendChild(card);
  });
}

function filterProducts() {
  const q = document.getElementById('searchInput').value.toLowerCase();
  let list = allProducts;

  if (!isAdmin) {
    list = list.filter(p => !(p.sellers && p.sellers.is_frozen));
  }

  if (showingMyOnly && currentSeller) {
    list = list.filter(p => p.seller_id === currentSeller.id);
  }

  if (showingFavOnly) {
    list = list.filter(p => favoriteIds.includes(p.id));
  }

  if (selectedCategory !== 'Все') {
    list = list.filter(p => (p.category || 'Смартфоны') === selectedCategory);
  }

  const filtered = list.filter(p =>
    p.title.toLowerCase().includes(q) ||
    (p.sellers && p.sellers.department.toLowerCase().includes(q))
  );
  renderProducts(filtered);
}
