/**
 * ProfScore — Universal Professor Name Detector
 * Finds professor names on unknown university pages using heuristic detection.
 *
 * Detection strategies (in priority order):
 * 1. Config-based: CSS selectors from universities.json
 * 2. Label proximity: Find "Instructor:" / "Professor:" labels and take adjacent text
 * 3. Contextual: Find name-like text inside table rows / cards near course keywords
 * 4. Pattern matching: Regex for "Last, First" and "First Last" with confidence scoring
 *
 * Exposed as window.ProfScore.Detector
 */

(function () {
  'use strict';

  if (!window.ProfScore) window.ProfScore = {};

  // ─── Name Patterns ─────────────────────────────────────────────────────────

  // Matches "Last, First" or "Last, First Middle"
  const LAST_FIRST_PATTERN = /^([A-Z][a-zA-Z'-]+),\s+([A-Z][a-zA-Z'-]+)(?:\s+[A-Z]\.?)?$/;

  // Matches "First Last" or "First M. Last" or "First Middle Last"
  const FIRST_LAST_PATTERN = /^([A-Z][a-zA-Z'-]+)\s+(?:[A-Z]\.?\s+)?([A-Z][a-zA-Z'-]+)$/;

  // Titles to strip
  const TITLE_PATTERN = /^(?:Dr\.?|Prof\.?|Professor|Mr\.?|Mrs\.?|Ms\.?|Br\.?|Sr\.?|Sister|Brother)\s+/i;

  // Words that indicate "not a professor name"
  const EXCLUDE_WORDS = new Set([
    'staff', 'tba', 'tbd', 'unknown', 'various', 'multiple', 'none',
    'online', 'arranged', 'open', 'closed', 'waitlist', 'full',
    'section', 'credit', 'credits', 'hour', 'hours', 'room',
    'building', 'campus', 'remote', 'hybrid', 'lecture', 'lab',
    'monday', 'tuesday', 'wednesday', 'thursday', 'friday',
    'saturday', 'sunday', 'spring', 'summer', 'fall', 'winter',
  ]);

  // Labels that indicate the next sibling/text is a professor name
  const INSTRUCTOR_LABELS = [
    'instructor', 'professor', 'faculty', 'taught by', 'teacher',
    'lecturer', 'prof', 'dr', 'instructor(s)', 'instructors',
  ];

  // Context keywords that indicate we're in a course/schedule area
  const COURSE_CONTEXT_KEYWORDS = [
    'section', 'crn', 'credits', 'seats', 'enrollment',
    'schedule', 'class', 'course', 'register', 'catalog',
  ];

  // ─── Detection Result ──────────────────────────────────────────────────────

  /**
   * @typedef {Object} DetectionResult
   * @property {HTMLElement} element - The DOM element containing the professor name
   * @property {string} name - The cleaned professor name
   * @property {number} confidence - Confidence score 0-1
   * @property {string} strategy - Which detection strategy matched
   */

  // ─── Main Detection Function ───────────────────────────────────────────────

  /**
   * Detect professor names on the current page.
   *
   * @param {Object} [universityConfig] - Optional config from universities.json
   * @returns {DetectionResult[]}
   */
  function detectProfessors(universityConfig) {
    const results = [];
    const processedElements = new Set();

    // Strategy 1: Config-based selectors (highest confidence)
    if (universityConfig && universityConfig.selectors) {
      const configResults = detectBySelectors(universityConfig, processedElements);
      results.push(...configResults);
    }

    // Strategy 2: Label proximity
    const labelResults = detectByLabels(processedElements);
    results.push(...labelResults);

    // Strategy 3: Contextual detection (table rows, cards)
    const contextResults = detectByContext(processedElements);
    results.push(...contextResults);

    // Deduplicate by element
    const seen = new Set();
    return results.filter(r => {
      if (seen.has(r.element)) return false;
      seen.add(r.element);
      return true;
    });
  }

  // ─── Strategy 1: Config-based Selectors ────────────────────────────────────

  function detectBySelectors(config, processedElements) {
    const results = [];
    const selector = config.selectors.professorName;
    if (!selector) return results;

    const elements = document.querySelectorAll(selector);

    for (const el of elements) {
      if (processedElements.has(el)) continue;
      if (el.closest('[data-rmp-processed]')) continue;

      const name = cleanName(el.textContent, config.nameFormat);
      if (!name || isExcluded(name)) continue;

      processedElements.add(el);
      results.push({
        element: el,
        name,
        confidence: 0.95,
        strategy: 'config-selector',
      });
    }

    return results;
  }

  // ─── Strategy 2: Label Proximity ───────────────────────────────────────────

  function detectByLabels(processedElements) {
    const results = [];

    // Find all text nodes and elements that contain instructor labels
    const allElements = document.querySelectorAll('*');

    for (const el of allElements) {
      if (processedElements.has(el)) continue;
      if (el.closest('[data-rmp-processed]')) continue;

      const text = (el.textContent || '').trim().toLowerCase();

      // Check if this element IS a label
      const isLabel = INSTRUCTOR_LABELS.some(label => {
        return text === label || text === label + ':' || text.endsWith(label + ':');
      });

      if (!isLabel) continue;

      // Look for the name in the next sibling or child
      const nameEl = findAdjacentName(el);
      if (!nameEl || processedElements.has(nameEl)) continue;

      const name = cleanName(nameEl.textContent);
      if (!name || isExcluded(name)) continue;

      processedElements.add(nameEl);
      results.push({
        element: nameEl,
        name,
        confidence: 0.85,
        strategy: 'label-proximity',
      });
    }

    return results;
  }

  function findAdjacentName(labelEl) {
    // Check next sibling elements
    let sibling = labelEl.nextElementSibling;
    for (let i = 0; i < 3 && sibling; i++) {
      const text = (sibling.textContent || '').trim();
      if (looksLikeName(text)) return sibling;
      sibling = sibling.nextElementSibling;
    }

    // Check parent's next sibling
    const parent = labelEl.parentElement;
    if (parent) {
      sibling = parent.nextElementSibling;
      if (sibling) {
        const text = (sibling.textContent || '').trim();
        if (looksLikeName(text)) return sibling;
      }

      // Check if name is within the same parent (e.g., <td>Instructor: John Smith</td>)
      const fullText = (parent.textContent || '').trim();
      for (const label of INSTRUCTOR_LABELS) {
        const colonIdx = fullText.toLowerCase().indexOf(label + ':');
        if (colonIdx >= 0) {
          const afterLabel = fullText.substring(colonIdx + label.length + 1).trim();
          if (looksLikeName(afterLabel)) {
            // Return the parent element itself, will inject badge after it
            return parent;
          }
        }
      }
    }

    return null;
  }

  // ─── Strategy 3: Contextual Detection ──────────────────────────────────────

  function detectByContext(processedElements) {
    const results = [];

    // Look for tables that appear to be course/section tables
    const tables = document.querySelectorAll('table');
    for (const table of tables) {
      if (!isCourseLikeTable(table)) continue;
      const tableResults = detectInTable(table, processedElements);
      results.push(...tableResults);
    }

    // Look for card/list layouts
    const cards = document.querySelectorAll('[class*="section"], [class*="course"], [class*="class-"]');
    for (const card of cards) {
      if (processedElements.has(card)) continue;
      const cardResults = detectInCard(card, processedElements);
      results.push(...cardResults);
    }

    return results;
  }

  function isCourseLikeTable(table) {
    const headerText = (table.querySelector('thead, tr:first-child') || table).textContent.toLowerCase();
    return COURSE_CONTEXT_KEYWORDS.some(keyword => headerText.includes(keyword));
  }

  function detectInTable(table, processedElements) {
    const results = [];
    const headerRow = table.querySelector('thead tr, tr:first-child');
    if (!headerRow) return results;

    // Find which column is the instructor column
    const cells = headerRow.querySelectorAll('th, td');
    let instructorColIdx = -1;

    for (let i = 0; i < cells.length; i++) {
      const text = (cells[i].textContent || '').trim().toLowerCase();
      if (INSTRUCTOR_LABELS.some(l => text.includes(l))) {
        instructorColIdx = i;
        break;
      }
    }

    if (instructorColIdx < 0) return results;

    // Extract names from that column in data rows
    const rows = table.querySelectorAll('tbody tr, tr:not(:first-child)');
    for (const row of rows) {
      const dataCells = row.querySelectorAll('td');
      if (instructorColIdx >= dataCells.length) continue;

      const el = dataCells[instructorColIdx];
      if (processedElements.has(el)) continue;
      if (el.closest('[data-rmp-processed]')) continue;

      const name = cleanName(el.textContent);
      if (!name || isExcluded(name)) continue;

      processedElements.add(el);
      results.push({
        element: el,
        name,
        confidence: 0.80,
        strategy: 'table-column',
      });
    }

    return results;
  }

  function detectInCard(card, processedElements) {
    const results = [];

    // Walk through child elements looking for name-like text
    const children = card.querySelectorAll('*');
    for (const child of children) {
      if (processedElements.has(child)) continue;
      if (child.children.length > 0) continue; // Only leaf elements

      const text = (child.textContent || '').trim();
      if (!looksLikeName(text)) continue;

      // Check if this is in a course-like context
      const parentText = (card.textContent || '').toLowerCase();
      const inCourseContext = COURSE_CONTEXT_KEYWORDS.some(k => parentText.includes(k));
      if (!inCourseContext) continue;

      const name = cleanName(text);
      if (!name || isExcluded(name)) continue;

      processedElements.add(child);
      results.push({
        element: child,
        name,
        confidence: 0.65,
        strategy: 'card-heuristic',
      });
    }

    return results;
  }

  // ─── Helpers ───────────────────────────────────────────────────────────────

  function looksLikeName(text) {
    if (!text || text.length < 4 || text.length > 50) return false;

    // Remove title prefix for matching
    const cleaned = text.replace(TITLE_PATTERN, '').trim();

    return LAST_FIRST_PATTERN.test(cleaned) || FIRST_LAST_PATTERN.test(cleaned);
  }

  function cleanName(rawText, nameFormat) {
    if (!rawText) return null;

    let name = rawText.trim();

    // Strip titles
    name = name.replace(TITLE_PATTERN, '').trim();

    // Remove extra whitespace
    name = name.replace(/\s+/g, ' ');

    // If the name is in "Last, First" format, convert to "First Last" for RMP search
    if (nameFormat === 'Last, First' || name.includes(',')) {
      const parts = name.split(',');
      if (parts.length === 2) {
        // parts[1] is First Middle, parts[0] is Last
        // We just use First and Last to improve RMP fuzzy matching
        const firstMiddle = parts[1].trim().split(' ');
        const first = firstMiddle[0];
        const last = parts[0].trim();
        name = `${first} ${last}`;
      }
    }

    return name.length >= 4 ? name : null;
  }

  function isExcluded(name) {
    const lower = name.toLowerCase().trim();
    return EXCLUDE_WORDS.has(lower) || lower.length < 4;
  }

  // Expose
  window.ProfScore.Detector = {
    detect: detectProfessors,
    cleanName,
    looksLikeName,
    isExcluded,
  };
})();
