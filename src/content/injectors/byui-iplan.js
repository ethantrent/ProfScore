/**
 * ProfScore — BYU-I I-Plan Deep Integration
 * Handles BYU-I specific features: section card injection, sort by rating,
 * calendar block indicators, and auto-schedule weighting.
 *
 * Exposed as window.ProfScore.BYUIIplan
 */

(function () {
  'use strict';

  if (!window.ProfScore) window.ProfScore = {};

  const SCHOOL_NAME = 'Brigham Young University - Idaho';
  const MIN_CONFIDENCE = 0.5; // Lower threshold for known university

  let sortButtonInjected = false;
  let processingQueue = [];
  let isProcessing = false;

  // ─── Initialization ────────────────────────────────────────────────────────

  function init(config) {
    console.log('[ProfScore] BYU-I I-Plan integration loaded');

    // Initial scan
    scanAndInject(config);

    // Set up MutationObserver for dynamic content
    setupObserver(config);
  }

  // ─── MutationObserver ──────────────────────────────────────────────────────

  let observerDebounce = null;

  function setupObserver(config) {
    const observer = new MutationObserver((mutations) => {
      // Check if any mutations add new content worth scanning
      let hasNewContent = false;
      for (const mutation of mutations) {
        if (mutation.addedNodes.length > 0) {
          for (const node of mutation.addedNodes) {
            if (node.nodeType === Node.ELEMENT_NODE && !node.dataset.rmpProcessed) {
              hasNewContent = true;
              break;
            }
          }
        }
        if (hasNewContent) break;
      }

      if (!hasNewContent) return;

      // Debounce: wait for DOM to settle
      clearTimeout(observerDebounce);
      observerDebounce = setTimeout(() => {
        scanAndInject(config);
      }, 400);
    });

    // Observe the most likely container, falling back to body
    const containers = [
      '.schedule-container',
      '[class*="schedule"]',
      '[class*="section-list"]',
      '[class*="course-list"]',
      'main',
      '#main-content',
      '#content',
    ];

    let target = null;
    for (const selector of containers) {
      target = document.querySelector(selector);
      if (target) break;
    }

    observer.observe(target || document.body, {
      childList: true,
      subtree: true,
    });
  }

  // ─── Scan & Inject ─────────────────────────────────────────────────────────

  async function scanAndInject(config) {
    if (isProcessing) return;
    isProcessing = true;

    try {
      // Use the detector to find professor names
      const detections = window.ProfScore.Detector.detect(config);

      // Filter by confidence
      const validDetections = detections.filter(d => d.confidence >= MIN_CONFIDENCE);

      if (validDetections.length === 0) {
        isProcessing = false;
        return;
      }

      // Inject sort button if we find sections
      if (!sortButtonInjected) {
        injectSortButton();
      }

      // Process each detection
      const promises = validDetections.map(detection => processDetection(detection));
      await Promise.allSettled(promises);

      // Update sort button count
      updateSortButton();

    } catch (error) {
      console.error('[ProfScore] Scan error:', error);
    } finally {
      isProcessing = false;
      if (window.ProfScore.reportStatus) {
        window.ProfScore.reportStatus();
      }
    }
  }

  async function processDetection(detection) {
    const { element, name } = detection;

    // Skip if already processed
    if (element.dataset.rmpProcessed) return;
    element.dataset.rmpProcessed = 'true';

    // Show loading indicator
    const loading = window.ProfScore.Badge.createLoading();
    element.insertAdjacentElement('afterend', loading);

    try {
      // Fetch professor data from service worker
      const data = await chrome.runtime.sendMessage({
        type: 'SEARCH_PROFESSOR',
        professorName: name,
        schoolName: SCHOOL_NAME,
      });

      // Remove loading indicator
      loading.remove();

      if (!data || (!data.found && !window.ProfScore._settings?.showNotFound)) {
        return;
      }

      // Create and inject badge
      const badge = window.ProfScore.Badge.create(data);
      element.insertAdjacentElement('afterend', badge);

      // Store rating on the nearest section card for sorting
      const sectionCard = element.closest(
        '.section-card, .course-section, [class*="section"], tr, [class*="card"]'
      );
      if (sectionCard) {
        sectionCard.dataset.rmpRating = data.rating || 0;
        sectionCard.dataset.rmpProfessor = data.fullName || name;
      }

      // Set up tooltip
      badge.addEventListener('mouseenter', () => {
        window.ProfScore.Tooltip.show(badge, data);
      });

      badge.addEventListener('mouseleave', () => {
        window.ProfScore.Tooltip.hide();
      });

      // Prevent badge click from triggering section selection
      badge.addEventListener('click', (e) => {
        e.stopPropagation();
      });

    } catch (error) {
      loading.remove();
      console.error(`[ProfScore] Failed to process ${name}:`, error);
    }
  }

  // ─── Sort by Rating Button ─────────────────────────────────────────────────

  function injectSortButton() {
    // The main table containing all courses
    const table = document.getElementById('tableCourses');
    
    if (!table || sortButtonInjected) return;

    // Create the sort button
    const btn = document.createElement('button');
    btn.className = 'rmp-ext-sort-btn';
    btn.id = 'rmp-ext-sort-by-rating';
    btn.innerHTML = '⭐ Sort by Rating';
    btn.title = 'Sort sections by professor rating (highest first)';
    btn.style.margin = '10px 0'; // Add spacing above table

    let sortedDesc = false;

    btn.addEventListener('click', (e) => {
      e.preventDefault();
      sortedDesc = !sortedDesc;
      sortSectionsByRating(sortedDesc);
      btn.classList.toggle('rmp-ext-sort-btn--active', sortedDesc);
      btn.innerHTML = sortedDesc ? '⭐ Sorted by Rating ✓' : '⭐ Sort by Rating';
    });

    // Inject right above the table
    table.parentNode.insertBefore(btn, table);
    sortButtonInjected = true;
  }

  function updateSortButton() {
    const btn = document.getElementById('rmp-ext-sort-by-rating');
    if (!btn) return;

    const ratedCount = document.querySelectorAll('[data-rmp-rating]').length;
    if (ratedCount > 0) {
      btn.title = `Sort ${ratedCount} sections by professor rating`;
    }
  }

  function sortSectionsByRating(descending) {
    const table = document.getElementById('tableCourses');
    if (!table) return;

    const tbody = table.querySelector('tbody') || table;
    
    // Find all rows that are actual course rows (they contain litFacultyValue)
    const rows = Array.from(tbody.querySelectorAll('tr'));
    
    // Split into header rows, course rows, and footer rows
    const headerRows = [];
    const courseRows = [];
    const footerRows = [];

    for (const row of rows) {
      const facultyCell = row.querySelector('[id$="litFacultyValue"]');
      if (facultyCell) {
        courseRows.push(row);
      } else {
        // Keep header rows if we haven't seen a course row yet, else they are footers
        if (courseRows.length === 0) {
          headerRows.push(row);
        } else {
          footerRows.push(row);
        }
      }
    }

    if (courseRows.length === 0) return;

    // Sort the course rows
    courseRows.sort((a, b) => {
      // Find the rating stored on the row itself (set during processDetection)
      const ratingA = parseFloat(a.dataset.rmpRating) || 0;
      const ratingB = parseFloat(b.dataset.rmpRating) || 0;
      return descending ? ratingB - ratingA : ratingA - ratingB;
    });

    // Re-append in sorted order (this automatically moves them in the DOM)
    // First append headers to ensure they stay on top
    for (const row of headerRows) {
      tbody.appendChild(row);
    }
    // Then append sorted course rows
    for (const row of courseRows) {
      tbody.appendChild(row);
    }
    // Finally append any footer rows
    for (const row of footerRows) {
      tbody.appendChild(row);
    }
  }

  // ─── Calendar Block Indicator ──────────────────────────────────────────────

  function injectCalendarPills() {
    // Find calendar event blocks
    const calendarBlocks = document.querySelectorAll(
      '.calendar-event, [class*="calendar-block"], [class*="event-block"], [class*="schedule-block"]'
    );

    for (const block of calendarBlocks) {
      if (block.dataset.rmpCalendarProcessed) continue;
      block.dataset.rmpCalendarProcessed = 'true';

      // Try to find professor name in the block text
      const blockText = block.textContent || '';
      const professorEl = block.querySelector('[data-rmp-rating]')?.closest('[data-rmp-professor]');

      let rating = null;

      if (professorEl) {
        rating = parseFloat(professorEl.dataset.rmpRating);
      } else {
        // Check if any nearby processed section card has a matching course
        // This is a best-effort heuristic
        const rated = document.querySelectorAll('[data-rmp-rating]');
        for (const el of rated) {
          const profName = el.dataset.rmpProfessor;
          if (profName && blockText.includes(profName)) {
            rating = parseFloat(el.dataset.rmpRating);
            break;
          }
        }
      }

      if (rating && rating > 0) {
        const color = window.ProfScore.Badge.getColorClass(rating);
        const pill = document.createElement('span');
        pill.className = `rmp-ext-calendar-pill rmp-ext-calendar-pill--${color}`;
        pill.textContent = `${rating.toFixed(1)} ⭐`;

        // Make the block positioned if it isn't already
        const position = window.getComputedStyle(block).position;
        if (position === 'static') {
          block.style.position = 'relative';
        }

        block.appendChild(pill);
      }
    }
  }

  // Expose
  window.ProfScore.BYUIIplan = {
    init,
    scanAndInject,
    sortSectionsByRating,
    injectCalendarPills,
  };
})();
