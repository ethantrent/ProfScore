/**
 * ProfScore — Tooltip Component
 * Creates the rich hover card showing detailed professor ratings.
 *
 * Exposed as window.ProfScore.Tooltip
 */

(function () {
  'use strict';

  if (!window.ProfScore) window.ProfScore = {};

  let activeTooltip = null;
  let hideTimeout = null;

  const EXTERNAL_LINK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor"><path d="M3.75 2a.75.75 0 000 1.5h6.69L2.72 11.22a.75.75 0 101.06 1.06l7.72-7.72v6.69a.75.75 0 001.5 0V2.75a.75.75 0 00-.75-.75H3.75z"/></svg>`;

  /**
   * Create a tooltip element for a professor.
   *
   * @param {Object} data - Normalized professor data from service worker.
   * @returns {HTMLElement} The tooltip element.
   */
  function createTooltip(data) {
    const tooltip = document.createElement('div');
    tooltip.className = 'rmp-ext-tooltip';

    if (!data.found) {
      tooltip.innerHTML = buildNotFoundContent(data);
    } else {
      tooltip.innerHTML = buildTooltipContent(data);
    }

    // Prevent clicks inside tooltip from propagating
    tooltip.addEventListener('click', (e) => e.stopPropagation());

    // Keep tooltip alive when hovering over it
    tooltip.addEventListener('mouseenter', () => {
      clearTimeout(hideTimeout);
    });

    tooltip.addEventListener('mouseleave', () => {
      hide();
    });

    return tooltip;
  }

  function buildTooltipContent(data) {
    const color = window.ProfScore.Badge.getColorClass(data.rating);
    const diffColor = getDifficultyColor(data.difficulty);
    const wtaColor = getWTAColor(data.wouldTakeAgain);

    return `
      <!-- Header -->
      <div class="rmp-ext-tooltip__header">
        <div class="rmp-ext-tooltip__score rmp-ext-tooltip__score--${color}">
          ${data.rating.toFixed(1)}
        </div>
        <div class="rmp-ext-tooltip__info">
          <p class="rmp-ext-tooltip__name">${escapeHtml(data.fullName)}</p>
          <p class="rmp-ext-tooltip__dept">${escapeHtml(data.department)}${data.school ? ' · ' + escapeHtml(data.school) : ''}</p>
          <p class="rmp-ext-tooltip__count">${data.numRatings} rating${data.numRatings !== 1 ? 's' : ''}</p>
        </div>
      </div>

      <!-- Stats Grid -->
      <div class="rmp-ext-tooltip__stats">
        <div class="rmp-ext-tooltip__stat">
          <div class="rmp-ext-tooltip__stat-label">Quality</div>
          <div class="rmp-ext-tooltip__stat-value rmp-ext-tooltip__stat-value--${color}">
            ${data.rating.toFixed(1)}<span style="font-size:12px;color:#6b7280">/5</span>
          </div>
        </div>
        <div class="rmp-ext-tooltip__stat">
          <div class="rmp-ext-tooltip__stat-label">Difficulty</div>
          <div class="rmp-ext-tooltip__stat-value rmp-ext-tooltip__stat-value--${diffColor}">
            ${data.difficulty.toFixed(1)}<span style="font-size:12px;color:#6b7280">/5</span>
          </div>
        </div>
      </div>

      <!-- Would Take Again Bar -->
      ${data.wouldTakeAgain >= 0 ? `
      <div class="rmp-ext-tooltip__bar-container">
        <div class="rmp-ext-tooltip__bar-label">
          <span>Would Take Again</span>
          <span style="font-weight:600;color:#fff">${data.wouldTakeAgain}%</span>
        </div>
        <div class="rmp-ext-tooltip__bar">
          <div class="rmp-ext-tooltip__bar-fill rmp-ext-tooltip__bar-fill--${wtaColor}" style="width:${data.wouldTakeAgain}%"></div>
        </div>
      </div>
      ` : ''}

      <!-- Tags -->
      ${data.tags.length > 0 ? `
      <div class="rmp-ext-tooltip__tags">
        ${data.tags.map(tag => `<span class="rmp-ext-tooltip__tag">${escapeHtml(tag)}</span>`).join('')}
      </div>
      ` : ''}

      <!-- Footer Links -->
      <div class="rmp-ext-tooltip__footer">
        <a class="rmp-ext-tooltip__link" href="${data.url}" target="_blank" rel="noopener noreferrer">
          View on RMP ${EXTERNAL_LINK_SVG}
        </a>
        <a class="rmp-ext-tooltip__link" href="${data.linkedInUrl}" target="_blank" rel="noopener noreferrer">
          LinkedIn ${EXTERNAL_LINK_SVG}
        </a>
      </div>
    `;
  }

  function buildNotFoundContent(data) {
    return `
      <div class="rmp-ext-tooltip__not-found">
        <div class="rmp-ext-tooltip__not-found-icon">🔍</div>
        <div class="rmp-ext-tooltip__not-found-text">
          No RateMyProfessors data found for <strong>${escapeHtml(data.fullName)}</strong>
        </div>
        <div class="rmp-ext-tooltip__footer" style="justify-content:center;border:none;padding:0">
          <a class="rmp-ext-tooltip__link" href="${data.url}" target="_blank" rel="noopener noreferrer">
            Search on RMP ${EXTERNAL_LINK_SVG}
          </a>
          <a class="rmp-ext-tooltip__link" href="${data.linkedInUrl}" target="_blank" rel="noopener noreferrer">
            LinkedIn ${EXTERNAL_LINK_SVG}
          </a>
        </div>
      </div>
    `;
  }

  /**
   * Show a tooltip anchored to a badge element.
   */
  function show(badge, data) {
    clearTimeout(hideTimeout);

    // Remove any existing tooltip
    if (activeTooltip) {
      activeTooltip.remove();
      activeTooltip = null;
    }

    const tooltip = createTooltip(data);
    document.body.appendChild(tooltip);
    activeTooltip = tooltip;

    // Position it
    positionTooltip(badge, tooltip);

    // Animate in
    requestAnimationFrame(() => {
      tooltip.classList.add('rmp-ext-tooltip--visible');
    });
  }

  /**
   * Hide the active tooltip with a small delay (allows moving mouse to tooltip).
   */
  function hide() {
    clearTimeout(hideTimeout);
    hideTimeout = setTimeout(() => {
      if (activeTooltip) {
        activeTooltip.classList.remove('rmp-ext-tooltip--visible');
        setTimeout(() => {
          if (activeTooltip) {
            activeTooltip.remove();
            activeTooltip = null;
          }
        }, 200);
      }
    }, 100);
  }

  /**
   * Position tooltip below the badge, clamped to viewport.
   */
  function positionTooltip(badge, tooltip) {
    const badgeRect = badge.getBoundingClientRect();
    const tooltipRect = tooltip.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const gap = 8;

    let top = badgeRect.bottom + gap;
    let left = badgeRect.left;

    // If tooltip would go off the right edge, shift left
    if (left + tooltipRect.width > viewportWidth - 16) {
      left = viewportWidth - tooltipRect.width - 16;
    }

    // If tooltip would go off the bottom, show above
    if (top + tooltipRect.height > viewportHeight - 16) {
      top = badgeRect.top - tooltipRect.height - gap;
    }

    // Ensure not off the left
    if (left < 16) left = 16;

    tooltip.style.top = `${top}px`;
    tooltip.style.left = `${left}px`;
  }

  // ─── Helpers ────────────────────────────────────────────────────────────────

  function getDifficultyColor(difficulty) {
    if (!difficulty || difficulty <= 0) return 'gray';
    if (difficulty <= 2.5) return 'green';
    if (difficulty <= 3.5) return 'yellow';
    return 'red';
  }

  function getWTAColor(wta) {
    if (wta < 0) return 'gray';
    if (wta >= 70) return 'green';
    if (wta >= 40) return 'yellow';
    return 'red';
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text || '';
    return div.innerHTML;
  }

  // Expose
  window.ProfScore.Tooltip = {
    create: createTooltip,
    show,
    hide,
  };
})();
