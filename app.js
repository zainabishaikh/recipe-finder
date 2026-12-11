const API_BASE = 'https://www.themealdb.com/api/json/v1/1';
const RECIPE_CACHE_KEY = 'cravecraft_recipe_cache';
const RECENTLY_VIEWED_KEY = 'cravecraft_recent';
const MAX_RECENT_RECIPES = 8;
let deferredPrompt = null;
let swRegistration = null;
let toastTimer = null;
let lastLoadedMeals = [];
let favoriteRecipes = JSON.parse(localStorage.getItem('cravecraft_favs')) || [];
let cachedRecipes = JSON.parse(localStorage.getItem(RECIPE_CACHE_KEY)) || {};
let recentlyViewed = JSON.parse(localStorage.getItem(RECENTLY_VIEWED_KEY)) || [];

function cacheMealsLocally(meals) {
  if (!Array.isArray(meals)) return;
  let updated = false;
  meals.forEach((meal) => {
    if (meal && meal.idMeal && meal.strInstructions) {
      cachedRecipes[meal.idMeal] = meal;
      updated = true;
    }
  });
  if (updated) {
    const keys = Object.keys(cachedRecipes);
    if (keys.length > 60) {
      keys.slice(0, keys.length - 60).forEach((k) => delete cachedRecipes[k]);
    }
    try {
      localStorage.setItem(RECIPE_CACHE_KEY, JSON.stringify(cachedRecipes));
    } catch (err) {
      console.warn('Could not persist recipe cache:', err);
    }
  }
}

function getLocalMealById(id) {
  const fromFeed = lastLoadedMeals.find((m) => m.idMeal === id && m.strInstructions);
  if (fromFeed) return fromFeed;

  const fromFavs = favoriteRecipes.find((m) => m.idMeal === id && m.strInstructions);
  if (fromFavs) return fromFavs;

  const fromCache = cachedRecipes[id];
  if (fromCache && fromCache.strInstructions) return fromCache;

  const fromRecent = recentlyViewed.find((m) => m.idMeal === id && m.strInstructions);
  if (fromRecent) return fromRecent;

  return null;
}

function getOfflineMealsFallback(filterFn) {
  const merged = new Map();
  [...favoriteRecipes, ...recentlyViewed, ...Object.values(cachedRecipes)].forEach((meal) => {
    if (meal && meal.idMeal) merged.set(meal.idMeal, meal);
  });
  const all = Array.from(merged.values());
  return filterFn ? all.filter(filterFn) : all;
}

// DOM Elements
const searchForm = document.getElementById('search-form');
const searchInput = document.getElementById('search-input');
const recipeGrid = document.getElementById('recipe-grid');
const loadingSpinner = document.getElementById('loading-spinner');
const categoryChips = document.getElementById('category-chips');
const feedTitle = document.getElementById('feed-title');
const favCounter = document.getElementById('fav-counter');
const pwaInstallBtn = document.getElementById('pwa-install-btn');
const notifyBtn = document.getElementById('notify-btn');
const recipeModal = document.getElementById('recipe-modal');
const modalContent = document.getElementById('modal-content');
const closeModalBtn = document.getElementById('close-modal-btn');
const installModal = document.getElementById('install-modal');
const closeInstallModalBtn = document.getElementById('close-install-modal-btn');
const installInstructions = document.getElementById('install-instructions');
const downloadRecipesBtn = document.getElementById('download-recipes-btn');
const toastNotification = document.getElementById('toast-notification');
const offlineBanner = document.getElementById('offline-banner');
const recentSection = document.getElementById('recent-section');
const recentList = document.getElementById('recent-list');
const clearRecentBtn = document.getElementById('clear-recent-btn');

function showToast(message) {
  toastNotification.textContent = message;
  toastNotification.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastNotification.classList.add('hidden');
  }, 3600);
}

function isStandaloneApp() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

// 1. Service Worker, Push Notifications & PWA Download/Install
if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
  window.addEventListener('load', async () => {
    try {
      swRegistration = await navigator.serviceWorker.register('./sw.js');
      console.log('SW Registered');
    } catch (err) {
      console.error('SW Error:', err);
    }
  });
}

if (isStandaloneApp()) {
  pwaInstallBtn.classList.add('hidden');
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  pwaInstallBtn.textContent = '📲 Install App';
  pwaInstallBtn.classList.remove('hidden');
});

window.addEventListener('appinstalled', () => {
  deferredPrompt = null;
  pwaInstallBtn.classList.add('hidden');
  installModal.classList.add('hidden');
  showToast('CraveCraft installed on your device!');
  if ('Notification' in window && Notification.permission === 'granted') {
    sendAppNotification(
      'CraveCraft App Installed 📲',
      'You can now launch CraveCraft directly from your device.'
    );
  }
});

function renderInstallInstructions() {
  if (window.location.protocol === 'file:') {
    installInstructions.innerHTML = `
      <p><strong>Run over localhost or HTTPS to install:</strong></p>
      <ol>
        <li>Open this folder via a local server (e.g. <code>npx serve</code> or VS Code Live Server on <code>http://localhost</code>).</li>
        <li>Open the localhost URL in Chrome or Edge.</li>
        <li>Click <strong>Download App</strong> again to install CraveCraft to your desktop or home screen.</li>
      </ol>
    `;
    return;
  }

  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
  if (isIOS) {
    installInstructions.innerHTML = `
      <p><strong>Install on iPhone / iPad (Safari):</strong></p>
      <ol>
        <li>Tap the <strong>Share</strong> button in Safari's toolbar.</li>
        <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
        <li>Tap <strong>Add</strong> to download CraveCraft onto your home screen.</li>
      </ol>
    `;
    return;
  }

  installInstructions.innerHTML = `
    <p><strong>Install CraveCraft on your device:</strong></p>
    <ol>
      <li>Click the <strong>Install</strong> icon in your browser's address bar, or open the browser menu (⋮).</li>
      <li>Select <strong>Install CraveCraft</strong> / <strong>Add to Home screen</strong>.</li>
      <li>You can also export your saved recipes below for offline backup.</li>
    </ol>
  `;
}

pwaInstallBtn.addEventListener('click', async () => {
  if (deferredPrompt) {
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      pwaInstallBtn.classList.add('hidden');
      showToast('Installing CraveCraft...');
    }
    deferredPrompt = null;
    return;
  }

  renderInstallInstructions();
  installModal.classList.remove('hidden');
});

closeInstallModalBtn.addEventListener('click', () => installModal.classList.add('hidden'));
installModal.addEventListener('click', (e) => {
  if (e.target === installModal) installModal.classList.add('hidden');
});

downloadRecipesBtn.addEventListener('click', () => {
  const recipesToExport = favoriteRecipes.length > 0 ? favoriteRecipes : lastLoadedMeals;
  if (recipesToExport.length === 0) {
    showToast('No recipes available to download yet.');
    return;
  }

  const payload = {
    app: 'CraveCraft Recipe Finder',
    exportedAt: new Date().toISOString(),
    source: favoriteRecipes.length > 0 ? 'favorites' : 'current_feed',
    recipes: recipesToExport
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const downloadUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = downloadUrl;
  link.download = 'cravecraft-recipes.json';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(downloadUrl);

  showToast(`Downloaded ${recipesToExport.length} recipe(s) as JSON.`);
});

async function sendAppNotification(title, body, url = './index.html') {
  const options = {
    body,
    icon: './icons/icon-192.png',
    badge: './icons/icon-192.png',
    tag: 'cravecraft-alert',
    data: { url }
  };

  try {
    const reg =
      swRegistration ||
      ('serviceWorker' in navigator && window.location.protocol !== 'file:'
        ? await navigator.serviceWorker.ready
        : null);

    if (reg && typeof reg.showNotification === 'function') {
      await reg.showNotification(title, options);
      return true;
    }
  } catch (err) {
    console.warn('SW notification fallback:', err);
  }

  new Notification(title, options);
  return true;
}

function updateNotifyButton() {
  if (!('Notification' in window)) {
    notifyBtn.textContent = '🔕 Unsupported';
    notifyBtn.disabled = true;
    return;
  }

  if (Notification.permission === 'granted') {
    notifyBtn.textContent = '🔔 Send Alert';
    notifyBtn.classList.add('active');
  } else if (Notification.permission === 'denied') {
    notifyBtn.textContent = '🔕 Blocked';
    notifyBtn.classList.remove('active');
  } else {
    notifyBtn.textContent = '🔔 Enable Alerts';
    notifyBtn.classList.remove('active');
  }
}

notifyBtn.addEventListener('click', async () => {
  if (!('Notification' in window)) {
    showToast('Push notifications are not supported in this browser.');
    return;
  }

  if (Notification.permission === 'denied') {
    showToast('Notifications are blocked. Enable them in browser site settings.');
    return;
  }

  if (Notification.permission === 'default') {
    const permission = await Notification.requestPermission();
    updateNotifyButton();
    if (permission !== 'granted') {
      showToast('Notification permission was not granted.');
      return;
    }
    await sendAppNotification(
      'CraveCraft Alerts Enabled 🍳',
      'You will now receive recipe alerts and app updates.'
    );
    showToast('Push notifications enabled!');
    return;
  }

  const featuredMeal = lastLoadedMeals[0] || favoriteRecipes[0];
  const body = featuredMeal
    ? `Chef pick: Try making "${featuredMeal.strMeal}" today!`
    : 'Fresh recipes are ready to explore in CraveCraft.';
  await sendAppNotification('CraveCraft — Recipe Alert 🍽️', body);
  showToast('Notification sent!');
});

// Network status listeners
function syncOnlineStatus() {
  offlineBanner.classList.toggle('hidden', navigator.onLine);
}
window.addEventListener('online', syncOnlineStatus);
window.addEventListener('offline', syncOnlineStatus);
syncOnlineStatus();

// 2. Fetching Data from TheMealDB
async function fetchRecipes(query = 'Chicken') {
  showLoading(true);
  try {
    const res = await fetch(`${API_BASE}/search.php?s=${encodeURIComponent(query)}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const meals = data.meals || [];
    cacheMealsLocally(meals);
    renderCards(meals);
  } catch (err) {
    console.error('Fetch error:', err);
    const q = query.toLowerCase();
    const offlineMatches = getOfflineMealsFallback(
      (m) =>
        (m.strMeal && m.strMeal.toLowerCase().includes(q)) ||
        (m.strCategory && m.strCategory.toLowerCase().includes(q)) ||
        (m.strArea && m.strArea.toLowerCase().includes(q))
    );
    const fallbackMeals =
      offlineMatches.length > 0 ? offlineMatches : getOfflineMealsFallback();
    if (fallbackMeals.length > 0) {
      renderCards(fallbackMeals);
      showToast('Offline: showing cached & saved recipes.');
    } else {
      recipeGrid.innerHTML = `<p class="text-muted">Failed to load recipes. Connect once online to cache recipes for offline use.</p>`;
    }
  } finally {
    showLoading(false);
  }
}

async function fetchByCategory(category) {
  showLoading(true);
  try {
    const res = await fetch(`${API_BASE}/filter.php?c=${encodeURIComponent(category)}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    renderCards(data.meals || []);
  } catch (err) {
    console.error(err);
    const cat = category.toLowerCase();
    const offlineMatches = getOfflineMealsFallback(
      (m) => m.strCategory && m.strCategory.toLowerCase() === cat
    );
    if (offlineMatches.length > 0) {
      renderCards(offlineMatches);
      showToast(`Offline: showing cached ${category} recipes.`);
    } else {
      recipeGrid.innerHTML = `<p class="text-muted">No cached ${category} recipes available offline.</p>`;
    }
  } finally {
    showLoading(false);
  }
}

async function fetchMealById(id) {
  try {
    const res = await fetch(`${API_BASE}/lookup.php?i=${id}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const meal = data.meals ? data.meals[0] : null;
    if (meal) cacheMealsLocally([meal]);
    return meal;
  } catch (err) {
    console.error(err);
    return null;
  }
}

// 3. Render Cards
function renderCards(meals) {
  lastLoadedMeals = meals || [];
  recipeGrid.innerHTML = '';
  if (!meals || meals.length === 0) {
    recipeGrid.innerHTML = `<p class="text-muted">No recipes found. Try another search!</p>`;
    return;
  }

  meals.forEach((meal) => {
    const isFav = favoriteRecipes.some((fav) => fav.idMeal === meal.idMeal);
    const card = document.createElement('div');
    card.className = 'recipe-card';
    card.innerHTML = `
      <div class="card-img-wrapper">
        <img src="${meal.strMealThumb}" alt="${meal.strMeal}" loading="lazy" />
        <span class="card-badge">${meal.strCategory || 'Dish'}</span>
        <button class="bookmark-icon ${isFav ? 'active' : ''}" data-id="${meal.idMeal}" title="Bookmark">
          ${isFav ? '❤️' : '🤍'}
        </button>
      </div>
      <div class="card-info">
        <h4>${meal.strMeal}</h4>
        <p>${meal.strArea ? meal.strArea + ' Cuisine' : 'Tap to view details'}</p>
      </div>
    `;

    // Modal click trigger
    card.addEventListener('click', (e) => {
      if (e.target.closest('.bookmark-icon')) return;
      openMealDetail(meal.idMeal);
    });

    // Bookmark trigger
    const bookmarkBtn = card.querySelector('.bookmark-icon');
    bookmarkBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleFavorite(meal, bookmarkBtn);
    });

    recipeGrid.appendChild(card);
  });
}

// 4. Serving Scaler, Video, Tags, Recently Viewed & Modal Detail
const UNICODE_FRACTIONS = {
  '¼': '1/4',
  '½': '1/2',
  '¾': '3/4',
  '⅓': '1/3',
  '⅔': '2/3',
  '⅛': '1/8',
  '⅜': '3/8',
  '⅝': '5/8',
  '⅞': '7/8'
};

function formatScaledNumber(value) {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

function scaleMeasure(measure, factor) {
  const raw = (measure || '').trim();
  if (!raw || factor === 1) return raw;

  let normalized = raw;
  for (const [sym, ascii] of Object.entries(UNICODE_FRACTIONS)) {
    normalized = normalized.replaceAll(sym, ` ${ascii} `);
  }
  normalized = normalized.replace(/\s+/g, ' ').trim();

  return normalized.replace(/(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?)/g, (token) => {
    let num = 0;
    if (token.includes(' ') && token.includes('/')) {
      const [whole, frac] = token.split(/\s+/);
      const [n, d] = frac.split('/').map(Number);
      if (!d) return token;
      num = Number(whole) + n / d;
    } else if (token.includes('/')) {
      const [n, d] = token.split('/').map(Number);
      if (!d) return token;
      num = n / d;
    } else {
      num = Number(token);
    }
    return Number.isFinite(num) ? formatScaledNumber(num * factor) : token;
  });
}

function extractYouTubeId(url) {
  if (!url || typeof url !== 'string') return null;
  const match = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{6,})/);
  return match ? match[1] : null;
}

function getRecipeTags(meal) {
  const tags = [];
  if (meal.strTags) {
    meal.strTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .forEach((t) => tags.push(t));
  }
  [meal.strCategory, meal.strArea].filter(Boolean).forEach((t) => {
    if (!tags.some((existing) => existing.toLowerCase() === t.toLowerCase())) {
      tags.push(t);
    }
  });
  return tags;
}

function renderRecentlyViewed() {
  if (!recentlyViewed || recentlyViewed.length === 0) {
    recentSection.classList.add('hidden');
    recentList.innerHTML = '';
    return;
  }

  recentSection.classList.remove('hidden');
  recentList.innerHTML = '';
  recentlyViewed.forEach((meal) => {
    const item = document.createElement('div');
    item.className = 'recent-card';
    item.title = meal.strMeal;
    item.innerHTML = `
      <img src="${meal.strMealThumb}" alt="${meal.strMeal}" loading="lazy" />
      <div class="recent-card-title">${meal.strMeal}</div>
    `;
    item.addEventListener('click', () => openMealDetail(meal.idMeal));
    recentList.appendChild(item);
  });
}

function recordRecentlyViewed(meal) {
  if (!meal || !meal.idMeal) return;
  recentlyViewed = [
    meal,
    ...recentlyViewed.filter((item) => item.idMeal !== meal.idMeal)
  ].slice(0, MAX_RECENT_RECIPES);

  try {
    localStorage.setItem(RECENTLY_VIEWED_KEY, JSON.stringify(recentlyViewed));
  } catch (err) {
    console.warn('Could not save recently viewed:', err);
  }
  renderRecentlyViewed();
}

clearRecentBtn.addEventListener('click', () => {
  recentlyViewed = [];
  localStorage.removeItem(RECENTLY_VIEWED_KEY);
  renderRecentlyViewed();
  showToast('Recently viewed history cleared.');
});

async function openMealDetail(id) {
  let meal = !navigator.onLine ? getLocalMealById(id) : null;
  if (!meal) {
    meal = await fetchMealById(id);
  }
  if (!meal) {
    meal = getLocalMealById(id);
  }
  if (!meal) {
    showToast('Recipe details are unavailable offline. Open or search it once while online.');
    return;
  }

  cacheMealsLocally([meal]);
  recordRecentlyViewed(meal);

  // Extract raw ingredients (TheMealDB pairs strIngredient1 with strMeasure1)
  const rawIngredients = [];
  for (let i = 1; i <= 20; i++) {
    const ing = meal[`strIngredient${i}`];
    const measure = meal[`strMeasure${i}`];
    if (ing && ing.trim()) {
      rawIngredients.push({
        measure: measure ? measure.trim() : '',
        ingredient: ing.trim()
      });
    }
  }

  const metaLine = [meal.strCategory, meal.strArea].filter(Boolean).join(' • ') || 'Saved Recipe';
  const tags = getRecipeTags(meal);
  const youtubeId = extractYouTubeId(meal.strYoutube);
  const scaleOptions = [0.5, 1, 2, 3, 4];

  const renderIngredientsHtml = (factor) =>
    rawIngredients
      .map(({ measure, ingredient }) => {
        const scaled = scaleMeasure(measure, factor);
        const label = scaled ? `${scaled} ${ingredient}` : ingredient;
        return `<div class="ingredient-tag">✓ ${label}</div>`;
      })
      .join('');

  const videoSectionHtml = meal.strYoutube
    ? `
      <div class="video-tutorial-box">
        <h3>Video Tutorial</h3>
        <div class="video-actions">
          ${
            youtubeId
              ? `<button type="button" id="toggle-video-btn" class="btn btn-secondary">▶ Watch Tutorial Here</button>`
              : ''
          }
          <a href="${meal.strYoutube}" target="_blank" rel="noopener noreferrer" class="btn btn-youtube">
            Open on YouTube ↗
          </a>
        </div>
        <div id="video-embed-container" class="hidden"></div>
      </div>
    `
    : '';

  modalContent.innerHTML = `
    <img src="${meal.strMealThumb}" class="modal-img" alt="${meal.strMeal}" />
    <h2>${meal.strMeal}</h2>
    <p class="text-muted" style="margin-bottom: 0.75rem;">${metaLine}</p>

    ${
      tags.length > 0
        ? `<div class="recipe-tags-row">${tags
            .map((tag) => `<span class="recipe-tag-pill">#${tag}</span>`)
            .join('')}</div>`
        : ''
    }

    <div class="ingredients-header">
      <h3>Ingredients</h3>
      <div class="serving-scaler" role="group" aria-label="Serving size scaler">
        <span class="scaler-label">Servings:</span>
        ${scaleOptions
          .map(
            (factor) =>
              `<button type="button" class="scale-btn ${factor === 1 ? 'active' : ''}" data-scale="${factor}">${factor}x</button>`
          )
          .join('')}
      </div>
    </div>

    <div id="modal-ingredients-list" class="ingredients-list">
      ${renderIngredientsHtml(1)}
    </div>

    <h3 style="margin-top: 1.2rem; margin-bottom: 0.5rem;">Instructions</h3>
    <p class="instructions-text">${meal.strInstructions}</p>

    ${videoSectionHtml}
  `;

  const ingredientsListEl = modalContent.querySelector('#modal-ingredients-list');
  modalContent.querySelectorAll('.scale-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const factor = Number(btn.dataset.scale);
      modalContent.querySelectorAll('.scale-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      ingredientsListEl.innerHTML = renderIngredientsHtml(factor);
    });
  });

  const toggleVideoBtn = modalContent.querySelector('#toggle-video-btn');
  const videoEmbedContainer = modalContent.querySelector('#video-embed-container');
  if (toggleVideoBtn && videoEmbedContainer && youtubeId) {
    toggleVideoBtn.addEventListener('click', () => {
      if (!navigator.onLine) {
        showToast('Video tutorial requires an internet connection.');
        return;
      }
      const isHidden = videoEmbedContainer.classList.contains('hidden');
      if (isHidden) {
        videoEmbedContainer.innerHTML = `
          <div class="video-embed-wrapper">
            <iframe
              src="https://www.youtube-nocookie.com/embed/${youtubeId}"
              title="${meal.strMeal} Video Tutorial"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowfullscreen
            ></iframe>
          </div>
        `;
        videoEmbedContainer.classList.remove('hidden');
        toggleVideoBtn.textContent = 'Hide Video Player';
      } else {
        videoEmbedContainer.innerHTML = '';
        videoEmbedContainer.classList.add('hidden');
        toggleVideoBtn.textContent = '▶ Watch Tutorial Here';
      }
    });
  }

  recipeModal.classList.remove('hidden');
}

function closeRecipeModal() {
  const videoEmbedContainer = modalContent.querySelector('#video-embed-container');
  if (videoEmbedContainer) videoEmbedContainer.innerHTML = '';
  recipeModal.classList.add('hidden');
}

closeModalBtn.addEventListener('click', closeRecipeModal);
recipeModal.addEventListener('click', (e) => {
  if (e.target === recipeModal) closeRecipeModal();
});

// 5. Local Storage Favorites Management
async function toggleFavorite(meal, btnElement) {
  const index = favoriteRecipes.findIndex((fav) => fav.idMeal === meal.idMeal);
  if (index > -1) {
    favoriteRecipes.splice(index, 1);
    btnElement.classList.remove('active');
    btnElement.textContent = '🤍';
  } else {
    let fullMeal = meal;
    if (!fullMeal.strInstructions) {
      fullMeal = getLocalMealById(meal.idMeal) || (await fetchMealById(meal.idMeal)) || meal;
    }
    cacheMealsLocally([fullMeal]);
    favoriteRecipes.push(fullMeal);
    btnElement.classList.add('active');
    btnElement.textContent = '❤️';
  }
  localStorage.setItem('cravecraft_favs', JSON.stringify(favoriteRecipes));
  updateFavBadge();
}

function updateFavBadge() {
  favCounter.textContent = favoriteRecipes.length;
}

document.getElementById('view-favorites-btn').addEventListener('click', () => {
  feedTitle.textContent = 'Saved Favorites';
  renderCards(favoriteRecipes);
});

// 6. Search & Filters
searchForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const q = searchInput.value.trim();
  if (q) {
    feedTitle.textContent = `Results for "${q}"`;
    fetchRecipes(q);
  }
});

categoryChips.addEventListener('click', (e) => {
  if (!e.target.classList.contains('chip')) return;
  document.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
  e.target.classList.add('active');

  const cat = e.target.dataset.category;
  if (!cat) {
    feedTitle.textContent = 'Popular Recipes';
    fetchRecipes('chicken');
  } else {
    feedTitle.textContent = `${cat} Recipes`;
    fetchByCategory(cat);
  }
});

function showLoading(isLoading) {
  loadingSpinner.classList.toggle('hidden', !isLoading);
  if (isLoading) recipeGrid.innerHTML = '';
}

// Initial run
updateNotifyButton();
updateFavBadge();
renderRecentlyViewed();
fetchRecipes('Curry');