/**
 * ProfScore — Options Page Script
 * Handles all settings persistence, school search, cache management,
 * and custom university configuration.
 */

(function () {
  'use strict';

  // ─── DOM Refs ──────────────────────────────────────────────────────────────

  const schoolSearch = document.getElementById('school-search');
  const schoolResults = document.getElementById('school-results');
  const currentSchool = document.getElementById('current-school');

  const badgePosition = document.getElementById('badge-position');
  const minRating = document.getElementById('min-rating');
  const minRatingValue = document.getElementById('min-rating-value');
  const showNotFound = document.getElementById('show-not-found');
  const tooltipDelay = document.getElementById('tooltip-delay');

  const cacheTtl = document.getElementById('cache-ttl');
  const cacheCount = document.getElementById('cache-count');
  const btnClearCache = document.getElementById('btn-clear-cache');

  const customId = document.getElementById('custom-id');
  const customName = document.getElementById('custom-name');
  const customDomain = document.getElementById('custom-domain');
  const customSelector = document.getElementById('custom-selector');
  const btnAddCustom = document.getElementById('btn-add-custom');
  const customMessage = document.getElementById('custom-message');

  const btnSave = document.getElementById('btn-save');
  const saveStatus = document.getElementById('save-status');

  // ─── Init ──────────────────────────────────────────────────────────────────

  async function init() {
    // Load current settings
    const settings = await sendMessage({ type: 'GET_SETTINGS' });

    if (settings) {
      badgePosition.value = settings.badgePosition || 'after';
      minRating.value = settings.minRatingToShow || 0;
      updateMinRatingLabel();
      showNotFound.checked = settings.showNotFound || false;
      tooltipDelay.value = settings.tooltipDelay || 200;
      cacheTtl.value = settings.cacheTtlHours || 24;

      if (settings.primarySchool) {
        currentSchool.textContent = settings.primarySchool;
        currentSchool.style.color = '#22c55e';
      }
    }

    // Load cache stats
    await updateCacheStats();

    // Set up event listeners
    setupEventListeners();
  }

  // ─── Event Listeners ───────────────────────────────────────────────────────

  function setupEventListeners() {
    // School search with debounce
    let searchDebounce = null;
    schoolSearch.addEventListener('input', () => {
      clearTimeout(searchDebounce);
      const query = schoolSearch.value.trim();

      if (query.length < 3) {
        schoolResults.style.display = 'none';
        return;
      }

      searchDebounce = setTimeout(() => searchSchools(query), 400);
    });

    // Close dropdown when clicking outside
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.options__search-wrapper')) {
        schoolResults.style.display = 'none';
      }
    });

    // Min rating slider
    minRating.addEventListener('input', updateMinRatingLabel);

    // Clear cache
    btnClearCache.addEventListener('click', clearCache);

    // Add custom university
    btnAddCustom.addEventListener('click', addCustomUniversity);

    // Save settings
    btnSave.addEventListener('click', saveSettings);
  }

  // ─── School Search ─────────────────────────────────────────────────────────

  async function searchSchools(query) {
    const result = await sendMessage({ type: 'SEARCH_SCHOOL', schoolName: query });

    if (!result) {
      schoolResults.innerHTML = '<div class="options__dropdown-item"><span class="options__dropdown-item-name">No results found</span></div>';
      schoolResults.style.display = 'block';
      return;
    }

    // The service worker returns a single school (the best match)
    // For a dropdown, let's show it
    schoolResults.innerHTML = '';

    const item = document.createElement('div');
    item.className = 'options__dropdown-item';
    item.innerHTML = `
      <div class="options__dropdown-item-name">${escapeHtml(result.name)}</div>
      <div class="options__dropdown-item-location">${escapeHtml(result.city || '')}, ${escapeHtml(result.state || '')}</div>
    `;

    item.addEventListener('click', () => {
      schoolSearch.value = result.name;
      currentSchool.textContent = result.name;
      currentSchool.style.color = '#22c55e';
      schoolResults.style.display = 'none';
    });

    schoolResults.appendChild(item);
    schoolResults.style.display = 'block';
  }

  // ─── Settings ──────────────────────────────────────────────────────────────

  async function saveSettings() {
    const settings = {
      primarySchool: currentSchool.textContent.includes('Not set') ? null : currentSchool.textContent,
      badgePosition: badgePosition.value,
      minRatingToShow: parseFloat(minRating.value),
      showNotFound: showNotFound.checked,
      tooltipDelay: parseInt(tooltipDelay.value, 10),
      cacheTtlHours: parseInt(cacheTtl.value, 10),
    };

    const result = await sendMessage({ type: 'SAVE_SETTINGS', settings });

    if (result && !result.error) {
      saveStatus.textContent = '✓ Saved!';
      saveStatus.style.color = '#22c55e';
    } else {
      saveStatus.textContent = '✗ Failed to save';
      saveStatus.style.color = '#ef4444';
    }

    setTimeout(() => {
      saveStatus.textContent = '';
    }, 2500);
  }

  function updateMinRatingLabel() {
    const val = parseFloat(minRating.value);
    minRatingValue.textContent = val === 0 ? '0 (show all)' : `${val.toFixed(1)}+`;
  }

  // ─── Cache ─────────────────────────────────────────────────────────────────

  async function updateCacheStats() {
    const stats = await sendMessage({ type: 'GET_CACHE_STATS' });
    if (stats) {
      cacheCount.textContent = `${stats.entries} entries (${stats.totalKB} KB)`;
    }
  }

  async function clearCache() {
    btnClearCache.textContent = 'Clearing...';
    btnClearCache.disabled = true;

    const result = await sendMessage({ type: 'CLEAR_CACHE' });

    btnClearCache.textContent = `Cleared ${result?.cleared || 0} entries`;

    setTimeout(() => {
      btnClearCache.textContent = 'Clear All Cache';
      btnClearCache.disabled = false;
      updateCacheStats();
    }, 1500);
  }

  // ─── Custom University ─────────────────────────────────────────────────────

  async function addCustomUniversity() {
    const id = customId.value.trim();
    const name = customName.value.trim();
    const domain = customDomain.value.trim();
    const selector = customSelector.value.trim();

    if (!id || !name || !domain) {
      showCustomMessage('Please fill in ID, Name, and Domain.', 'error');
      return;
    }

    const university = {
      id,
      name,
      rmpSchoolName: name,
      domains: [domain],
      injector: 'generic',
      selectors: {
        professorName: selector || '[class*="instructor"], [class*="professor"]',
      },
      nameFormat: 'First Last',
    };

    const result = await sendMessage({ type: 'SAVE_CUSTOM_UNIVERSITY', university });

    if (result && result.success) {
      showCustomMessage(`✓ Added "${name}" successfully!`, 'success');
      customId.value = '';
      customName.value = '';
      customDomain.value = '';
      customSelector.value = '';
    } else {
      showCustomMessage(`✗ Failed: ${result?.error || 'Unknown error'}`, 'error');
    }
  }

  function showCustomMessage(text, type) {
    customMessage.textContent = text;
    customMessage.className = `options__message options__message--${type}`;
    customMessage.style.display = 'block';

    setTimeout(() => {
      customMessage.style.display = 'none';
    }, 3000);
  }

  // ─── Helpers ───────────────────────────────────────────────────────────────

  async function sendMessage(message) {
    try {
      return await chrome.runtime.sendMessage(message);
    } catch (error) {
      console.error('[ProfScore Options] Message error:', error);
      return null;
    }
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text || '';
    return div.innerHTML;
  }

  // Boot
  init();
})();
