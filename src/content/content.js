/**
 * ProfScore — Content Script Entry Point
 * 
 * This is the main orchestrator that runs on every .edu page.
 * It determines the university, loads settings, and delegates to
 * either a dedicated injector (BYU-I) or the universal detector.
 *
 * Load order (defined in manifest.json):
 * 1. badge.js → window.ProfScore.Badge
 * 2. tooltip.js → window.ProfScore.Tooltip
 * 3. detector.js → window.ProfScore.Detector
 * 4. byui-iplan.js → window.ProfScore.BYUIIplan
 * 5. content.js (this file) → orchestrates everything
 */

(function () {
  'use strict';

  if (!window.ProfScore) window.ProfScore = {};

  // Prevent double-initialization (can happen on SPA navigations)
  if (window.ProfScore._initialized) return;
  window.ProfScore._initialized = true;

  let hostname = window.location.hostname;
  if (window.location.protocol === 'file:') {
    hostname = 'iplan.byui.edu'; // Force BYU-I detection for local testing
  }

  console.log(`[ProfScore] Content script loaded on ${hostname}`);

  // ─── Main ──────────────────────────────────────────────────────────────────

  async function main() {
    try {
      // 1. Load user settings
      const settings = await sendMessage({ type: 'GET_SETTINGS' });
      window.ProfScore._settings = settings;

      // Check if extension is enabled
      if (settings && settings.enabled === false) {
        console.log('[ProfScore] Extension is disabled by user.');
        return;
      }

      // 2. Determine university from hostname
      const university = await sendMessage({
        type: 'FIND_UNIVERSITY',
        hostname,
      });

      // 3. Dispatch to appropriate handler
      if (university) {
        console.log(`[ProfScore] Detected university: ${university.name}`);
        await handleKnownUniversity(university, settings);
      } else {
        console.log('[ProfScore] Unknown university — using universal detection');
        await handleUnknownUniversity(settings);
      }

      // 4. Notify popup about status
      reportStatus(university);

    } catch (error) {
      console.error('[ProfScore] Initialization failed:', error);
    }
  }

  // ─── Known University ──────────────────────────────────────────────────────

  async function handleKnownUniversity(university, settings) {
    // Check if this university has a dedicated injector
    if (university.injector === 'byui-iplan' && window.ProfScore.BYUIIplan) {
      window.ProfScore.BYUIIplan.init(university);
      return;
    }

    // Generic known university: use detector with config selectors
    await runGenericInjection(university, settings);
  }

  // ─── Unknown University ────────────────────────────────────────────────────

  async function handleUnknownUniversity(settings) {
    // Try to infer the school name from the domain
    const schoolName = inferSchoolName(hostname) || settings?.primarySchool;

    if (!schoolName) {
      console.log('[ProfScore] Could not determine school name. Set your school in extension settings.');
      return;
    }

    const pseudoConfig = {
      name: schoolName,
      rmpSchoolName: schoolName,
      domains: [hostname],
      injector: 'generic',
      selectors: {},
      nameFormat: 'First Last',
    };

    await runGenericInjection(pseudoConfig, settings);
  }

  // ─── Generic Injection ─────────────────────────────────────────────────────

  async function runGenericInjection(config, settings) {
    // Detect professors
    const detections = window.ProfScore.Detector.detect(config);

    if (detections.length === 0) {
      console.log('[ProfScore] No professor names detected on this page.');
      return;
    }

    console.log(`[ProfScore] Found ${detections.length} potential professor name(s)`);

    const schoolName = config.rmpSchoolName || config.name;
    const minConfidence = 0.7; // Only inject for high-confidence detections

    // Process each detection
    for (const detection of detections) {
      if (detection.confidence < minConfidence) {
        console.log(`[ProfScore] Skipping "${detection.name}" (confidence: ${detection.confidence.toFixed(2)})`);
        continue;
      }

      await processGenericDetection(detection, schoolName, settings);
    }

    // Set up observer for dynamic pages
    setupGenericObserver(config, settings);

    // Update status for popup
    reportStatus(currentUniversity);
  }

  async function processGenericDetection(detection, schoolName, settings) {
    const { element, name } = detection;

    // Skip already processed
    if (element.dataset.rmpProcessed) return;
    element.dataset.rmpProcessed = 'true';

    // Show loading
    const loading = window.ProfScore.Badge.createLoading();
    element.insertAdjacentElement('afterend', loading);

    try {
      const data = await sendMessage({
        type: 'SEARCH_PROFESSOR',
        professorName: name,
        schoolName,
      });

      loading.remove();

      if (!data || (!data.found && !settings?.showNotFound)) return;

      // Create and inject badge
      const badge = window.ProfScore.Badge.create(data);

      if (settings?.badgePosition === 'before') {
        element.insertAdjacentElement('beforebegin', badge);
      } else {
        element.insertAdjacentElement('afterend', badge);
      }

      // Tooltip hover
      badge.addEventListener('mouseenter', () => {
        window.ProfScore.Tooltip.show(badge, data);
      });

      badge.addEventListener('mouseleave', () => {
        window.ProfScore.Tooltip.hide();
      });

      badge.addEventListener('click', (e) => {
        e.stopPropagation();
      });

    } catch (error) {
      loading.remove();
      console.error(`[ProfScore] Failed for "${name}":`, error);
    }
  }

  // ─── Generic Observer ──────────────────────────────────────────────────────

  let genericObserverDebounce = null;

  function setupGenericObserver(config, settings) {
    const observer = new MutationObserver((mutations) => {
      let hasRelevantChange = false;

      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          if (node.nodeType === Node.ELEMENT_NODE &&
              !node.dataset.rmpProcessed &&
              node.textContent.trim().length > 3) {
            hasRelevantChange = true;
            break;
          }
        }
        if (hasRelevantChange) break;
      }

      if (!hasRelevantChange) return;

      clearTimeout(genericObserverDebounce);
      genericObserverDebounce = setTimeout(() => {
        runGenericInjection(config, settings);
      }, 500);
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
    });
  }

  // ─── School Name Inference ─────────────────────────────────────────────────

  function inferSchoolName(host) {
    // Comprehensive fallback map for domains not in universities.json
    // These cover the top 50+ US universities by enrollment
    const domainMap = {
      'byui.edu': 'Brigham Young University - Idaho',
      'byu.edu': 'Brigham Young University',
      'byuh.edu': 'Brigham Young University - Hawaii',
      'utah.edu': 'University of Utah',
      'usu.edu': 'Utah State University',
      'uvu.edu': 'Utah Valley University',
      'weber.edu': 'Weber State University',
      'dixie.edu': 'Utah Tech University',
      'snow.edu': 'Snow College',
      'asu.edu': 'Arizona State University',
      'umich.edu': 'University of Michigan',
      'ufl.edu': 'University of Florida',
      'gatech.edu': 'Georgia Institute of Technology',
      'mit.edu': 'Massachusetts Institute of Technology',
      'stanford.edu': 'Stanford University',
      'berkeley.edu': 'University of California Berkeley',
      'ucla.edu': 'University of California Los Angeles',
      'ucsd.edu': 'University of California San Diego',
      'uci.edu': 'University of California Irvine',
      'ucsb.edu': 'University of California Santa Barbara',
      'ucdavis.edu': 'University of California Davis',
      'purdue.edu': 'Purdue University',
      'osu.edu': 'Ohio State University',
      'psu.edu': 'Pennsylvania State University',
      'tamu.edu': 'Texas A&M University',
      'utexas.edu': 'University of Texas at Austin',
      'umn.edu': 'University of Minnesota',
      'wisc.edu': 'University of Wisconsin - Madison',
      'unc.edu': 'University of North Carolina at Chapel Hill',
      'uva.edu': 'University of Virginia',
      'cornell.edu': 'Cornell University',
      'cmu.edu': 'Carnegie Mellon University',
      'nyu.edu': 'New York University',
      'columbia.edu': 'Columbia University',
      'illinois.edu': 'University of Illinois Urbana-Champaign',
      'washington.edu': 'University of Washington',
      'upenn.edu': 'University of Pennsylvania',
      'uga.edu': 'University of Georgia',
      'vt.edu': 'Virginia Tech',
      'ncsu.edu': 'North Carolina State University',
      'fsu.edu': 'Florida State University',
      'ucf.edu': 'University of Central Florida',
      'usf.edu': 'University of South Florida',
      'indiana.edu': 'Indiana University Bloomington',
      'msu.edu': 'Michigan State University',
      'uiowa.edu': 'University of Iowa',
      'colorado.edu': 'University of Colorado Boulder',
      'oregonstate.edu': 'Oregon State University',
      'uoregon.edu': 'University of Oregon',
      'wsu.edu': 'Washington State University',
      'rutgers.edu': 'Rutgers University',
      'umd.edu': 'University of Maryland',
      'duke.edu': 'Duke University',
      'rice.edu': 'Rice University',
      'vanderbilt.edu': 'Vanderbilt University',
      'emory.edu': 'Emory University',
      'nd.edu': 'University of Notre Dame',
      'georgetown.edu': 'Georgetown University',
      'bc.edu': 'Boston College',
      'bu.edu': 'Boston University',
      'northeastern.edu': 'Northeastern University',
      'drexel.edu': 'Drexel University',
      'temple.edu': 'Temple University',
      'pitt.edu': 'University of Pittsburgh',
      'rit.edu': 'Rochester Institute of Technology',
      'syr.edu': 'Syracuse University',
      'jhu.edu': 'Johns Hopkins University',
    };

    for (const [domain, name] of Object.entries(domainMap)) {
      if (host === domain || host.endsWith('.' + domain)) {
        return name;
      }
    }

    // Don't guess — RMP needs a specific school name to search correctly
    return null;
  }

  // ─── Status Reporting ──────────────────────────────────────────────────────

  let currentUniversity = null;

  function reportStatus(university = currentUniversity) {
    if (university) currentUniversity = university;
    
    // Store status for popup to read
    const processed = document.querySelectorAll('[data-rmp-processed]');
    const badges = document.querySelectorAll('.rmp-ext-badge');

    const status = {
      hostname,
      universityName: university?.name || currentUniversity?.name || 'Unknown',
      universityDetected: !!(university || currentUniversity),
      professorsFound: processed.length,
      badgesInjected: badges.length,
      timestamp: Date.now(),
    };

    // Save to storage for popup
    chrome.storage.local.set({ profscore_page_status: status });
  }

  window.ProfScore.reportStatus = reportStatus;

  // ─── Messaging Helper (with retry for SW wake-up) ──────────────────────────

  async function sendMessage(message, retries = 2) {
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const response = await chrome.runtime.sendMessage(message);
        return response;
      } catch (error) {
        if (attempt < retries) {
          // Service worker might be waking up, wait and retry
          await new Promise(r => setTimeout(r, 200 * (attempt + 1)));
          continue;
        }
        console.error('[ProfScore] Message failed after retries:', error);
        throw error;
      }
    }
  }

  // ─── Boot ──────────────────────────────────────────────────────────────────

  // Run after a short delay to let the page settle
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(main, 300));
  } else {
    setTimeout(main, 300);
  }
})();
