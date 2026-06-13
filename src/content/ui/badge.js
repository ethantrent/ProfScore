/**
 * ProfScore — Badge Component
 * Creates the inline rating chip injected next to professor names.
 *
 * Exposed as window.ProfScore.Badge
 */

(function () {
  'use strict';

  if (!window.ProfScore) window.ProfScore = {};

  /**
   * Get color class based on rating value.
   */
  function getColorClass(rating) {
    if (!rating || rating <= 0) return 'gray';
    if (rating >= 4.0) return 'green';
    if (rating >= 3.0) return 'yellow';
    return 'red';
  }

  /**
   * Create a loading indicator to show while fetching data.
   */
  function createLoading() {
    const el = document.createElement('span');
    el.className = 'rmp-ext-loading';
    el.innerHTML = `
      <span class="rmp-ext-loading__dot"></span>
      <span class="rmp-ext-loading__dot"></span>
      <span class="rmp-ext-loading__dot"></span>
    `;
    return el;
  }

  /**
   * Create a rating badge element.
   *
   * @param {Object} data - Normalized professor data from service worker.
   * @returns {HTMLElement} The badge element.
   */
  function createBadge(data) {
    const badge = document.createElement('a');
    const color = getColorClass(data.rating);

    badge.className = `rmp-ext-badge rmp-ext-badge--${color}`;
    badge.href = data.url;
    badge.target = '_blank';
    badge.rel = 'noopener noreferrer';
    badge.setAttribute('data-rmp-professor-id', data.id || '');
    badge.setAttribute('data-rmp-rating', data.rating || 0);

    if (!data.found) {
      badge.innerHTML = `
        <span class="rmp-ext-badge__rating">N/A</span>
      `;
      badge.title = 'No RateMyProfessors data found';
      return badge;
    }

    // Build badge content
    let content = `
      <span class="rmp-ext-badge__rating">${data.rating.toFixed(1)}</span>
      <span class="rmp-ext-badge__star">⭐</span>
    `;

    // Add "would take again" if available
    if (data.wouldTakeAgain >= 0) {
      content += `
        <span class="rmp-ext-badge__separator">·</span>
        <span class="rmp-ext-badge__again">${data.wouldTakeAgain}%</span>
      `;
    }

    // Add "Top Rated" tag for 4.5+
    if (data.rating >= 4.5 && data.numRatings >= 10) {
      content += `
        <span class="rmp-ext-badge__separator">·</span>
        <span class="rmp-ext-badge__top">Top Rated</span>
      `;
    }

    badge.innerHTML = content;
    badge.title = `${data.fullName} — ${data.rating.toFixed(1)}/5 (${data.numRatings} ratings)`;

    return badge;
  }

  // Expose
  window.ProfScore.Badge = {
    create: createBadge,
    createLoading,
    getColorClass,
  };
})();
