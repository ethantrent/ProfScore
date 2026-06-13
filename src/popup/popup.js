/**
 * ProfScore — Popup Script
 * Controls the extension popup UI: status display, toggle, rescan, cache management.
 */

(function () {
  'use strict';

  // ─── DOM Refs ──────────────────────────────────────────────────────────────

  const toggleCheckbox = document.querySelector('#toggle-enabled input');
  const statusCard = document.getElementById('status-card');
  const statusIcon = document.getElementById('status-icon');
  const statusPrimary = document.getElementById('status-primary');
  const statusSecondary = document.getElementById('status-secondary');
  const statsSection = document.getElementById('stats-section');
  const statProfessors = document.getElementById('stat-professors');
  const statBadges = document.getElementById('stat-badges');
  const statCached = document.getElementById('stat-cached');
  const btnRescan = document.getElementById('btn-rescan');
  const btnClearCache = document.getElementById('btn-clear-cache');
  const btnOptions = document.getElementById('btn-options');
  const versionText = document.getElementById('version-text');

  // ─── Init ──────────────────────────────────────────────────────────────────

  async function init() {
    // Show version
    const manifest = chrome.runtime.getManifest();
    versionText.textContent = `v${manifest.version}`;

    // Load settings
    const settings = await sendMessage({ type: 'GET_SETTINGS' });
    toggleCheckbox.checked = settings?.enabled !== false;

    // Load page status
    await updateStatus();

    // Load cache stats
    await updateCacheStats();
  }

  // ─── Status ────────────────────────────────────────────────────────────────

  async function updateStatus() {
    try {
      const result = await chrome.storage.local.get('profscore_page_status');
      const status = result.profscore_page_status;

      if (!status || Date.now() - status.timestamp > 60000) {
        // No recent status — probably not on a .edu page
        showStatus('inactive', '📋', 'Not on a university page', 'Navigate to a .edu registration page');
        return;
      }

      if (status.universityDetected) {
        const badgeText = status.badgesInjected > 0
          ? `${status.badgesInjected} professor${status.badgesInjected !== 1 ? 's' : ''} rated`
          : 'Scanning for professors...';

        showStatus('success', '✅', status.universityName, badgeText);

        // Show stats
        statsSection.style.display = 'grid';
        statProfessors.textContent = status.professorsFound || 0;
        statBadges.textContent = status.badgesInjected || 0;
      } else {
        showStatus('warning', '🔍', 'Unknown university', `Using auto-detection on ${status.hostname}`);

        if (status.badgesInjected > 0) {
          statsSection.style.display = 'grid';
          statProfessors.textContent = status.professorsFound || 0;
          statBadges.textContent = status.badgesInjected || 0;
        }
      }
    } catch (error) {
      showStatus('inactive', '⚠️', 'Status unavailable', 'Could not read page status');
    }
  }

  function showStatus(type, icon, primary, secondary) {
    statusCard.className = `popup__card popup__card--${type}`;
    statusIcon.textContent = icon;
    statusPrimary.textContent = primary;
    statusSecondary.textContent = secondary;
  }

  async function updateCacheStats() {
    try {
      const stats = await sendMessage({ type: 'GET_CACHE_STATS' });
      statCached.textContent = stats?.entries || 0;
    } catch {
      statCached.textContent = '—';
    }
  }

  // ─── Event Handlers ────────────────────────────────────────────────────────

  toggleCheckbox.addEventListener('change', async () => {
    const enabled = toggleCheckbox.checked;
    await sendMessage({ type: 'SAVE_SETTINGS', settings: { enabled } });

    if (enabled) {
      showStatus('success', '✅', 'Extension enabled', 'Reload the page to see ratings');
    } else {
      showStatus('inactive', '⏸️', 'Extension disabled', 'Ratings will not be shown');
      statsSection.style.display = 'none';
    }
  });

  btnRescan.addEventListener('click', async () => {
    btnRescan.textContent = '🔄 Scanning...';
    btnRescan.disabled = true;

    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab) {
        // Inject CSS first
        await chrome.scripting.insertCSS({
          target: { tabId: tab.id },
          files: ['src/content/ui/styles.css'],
        });

        // Inject content scripts in dependency order
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: [
            'src/content/ui/badge.js',
            'src/content/ui/tooltip.js',
            'src/content/detector.js',
            'src/content/injectors/byui-iplan.js',
            'src/content/content.js',
          ],
        });

        showStatus('success', '✅', 'Scripts injected', 'Scanning for professors on this page...');
      }
    } catch (error) {
      console.error('[ProfScore Popup] Inject error:', error);
      showStatus('warning', '⚠️', 'Injection failed', error.message || 'Could not inject scripts');
    }

    setTimeout(async () => {
      btnRescan.textContent = '🔄 Rescan Page';
      btnRescan.disabled = false;
      await updateStatus();
    }, 2500);
  });

  btnClearCache.addEventListener('click', async () => {
    btnClearCache.textContent = '🗑️ Clearing...';
    btnClearCache.disabled = true;

    const result = await sendMessage({ type: 'CLEAR_CACHE' });

    btnClearCache.textContent = `🗑️ Cleared ${result?.cleared || 0} entries`;

    setTimeout(() => {
      btnClearCache.textContent = '🗑️ Clear Cache';
      btnClearCache.disabled = false;
      updateCacheStats();
    }, 1500);
  });

  btnOptions.addEventListener('click', (e) => {
    e.preventDefault();
    chrome.runtime.openOptionsPage();
  });

  // ─── Messaging ─────────────────────────────────────────────────────────────

  async function sendMessage(message) {
    try {
      return await chrome.runtime.sendMessage(message);
    } catch (error) {
      console.error('[ProfScore Popup] Message error:', error);
      return null;
    }
  }

  // Boot
  init();
})();
