// ==UserScript==
// @name         YouTube Music Toolkit
// @namespace    ytmusic-clean-edges
// @version      4.2.0.1
// @description  YouTube Music toolkit with verified playable-playlist True Shuffle, native transport takeover, adaptive Better Shuffle, queue controls, movable UI, and playback helpers.
// @match        https://music.youtube.com/*
// @run-at       document-start
// @noframes
// @license      MIT
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// ==/UserScript==

(() => {
  'use strict';
  if (window.top !== window.self) return;

  const STOP_COUNT_KEY = 'ytm-clean-edges-still-listening-stops';
  const ANTI_PAUSE_KEY = 'ytm-clean-edges-anti-pause';
  const COMPACT_KEY = 'ytm-clean-edges-compact-layout';
  const SCROLLBAR_KEY = 'ytm-clean-edges-slim-scrollbars';
  const PROMO_KEY = 'ytm-clean-edges-hide-promos';
  const BETTER_SHUFFLE_KEY = 'ytm-toolkit-better-shuffle';
  const BETTER_SHUFFLE_HISTORY_PREFIX = 'ytm-toolkit-better-shuffle-history:';
  const QUEUE_TOP_KEY = 'ytm-toolkit-queue-current-on-top';
  const QUEUE_HIGHLIGHT_KEY = 'ytm-toolkit-queue-highlight-current';
  const SHUFFLE_REFOCUS_KEY = 'ytm-toolkit-shuffle-refocus';
  const GEAR_POSITION_KEY = 'ytm-toolkit-gear-position-v1';
  const MENU_POSITION_KEY = 'ytm-toolkit-menu-position-v1';

  const STYLE_ID = 'ytm-clean-edges-style-v382';
  const CONTROLS_ID = 'ytm-toolkit-controls';
  const MENU_BUTTON_ID = 'ytm-toolkit-menu-button';
  const MENU_ID = 'ytm-toolkit-menu';

  let antiPause = localStorage.getItem(ANTI_PAUSE_KEY) !== '0';
  let compactLayout = localStorage.getItem(COMPACT_KEY) !== '0';
  let slimScrollbars = localStorage.getItem(SCROLLBAR_KEY) !== '0';
  let hidePromos = localStorage.getItem(PROMO_KEY) === '1';
  let betterShuffle = localStorage.getItem(BETTER_SHUFFLE_KEY) !== '0';
  let queueCurrentOnTop = localStorage.getItem(QUEUE_TOP_KEY) !== '0';
  let queueHighlightCurrent = localStorage.getItem(QUEUE_HIGHLIGHT_KEY) !== '0';
  let shuffleRefocus = localStorage.getItem(SHUFFLE_REFOCUS_KEY) !== '0';

  let stopCount = Number.parseInt(localStorage.getItem(STOP_COUNT_KEY) || '0', 10);
  if (!Number.isFinite(stopCount) || stopCount < 0) stopCount = 0;

  let lastQueueFocusKey = '';
  let queueFocusRetryTimer = 0;
  let queueFocusRetryKey = '';

  const BETTER_SHUFFLE_RECENT_LIMIT = 900;
  const BETTER_SHUFFLE_PLAY_SECONDS = 30;
  const BETTER_SHUFFLE_MAX_AUTO_SKIPS = 12;
  const BETTER_SHUFFLE_SKIP_HALF_LIFE_DAYS = 75;
  const BETTER_SHUFFLE_INTENTIONAL_REHAB_FACTOR = 0.55;
  const BETTER_SHUFFLE_LONG_LISTEN_REHAB_FACTOR = 0.45;

  let betterShuffleTrackId = '';
  let betterShufflePlaylistId = '';
  let betterShuffleRecorded = false;
  let betterShuffleSkipStreak = 0;
  let betterShuffleSeeking = false;
  let betterShuffleLastDecisionId = '';
  let betterShuffleManualGraceUntil = 0;
  let betterShuffleLastNextClickAt = 0;
  let betterShuffleAutoNextClick = false;
  let betterShuffleLastManualSkipAt = 0;
  let betterShuffleLastManualSkipId = '';
  let betterShuffleIntentionalPendingUntil = 0;
  let betterShuffleIntentionalTrackId = '';
  let betterShuffleRehabTrackId = '';
  let betterShuffleRehabStage = 0;

  let toolkitMenuOpen = false;
  let toolkitMenuView = 'main';
  const gearDragBound = new WeakSet();
  let suppressGearClickUntil = 0;
  const menuDragBound = new WeakSet();


  const css = `
    :root {
      --ytm-clean-sidebar-width: 190px;
      --ytm-clean-search-width: 405px;
      --ytm-clean-player-gap: 18px;
    }

    html[data-ytm-ce-compact="1"] ytmusic-guide-renderer {
      width: var(--ytm-clean-sidebar-width) !important;
      min-width: var(--ytm-clean-sidebar-width) !important;
      max-width: var(--ytm-clean-sidebar-width) !important;
    }

    html[data-ytm-ce-compact="1"] ytmusic-guide-renderer #guide-content,
    html[data-ytm-ce-compact="1"] ytmusic-guide-renderer #guide-wrapper {
      width: var(--ytm-clean-sidebar-width) !important;
    }

    html[data-ytm-ce-compact="1"] ytmusic-guide-entry-renderer .title,
    html[data-ytm-ce-compact="1"] ytmusic-guide-entry-renderer yt-formatted-string {
      max-width: 140px !important;
    }

    html[data-ytm-ce-compact="1"] ytmusic-nav-bar {
      min-height: 60px !important;
      height: 60px !important;
    }

    html[data-ytm-ce-compact="1"] ytmusic-search-box,
    html[data-ytm-ce-compact="1"] ytmusic-search-box[is-open],
    html[data-ytm-ce-compact="1"] ytmusic-nav-bar ytmusic-search-box {
      width: var(--ytm-clean-search-width) !important;
      max-width: var(--ytm-clean-search-width) !important;
    }

    html[data-ytm-ce-compact="1"] ytmusic-carousel-shelf-renderer,
    html[data-ytm-ce-compact="1"] ytmusic-shelf-renderer {
      margin-bottom: 24px !important;
    }

    html[data-ytm-ce-compact="1"] ytmusic-carousel-shelf-renderer #header,
    html[data-ytm-ce-compact="1"] ytmusic-shelf-renderer #header,
    html[data-ytm-ce-compact="1"] ytmusic-carousel-shelf-renderer .header,
    html[data-ytm-ce-compact="1"] ytmusic-shelf-renderer .header {
      margin-bottom: 12px !important;
    }

    html[data-ytm-ce-compact="1"] ytmusic-section-list-renderer #contents > ytmusic-carousel-shelf-renderer,
    html[data-ytm-ce-compact="1"] ytmusic-section-list-renderer #contents > ytmusic-shelf-renderer {
      padding-top: 8px !important;
      padding-bottom: 8px !important;
    }

    html[data-ytm-ce-scrollbars="1"],
    html[data-ytm-ce-scrollbars="1"] body,
    html[data-ytm-ce-scrollbars="1"] ytmusic-app,
    html[data-ytm-ce-scrollbars="1"] ytmusic-app-layout,
    html[data-ytm-ce-scrollbars="1"] ytmusic-section-list-renderer,
    html[data-ytm-ce-scrollbars="1"] ytmusic-tab-renderer,
    html[data-ytm-ce-scrollbars="1"] #content,
    html[data-ytm-ce-scrollbars="1"] #contents,
    html[data-ytm-ce-scrollbars="1"] #side-panel {
      scrollbar-width: thin !important;
      scrollbar-color: rgba(255,255,255,.07) transparent !important;
    }

    html[data-ytm-ce-scrollbars="1"] *::-webkit-scrollbar {
      width: 6px !important;
      height: 6px !important;
    }

    html[data-ytm-ce-scrollbars="1"] *::-webkit-scrollbar-track,
    html[data-ytm-ce-scrollbars="1"] *::-webkit-scrollbar-corner {
      background: transparent !important;
    }

    html[data-ytm-ce-scrollbars="1"] *::-webkit-scrollbar-thumb {
      background: rgba(255,255,255,.07) !important;
      border-radius: 999px !important;
    }

    html[data-ytm-ce-scrollbars="1"] *:hover::-webkit-scrollbar-thumb {
      background: rgba(255,255,255,.35) !important;
    }

    ytmusic-player-bar {
      box-sizing: border-box !important;
      padding-right: var(--ytm-clean-player-gap) !important;
    }

    #${CONTROLS_ID} {
      position: fixed;
      z-index: 2147483646;
      display: inline-flex;
      align-items: center;
      margin: 0;
      flex: 0 0 auto;
      user-select: none;
      -webkit-user-select: none;
    }

    #${MENU_BUTTON_ID} {
      appearance: none;
      width: 28px;
      height: 28px;
      padding: 0;
      border: 1px solid rgba(255,255,255,.13);
      border-radius: 999px;
      background: rgba(255,255,255,.04);
      color: rgba(255,255,255,.78);
      cursor: grab;
      touch-action: none;
      font: 16px/26px Arial, sans-serif;
      text-align: center;
      transition:
        background .12s ease,
        border-color .12s ease,
        color .12s ease,
        box-shadow .12s ease;
    }

    #${MENU_BUTTON_ID}[data-dragging="1"] {
      cursor: grabbing;
      box-shadow: 0 6px 18px rgba(0,0,0,.38);
    }

    #${MENU_BUTTON_ID}:hover,
    #${MENU_BUTTON_ID}[aria-expanded="true"] {
      background: rgba(255,255,255,.11);
      border-color: rgba(255,255,255,.25);
      color: #fff;
    }

    #${MENU_ID} {
      position: fixed;
      right: 18px;
      bottom: 82px;
      z-index: 2147483647;
      width: 282px;
      max-height: calc(100vh - 16px);
      overflow: auto;
      box-sizing: border-box;
      padding: 6px;
      border: 1px solid rgba(255,255,255,.12);
      border-radius: 12px;
      background: rgba(29,29,31,.98);
      box-shadow:
        0 16px 48px rgba(0,0,0,.55),
        0 2px 8px rgba(0,0,0,.35);
      color: #f1f1f1;
      font-family: Roboto, Arial, sans-serif;
      font-size: 13px;
      line-height: 1.35;
      backdrop-filter: blur(14px);
    }

    #${MENU_ID}[hidden] {
      display: none !important;
    }

    #${MENU_ID} .ytmtk-head {
      display: flex;
      align-items: center;
      gap: 7px;
      min-height: 32px;
      padding: 1px 2px 4px;
      border-bottom: 1px solid rgba(255,255,255,.08);
      margin-bottom: 2px;
      cursor: move;
      user-select: none;
      -webkit-user-select: none;
      touch-action: none;
    }

    #${MENU_ID}[data-dragging="1"] .ytmtk-head {
      cursor: grabbing;
    }

    #${MENU_ID} .ytmtk-title {
      flex: 1 1 auto;
      min-width: 0;
      font-size: 13px;
      font-weight: 700;
      color: #fff;
    }

    #${MENU_ID} .ytmtk-subtitle {
      margin-top: 1px;
      color: rgba(255,255,255,.48);
      font-size: 10px;
      font-weight: 500;
      letter-spacing: .25px;
    }

    #${MENU_ID} .ytmtk-back,
    #${MENU_ID} .ytmtk-close {
      appearance: none;
      border: 0;
      background: transparent;
      color: rgba(255,255,255,.72);
      width: 30px;
      height: 30px;
      border-radius: 999px;
      cursor: pointer;
      font: 18px/30px Arial, sans-serif;
    }

    #${MENU_ID} .ytmtk-back:hover,
    #${MENU_ID} .ytmtk-close:hover {
      background: rgba(255,255,255,.08);
      color: #fff;
    }

    #${MENU_ID} .ytmtk-row {
      appearance: none;
      display: flex;
      width: 100%;
      min-height: 38px;
      box-sizing: border-box;
      align-items: center;
      gap: 8px;
      padding: 6px 8px;
      margin: 1px 0;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: inherit;
      text-align: left;
      cursor: pointer;
      font: inherit;
    }

    #${MENU_ID} .ytmtk-row:hover {
      background: rgba(255,255,255,.075);
    }

    #${MENU_ID} .ytmtk-row.ytmtk-static {
      cursor: default;
    }

    #${MENU_ID} .ytmtk-row.ytmtk-static:hover {
      background: transparent;
    }

    #${MENU_ID} .ytmtk-label {
      flex: 1 1 auto;
      min-width: 0;
    }

    #${MENU_ID} .ytmtk-label strong {
      display: block;
      color: rgba(255,255,255,.94);
      font-size: 12px;
      font-weight: 600;
    }

    #${MENU_ID} .ytmtk-label small {
      display: block;
      margin-top: 1px;
      color: rgba(255,255,255,.48);
      font-size: 9.5px;
      font-weight: 400;
    }

    #${MENU_ID} .ytmtk-arrow {
      color: rgba(255,255,255,.42);
      font-size: 19px;
    }

    #${MENU_ID} .ytmtk-switch {
      position: relative;
      flex: 0 0 auto;
      width: 32px;
      height: 18px;
      border-radius: 999px;
      background: rgba(255,255,255,.16);
      box-shadow: inset 0 0 0 1px rgba(255,255,255,.06);
      transition: background .12s ease;
    }

    #${MENU_ID} .ytmtk-switch::after {
      content: "";
      position: absolute;
      top: 3px;
      left: 3px;
      width: 12px;
      height: 12px;
      border-radius: 50%;
      background: rgba(255,255,255,.80);
      transition: transform .12s ease, background .12s ease;
    }

    #${MENU_ID} .ytmtk-switch[data-on="1"] {
      background: #ff1744;
    }

    #${MENU_ID} .ytmtk-switch[data-on="1"]::after {
      transform: translateX(14px);
      background: #fff;
    }

    #${MENU_ID} .ytmtk-value {
      flex: 0 0 auto;
      color: rgba(255,255,255,.62);
      font-size: 11px;
      font-weight: 600;
    }

    #${MENU_ID} .ytmtk-danger {
      color: #ff8c9f;
    }

    #${MENU_ID} .ytmtk-section-note {
      padding: 5px 8px 2px;
      color: rgba(255,255,255,.40);
      font-size: 10px;
      line-height: 1.45;
    }

    #${MENU_ID} .ytmtk-footer {
      margin-top: 3px;
      padding: 5px 8px 1px;
      border-top: 1px solid rgba(255,255,255,.07);
      color: rgba(255,255,255,.32);
      font-size: 9px;
      text-align: right;
    }

    html[data-ytm-ce-promos="1"] ytmusic-mealbar-promo-renderer,
    html[data-ytm-ce-promos="1"] ytmusic-promo-banner-renderer,
    html[data-ytm-ce-promos="1"] ytmusic-promotion-shelf-renderer,
    html[data-ytm-ce-promos="1"] [class*="premium-promo"],
    html[data-ytm-ce-promos="1"] [id*="premium-promo"] {
      display: none !important;
    }


    /* Queue current-track repair. Purely visual. */
    html[data-ytmtk-highlight-current="1"] [data-ytmtk-current="1"] {
      background: rgba(255, 0, 51, .12) !important;
      box-shadow: inset 3px 0 0 rgba(255, 45, 75, .95) !important;
      border-radius: 4px !important;
    }

    html[data-ytmtk-highlight-current="1"] [data-ytmtk-current="1"]:hover {
      background: rgba(255, 0, 51, .18) !important;
    }

    @media (max-width: 1180px) {
      :root {
        --ytm-clean-sidebar-width: 176px;
        --ytm-clean-search-width: 350px;
      }
    }
  `;

  function applyVisualPrefs() {
    if (!document.documentElement) return;

    const root = document.documentElement;
    root.dataset.ytmCeCompact = compactLayout ? '1' : '0';
    root.dataset.ytmCeScrollbars = slimScrollbars ? '1' : '0';
    root.dataset.ytmCePromos = hidePromos ? '1' : '0';
    root.dataset.ytmtkHighlightCurrent = queueHighlightCurrent ? '1' : '0';
  }

  function installStyle() {
    if (document.getElementById(STYLE_ID)) return;

    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = css;
    (document.head || document.documentElement).appendChild(style);
  }

  function getRightControls() {
    const bar = document.querySelector('ytmusic-player-bar');
    if (!bar) return null;

    return (
      bar.querySelector('#right-controls') ||
      bar.querySelector('.right-controls') ||
      bar.querySelector('[class*="right-controls"]')
    );
  }

  function stopBubble(el) {
    ['pointerdown', 'mousedown', 'mouseup', 'pointerup', 'click'].forEach(type => {
      el.addEventListener(type, event => event.stopPropagation(), false);
    });
  }

  function closeToolkitMenu() {
    const menu = document.getElementById(MENU_ID);
    const button = document.getElementById(MENU_BUTTON_ID);

    toolkitMenuOpen = false;

    if (menu) menu.hidden = true;
    if (button) button.setAttribute('aria-expanded', 'false');
  }

  function toolkitEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function addToolkitHeader(menu, title, subtitle, canGoBack = true) {
    const head = toolkitEl('div', 'ytmtk-head');

    if (canGoBack) {
      const back = toolkitEl('button', 'ytmtk-back', '‹');
      back.type = 'button';
      back.title = 'Back';
      back.addEventListener('click', () => {
        toolkitMenuView = 'main';
        renderToolkitMenu();
      });
      head.append(back);
    }

    const names = toolkitEl('div', 'ytmtk-title');
    names.append(toolkitEl('div', '', title));

    if (subtitle) {
      names.append(toolkitEl('div', 'ytmtk-subtitle', subtitle));
    }

    head.append(names);

    const close = toolkitEl('button', 'ytmtk-close', '×');
    close.type = 'button';
    close.title = 'Close Toolkit';
    close.addEventListener('click', closeToolkitMenu);
    head.append(close);

    menu.append(head);
  }

  function addToolkitNav(menu, title, detail, view) {
    const row = toolkitEl('button', 'ytmtk-row');
    row.type = 'button';

    const label = toolkitEl('span', 'ytmtk-label');
    label.append(toolkitEl('strong', '', title));
    if (detail) label.append(toolkitEl('small', '', detail));

    row.append(label, toolkitEl('span', 'ytmtk-arrow', '›'));

    row.addEventListener('click', () => {
      toolkitMenuView = view;
      renderToolkitMenu();
    });

    menu.append(row);
  }

  function addToolkitToggle(menu, title, detail, getValue, setValue) {
    const row = toolkitEl('button', 'ytmtk-row');
    row.type = 'button';

    const label = toolkitEl('span', 'ytmtk-label');
    label.append(toolkitEl('strong', '', title));
    if (detail) label.append(toolkitEl('small', '', detail));

    const toggle = toolkitEl('span', 'ytmtk-switch');
    toggle.dataset.on = getValue() ? '1' : '0';

    row.append(label, toggle);

    row.addEventListener('click', () => {
      setValue(!getValue());
      renderToolkitMenu();
    });

    menu.append(row);
  }

  function addToolkitAction(menu, title, detail, onClick, danger = false) {
    const row = toolkitEl('button', `ytmtk-row${danger ? ' ytmtk-danger' : ''}`);
    row.type = 'button';

    const label = toolkitEl('span', 'ytmtk-label');
    const strong = toolkitEl('strong', danger ? 'ytmtk-danger' : '', title);
    label.append(strong);
    if (detail) label.append(toolkitEl('small', '', detail));

    row.append(label);
    row.addEventListener('click', onClick);
    menu.append(row);
  }

  function addToolkitValue(menu, title, detail, value) {
    const row = toolkitEl('div', 'ytmtk-row ytmtk-static');

    const label = toolkitEl('span', 'ytmtk-label');
    label.append(toolkitEl('strong', '', title));
    if (detail) label.append(toolkitEl('small', '', detail));

    row.append(label, toolkitEl('span', 'ytmtk-value', value));
    menu.append(row);
  }

  function currentBetterShuffleStats() {
    const playlistId = currentPlaylistId();

    if (!playlistId) {
      return {
        known: 0,
        recent: 0,
        total: 0,
        skippedTracks: 0,
        manualSkips: 0,
        activeDislikes: 0,
        playlistId: ''
      };
    }

    const history = loadBetterShuffleHistory(playlistId);
    const ids = Object.keys(history.plays);
    const total = ids.reduce(
      (sum, id) => sum + (Number(history.plays[id]) || 0),
      0
    );

    const skippedIds = Object.keys(history.skips)
      .filter(id => (Number(history.skips[id]) || 0) > 0);

    const manualSkips = skippedIds.reduce(
      (sum, id) => sum + (Number(history.skips[id]) || 0),
      0
    );

    const activeDislikes = skippedIds.filter(
      id => decayedSkipScore(history, id) >= 0.55
    ).length;

    return {
      known: ids.length,
      recent: history.recent.length,
      total,
      skippedTracks: skippedIds.length,
      manualSkips,
      activeDislikes,
      playlistId
    };
  }

  function renderToolkitMain(menu) {
    addToolkitHeader(menu, 'YouTube Music Toolkit', 'settings', false);

    const stats = currentBetterShuffleStats();

    addToolkitNav(
      menu,
      'True Shuffle',
      TrueShuffle.summaryText(),
      'true-shuffle'
    );

    addToolkitNav(
      menu,
      'Better Shuffle',
      `${betterShuffle ? 'On' : 'Off'} • ${stats.known} tracks learned`,
      'shuffle'
    );

    addToolkitNav(
      menu,
      'Queue',
      `${queueCurrentOnTop ? 'Current on top' : 'Native position'} • ${queueHighlightCurrent ? 'highlight on' : 'highlight off'}`,
      'queue'
    );

    addToolkitNav(
      menu,
      'Playback',
      `${antiPause ? 'Auto-continue on' : 'Auto-continue off'} • STOPS ${stopCount}`,
      'playback'
    );

    addToolkitNav(
      menu,
      'Appearance',
      `${compactLayout ? 'Compact' : 'Standard'} • ${slimScrollbars ? 'slim scrollbars' : 'normal scrollbars'}`,
      'appearance'
    );

    menu.append(toolkitEl('div', 'ytmtk-footer', 'v4.2.0.1'));
  }

  function renderToolkitTrueShuffle(menu) {
    addToolkitHeader(menu, 'True Shuffle', 'full-playlist randomizer');

    addToolkitValue(
      menu,
      'Status',
      'Current True Shuffle state.',
      TrueShuffle.summaryText()
    );

    addToolkitAction(
      menu,
      'Open True Shuffle controls',
      'Open the draggable full controls. This does not start playback by itself.',
      () => {
        closeToolkitMenu();
        setTimeout(() => {
          TrueShuffle.forceOpenPanel();
        }, 60);
      }
    );

    addToolkitAction(
      menu,
      'Start True Shuffle',
      'Open controls, verify the full current playlist, create a new random pass, and play.',
      () => {
        closeToolkitMenu();
        setTimeout(() => {
          TrueShuffle.forceOpenPanel();
          TrueShuffle.start();
        }, 60);
      }
    );

    addToolkitAction(
      menu,
      'Resume saved pass',
      'Open controls and continue the current randomized pass if one is available.',
      () => {
        closeToolkitMenu();
        setTimeout(() => {
          TrueShuffle.forceOpenPanel();
          TrueShuffle.resume();
        }, 60);
      }
    );

    addToolkitAction(
      menu,
      'Stop True Shuffle',
      'Stop True Shuffle playback control but keep the saved pass.',
      () => {
        TrueShuffle.stop();
        renderToolkitMenu();
      }
    );

    addToolkitAction(
      menu,
      'Reset True Shuffle window position',
      'Return the draggable True Shuffle panel to its default position.',
      () => {
        TrueShuffle.resetPanelPosition();
        TrueShuffle.forceOpenPanel();
      }
    );
  }

  function renderToolkitShuffle(menu) {
    addToolkitHeader(menu, 'Better Shuffle', 'persistent anti-repeat');

    const stats = currentBetterShuffleStats();

    addToolkitToggle(
      menu,
      'Better Shuffle',
      'Prefer unheard and low-frequency tracks across sessions.',
      () => betterShuffle,
      value => {
        betterShuffle = value;
        localStorage.setItem(BETTER_SHUFFLE_KEY, value ? '1' : '0');
        betterShuffleSkipStreak = 0;
        betterShuffleSeeking = false;
        betterShuffleLastDecisionId = '';
      }
    );

    addToolkitValue(
      menu,
      'Tracks learned',
      'Unique tracks recorded for this playlist.',
      String(stats.known)
    );

    addToolkitValue(
      menu,
      'No-repeat history',
      'Persistent recent-track window.',
      `${stats.recent}/${BETTER_SHUFFLE_RECENT_LIMIT}`
    );

    addToolkitValue(
      menu,
      'Recorded plays',
      `A play counts after ${BETTER_SHUFFLE_PLAY_SECONDS}s.`,
      String(stats.total)
    );

    addToolkitValue(
      menu,
      'Manually skipped',
      'Lifetime skip events; dislike weight fades with time.',
      `${stats.skippedTracks} tracks / ${stats.manualSkips} skips`
    );

    addToolkitValue(
      menu,
      'Active skip preferences',
      `Skip dislike half-life: ${BETTER_SHUFFLE_SKIP_HALF_LIFE_DAYS} days.`,
      String(stats.activeDislikes)
    );

    menu.append(toolkitEl(
      'div',
      'ytmtk-section-note',
      'Skip dislikes fade over time. Intentionally choosing a song and listening to it again rehabilitates it much faster.'
    ));

    addToolkitAction(
      menu,
      'Reset preference for current track',
      'Clear the current song\'s skip/dislike weight without wiping playlist history.',
      () => {
        const playlistId = currentPlaylistId();
        const trackId = betterShuffleTrackMeta()?.videoId || '';
        if (!playlistId || !trackId) return;

        const history = loadBetterShuffleHistory(playlistId);
        history.skips[trackId] = 0;
        setSkipScore(history, trackId, 0, Date.now());
        saveBetterShuffleHistory(playlistId, history);
        renderToolkitMenu();
      }
    );

    addToolkitAction(
      menu,
      'Reset this playlist history',
      stats.playlistId ? 'Forget Better Shuffle history for the active playlist.' : 'No playlist is currently active.',
      () => {
        const playlistId = currentPlaylistId();
        if (!playlistId) return;

        if (!window.confirm('Reset Better Shuffle history for this playlist?')) return;

        localStorage.removeItem(betterShuffleHistoryKey(playlistId));
        betterShuffleSkipStreak = 0;
        betterShuffleRecorded = false;
        betterShuffleLastDecisionId = '';
        renderToolkitMenu();
      },
      true
    );
  }

  function renderToolkitQueue(menu) {
    addToolkitHeader(menu, 'Queue', 'Up Next behavior');

    addToolkitToggle(
      menu,
      'Current track on top',
      'Move the newly playing row to the top once.',
      () => queueCurrentOnTop,
      value => {
        queueCurrentOnTop = value;
        localStorage.setItem(QUEUE_TOP_KEY, value ? '1' : '0');
        if (value) {
          lastQueueFocusKey = '';
          focusCurrentQueueRow(true);
        }
      }
    );

    addToolkitToggle(
      menu,
      'Highlight current track',
      'Add the red accent to the playing queue row.',
      () => queueHighlightCurrent,
      value => {
        queueHighlightCurrent = value;
        localStorage.setItem(QUEUE_HIGHLIGHT_KEY, value ? '1' : '0');
        applyVisualPrefs();
        repairQueueCurrentHighlight();
      }
    );

    addToolkitToggle(
      menu,
      'Refocus after Shuffle',
      'Return the playing row to the top after native Shuffle rebuilds the queue.',
      () => shuffleRefocus,
      value => {
        shuffleRefocus = value;
        localStorage.setItem(SHUFFLE_REFOCUS_KEY, value ? '1' : '0');
      }
    );

    addToolkitAction(
      menu,
      'Focus current track now',
      'Manually put the playing row at the top.',
      () => {
        lastQueueFocusKey = '';
        focusCurrentQueueRow(true);
      }
    );
  }

  function renderToolkitPlayback(menu) {
    addToolkitHeader(menu, 'Playback', 'listening helpers');

    addToolkitToggle(
      menu,
      'Auto-continue listening',
      'Continue after a recognized inactivity prompt. Manual pauses stay paused.',
      () => antiPause,
      value => {
        antiPause = value;
        localStorage.setItem(ANTI_PAUSE_KEY, value ? '1' : '0');
      }
    );

    addToolkitValue(
      menu,
      'STOPS',
      'Confirmed inactivity prompts dismissed by Toolkit.',
      String(stopCount)
    );

    addToolkitAction(
      menu,
      'Reset STOPS',
      'Reset the hidden prompt counter to zero.',
      () => {
        stopCount = 0;
        localStorage.setItem(STOP_COUNT_KEY, '0');
        renderToolkitMenu();
      }
    );
  }

  function renderToolkitAppearance(menu) {
    addToolkitHeader(menu, 'Appearance', 'YouTube Music layout');

    addToolkitToggle(
      menu,
      'Compact layout',
      'Tighter sidebar, header and shelf spacing.',
      () => compactLayout,
      value => {
        compactLayout = value;
        localStorage.setItem(COMPACT_KEY, value ? '1' : '0');
        applyVisualPrefs();
      }
    );

    addToolkitToggle(
      menu,
      'Slim scrollbars',
      'Use the faint narrow scrollbar treatment.',
      () => slimScrollbars,
      value => {
        slimScrollbars = value;
        localStorage.setItem(SCROLLBAR_KEY, value ? '1' : '0');
        applyVisualPrefs();
      }
    );

    addToolkitToggle(
      menu,
      'Hide promos',
      'Hide YouTube Music promotional banners and shelves.',
      () => hidePromos,
      value => {
        hidePromos = value;
        localStorage.setItem(PROMO_KEY, value ? '1' : '0');
        applyVisualPrefs();
      }
    );

    addToolkitAction(
      menu,
      'Reset gear position',
      'Return the movable Toolkit gear to its default player-bar position.',
      () => {
        resetGearPosition();
        renderToolkitMenu();
      }
    );

    addToolkitAction(
      menu,
      'Reset settings window position',
      'Return the movable Toolkit window beside the gear.',
      () => {
        resetMenuPosition();
        renderToolkitMenu();
      }
    );

    addToolkitAction(
      menu,
      'Reset True Shuffle window position',
      'Return the draggable True Shuffle panel to its default position.',
      () => {
        TrueShuffle.resetPanelPosition();
        renderToolkitMenu();
      }
    );
  }

  function renderToolkitMenu() {
    const menu = document.getElementById(MENU_ID);
    if (!menu) return;

    menu.replaceChildren();

    if (toolkitMenuView === 'true-shuffle') {
      renderToolkitTrueShuffle(menu);
    } else if (toolkitMenuView === 'shuffle') {
      renderToolkitShuffle(menu);
    } else if (toolkitMenuView === 'queue') {
      renderToolkitQueue(menu);
    } else if (toolkitMenuView === 'playback') {
      renderToolkitPlayback(menu);
    } else if (toolkitMenuView === 'appearance') {
      renderToolkitAppearance(menu);
    } else {
      toolkitMenuView = 'main';
      renderToolkitMain(menu);
    }

    // Sub-pages like Better Shuffle are taller than the main page. Re-clamp
    // after every render so changing views can never push the panel off-screen.
    requestAnimationFrame(() => {
      installMenuDrag();
      clampToolkitMenuToViewport(false);
    });
  }

  function readMenuPosition() {
    try {
      const raw = localStorage.getItem(MENU_POSITION_KEY);
      if (!raw) return null;

      const parsed = JSON.parse(raw);
      if (!Number.isFinite(parsed?.left) || !Number.isFinite(parsed?.top)) {
        return null;
      }

      return {
        left: parsed.left,
        top: parsed.top
      };
    } catch {
      return null;
    }
  }

  function saveMenuPosition(left, top) {
    const menu = document.getElementById(MENU_ID);
    if (!menu) return;

    const width = menu.offsetWidth || 282;
    const height = menu.offsetHeight || 320;
    const margin = 8;

    const pos = {
      left: Math.max(
        margin,
        Math.min(left, window.innerWidth - width - margin)
      ),
      top: Math.max(
        margin,
        Math.min(top, window.innerHeight - height - margin)
      )
    };

    localStorage.setItem(
      MENU_POSITION_KEY,
      JSON.stringify(pos)
    );

    return pos;
  }

  function clampToolkitMenuToViewport(save = false) {
    const menu = document.getElementById(MENU_ID);
    if (!menu || menu.hidden) return;

    const width = menu.offsetWidth || 282;
    const height = menu.offsetHeight || 320;
    const margin = 8;

    const rect = menu.getBoundingClientRect();

    const left = Math.max(
      margin,
      Math.min(rect.left, window.innerWidth - width - margin)
    );

    const top = Math.max(
      margin,
      Math.min(rect.top, window.innerHeight - height - margin)
    );

    menu.style.left = `${Math.round(left)}px`;
    menu.style.top = `${Math.round(top)}px`;
    menu.style.right = 'auto';
    menu.style.bottom = 'auto';

    if (save) {
      localStorage.setItem(
        MENU_POSITION_KEY,
        JSON.stringify({ left, top })
      );
    }
  }

  function resetMenuPosition() {
    localStorage.removeItem(MENU_POSITION_KEY);

    const menu = document.getElementById(MENU_ID);
    if (!menu || menu.hidden) return;

    positionToolkitMenu(true);
  }

  function installMenuDrag() {
    const menu = document.getElementById(MENU_ID);
    const head = menu?.querySelector?.('.ytmtk-head');
    if (!menu || !head || menuDragBound.has(head)) return;

    menuDragBound.add(head);

    head.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      if (event.target?.closest?.('button')) return;

      const startRect = menu.getBoundingClientRect();
      const startX = event.clientX;
      const startY = event.clientY;

      menu.dataset.dragging = '1';
      head.setPointerCapture?.(event.pointerId);

      const move = moveEvent => {
        const width = menu.offsetWidth || 282;
        const height = menu.offsetHeight || 320;
        const margin = 8;

        const left = Math.max(
          margin,
          Math.min(
            startRect.left + (moveEvent.clientX - startX),
            window.innerWidth - width - margin
          )
        );

        const top = Math.max(
          margin,
          Math.min(
            startRect.top + (moveEvent.clientY - startY),
            window.innerHeight - height - margin
          )
        );

        menu.style.left = `${Math.round(left)}px`;
        menu.style.top = `${Math.round(top)}px`;
        menu.style.right = 'auto';
        menu.style.bottom = 'auto';

        moveEvent.preventDefault();
      };

      const finish = upEvent => {
        head.removeEventListener('pointermove', move);
        head.removeEventListener('pointerup', finish);
        head.removeEventListener('pointercancel', finish);

        head.releasePointerCapture?.(event.pointerId);
        delete menu.dataset.dragging;

        const rect = menu.getBoundingClientRect();
        saveMenuPosition(rect.left, rect.top);

        upEvent.preventDefault();
      };

      head.addEventListener('pointermove', move);
      head.addEventListener('pointerup', finish);
      head.addEventListener('pointercancel', finish);

      event.preventDefault();
    });
  }

  function positionToolkitMenu(forceDefault = false) {
    const button = document.getElementById(MENU_BUTTON_ID);
    const menu = document.getElementById(MENU_ID);
    if (!button || !menu || menu.hidden) return;

    const menuWidth = menu.offsetWidth || 282;
    const menuHeight = menu.offsetHeight || 320;
    const margin = 8;

    const saved = forceDefault ? null : readMenuPosition();

    if (saved) {
      const left = Math.max(
        margin,
        Math.min(saved.left, window.innerWidth - menuWidth - margin)
      );

      const top = Math.max(
        margin,
        Math.min(saved.top, window.innerHeight - menuHeight - margin)
      );

      menu.style.left = `${Math.round(left)}px`;
      menu.style.top = `${Math.round(top)}px`;
      menu.style.right = 'auto';
      menu.style.bottom = 'auto';
      return;
    }

    const gap = 8;
    const rect = button.getBoundingClientRect();

    let left = rect.right - menuWidth;
    left = Math.max(
      margin,
      Math.min(left, window.innerWidth - menuWidth - margin)
    );

    let top = rect.top - menuHeight - gap;

    if (top < margin) {
      top = rect.bottom + gap;
    }

    top = Math.max(
      margin,
      Math.min(top, window.innerHeight - menuHeight - margin)
    );

    menu.style.left = `${Math.round(left)}px`;
    menu.style.top = `${Math.round(top)}px`;
    menu.style.right = 'auto';
    menu.style.bottom = 'auto';
  }

  function openToolkitMenu() {
    const menu = document.getElementById(MENU_ID);
    const button = document.getElementById(MENU_BUTTON_ID);
    if (!menu || !button) return;

    toolkitMenuOpen = true;
    toolkitMenuView = 'main';
    renderToolkitMenu();
    menu.hidden = false;
    button.setAttribute('aria-expanded', 'true');

    requestAnimationFrame(() => {
      positionToolkitMenu();
      installMenuDrag();
      clampToolkitMenuToViewport(false);
    });
  }

  function ensureToolkitMenu() {
    let menu = document.getElementById(MENU_ID);

    if (!menu) {
      menu = document.createElement('div');
      menu.id = MENU_ID;
      menu.hidden = true;
      menu.setAttribute('role', 'dialog');
      menu.setAttribute('aria-label', 'YouTube Music Toolkit settings');
      stopBubble(menu);
      document.body.append(menu);
    }

    return menu;
  }

  function readGearPosition() {
    try {
      const raw = localStorage.getItem(GEAR_POSITION_KEY);
      if (!raw) return null;

      const parsed = JSON.parse(raw);
      if (!Number.isFinite(parsed?.left) || !Number.isFinite(parsed?.top)) {
        return null;
      }

      return {
        left: parsed.left,
        top: parsed.top
      };
    } catch {
      return null;
    }
  }

  function clampGearPosition(left, top, size = 28) {
    const margin = 8;

    return {
      left: Math.max(
        margin,
        Math.min(left, window.innerWidth - size - margin)
      ),
      top: Math.max(
        margin,
        Math.min(top, window.innerHeight - size - margin)
      )
    };
  }

  function defaultGearPosition() {
    const right = getRightControls();
    const size = 28;
    const margin = 8;

    if (right) {
      const rect = right.getBoundingClientRect();
      const pos = clampGearPosition(
        rect.left - size - 8,
        rect.top + Math.max(0, (rect.height - size) / 2),
        size
      );

      return pos;
    }

    return clampGearPosition(
      window.innerWidth - size - 150,
      window.innerHeight - size - 18,
      size
    );
  }

  function placeToolkitGear(useSaved = true) {
    const cluster = document.getElementById(CONTROLS_ID);
    if (!cluster) return;

    const saved = useSaved ? readGearPosition() : null;
    const pos = clampGearPosition(
      saved?.left ?? defaultGearPosition().left,
      saved?.top ?? defaultGearPosition().top
    );

    cluster.style.left = `${Math.round(pos.left)}px`;
    cluster.style.top = `${Math.round(pos.top)}px`;
  }

  function saveGearPosition(left, top) {
    const pos = clampGearPosition(left, top);

    localStorage.setItem(
      GEAR_POSITION_KEY,
      JSON.stringify(pos)
    );

    return pos;
  }

  function resetGearPosition() {
    localStorage.removeItem(GEAR_POSITION_KEY);
    placeToolkitGear(false);
    positionToolkitMenu();
  }

  function installGearDrag(button, cluster) {
    if (!button || !cluster || gearDragBound.has(button)) return;
    gearDragBound.add(button);

    button.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;

      const startRect = cluster.getBoundingClientRect();
      const startX = event.clientX;
      const startY = event.clientY;
      let dragged = false;

      button.setPointerCapture?.(event.pointerId);

      const move = moveEvent => {
        const dx = moveEvent.clientX - startX;
        const dy = moveEvent.clientY - startY;

        if (!dragged && Math.hypot(dx, dy) < 5) {
          return;
        }

        dragged = true;
        button.dataset.dragging = '1';

        const pos = clampGearPosition(
          startRect.left + dx,
          startRect.top + dy
        );

        cluster.style.left = `${Math.round(pos.left)}px`;
        cluster.style.top = `${Math.round(pos.top)}px`;

        if (toolkitMenuOpen) {
          positionToolkitMenu();
        }

        moveEvent.preventDefault();
      };

      const finish = upEvent => {
        button.removeEventListener('pointermove', move);
        button.removeEventListener('pointerup', finish);
        button.removeEventListener('pointercancel', finish);

        button.releasePointerCapture?.(event.pointerId);
        delete button.dataset.dragging;

        if (dragged) {
          const rect = cluster.getBoundingClientRect();
          saveGearPosition(rect.left, rect.top);
          suppressGearClickUntil = Date.now() + 350;
          upEvent.preventDefault();
        }
      };

      button.addEventListener('pointermove', move);
      button.addEventListener('pointerup', finish);
      button.addEventListener('pointercancel', finish);
    });
  }

  function createControls() {
    if (!document.body) return;

    ensureToolkitMenu();

    let cluster = document.getElementById(CONTROLS_ID);

    if (!cluster) {
      cluster = document.createElement('span');
      cluster.id = CONTROLS_ID;
      stopBubble(cluster);

      const button = document.createElement('button');
      button.id = MENU_BUTTON_ID;
      button.type = 'button';
      button.textContent = '⚙';
      button.title = 'YouTube Music Toolkit • drag to move';
      button.setAttribute('aria-label', 'Open YouTube Music Toolkit settings');
      button.setAttribute('aria-expanded', toolkitMenuOpen ? 'true' : 'false');

      button.addEventListener('click', event => {
        event.preventDefault();
        event.stopPropagation();

        if (Date.now() < suppressGearClickUntil) {
          return;
        }

        if (toolkitMenuOpen) {
          closeToolkitMenu();
        } else {
          openToolkitMenu();
        }
      });

      cluster.append(button);
      document.body.append(cluster);
      placeToolkitGear(true);
      installGearDrag(button, cluster);
    } else {
      const button = document.getElementById(MENU_BUTTON_ID);

      if (cluster.parentElement !== document.body) {
        document.body.append(cluster);
      }

      placeToolkitGear(true);
      installGearDrag(button, cluster);
    }
  }

  function installToolkitMenuEvents() {
    document.addEventListener('pointerdown', event => {
      if (!toolkitMenuOpen) return;

      const menu = document.getElementById(MENU_ID);
      const button = document.getElementById(MENU_BUTTON_ID);

      if (menu?.contains(event.target) || button?.contains(event.target)) return;
      closeToolkitMenu();
    }, true);

    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && toolkitMenuOpen) {
        closeToolkitMenu();
      }
    }, true);

    window.addEventListener('resize', () => {
      placeToolkitGear(true);
      positionToolkitMenu();
      clampToolkitMenuToViewport(false);
    }, { passive: true });
  }

  function normalizeQueueText(value) {
    return String(value || '')
      .toLowerCase()
      .replace(/\u2019/g, "'")
      .replace(/\s+/g, ' ')
      .replace(/\s*[\(\[].*?(official (video|audio)|lyrics?|visuali[sz]er|remaster(ed)?).*?[\)\]]\s*/gi, ' ')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  }

  function firstText(root, selectors) {
    for (const selector of selectors) {
      const el = root?.querySelector?.(selector);
      const text = (el?.textContent || '').trim();
      if (text) return text;
    }
    return '';
  }

  function currentPlayerMeta() {
    const bar = document.querySelector('ytmusic-player-bar');
    if (!bar) return null;

    const title = firstText(bar, [
      '.title',
      'yt-formatted-string.title',
      '[class*="title"]'
    ]);

    const byline = firstText(bar, [
      '.byline',
      'yt-formatted-string.byline',
      '[class*="byline"]'
    ]);

    const artist = byline.split(/\s*[•·]\s*/)[0].trim();
    const videoId = new URLSearchParams(location.search).get('v') || '';

    if (!title && !videoId) return null;

    return {
      titleNorm: normalizeQueueText(title),
      artistNorm: normalizeQueueText(artist),
      videoId
    };
  }

  function queueRows() {
    const selectors = [
      'ytmusic-player-queue ytmusic-player-queue-item',
      'ytmusic-player-queue ytmusic-responsive-list-item-renderer',
      'ytmusic-player-page ytmusic-player-queue-item',
      'ytmusic-player-page #queue ytmusic-responsive-list-item-renderer',
      'ytmusic-player-page #contents ytmusic-player-queue-item'
    ];

    const rows = new Set();
    for (const selector of selectors) {
      document.querySelectorAll(selector).forEach(row => rows.add(row));
    }
    return [...rows];
  }

  function rowVideoId(row) {
    for (const link of row.querySelectorAll('a[href*="watch?v="], a[href*="?v="]')) {
      try {
        const url = new URL(link.href, location.href);
        const id = url.searchParams.get('v');
        if (id) return id;
      } catch {}
    }
    return '';
  }

  function rowTitle(row) {
    return firstText(row, [
      '.song-title',
      'yt-formatted-string.song-title',
      '.title',
      'yt-formatted-string.title',
      '#title'
    ]);
  }

  function rowArtist(row) {
    return firstText(row, [
      '.byline',
      'yt-formatted-string.byline',
      '.artist',
      'yt-formatted-string.artist',
      '.subtitle',
      'yt-formatted-string.subtitle'
    ]);
  }

  function repairQueueCurrentHighlight() {
    const meta = currentPlayerMeta();
    const rows = queueRows();

    const mark = match => {
      document.querySelectorAll('[data-ytmtk-current="1"]').forEach(row => {
        if (row !== match) row.removeAttribute('data-ytmtk-current');
      });
      if (match && match.dataset.ytmtkCurrent !== '1') match.dataset.ytmtkCurrent = '1';
      return match;
    };

    if (!meta || !rows.length) return mark(null);

    if (meta.videoId) {
      const idMatch = rows.find(row => rowVideoId(row) === meta.videoId);
      if (idMatch) {
        return mark(idMatch);
      }
    }

    const titleMatches = rows.filter(row => {
      const title = normalizeQueueText(rowTitle(row));
      return title && title === meta.titleNorm;
    });

    if (titleMatches.length === 1) {
      return mark(titleMatches[0]);
    }

    if (titleMatches.length > 1 && meta.artistNorm) {
      const artistMatch = titleMatches.find(row => {
        const artist = normalizeQueueText(rowArtist(row));
        const rowText = normalizeQueueText(row.textContent);
        return artist === meta.artistNorm || rowText.includes(meta.artistNorm);
      });

      if (artistMatch) {
        return mark(artistMatch);
      }
    }

    return mark(null);
  }

  function queueFocusKey() {
    const meta = currentPlayerMeta();
    if (!meta) return '';

    if (meta.videoId) return `v:${meta.videoId}`;
    if (meta.titleNorm) return `t:${meta.titleNorm}|${meta.artistNorm}`;
    return '';
  }

  function scrollableQueueAncestor(row) {
    let el = row?.parentElement;

    while (el && el !== document.body) {
      const style = getComputedStyle(el);
      const overflowY = style.overflowY;
      const canScroll =
        (overflowY === 'auto' || overflowY === 'scroll') &&
        el.scrollHeight > el.clientHeight + 8;

      if (canScroll) return el;
      el = el.parentElement;
    }

    return null;
  }

  function rowIsAtQueueTop(row, scroller) {
    if (!row || !scroller) return false;

    const rowRect = row.getBoundingClientRect();
    const scrollerRect = scroller.getBoundingClientRect();

    // A small tolerance is useful because YouTube can leave a few pixels of
    // padding above the first visible queue row.
    return Math.abs(rowRect.top - scrollerRect.top) <= 12;
  }

  function scrollRowToQueueTop(row) {
    const scroller = scrollableQueueAncestor(row);
    if (!scroller) {
      row.scrollIntoView({
        behavior: 'auto',
        block: 'start',
        inline: 'nearest'
      });
      return null;
    }

    const rowRect = row.getBoundingClientRect();
    const scrollerRect = scroller.getBoundingClientRect();

    scroller.scrollTop += rowRect.top - scrollerRect.top;
    return scroller;
  }

  function focusCurrentQueueRow(force = false) {
    if (betterShuffleSeeking && !force) return;

    const row = repairQueueCurrentHighlight();
    if (!queueCurrentOnTop) return;
    if (!row) return;

    const key = queueFocusKey();
    if (!key) return;

    // Manual scrolling is left alone once the current track has already been
    // successfully positioned. A new playing track gets one focus sequence.
    if (!force && key === lastQueueFocusKey) {
      return;
    }

    queueFocusRetryKey = key;

    const tryFocus = attempt => {
      if (queueFocusRetryKey !== key) return;

      const currentRow = repairQueueCurrentHighlight();
      if (!currentRow) {
        if (attempt < 8) {
          queueFocusRetryTimer = setTimeout(() => tryFocus(attempt + 1), 180);
        }
        return;
      }

      const scroller = scrollRowToQueueTop(currentRow);

      // YouTube Music often finishes laying out / virtualizing the queue just
      // after we scroll it. Verify the result before marking this track done.
      queueFocusRetryTimer = setTimeout(() => {
        if (queueFocusRetryKey !== key) return;

        const verifiedRow = repairQueueCurrentHighlight();
        if (!verifiedRow) {
          if (attempt < 8) tryFocus(attempt + 1);
          return;
        }

        const verifiedScroller = scroller || scrollableQueueAncestor(verifiedRow);

        if (verifiedScroller && rowIsAtQueueTop(verifiedRow, verifiedScroller)) {
          lastQueueFocusKey = key;
          return;
        }

        if (attempt < 8) {
          tryFocus(attempt + 1);
        } else {
          // Do not keep fighting the user or YouTube forever. Mark it handled
          // after the retry window, even if this particular layout resisted.
          lastQueueFocusKey = key;
        }
      }, 120);
    };

    clearTimeout(queueFocusRetryTimer);
    tryFocus(0);
  }

  function currentPlaylistId() {
    return new URLSearchParams(location.search).get('list') || '';
  }

  function betterShuffleHistoryKey(playlistId) {
    return `${BETTER_SHUFFLE_HISTORY_PREFIX}${playlistId}`;
  }

  function emptyBetterShuffleHistory() {
    return {
      version: 3,
      recent: [],
      plays: {},
      skips: {},
      skipScores: {},
      meta: {}
    };
  }

  function loadBetterShuffleHistory(playlistId) {
    if (!playlistId) return emptyBetterShuffleHistory();

    try {
      const raw = localStorage.getItem(betterShuffleHistoryKey(playlistId));
      if (!raw) return emptyBetterShuffleHistory();

      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') {
        return emptyBetterShuffleHistory();
      }

      const history = emptyBetterShuffleHistory();
      history.recent = Array.isArray(parsed.recent)
        ? parsed.recent.filter(id => typeof id === 'string' && id)
        : [];
      history.plays = parsed.plays && typeof parsed.plays === 'object'
        ? parsed.plays
        : {};
      history.skips = parsed.skips && typeof parsed.skips === 'object'
        ? parsed.skips
        : {};
      history.skipScores = parsed.skipScores && typeof parsed.skipScores === 'object'
        ? parsed.skipScores
        : {};
      history.meta = parsed.meta && typeof parsed.meta === 'object'
        ? parsed.meta
        : {};

      if (history.recent.length > BETTER_SHUFFLE_RECENT_LIMIT) {
        history.recent = history.recent.slice(-BETTER_SHUFFLE_RECENT_LIMIT);
      }

      return history;
    } catch {
      return emptyBetterShuffleHistory();
    }
  }

  function saveBetterShuffleHistory(playlistId, history) {
    if (!playlistId) return;

    try {
      localStorage.setItem(
        betterShuffleHistoryKey(playlistId),
        JSON.stringify(history)
      );
    } catch {}
  }

  function betterShuffleTrackMeta() {
    const bar = document.querySelector('ytmusic-player-bar');
    const meta = currentPlayerMeta();

    if (!meta?.videoId) return null;

    const title = firstText(bar, [
      '.title',
      'yt-formatted-string.title',
      '[class*="title"]'
    ]);

    const byline = firstText(bar, [
      '.byline',
      'yt-formatted-string.byline',
      '[class*="byline"]'
    ]);

    return {
      videoId: meta.videoId,
      title,
      artist: byline.split(/\s*[•·]\s*/)[0].trim()
    };
  }

  function nativeShuffleState() {
    const bar = document.querySelector('ytmusic-player-bar');
    if (!bar) return 'unknown';

    const controls = [...bar.querySelectorAll(
      'button, [role="button"], tp-yt-paper-icon-button, yt-icon-button'
    )];

    for (const control of controls) {
      if (
        control.id === 'ytmtk-true-shuffle-player-button' ||
        control.closest?.('#ytmtk-true-shuffle-player-button')
      ) {
        continue;
      }

      const label = [
        control.getAttribute('aria-label'),
        control.getAttribute('title'),
        control.textContent
      ]
        .filter(Boolean)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();

      if (!/\bshuffle\b/i.test(label)) continue;

      const pressed =
        control.getAttribute('aria-pressed') ??
        control.querySelector?.('[aria-pressed]')?.getAttribute('aria-pressed');

      if (pressed === 'true') return 'on';
      if (pressed === 'false') return 'off';

      if (/turn off shuffle|disable shuffle|shuffle on|shuffle is on/i.test(label)) {
        return 'on';
      }

      if (/turn on shuffle|enable shuffle|shuffle off|shuffle is off/i.test(label)) {
        return 'off';
      }
    }

    return 'unknown';
  }

  function isNextControl(target) {
    const control = target?.closest?.(
      'button, [role="button"], tp-yt-paper-icon-button, yt-icon-button'
    );
    if (!control) return false;
    if (
      control.id === 'ytmtk-true-shuffle-player-button' ||
      control.closest?.('#ytmtk-true-shuffle-player-button')
    ) {
      return false;
    }

    const label = [
      control.getAttribute('aria-label'),
      control.getAttribute('title')
    ]
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

    return /^(next|next song|next track)\b/i.test(label);
  }

  function daysBetween(a, b) {
    return Math.max(0, (b - a) / 86400000);
  }

  function decayedSkipScore(history, trackId, now = Date.now()) {
    const meta = history.meta[trackId] || {};
    const rawScore = Number(history.skipScores[trackId]);

    // Backward compatibility: old v3.8.1 histories only have a skip count.
    const startingScore = Number.isFinite(rawScore)
      ? Math.max(0, rawScore)
      : Math.max(0, Number(history.skips[trackId]) || 0);

    if (startingScore <= 0) return 0;

    const lastChanged =
      Number(meta.skipScoreUpdated) ||
      Number(meta.lastSkipped) ||
      now;

    const ageDays = daysBetween(lastChanged, now);
    const decay = Math.pow(0.5, ageDays / BETTER_SHUFFLE_SKIP_HALF_LIFE_DAYS);

    return startingScore * decay;
  }

  function setSkipScore(history, trackId, score, now = Date.now()) {
    const oldMeta = history.meta[trackId] || {};
    const cleanScore = Math.max(0, Number(score) || 0);

    history.skipScores[trackId] = cleanScore;
    history.meta[trackId] = {
      ...oldMeta,
      skipScoreUpdated: now
    };
  }

  function rehabilitateTrackPreference(playlistId, trackId, factor, reason) {
    if (!playlistId || !trackId) return;

    const history = loadBetterShuffleHistory(playlistId);
    const now = Date.now();
    const currentScore = decayedSkipScore(history, trackId, now);

    if (currentScore <= 0.01) return;

    setSkipScore(history, trackId, currentScore * factor, now);

    const oldMeta = history.meta[trackId] || {};
    history.meta[trackId] = {
      ...oldMeta,
      lastPreferenceRecovery: now,
      lastPreferenceRecoveryReason: reason
    };

    saveBetterShuffleHistory(playlistId, history);
  }

  function recordManualSkip() {
    if (!betterShuffle) return;

    const playlistId = currentPlaylistId();
    const track = betterShuffleTrackMeta();

    if (!playlistId || !track?.videoId) return;

    const now = Date.now();

    // Debounce duplicate pointer/click events on the same track.
    if (
      track.videoId === betterShuffleLastManualSkipId &&
      now - betterShuffleLastManualSkipAt < 1200
    ) {
      return;
    }

    const history = loadBetterShuffleHistory(playlistId);
    const oldSkips = Number(history.skips[track.videoId]) || 0;
    const oldScore = decayedSkipScore(history, track.videoId, now);

    history.skips[track.videoId] = oldSkips + 1;
    setSkipScore(history, track.videoId, oldScore + 1, now);

    const oldMeta = history.meta[track.videoId] || {};
    history.meta[track.videoId] = {
      ...oldMeta,
      title: track.title || oldMeta.title || '',
      artist: track.artist || oldMeta.artist || '',
      lastSkipped: now,
      skipScoreUpdated: now
    };

    saveBetterShuffleHistory(playlistId, history);

    betterShuffleLastManualSkipId = track.videoId;
    betterShuffleLastManualSkipAt = now;

    if (toolkitMenuOpen && toolkitMenuView === 'shuffle') {
      renderToolkitMenu();
    }
  }

  function installManualSkipTracking() {
    document.addEventListener('click', event => {
      if (!isNextControl(event.target)) return;

      // Toolkit's own anti-repeat skips use the same native Next control.
      // Those should NOT count as user dislikes.
      if (betterShuffleAutoNextClick) return;

      recordManualSkip();
    }, true);

    // Common YouTube/YouTube Music "next track" shortcut.
    document.addEventListener('keydown', event => {
      if (event.defaultPrevented) return;
      if (!(event.shiftKey && !event.ctrlKey && !event.altKey && event.key.toLowerCase() === 'n')) {
        return;
      }

      const tag = event.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || event.target?.isContentEditable) {
        return;
      }

      recordManualSkip();
    }, true);
  }

  function findNextButton() {
    const bar = document.querySelector('ytmusic-player-bar');
    if (!bar) return null;

    const candidates = [...bar.querySelectorAll(
      'button, [role="button"], tp-yt-paper-icon-button, yt-icon-button'
    )];

    for (const control of candidates) {
      const label = [
        control.getAttribute('aria-label'),
        control.getAttribute('title')
      ]
        .filter(Boolean)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();

      if (!/^(next|next song|next track)\b/i.test(label)) continue;
      if (control.disabled || control.getAttribute('aria-disabled') === 'true') continue;
      if (!visible(control)) continue;

      return control;
    }

    return (
      bar.querySelector('.next-button:not([disabled])') ||
      bar.querySelector('#next-button:not([disabled])')
    );
  }

  function currentMedia() {
    const media = [...document.querySelectorAll('video, audio')]
      .filter(el => Number.isFinite(el.currentTime) && !el.ended)
      .sort((a, b) => {
        const aScore = (!a.paused ? 1000 : 0) + (a.currentTime || 0);
        const bScore = (!b.paused ? 1000 : 0) + (b.currentTime || 0);
        return bScore - aScore;
      });

    return media[0] || null;
  }

  function recordBetterShufflePlay() {
    if (!betterShuffle) return;

    const playlistId = currentPlaylistId();
    const track = betterShuffleTrackMeta();
    const media = currentMedia();

    if (!playlistId || !track?.videoId || !media) return;
    if (track.videoId !== betterShuffleTrackId) return;

    if (
      betterShuffleIntentionalTrackId === track.videoId &&
      betterShuffleRehabTrackId === track.videoId
    ) {
      const duration = Number(media.duration) || 0;
      const progress = duration > 0 ? media.currentTime / duration : 0;

      if (betterShuffleRehabStage < 1 && media.currentTime >= BETTER_SHUFFLE_PLAY_SECONDS) {
        rehabilitateTrackPreference(
          playlistId,
          track.videoId,
          BETTER_SHUFFLE_INTENTIONAL_REHAB_FACTOR,
          'intentional-30s-listen'
        );
        betterShuffleRehabStage = 1;
      }

      if (
        betterShuffleRehabStage < 2 &&
        duration > 0 &&
        (progress >= 0.72 || duration - media.currentTime <= 35)
      ) {
        rehabilitateTrackPreference(
          playlistId,
          track.videoId,
          BETTER_SHUFFLE_LONG_LISTEN_REHAB_FACTOR,
          'intentional-long-listen'
        );
        betterShuffleRehabStage = 2;
      }
    }

    if (betterShuffleRecorded) return;
    if (media.paused || media.currentTime < BETTER_SHUFFLE_PLAY_SECONDS) return;

    const history = loadBetterShuffleHistory(playlistId);
    const now = Date.now();
    const oldCount = Number(history.plays[track.videoId]) || 0;

    history.plays[track.videoId] = oldCount + 1;
    history.meta[track.videoId] = {
      title: track.title || '',
      artist: track.artist || '',
      lastPlayed: now
    };

    history.recent = history.recent.filter(id => id !== track.videoId);
    history.recent.push(track.videoId);

    if (history.recent.length > BETTER_SHUFFLE_RECENT_LIMIT) {
      history.recent.splice(
        0,
        history.recent.length - BETTER_SHUFFLE_RECENT_LIMIT
      );
    }

    saveBetterShuffleHistory(playlistId, history);
    betterShuffleRecorded = true;
    betterShuffleSkipStreak = 0;
  }

  function shouldBetterShuffleReject(trackId, playlistId) {
    const history = loadBetterShuffleHistory(playlistId);
    const playCount = Number(history.plays[trackId]) || 0;
    const skipCount = Number(history.skips[trackId]) || 0;
    const skipScore = decayedSkipScore(history, trackId);
    const recentlyPlayed = history.recent.includes(trackId);

    // Manual-skip dislike decays over time. Recent repeated skips matter a lot;
    // old dislikes gradually fade back toward neutral.
    if (skipScore >= 2.5 && betterShuffleSkipStreak < 10) {
      return {
        reject: true,
        reason: 'strong-skip-preference',
        playCount,
        skipCount,
        skipScore,
        recentlyPlayed
      };
    }

    if (skipScore >= 1.4 && betterShuffleSkipStreak < 8) {
      return {
        reject: true,
        reason: 'medium-skip-preference',
        playCount,
        skipCount,
        skipScore,
        recentlyPlayed
      };
    }

    if (skipScore >= 0.55 && betterShuffleSkipStreak < 5) {
      return {
        reject: true,
        reason: 'mild-skip-preference',
        playCount,
        skipCount,
        skipScore,
        recentlyPlayed
      };
    }

    // Never-heard and never-skipped tracks are exactly what we want.
    if (playCount === 0) {
      return {
        reject: false,
        reason: 'unheard',
        playCount,
        skipCount,
        skipScore,
        recentlyPlayed
      };
    }

    // Avoid getting trapped if YouTube gives us a run of ineligible items.
    if (betterShuffleSkipStreak >= BETTER_SHUFFLE_MAX_AUTO_SKIPS) {
      return {
        reject: false,
        reason: 'escape-hatch',
        playCount,
        skipCount,
        skipScore,
        recentlyPlayed
      };
    }

    // Strongest rule: keep the last 900 unique played tracks out of rotation.
    if (recentlyPlayed) {
      return {
        reject: true,
        reason: 'recent',
        playCount,
        skipCount,
        skipScore,
        recentlyPlayed
      };
    }

    // Outside the recent window, still bias toward tracks with fewer plays.
    // A once-played track becomes acceptable sooner than a heavily repeated one.
    if (playCount === 1 && betterShuffleSkipStreak < 5) {
      return {
        reject: true,
        reason: 'prefer-unheard',
        playCount,
        skipCount,
        skipScore,
        recentlyPlayed
      };
    }

    if (playCount >= 2 && betterShuffleSkipStreak < 9) {
      return {
        reject: true,
        reason: 'overplayed',
        playCount,
        skipCount,
        skipScore,
        recentlyPlayed
      };
    }

    return {
      reject: false,
      reason: 'low-frequency',
      playCount,
      skipCount,
      skipScore,
      recentlyPlayed
    };
  }

  function autoSkipBetterShuffle(trackId) {
    const next = findNextButton();
    if (!next) {
      betterShuffleSeeking = false;
      return false;
    }

    const now = Date.now();
    if (now - betterShuffleLastNextClickAt < 700) return false;

    betterShuffleLastNextClickAt = now;
    betterShuffleSkipStreak += 1;
    betterShuffleSeeking = true;

    betterShuffleAutoNextClick = true;

    try {
      next.click();
    } finally {
      // click() dispatches synchronously, so the capture listener above has
      // already seen the event before this flag is cleared.
      betterShuffleAutoNextClick = false;
    }

    // If YouTube fails to advance, do not hammer Next forever.
    setTimeout(() => {
      const currentId = betterShuffleTrackMeta()?.videoId || '';
      if (currentId === trackId) {
        betterShuffleSeeking = false;
      }
    }, 1800);

    return true;
  }

  function evaluateBetterShuffle() {
    if (TrueShuffle.isActive()) {
      betterShuffleSeeking = false;
      betterShuffleSkipStreak = 0;
      return;
    }

    const playlistId = currentPlaylistId();
    const track = betterShuffleTrackMeta();

    if (!track?.videoId) return;

    const changed =
      track.videoId !== betterShuffleTrackId ||
      playlistId !== betterShufflePlaylistId;

    if (!changed) {
      recordBetterShufflePlay();
      return;
    }

    betterShuffleTrackId = track.videoId;
    betterShufflePlaylistId = playlistId;
    betterShuffleRecorded = false;
    betterShuffleLastDecisionId = '';
    betterShuffleRehabTrackId = track.videoId;
    betterShuffleRehabStage = 0;

    if (Date.now() < betterShuffleIntentionalPendingUntil) {
      betterShuffleIntentionalTrackId = track.videoId;
      betterShuffleIntentionalPendingUntil = 0;
    } else if (betterShuffleIntentionalTrackId !== track.videoId) {
      betterShuffleIntentionalTrackId = '';
    }

    if (!betterShuffle || !playlistId) {
      betterShuffleSeeking = false;
      return;
    }

    // A direct click on a song is intentional. Do not "correct" the user's
    // choice just because that song is in the history.
    if (Date.now() < betterShuffleManualGraceUntil) {
      betterShuffleSeeking = false;
      betterShuffleSkipStreak = 0;
      focusCurrentQueueRow(true);
      return;
    }

    const shuffleState = nativeShuffleState();

    // Do not interfere with deliberate sequential playback.
    if (shuffleState === 'off') {
      betterShuffleSeeking = false;
      betterShuffleSkipStreak = 0;
      return;
    }

    if (betterShuffleLastDecisionId === track.videoId) return;
    betterShuffleLastDecisionId = track.videoId;

    const decision = shouldBetterShuffleReject(track.videoId, playlistId);

    if (decision.reject) {
      autoSkipBetterShuffle(track.videoId);
      return;
    }

    betterShuffleSeeking = false;
    betterShuffleSkipStreak = 0;

    // Once we accept a track, keep the good v3.6.x queue behavior.
    setTimeout(() => {
      focusCurrentQueueRow(true);
    }, 180);
  }

  function installBetterShuffleGestures() {
    document.addEventListener('click', event => {
      const row = event.target?.closest?.(
        'ytmusic-player-queue-item, ' +
        'ytmusic-responsive-list-item-renderer, ' +
        'ytmusic-playlist-shelf-renderer ytmusic-responsive-list-item-renderer, ' +
        'ytmusic-two-row-item-renderer'
      );

      if (!row) return;

      betterShuffleManualGraceUntil = Date.now() + 5000;
      betterShuffleIntentionalPendingUntil = Date.now() + 5000;
      betterShuffleSkipStreak = 0;
      betterShuffleSeeking = false;
    }, true);
  }

  function betterShuffleStatsText() {
    const playlistId = currentPlaylistId();
    if (!playlistId) {
      return 'Better Shuffle: no playlist ID is active right now.';
    }

    const history = loadBetterShuffleHistory(playlistId);
    const ids = Object.keys(history.plays);
    const totalPlays = ids.reduce(
      (sum, id) => sum + (Number(history.plays[id]) || 0),
      0
    );

    return [
      `Better Shuffle is ${betterShuffle ? 'ON' : 'OFF'}.`,
      `Playlist: ${playlistId}`,
      `Known played tracks: ${ids.length}`,
      `Recent no-repeat window: ${history.recent.length}/${BETTER_SHUFFLE_RECENT_LIMIT}`,
      `Recorded plays: ${totalPlays}`,
      `Tracks count after ${BETTER_SHUFFLE_PLAY_SECONDS}s of actual playback.`
    ].join('\n');
  }

  function isShuffleControl(target) {
    const control = target?.closest?.(
      'button, [role="button"], tp-yt-paper-icon-button, yt-icon-button'
    );
    if (!control) return false;
    if (
      control.id === 'ytmtk-true-shuffle-player-button' ||
      control.closest?.('#ytmtk-true-shuffle-player-button')
    ) {
      return false;
    }

    const label = [
      control.getAttribute('aria-label'),
      control.getAttribute('title'),
      control.textContent
    ]
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

    return /\bshuffle\b/i.test(label);
  }

  function scheduleShuffleQueueRefocus() {
    if (!shuffleRefocus || !queueCurrentOnTop) return;

    /*
     * Clicking Shuffle can rebuild/reorder the Up Next list while keeping the
     * same current track. After YouTube finishes the shuffle, put the current
     * item back at the top of the queue viewport.
     *
     * This never clicks Shuffle itself and never changes queue order.
     */
    [180, 450, 900, 1500].forEach(delay => {
      setTimeout(() => {
        focusCurrentQueueRow(true);
      }, delay);
    });
  }

  function installShuffleRefocus() {
    document.addEventListener('click', event => {
      if (!isShuffleControl(event.target)) return;
      scheduleShuffleQueueRefocus();
    }, true);
  }

  function visible(el) {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  function textOf(el) {
    return (el?.innerText || el?.textContent || '').replace(/\s+/g, ' ').trim();
  }

  // Playback recovery is deliberately limited to explicit inactivity prompts.
  // Never resume an ordinary paused media element or guess at the last button.
  const PAUSE_DIALOG_SELECTOR = [
    'tp-yt-paper-dialog', 'ytmusic-confirm-dialog-renderer',
    'yt-confirm-dialog-renderer', 'ytd-confirm-dialog-renderer',
    'ytmusic-dialog-renderer', 'ytmusic-message-dialog-renderer',
    'ytmusic-simple-dialog-renderer', 'yt-dialog-renderer',
    'dialog', '[role="dialog"]', '[role="alertdialog"]',
    '.ytp-pause-overlay'
  ].join(',');
  const PAUSE_POPUP_SELECTOR = 'ytmusic-popup-container, ytd-popup-container, yt-popup-container, tp-yt-iron-overlay-manager, ytmusic-player, #movie_player';
  const PAUSE_BUTTON_SELECTOR = 'button, tp-yt-paper-button, yt-button-shape, yt-button-renderer, [role="button"], [role="link"]';
  let pausePromptPending = null;
  let pausePromptScanTimer = 0;
  let lastPauseDeepScan = -Infinity;
  let pauseShadowRoots = [];

  function promptVisible(el) {
    if (!el?.isConnected || !visible(el)) return false;
    for (let node = el; node && node.nodeType === 1; node = node.parentElement || node.getRootNode()?.host) {
      if (node.hidden || node.hasAttribute('inert') || node.getAttribute('aria-hidden') === 'true') return false;
      const style = getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse') return false;
    }
    return true;
  }

  function promptRoots(root) {
    const roots = [root];
    const seen = new Set(roots);
    for (let i = 0; i < roots.length; i++) {
      const scope = roots[i];
      const nodes = scope.querySelectorAll?.('*') || [];
      for (const el of [scope, ...nodes]) {
        if (el.shadowRoot && !seen.has(el.shadowRoot)) {
          seen.add(el.shadowRoot);
          roots.push(el.shadowRoot);
        }
      }
    }
    return roots;
  }

  function promptText(root) {
    return promptRoots(root).map(scope => textOf(scope)).join(' ').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();
  }

  function isInactivityPrompt(text) {
    const t = String(text || '').replace(/[’‘]/g, "'").replace(/\s+/g, ' ');
    if (/\b(?:are you )?still (?:listening|watching)\b/i.test(t)) return true;
    if (/\b(?:keep playing|continue listening|continue watching)\s*\?/i.test(t)) return true;
    if (/\b(?:video|music|song|playback|audio)\s+(?:is |has been )?paused\b/i.test(t) && /\b(?:continue|keep|resume)\s+(?:watching|listening|playing|playback)\b/i.test(t)) return true;
    return /\b(?:inactivity|inactive|haven't (?:interacted|been active)|not been active)\b/i.test(t) && /\b(?:continue|keep|resume)\s+(?:watching|listening|playing|playback)\b/i.test(t);
  }

  function affirmativePromptButton(dialog) {
    const exact = /^(?:yes(?:[, ]+(?:continue|keep playing|continue listening))?|continue(?: (?:watching|listening|playing|playback))?|keep (?:playing|listening|watching)|resume(?: (?:playing|playback|listening))?|ok(?:ay)?)[.!]?$/i;
    const buttons = new Set();
    for (const root of promptRoots(dialog)) {
      for (const btn of root.querySelectorAll?.(PAUSE_BUTTON_SELECTOR) || []) buttons.add(btn);
    }
    // Prefer the innermost actionable native button to a wrapper.
    const eligible = [...buttons].filter(btn => {
      if (!promptVisible(btn) || btn.disabled || btn.hasAttribute('disabled') || btn.getAttribute('aria-disabled') === 'true') return false;
      const labels = [textOf(btn), btn.getAttribute('aria-label'), btn.getAttribute('title')].filter(Boolean).map(v => v.trim());
      // A contradictory explicit label (e.g. No / Cancel) is never acceptable.
      if (labels.some(v => /^(?:no\b|cancel\b|close\b|stop\b|not now\b|dismiss\b)/i.test(v))) return false;
      return labels.some(v => exact.test(v));
    });
    return eligible.find(btn => btn.tagName === 'BUTTON') || eligible[0] || null;
  }

  function finishPausePrompt() {
    if (!pausePromptPending) return false;
    const pending = pausePromptPending;
    const stillOpen = promptVisible(pending.dialog) && isInactivityPrompt(promptText(pending.dialog));
    if (!stillOpen) {
      pausePromptPending = null;
      stopCount += 1;
      try { localStorage.setItem(STOP_COUNT_KEY, String(stopCount)); } catch {}
      if (toolkitMenuOpen && toolkitMenuView === 'playback') renderToolkitMenu();
      return false;
    }
    // A prompt can stay visible while YouTube processes the click. Retry only
    // an explicitly positive control, at most three times per visible prompt.
    if (pending.attempts < 3 && Date.now() - pending.lastClick >= 3500 && antiPause) {
      const btn = affirmativePromptButton(pending.dialog);
      if (btn) {
        pending.attempts++;
        pending.lastClick = Date.now();
        btn.click();
      }
    }
    return true;
  }

  function handlePausePrompt(root = document) {
    if (!antiPause) { pausePromptPending = null; return; }
    if (finishPausePrompt()) return;
    const dialogs = new Set();
    const collect = scope => {
      if (scope.matches?.(PAUSE_DIALOG_SELECTOR)) dialogs.add(scope);
      for (const el of scope.querySelectorAll?.(PAUSE_DIALOG_SELECTOR) || []) dialogs.add(el);
    };
    collect(root);
    for (const host of root.querySelectorAll?.(PAUSE_POPUP_SELECTOR) || []) {
      for (const scope of promptRoots(host)) collect(scope);
    }
    // Discover otherwise unknown open shadow roots periodically, not for every
    // DOM mutation. Hidden/closed roots are not forcibly accessed.
    const media = root === document ? currentMedia() : null;
    if (root === document && (!media || media.paused) && Date.now() - lastPauseDeepScan >= 5000) {
      pauseShadowRoots = promptRoots(document).slice(1);
      lastPauseDeepScan = Date.now();
    }
    for (const scope of pauseShadowRoots) if (scope.host?.isConnected) collect(scope);
    // Prefer specific nested dialog renderers over outer overlay wrappers.
    for (const dialog of [...dialogs].reverse()) {
      if (!promptVisible(dialog) || dialog.closest?.(`#${MENU_ID}, #ytmtk-true-shuffle-panel-v41`)) continue;
      if (!isInactivityPrompt(promptText(dialog))) continue;
      const button = affirmativePromptButton(dialog);
      if (!button) continue;
      pausePromptPending = { dialog, attempts: 1, lastClick: Date.now() };
      button.click();
      return;
    }
  }

  function schedulePausePromptCheck() {
    if (!antiPause || pausePromptScanTimer) return;
    pausePromptScanTimer = setTimeout(() => {
      pausePromptScanTimer = 0;
      handlePausePrompt();
    }, 120);
  }

  function observeRelevantChanges() {
    if (!document.body) return;
    const observer = new MutationObserver(mutations => {
      let controlsMayNeedRefresh = false;
      let promptMayHaveChanged = false;
      for (const mutation of mutations) {
        const target = mutation.target?.nodeType === 1 ? mutation.target : mutation.target?.parentElement;
        if (target?.closest?.(PAUSE_DIALOG_SELECTOR + ',' + PAUSE_POPUP_SELECTOR)) promptMayHaveChanged = true;
        for (const node of mutation.addedNodes) {
          if (node.nodeType !== 1) continue;
          if (node.matches?.('ytmusic-player-bar, ytmusic-player-page') || node.querySelector?.('ytmusic-player-bar, ytmusic-player-page')) controlsMayNeedRefresh = true;
          if (node.matches?.(PAUSE_DIALOG_SELECTOR + ',' + PAUSE_POPUP_SELECTOR) || node.querySelector?.(PAUSE_DIALOG_SELECTOR + ',' + PAUSE_POPUP_SELECTOR)) promptMayHaveChanged = true;
        }
      }
      if (promptMayHaveChanged) schedulePausePromptCheck();
      if (controlsMayNeedRefresh) {
        createControls();
        focusCurrentQueueRow();
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true,
      attributes: true, attributeFilter: ['hidden', 'aria-hidden', 'opened', 'open', 'aria-disabled', 'disabled'] });
    document.addEventListener('visibilitychange', schedulePausePromptCheck, { passive: true });
    window.addEventListener('focus', schedulePausePromptCheck, { passive: true });
  }


  const TrueShuffle = (() => {
  const VERSION = '4.2.0.1';
  const PANEL_ID = 'ytmtk-true-shuffle-panel-v41';
  const STYLE_ID = 'ytmtk-true-shuffle-style-v41';
  const STATE_PREFIX = 'ytmtk-true-shuffle-state-v4:';
  const ACTIVE_KEY = 'ytmtk-true-shuffle-active-v4';
  const POS_KEY = 'ytmtk-true-shuffle-panel-pos-v41';
  const PLAYER_BUTTON_ID = 'ytmtk-true-shuffle-player-button';
  const LEGACY_ROOT_ID = 'ytmtk-true-shuffle-root';
  const TARGET_KEY = 'ytmtk-true-shuffle-target-v1';
  const RECENTS_KEY = 'ytmtk-true-shuffle-recent-targets-v1';

  const state = {
    open: false,
    busy: false,
    status: 'Ready.',
    playlistId: '',
    playlistTitle: '',
    expectedCount: 0,
    tracks: [],
    shuffled: [],
    index: -1,
    search: '',
    scrapeFrame: null,
    abortScrape: false,
    active: false,
    passId: '',
    loadSettled: false,
    scannedEntries: 0,
    scanWarning: '',
    initialized: false,
    targetPlaylistId: '',
    targetInput: ''
  };

  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

  function playlistIdFromUrl(url = location.href) {
    try { return new URL(url, location.href).searchParams.get('list') || ''; }
    catch { return ''; }
  }

  function parsePlaylistTarget(value) {
    const text = String(value || '').trim();
    if (!text) return '';
    try {
      const url = new URL(text, location.href);
      const id = url.searchParams.get('list');
      if (id) return id.trim();
    } catch {}
    return /^[A-Za-z0-9_-]{10,}$/.test(text) ? text : '';
  }

  function readTargetPlaylistId() {
    try { return parsePlaylistTarget(localStorage.getItem(TARGET_KEY) || ''); }
    catch { return ''; }
  }

  function saveTargetPlaylistId(id) {
    state.targetPlaylistId = parsePlaylistTarget(id);
    try {
      if (state.targetPlaylistId) localStorage.setItem(TARGET_KEY, state.targetPlaylistId);
      else localStorage.removeItem(TARGET_KEY);
    } catch {}
  }

  function recentTargets() {
    try {
      const parsed = JSON.parse(localStorage.getItem(RECENTS_KEY) || '[]');
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(x => x && parsePlaylistTarget(x.id)).slice(0, 12);
    } catch { return []; }
  }

  function rememberRecentTarget(id, title = '') {
    id = parsePlaylistTarget(id);
    if (!id) return;
    const now = Date.now();
    const list = recentTargets().filter(x => x.id !== id);
    list.unshift({ id, title: String(title || '').trim(), usedAt: now });
    try { localStorage.setItem(RECENTS_KEY, JSON.stringify(list.slice(0, 12))); } catch {}
  }

  function resetForPlaylist(id, title = '') {
    state.playlistId = id || '';
    state.tracks = [];
    state.shuffled = [];
    state.index = -1;
    state.expectedCount = 0;
    state.playlistTitle = title || '';
    state.scannedEntries = 0;
    state.scanWarning = '';
    state.active = false;
    state.passId = '';
    state.loadSettled = false;
    if (id) loadSession(id);
  }

  function selectTargetPlaylist(id, title = '') {
    id = parsePlaylistTarget(id);
    if (!id) {
      state.status = 'That does not look like a YouTube Music playlist URL or playlist ID.';
      renderPanel();
      return false;
    }
    saveTargetPlaylistId(id);
    state.targetInput = id;
    if (id !== state.playlistId) resetForPlaylist(id, title);
    state.status = `Target playlist selected: ${title || id}. Press Start True Shuffle to verify and shuffle it.`;
    renderPanel();
    return true;
  }

  function useCurrentPlaylistTarget() {
    saveTargetPlaylistId('');
    state.targetInput = '';
    const id = new URLSearchParams(location.search).get('ytmtk_playlist') || playlistIdFromUrl() || '';
    if (id !== state.playlistId) resetForPlaylist(id);
    state.status = id
      ? 'Playlist source set to the current YouTube Music playlist.'
      : 'Playlist source set to Current. Open a playlist, or paste a playlist URL/ID.';
    renderPanel();
  }

  function currentVideoId() {
    return new URLSearchParams(location.search).get('v') || '';
  }

  function storageKey(id) {
    return `${STATE_PREFIX}${id}`;
  }

  function cryptoRandomInt(maxExclusive) {
    if (maxExclusive <= 1) return 0;
    const maxUint = 0x100000000;
    const limit = maxUint - (maxUint % maxExclusive);
    const buf = new Uint32Array(1);
    do crypto.getRandomValues(buf); while (buf[0] >= limit);
    return buf[0] % maxExclusive;
  }

  function fisherYates(items) {
    const out = items.map(item => ({ ...item }));
    for (let i = out.length - 1; i > 0; i--) {
      const j = cryptoRandomInt(i + 1);
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  function saveSession() {
    if (!state.playlistId || !state.shuffled.length) return;
    try {
      localStorage.setItem(storageKey(state.playlistId), JSON.stringify({
        version: 5,
        playlistId: state.playlistId,
        playlistTitle: state.playlistTitle,
        expectedCount: state.expectedCount,
        tracks: state.tracks,
        shuffled: state.shuffled,
        index: state.index,
        active: state.active,
        passId: state.passId,
        loadSettled: state.loadSettled,
        scannedEntries: state.scannedEntries,
        scanWarning: state.scanWarning || '',
        savedAt: Date.now()
      }));
    } catch {}
  }

  function loadSession(id) {
    if (!id) return false;
    try {
      const raw = localStorage.getItem(storageKey(id));
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      if (parsed?.version !== 5 || !Array.isArray(parsed?.shuffled) || !parsed.shuffled.length) return false;
      state.playlistId = id;
      state.playlistTitle = parsed.playlistTitle || '';
      state.expectedCount = Number(parsed.expectedCount) || 0;
      state.tracks = Array.isArray(parsed.tracks) ? parsed.tracks : [];
      state.shuffled = parsed.shuffled;
      state.index = Number.isInteger(parsed.index) ? parsed.index : -1;
      state.active = parsed.active === true;
      state.passId = parsed.passId || '';
      state.loadSettled = parsed.loadSettled === true;
      state.scannedEntries = Number(parsed.scannedEntries) || 0;
      state.scanWarning = String(parsed.scanWarning || '');
      if (!state.active) syncIndexToCurrentVideo();
      if (!state.loadSettled) return false;
      state.status = `Restored verified pass: ${state.shuffled.length.toLocaleString()} unique songs.`;
      return true;
    } catch { return false; }
  }

  function syncIndexToCurrentVideo() {
    const id = currentVideoId();
    if (!id || !state.shuffled.length) return;
    const exact = state.shuffled.findIndex((track, i) => i === state.index && track.videoId === id);
    if (exact >= 0) return;
    const idx = state.shuffled.findIndex(track => track.videoId === id);
    if (idx >= 0) state.index = idx;
  }

  function cleanText(value) {
    return String(value || '').replace(/\s+/g, ' ').trim();
  }

  function rowTrack(row, fallbackOrdinal) {
    const links = [...row.querySelectorAll('a[href*="watch?v="]')];
    let videoId = '';
    let href = '';
    for (const link of links) {
      try {
        const u = new URL(link.href, 'https://music.youtube.com/');
        const id = u.searchParams.get('v');
        if (id) { videoId = id; href = u.href; break; }
      } catch {}
    }
    if (!videoId) return null;

    const titleEl = row.querySelector('.title-column yt-formatted-string, yt-formatted-string.title, .song-title, #title');
    const title = cleanText(titleEl?.textContent || links.find(a => cleanText(a.textContent))?.textContent || 'Unknown title');

    let artist = '';
    const flexCols = [...row.querySelectorAll('.secondary-flex-columns yt-formatted-string, .flex-column yt-formatted-string')];
    if (flexCols.length) artist = cleanText(flexCols[0].textContent);
    if (!artist) {
      const allTextLinks = links.map(a => cleanText(a.textContent)).filter(Boolean);
      artist = allTextLinks.find(t => t !== title) || '';
    }

    const indexEl = row.querySelector('.index, #index, [class*="index"]');
    const indexText = cleanText(indexEl?.textContent || '');
    const attrIndex = row.getAttribute('data-index') || row.getAttribute('index') || '';
    const parsedIndex = Number.parseInt((indexText || attrIndex).replace(/\D/g, ''), 10);
    // IMPORTANT: never use a changing fallback number as track identity. YouTube
    // virtualizes rows, so the same visible row can be seen on many scrape passes.
    const ordinal = Number.isFinite(parsedIndex) && parsedIndex > 0 ? parsedIndex : 0;

    const durationCandidates = [...row.querySelectorAll('yt-formatted-string, span')]
      .map(el => cleanText(el.textContent))
      .filter(t => /^\d{1,2}:\d{2}(?::\d{2})?$/.test(t));
    const duration = durationCandidates.at(-1) || '';

    return { ordinal, discoveryOrder: fallbackOrdinal, videoId, title, artist, duration, href };
  }

  function playlistExpectedCount(doc) {
    const candidates = [
      ...doc.querySelectorAll('yt-formatted-string, .second-subtitle, .subtitle, #subtitle')
    ].map(el => cleanText(el.textContent));
    for (const text of candidates) {
      const m = text.match(/([\d,.]+)\s+(songs?|tracks?|videos?)/i);
      if (m) {
        const n = Number.parseInt(m[1].replace(/[,\.]/g, ''), 10);
        if (Number.isFinite(n) && n > 0) return n;
      }
    }
    return 0;
  }

  function playlistTitleFromDocument(doc) {
    const selectors = [
      'ytmusic-detail-header-renderer h2 yt-formatted-string',
      'ytmusic-responsive-header-renderer h1',
      'ytmusic-responsive-header-renderer .title',
      'h1.title', 'h2.title'
    ];
    for (const sel of selectors) {
      const text = cleanText(doc.querySelector(sel)?.textContent);
      if (text) return text;
    }
    return '';
  }

  function cfgValue(win, key) {
    try { return win?.ytcfg?.get?.(key); } catch {}
    try { return win?.ytcfg?.data_?.[key]; } catch {}
    return undefined;
  }

  function innertubeWindow(frame) {
    try {
      const fw = frame?.contentWindow;
      if (fw?.ytcfg) return fw;
    } catch {}
    try {
      if (typeof unsafeWindow !== 'undefined' && unsafeWindow?.ytcfg) return unsafeWindow;
    } catch {}
    try { if (window?.ytcfg) return window; } catch {}
    return null;
  }

  function textRuns(textObj) {
    if (!textObj) return '';
    if (typeof textObj.simpleText === 'string') return cleanText(textObj.simpleText);
    if (Array.isArray(textObj.runs)) return cleanText(textObj.runs.map(run => run?.text || '').join(''));
    return '';
  }

  function firstWatchVideoId(value) {
    let found = '';
    const visit = node => {
      if (found || !node || typeof node !== 'object') return;
      const direct = node?.watchEndpoint?.videoId;
      if (typeof direct === 'string' && direct) { found = direct; return; }
      for (const child of Object.values(node)) visit(child);
    };
    visit(value);
    return found;
  }

  function parseMusicResponsiveTrack(renderer, sourceIndex) {
    if (!renderer || typeof renderer !== 'object') return null;
    const videoId = renderer?.playlistItemData?.videoId || firstWatchVideoId(renderer);
    if (!videoId) return null;

    const flex = Array.isArray(renderer.flexColumns) ? renderer.flexColumns : [];
    const fixed = Array.isArray(renderer.fixedColumns) ? renderer.fixedColumns : [];
    const colText = flex.map(col => textRuns(col?.musicResponsiveListItemFlexColumnRenderer?.text));
    const title = colText[0] || 'Unknown title';
    const artist = colText[1] || '';
    const duration = textRuns(fixed[0]?.musicResponsiveListItemFixedColumnRenderer?.text) || '';
    return {
      ordinal: sourceIndex,
      discoveryOrder: sourceIndex,
      sourceIndex,
      videoId,
      title,
      artist,
      duration,
      href: `https://music.youtube.com/watch?v=${encodeURIComponent(videoId)}`
    };
  }

  function parsePlaylistPanelTrack(renderer, sourceIndex) {
    if (!renderer || typeof renderer !== 'object') return null;
    const videoId = renderer.videoId || firstWatchVideoId(renderer);
    if (!videoId) return null;
    const title = textRuns(renderer.title) || 'Unknown title';
    const artist = textRuns(renderer.longBylineText) || textRuns(renderer.shortBylineText) || '';
    const duration = textRuns(renderer.lengthText) || '';
    return {
      ordinal: sourceIndex,
      discoveryOrder: sourceIndex,
      sourceIndex,
      videoId,
      title,
      artist,
      duration,
      href: `https://music.youtube.com/watch?v=${encodeURIComponent(videoId)}`
    };
  }

  function collectPlaylistItems(payload) {
    const out = [];
    const visit = node => {
      if (!node || typeof node !== 'object') return;
      if (node.musicResponsiveListItemRenderer?.playlistItemData?.videoId) {
        out.push({ kind: 'music', renderer: node.musicResponsiveListItemRenderer });
        return;
      }
      if (node.playlistPanelVideoRenderer?.videoId) {
        out.push({ kind: 'panel', renderer: node.playlistPanelVideoRenderer });
        return;
      }
      for (const child of Object.values(node)) visit(child);
    };
    visit(payload);
    return out;
  }

  function continuationTokenFromNode(node) {
    if (!node || typeof node !== 'object') return '';
    return (
      node?.continuationEndpoint?.continuationCommand?.token ||
      node?.continuationEndpoint?.commandExecutorCommand?.commands?.find?.(c => c?.continuationCommand?.token)?.continuationCommand?.token ||
      node?.buttonRenderer?.command?.continuationCommand?.token ||
      ''
    );
  }

  function collectContinuationTokens(payload) {
    const out = [];
    const seen = new Set();
    const visit = node => {
      if (!node || typeof node !== 'object') return;
      if (node.continuationItemRenderer) {
        const token = continuationTokenFromNode(node.continuationItemRenderer);
        if (token && !seen.has(token)) { seen.add(token); out.push(token); }
      }
      for (const child of Object.values(node)) visit(child);
    };
    visit(payload);
    return out;
  }

  function expectedCountFromPayload(payload) {
    let best = 0;
    const visit = node => {
      if (!node || typeof node !== 'object') return;
      for (const value of Object.values(node)) {
        if (typeof value === 'string') {
          const m = value.match(/([\d,.]+)\s+(songs?|tracks?|videos?)/i);
          if (m) {
            const n = Number.parseInt(m[1].replace(/[,\.]/g, ''), 10);
            if (Number.isFinite(n) && n > best) best = n;
          }
        } else visit(value);
      }
    };
    visit(payload);
    return best;
  }

  async function browseApi(win, apiKey, context, body) {
    const clientVersion = cfgValue(win, 'INNERTUBE_CLIENT_VERSION') || context?.client?.clientVersion || '';
    const clientName = cfgValue(win, 'INNERTUBE_CONTEXT_CLIENT_NAME') || '';
    const headers = { 'Content-Type': 'application/json' };
    if (clientVersion) headers['X-YouTube-Client-Version'] = String(clientVersion);
    if (clientName) headers['X-YouTube-Client-Name'] = String(clientName);
    const response = await fetch(
      `https://music.youtube.com/youtubei/v1/browse?key=${encodeURIComponent(apiKey)}&prettyPrint=false`,
      {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ context, ...body })
      }
    );
    if (!response.ok) throw new Error(`YouTube playlist API returned ${response.status}.`);
    return response.json();
  }

  function mergeApiItems(items, uniqueByVideoId, startOrdinal) {
    let ordinal = startOrdinal;
    let rawCount = 0;
    for (const item of items) {
      rawCount++;
      const track = item.kind === 'panel'
        ? parsePlaylistPanelTrack(item.renderer, ordinal)
        : parseMusicResponsiveTrack(item.renderer, ordinal);
      ordinal++;
      if (!track) continue;
      if (!uniqueByVideoId.has(track.videoId)) uniqueByVideoId.set(track.videoId, track);
    }
    return { nextOrdinal: ordinal, rawCount };
  }

  async function scrapePlaylistViaApi(frame, doc, id) {
    const win = innertubeWindow(frame);
    const apiKey = cfgValue(win, 'INNERTUBE_API_KEY');
    const context = cfgValue(win, 'INNERTUBE_CONTEXT');
    if (!win || !apiKey || !context) throw new Error('YouTube playlist API configuration was not available.');

    const unique = new Map();
    const seenTokens = new Set();
    const pending = [];
    let ordinal = 1;
    let rawEntries = 0;
    let requests = 0;
    let completion = 'unknown';

    state.expectedCount = playlistExpectedCount(doc) || state.expectedCount;
    state.status = 'Reading playlist directly from YouTube…';
    renderPanel();

    let data = await browseApi(win, apiKey, context, { browseId: `VL${id}` });
    requests++;

    while (data) {
      if (state.abortScrape) throw new Error('Cancelled.');

      if (!state.expectedCount) state.expectedCount = expectedCountFromPayload(data);
      const batch = collectPlaylistItems(data);
      const merged = mergeApiItems(batch, unique, ordinal);
      ordinal = merged.nextOrdinal;
      rawEntries += merged.rawCount;
      state.scannedEntries = rawEntries;

      for (const token of collectContinuationTokens(data)) {
        if (!seenTokens.has(token)) pending.push(token);
      }

      state.status = state.expectedCount
        ? `Loading verified playlist… ${Math.min(rawEntries, state.expectedCount).toLocaleString()} / ${state.expectedCount.toLocaleString()} entries • ${unique.size.toLocaleString()} unique songs`
        : `Loading verified playlist… ${rawEntries.toLocaleString()} entries • ${unique.size.toLocaleString()} unique songs`;
      renderPanel();

      if (state.expectedCount > 0 && rawEntries >= state.expectedCount) {
        completion = 'expected-count-reached';
        break;
      }

      let token = '';
      while (pending.length && !token) {
        const candidate = pending.shift();
        if (!candidate || seenTokens.has(candidate)) continue;
        seenTokens.add(candidate);
        token = candidate;
      }
      if (!token) {
        completion = 'continuations-exhausted';
        break;
      }
      if (requests >= 100) throw new Error('Playlist continuation limit reached before the list was complete.');

      data = await browseApi(win, apiKey, context, { continuation: token });
      requests++;
    }

    const tracks = [...unique.values()].map((track, i) => ({ ...track, sourceIndex: track.sourceIndex || i + 1 }));
    return { tracks, rawEntries, requests, completion };
  }

  async function scrapePlaylist() {
    if (state.busy) return false;
    const id = desiredPlaylistId();
    if (!id) {
      state.status = 'Choose a playlist source: open one in YouTube Music or paste its playlist URL/ID above.';
      renderPanel();
      return false;
    }

    let success = false;
    state.busy = true;
    state.abortScrape = false;
    state.playlistId = id;
    state.status = 'Opening verified playlist loader…';
    state.loadSettled = false;
    state.scannedEntries = 0;
    state.scanWarning = '';
    renderPanel();

    let frame;
    try {
      frame = document.createElement('iframe');
      frame.setAttribute('aria-hidden', 'true');
      frame.style.cssText = 'position:fixed;left:-12000px;top:0;width:1280px;height:900px;opacity:.01;pointer-events:none;z-index:-1;';
      frame.src = `https://music.youtube.com/playlist?list=${encodeURIComponent(id)}`;
      document.body.appendChild(frame);
      state.scrapeFrame = frame;

      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Playlist page timed out.')), 30000);
        frame.addEventListener('load', () => { clearTimeout(timer); resolve(); }, { once: true });
      });

      const doc = frame.contentDocument;
      if (!doc) throw new Error('Could not access playlist page.');

      for (let i = 0; i < 40; i++) {
        if (state.abortScrape) throw new Error('Cancelled.');
        const title = playlistTitleFromDocument(doc);
        const count = playlistExpectedCount(doc);
        if (title) state.playlistTitle = title;
        if (count) state.expectedCount = count;
        if (title || count || doc.readyState === 'complete') break;
        await sleep(250);
      }

      const result = await scrapePlaylistViaApi(frame, doc, id);
      if (!result.tracks.length) throw new Error('YouTube returned no playlist songs.');

      if (state.expectedCount > 0 && result.rawEntries < state.expectedCount) {
        const shortfall = state.expectedCount - result.rawEntries;
        const toleratedShortfall = Math.max(10, Math.ceil(state.expectedCount * 0.01));
        const fullyExhausted = result.completion === 'continuations-exhausted';
        if (!fullyExhausted || shortfall > toleratedShortfall) {
          throw new Error(`Incomplete playlist load: received ${result.rawEntries.toLocaleString()} of ${state.expectedCount.toLocaleString()} entries before the verified continuation chain completed. Nothing was shuffled.`);
        }
        state.scanWarning = `${shortfall.toLocaleString()} playlist entr${shortfall === 1 ? 'y was' : 'ies were'} not returned by YouTube's playlist API (usually unavailable/private/removed). True Shuffle will use all ${result.rawEntries.toLocaleString()} returned entries.`;
      }

      state.tracks = result.tracks;
      state.shuffled = [];
      state.index = -1;
      state.active = false;
      state.passId = '';
      state.scannedEntries = result.rawEntries;
      state.loadSettled = true;
      success = true;

      const duplicateCount = Math.max(0, result.rawEntries - result.tracks.length);
      rememberRecentTarget(state.playlistId, state.playlistTitle);
      state.status = state.expectedCount
        ? `LOAD VERIFIED: ${result.rawEntries.toLocaleString()} / ${state.expectedCount.toLocaleString()} playlist entries • ${result.tracks.length.toLocaleString()} unique songs${duplicateCount ? ` • ${duplicateCount.toLocaleString()} duplicate entries excluded from repeats` : ''}.${state.scanWarning ? ` WARNING: ${state.scanWarning}` : ''}`
        : `LOAD VERIFIED: ${result.rawEntries.toLocaleString()} playlist entries • ${result.tracks.length.toLocaleString()} unique songs.`;
    } catch (err) {
      state.tracks = [];
      state.shuffled = [];
      state.index = -1;
      state.active = false;
      state.passId = '';
      state.loadSettled = false;
      state.scanWarning = '';
      state.status = `Playlist load failed: ${err?.message || err}`;
    } finally {
      state.busy = false;
      state.abortScrape = false;
      if (frame?.isConnected) frame.remove();
      state.scrapeFrame = null;
      renderPanel();
    }
    return success;
  }

  function newPassId() {
    const bytes = new Uint32Array(2);
    crypto.getRandomValues(bytes);
    return `${Date.now().toString(36)}-${bytes[0].toString(36)}${bytes[1].toString(36)}`;
  }

  function verifiedPlaylistLoaded() {
    return !!(state.tracks.length && state.loadSettled);
  }

  function reshuffle(playNow = false) {
    const verified = verifiedPlaylistLoaded();
    if (!verified) {
      state.status = 'Load and VERIFY the full playlist first.';
      renderPanel();
      return;
    }

    state.shuffled = fisherYates(state.tracks);
    state.index = 0;
    state.active = playNow;
    state.passId = newPassId();
    state.status = `True Shuffle pass ready: ${state.shuffled.length.toLocaleString()} unique songs • one pass • no repeats • no weighting.${state.scanWarning ? ` ${state.scanWarning}` : ''}`;
    try { localStorage.setItem(ACTIVE_KEY, state.playlistId); } catch {}
    saveSession();
    renderPanel();
    if (playNow) playIndex(0);
  }

  let playbackRequestSerial = 0;
  let lastHardNavigationAt = 0;

  function exactTrackUrl(track) {
    const url = new URL('https://music.youtube.com/watch');
    url.searchParams.set('v', track.videoId);
    // Never give YouTube a native list= context while True Shuffle owns playback.
    // The source playlist lives only in Toolkit's private parameters.
    url.searchParams.set('ytmtk_ts', '1');
    if (state.playlistId) url.searchParams.set('ytmtk_playlist', state.playlistId);
    if (state.passId) url.searchParams.set('ytmtk_pass', state.passId);
    return url;
  }

  function playerApiObjects() {
    const roots = [];
    const push = value => {
      if (!value || roots.includes(value)) return;
      roots.push(value);
    };

    try {
      push(document.getElementById('movie_player'));
      push(document.querySelector('ytmusic-player'));
      push(document.querySelector('ytmusic-player #player'));
      push(document.querySelector('#player'));
      const uw = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
      if (uw?.document && uw.document !== document) {
        push(uw.document.getElementById('movie_player'));
        push(uw.document.querySelector('ytmusic-player'));
        push(uw.document.querySelector('ytmusic-player #player'));
      }
    } catch {}

    // Polymer wrappers often expose the real player through one of these fields.
    for (const root of [...roots]) {
      try { push(root?.playerApi); } catch {}
      try { push(root?.playerApi_); } catch {}
      try { push(root?.player); } catch {}
      try { push(root?.player_); } catch {}
      try { push(root?.api); } catch {}
    }
    return roots;
  }

  function videoIdFromPlayerObject(obj) {
    if (!obj) return '';
    try {
      if (typeof obj.getVideoData === 'function') {
        const data = obj.getVideoData();
        const id = data?.video_id || data?.videoId || data?.id || '';
        if (id) return String(id);
      }
    } catch {}
    try {
      if (typeof obj.getVideoUrl === 'function') {
        const value = obj.getVideoUrl();
        if (value) return new URL(value, location.href).searchParams.get('v') || '';
      }
    } catch {}
    return '';
  }

  function actualPlayerVideoId() {
    for (const obj of playerApiObjects()) {
      const id = videoIdFromPlayerObject(obj);
      if (id) return id;
    }
    // URL is only the fallback. YouTube Music can temporarily show an RD... Mix
    // URL that is not the video Toolkit commanded.
    return currentVideoId();
  }

  function tryDirectPlayerLoad(track) {
    if (!track?.videoId) return false;
    for (const obj of playerApiObjects()) {
      const load = obj?.loadVideoById;
      if (typeof load !== 'function') continue;
      try {
        load.call(obj, track.videoId);
        return true;
      } catch {}
      try {
        load.call(obj, { videoId: track.videoId });
        return true;
      } catch {}
    }
    return false;
  }

  function navigateToTrack(track, { hard = false } = {}) {
    if (!track?.videoId) return false;

    // Prefer the live YT player API. This bypasses the native Mix/Up Next queue
    // instead of asking that queue to play the correct song.
    if (!hard && tryDirectPlayerLoad(track)) {
      return true;
    }

    const now = Date.now();
    if (now - lastHardNavigationAt < 1000) return false;
    lastHardNavigationAt = now;
    location.href = exactTrackUrl(track).href;
    return true;
  }

  function verifyPlaybackTarget(index, serial, attempt = 0) {
    if (serial !== playbackRequestSerial || !trueShuffleActive()) return;
    const expected = state.shuffled[index];
    if (!expected?.videoId || state.index !== index) return;

    const actual = actualPlayerVideoId();
    if (actual === expected.videoId) {
      state.status = `Playing True Shuffle #${index + 1}/${state.shuffled.length}: ${expected.title || expected.videoId}`;
      saveSession();
      if (state.open) renderPanel();
      return;
    }

    // Give the player a moment to finish switching. Retry the direct API before
    // escalating to a full watch-page navigation.
    if (attempt < 7) {
      if (attempt === 2 || attempt === 5) tryDirectPlayerLoad(expected);
      setTimeout(() => verifyPlaybackTarget(index, serial, attempt + 1), 300);
      return;
    }

    state.status = `Player did not reach #${index + 1}. Forcing exact video: ${expected.title || expected.videoId}.`;
    saveSession();
    if (state.open) renderPanel();
    navigateToTrack(expected, { hard: true });
  }

  function playIndex(index) {
    if (!state.shuffled.length) return false;
    if (index < 0 || index >= state.shuffled.length) return false;

    state.index = index;
    state.active = true;
    const track = state.shuffled[index];
    const serial = ++playbackRequestSerial;
    state.status = `Loading True Shuffle #${index + 1}/${state.shuffled.length}: ${track.title || track.videoId}…`;
    try { localStorage.setItem(ACTIVE_KEY, state.playlistId); } catch {}
    saveSession();
    if (state.open) renderPanel();

    navigateToTrack(track);
    setTimeout(() => verifyPlaybackTarget(index, serial, 0), 250);
    return true;
  }

  function nextTrueTrack() {
    if (!state.shuffled.length) return false;
    // IMPORTANT: the saved True Shuffle index is authoritative while ACTIVE.
    // Never sync to whatever song YouTube's Mix happens to be playing first.
    if (state.index < state.shuffled.length - 1) {
      return playIndex(state.index + 1);
    }
    state.status = 'True Shuffle pass complete. Start a NEW pass when you want another randomized run.';
    state.active = false;
    saveSession();
    renderPanel();
    return true;
  }

  function previousTrueTrack() {
    if (!state.shuffled.length) return false;
    if (state.index > 0) return playIndex(state.index - 1);
    return true;
  }

  function deactivateLegacyAddonSessions() {
    try {
      localStorage.removeItem('ytmtk-true-shuffle-active-v2');
      localStorage.removeItem('ytmtk-true-shuffle-active-v3');
      const keys = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key?.startsWith('ytmtk-true-shuffle-state-v2:') || key?.startsWith('ytmtk-true-shuffle-state-v3:')) keys.push(key);
      }
      for (const key of keys) {
        try {
          const parsed = JSON.parse(localStorage.getItem(key) || 'null');
          if (parsed && typeof parsed === 'object' && parsed.active) {
            parsed.active = false;
            localStorage.setItem(key, JSON.stringify(parsed));
          }
        } catch {}
      }
    } catch {}
  }

  function activePlaylistIdFromUrl() {
    try {
      const u = new URL(location.href);
      return u.searchParams.get('ytmtk_playlist') || u.searchParams.get('list') || '';
    } catch { return ''; }
  }

  function trueShuffleActive() {
    // Do not trust YouTube's current URL to decide whether our pass is active.
    // YouTube Music can replace our watch URL with an RD... mix URL after
    // playback starts, which previously made the transport hooks silently
    // stand down even though the True Shuffle session itself was still active.
    if (!(state.active && state.playlistId && state.shuffled.length && state.index >= 0)) {
      return false;
    }

    try {
      const stored = localStorage.getItem(ACTIVE_KEY) || '';
      if (stored && stored !== state.playlistId) return false;
    } catch {}

    return true;
  }

  function stopTrueShuffle() {
    state.active = false;
    state.status = 'True Shuffle stopped. The saved pass is still available to resume.';
    saveSession();
    renderPanel();
  }

  function isControl(target, word) {
    const el = target?.closest?.('button,[role="button"],tp-yt-paper-icon-button,yt-icon-button');
    if (!el) return false;
    const label = `${el.getAttribute('aria-label') || ''} ${el.getAttribute('title') || ''}`.trim();
    return new RegExp(`^${word}(?:\\s|$)`, 'i').test(label);
  }

  function installPlaybackHooks() {
    let lastTransportAction = '';
    let lastTransportActionAt = 0;
    let lastTransportHint = '';
    let lastTransportHintAt = 0;
    let verifiedExpectedId = '';
    let verifiedExpectedAt = 0;
    let lastObservedActualId = '';
    let lastGuardActionAt = 0;
    const directlyBoundControls = new WeakSet();
    const visitedShadowRoots = new WeakSet();
    const TRANSPORT_OVERLAY_ROOT_ID = 'ytmtk-ts-native-transport-overlay';

    // v4.2.0 hard takeover: while True Shuffle is ACTIVE, transparent hit targets
    // sit directly above YouTube Music's native Previous/Next buttons. The native
    // icons remain visible, but the click lands on Toolkit first, so YouTube's
    // Mix/Up Next queue never receives the transport press.
    const ensureTransportOverlays = () => {
      let root = document.getElementById(TRANSPORT_OVERLAY_ROOT_ID);
      if (!root) {
        root = document.createElement('div');
        root.id = TRANSPORT_OVERLAY_ROOT_ID;
        root.setAttribute('aria-hidden', 'true');
        root.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483645';

        const makeOverlay = direction => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.dataset.direction = direction;
          btn.tabIndex = -1;
          btn.setAttribute('aria-label', `True Shuffle ${direction === 'next' ? 'Next' : 'Previous'}`);
          btn.title = `True Shuffle ${direction === 'next' ? 'Next' : 'Previous'}`;
          btn.style.cssText = 'position:fixed;display:none;margin:0;padding:0;border:0;background:transparent;opacity:.001;pointer-events:auto;cursor:pointer;touch-action:manipulation';

          const block = event => {
            try { event.preventDefault(); } catch {}
            try { event.stopPropagation(); } catch {}
            try { event.stopImmediatePropagation(); } catch {}
          };
          btn.addEventListener('pointerdown', block, true);
          btn.addEventListener('mousedown', block, true);
          btn.addEventListener('pointerup', block, true);
          btn.addEventListener('mouseup', block, true);
          btn.addEventListener('click', event => {
            block(event);
            if (!trueShuffleActive()) return;
            const now = Date.now();
            lastTransportHint = direction;
            lastTransportHintAt = now;
            lastTransportAction = direction;
            lastTransportActionAt = now;
            state.status = `True Shuffle ${direction === 'next' ? 'Next' : 'Previous'} (hard player-bar takeover).`;
            if (state.open) renderPanel();
            if (direction === 'next') nextTrueTrack();
            else previousTrueTrack();
          }, true);
          root.append(btn);
          return btn;
        };

        makeOverlay('previous');
        makeOverlay('next');
        document.body.append(root);
      }

      const buttons = [...root.querySelectorAll('button[data-direction]')];
      if (!trueShuffleActive()) {
        for (const btn of buttons) btn.style.display = 'none';
        return;
      }

      const bar = document.querySelector('ytmusic-player-bar');
      if (!bar) {
        for (const btn of buttons) btn.style.display = 'none';
        return;
      }
      const barRect = bar.getBoundingClientRect();
      if (!barRect.width || !barRect.height) return;

      const findRect = direction => {
        const selectors = direction === 'next'
          ? ['#next-button','.next-button','[data-id="next-button"]','[data-id="next"]','[aria-label^="Next" i]','[title^="Next" i]']
          : ['#previous-button','.previous-button','[data-id="previous-button"]','[data-id="previous"]','[aria-label^="Previous" i]','[title^="Previous" i]'];

        for (const selector of selectors) {
          try {
            const el = bar.querySelector(selector) || document.querySelector(selector);
            const r = el?.getBoundingClientRect?.();
            if (r && r.width >= 18 && r.height >= 18) return r;
          } catch {}
        }

        // Stable YTM fallback positions inside the left transport cluster.
        const size = Math.max(38, Math.min(50, barRect.height - 8));
        const cy = barRect.top + barRect.height / 2;
        const cx = direction === 'previous' ? barRect.left + 13 : barRect.left + 98;
        return { left: cx - size / 2, top: cy - size / 2, width: size, height: size };
      };

      for (const btn of buttons) {
        const r = findRect(btn.dataset.direction);
        btn.style.left = `${Math.round(r.left)}px`;
        btn.style.top = `${Math.round(r.top)}px`;
        btn.style.width = `${Math.round(r.width)}px`;
        btn.style.height = `${Math.round(r.height)}px`;
        btn.style.display = 'block';
      }
    };

    const isElementLike = node =>
      !!node && node.nodeType === 1 &&
      typeof node.getAttribute === 'function';

    const directionFromElement = el => {
      if (!isElementLike(el)) return '';

      try {
        if (typeof el.matches === 'function') {
          if (el.matches('#next-button,.next-button,[data-id="next-button"],[data-id="next"],[aria-label^="Next" i],[title^="Next" i],[data-tooltip-text^="Next" i]')) return 'next';
          if (el.matches('#previous-button,.previous-button,[data-id="previous-button"],[data-id="previous"],[aria-label^="Previous" i],[title^="Previous" i],[data-tooltip-text^="Previous" i]')) return 'previous';
        }
      } catch {}

      let descendant = null;
      try { descendant = el.querySelector?.('[aria-label],[title],[data-tooltip-text]') || null; } catch {}
      const label = [
        el.getAttribute?.('aria-label'),
        el.getAttribute?.('title'),
        el.getAttribute?.('data-tooltip-text'),
        el.getAttribute?.('data-title-no-tooltip'),
        el.getAttribute?.('data-id'),
        el.id,
        typeof el.className === 'string' ? el.className : '',
        descendant?.getAttribute?.('aria-label'),
        descendant?.getAttribute?.('title'),
        descendant?.getAttribute?.('data-tooltip-text')
      ].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();

      if (/(^|\b)(previous|prev|previous song|previous track|previous video)(\b|$)/i.test(label)) return 'previous';
      if (/(^|\b)(next|next song|next track|next video|skip forward)(\b|$)/i.test(label)) return 'next';
      return '';
    };

    // Last-resort hit zones for YouTube Music's fixed left-side transport group.
    // This is only used when a closed/retargeted component hides the button
    // identity from userscript code. It deliberately leaves the Play/Pause zone
    // alone. Native YTM layout: Previous | Play/Pause | Next.
    const directionFromCoordinates = event => {
      if (!Number.isFinite(event?.clientX) || !Number.isFinite(event?.clientY)) return '';
      const bar = document.querySelector('ytmusic-player-bar');
      if (!bar) return '';
      const rect = bar.getBoundingClientRect();
      if (!rect.width || !rect.height) return '';
      if (event.clientY < rect.top || event.clientY > rect.bottom) return '';

      const x = event.clientX - rect.left;
      // Small conservative zones around the visible Previous/Next icons.
      if (x >= 0 && x <= 38) return 'previous';
      if (x >= 88 && x <= 142) return 'next';
      return '';
    };

    const transportDirection = event => {
      const path = typeof event?.composedPath === 'function' ? event.composedPath() : [event?.target];
      for (const node of path || []) {
        const direction = directionFromElement(node);
        if (direction) return direction;
      }

      // Walk normal parents and shadow hosts in case composedPath was retargeted.
      let node = event?.target || null;
      for (let depth = 0; node && depth < 12; depth++) {
        const direction = directionFromElement(node);
        if (direction) return direction;
        node = node.parentNode || node.host || null;
      }

      return directionFromCoordinates(event);
    };

    const executeTransport = (direction, event, source = 'native') => {
      if (!trueShuffleActive() || !direction) return false;

      if (event) {
        try { event.preventDefault?.(); } catch {}
        try { event.stopPropagation?.(); } catch {}
        try { event.stopImmediatePropagation?.(); } catch {}
      }

      const now = Date.now();
      lastTransportHint = direction;
      lastTransportHintAt = now;

      // pointerdown/mousedown/mouseup/click can all represent one physical press.
      if (direction === lastTransportAction && now - lastTransportActionAt < 650) return true;
      lastTransportAction = direction;
      lastTransportActionAt = now;

      state.status = `True Shuffle captured native ${direction === 'next' ? 'Next' : 'Previous'} (${source}).`;
      if (state.open) renderPanel();

      if (direction === 'next') nextTrueTrack();
      else previousTrueTrack();
      return true;
    };

    const handleTransport = event => {
      if (!trueShuffleActive()) return;
      const direction = transportDirection(event);
      if (direction) executeTransport(direction, event, 'capture');
    };

    // Capture at every useful level. YouTube occasionally rebuilds / retargets
    // the player controls, and Tampermonkey's isolated world can see a different
    // wrapper at different phases.
    for (const type of ['pointerdown','mousedown','pointerup','mouseup','click']) {
      window.addEventListener(type, handleTransport, true);
      document.addEventListener(type, handleTransport, true);
      document.documentElement?.addEventListener?.(type, handleTransport, true);
      try {
        const uw = typeof unsafeWindow !== 'undefined' ? unsafeWindow : null;
        if (uw && uw !== window) uw.addEventListener(type, handleTransport, true);
      } catch {}
    }

    const collectDeep = root => {
      const out = [];
      const seen = new Set();
      const visit = node => {
        if (!node || seen.has(node)) return;
        seen.add(node);

        if (isElementLike(node)) {
          out.push(node);
          try {
            const shadow = node.shadowRoot;
            if (shadow && !visitedShadowRoots.has(shadow)) {
              visitedShadowRoots.add(shadow);
            }
            if (shadow) visit(shadow);
          } catch {}
        }

        let children = [];
        try { children = node.querySelectorAll ? [...node.querySelectorAll('*')] : []; } catch {}
        for (const child of children) {
          if (!seen.has(child)) {
            if (isElementLike(child)) out.push(child);
            seen.add(child);
            try {
              if (child.shadowRoot) visit(child.shadowRoot);
            } catch {}
          }
        }
      };
      visit(root);
      return out;
    };

    const bindOne = (el, forcedDirection = '') => {
      if (!isElementLike(el) || directlyBoundControls.has(el)) return;
      const direction = forcedDirection || directionFromElement(el);
      if (!direction) return;

      directlyBoundControls.add(el);
      const direct = event => executeTransport(direction, event, 'direct button');
      for (const type of ['pointerdown','mousedown','pointerup','mouseup','click']) {
        try { el.addEventListener(type, direct, true); } catch {}
      }
    };

    // Bind the exact transport elements, including open shadow roots and Polymer
    // field references. This is much more specific than the v4.1.8 light-DOM scan.
    const bindNativeTransportButtons = () => {
      const bars = [
        document.querySelector('ytmusic-player-bar'),
        document.querySelector('#player-bar'),
        document.querySelector('[class*="player-bar"]')
      ].filter(Boolean);

      for (const bar of bars) {
        for (const el of collectDeep(bar)) bindOne(el);

        // Polymer/ShadyDOM versions have used several field/property names.
        const pools = [bar, bar.$, bar.__data, bar.__dataHost].filter(Boolean);
        for (const pool of pools) {
          const nextNames = ['nextButton','nextButton_','next','next_','nextSongButton','nextTrackButton'];
          const prevNames = ['previousButton','previousButton_','prevButton','prevButton_','previous','previous_','previousSongButton','previousTrackButton'];
          for (const name of nextNames) {
            try { bindOne(pool[name], 'next'); } catch {}
          }
          for (const name of prevNames) {
            try { bindOne(pool[name], 'previous'); } catch {}
          }
        }
      }

      // Some YTM builds place transport buttons outside the custom player-bar
      // host. Search the bottom player region as a fallback.
      const all = document.querySelectorAll(
        '#next-button,#previous-button,.next-button,.previous-button,' +
        '[data-id="next-button"],[data-id="previous-button"],' +
        '[aria-label^="Next" i],[aria-label^="Previous" i],' +
        '[title^="Next" i],[title^="Previous" i]'
      );
      for (const el of all) bindOne(el);
    };
    bindNativeTransportButtons();
    ensureTransportOverlays();

    document.addEventListener('keydown', event => {
      if (!trueShuffleActive() || event.defaultPrevented) return;
      const tag = event.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || event.target?.isContentEditable) return;
      if (event.shiftKey && !event.ctrlKey && !event.altKey && event.key.toLowerCase() === 'n') {
        executeTransport('next', event, 'Shift+N');
      }
    }, true);

    const bindMedia = () => {
      document.querySelectorAll('video,audio').forEach(media => {
        if (media.dataset.ytmtkTsBound === '1') return;
        media.dataset.ytmtkTsBound = '1';
        media.addEventListener('ended', event => {
          if (!trueShuffleActive()) return;
          try { event.preventDefault?.(); } catch {}
          try { event.stopPropagation?.(); } catch {}
          try { event.stopImmediatePropagation?.(); } catch {}
          lastTransportHint = 'next';
          lastTransportHintAt = Date.now();
          nextTrueTrack();
        }, true);
      });
    };
    bindMedia();

    new MutationObserver(() => {
      bindMedia();
      bindNativeTransportButtons();
      ensureTransportOverlays();
    }).observe(document.documentElement, { childList: true, subtree: true });

    // Playback reconciliation:
    // 1) While Toolkit is still trying to reach a newly requested pass entry,
    //    correct YouTube back to that exact video.
    // 2) Once the expected pass entry has actually been observed playing, any
    //    later native jump means transport/autoplay happened. Advance the saved
    //    True Shuffle index instead of restoring the old row. This makes native
    //    Next work even if YTM hides the button inside a closed component.
    setInterval(() => {
      bindNativeTransportButtons();
      ensureTransportOverlays();
      if (!trueShuffleActive()) {
        verifiedExpectedId = '';
        verifiedExpectedAt = 0;
        lastObservedActualId = actualPlayerVideoId() || '';
        return;
      }

      const expected = state.shuffled[state.index];
      const actual = actualPlayerVideoId();
      if (!expected?.videoId || !actual) return;

      if (actual === expected.videoId) {
        verifiedExpectedId = expected.videoId;
        verifiedExpectedAt = Date.now();
        lastObservedActualId = actual;
        return;
      }

      const now = Date.now();
      if (actual === lastObservedActualId && now - lastGuardActionAt < 650) return;
      const previousActual = lastObservedActualId;
      lastObservedActualId = actual;

      // If this row was genuinely playing and YTM then switched away from it,
      // interpret that as transport/autoplay. Prefer an explicit captured hint;
      // otherwise a native unexpected advance defaults to Next.
      if (verifiedExpectedId === expected.videoId && verifiedExpectedAt > 0) {
        if (now - lastGuardActionAt < 550) return;
        lastGuardActionAt = now;

        const hinted = now - lastTransportHintAt < 1600 ? lastTransportHint : '';
        verifiedExpectedId = '';
        verifiedExpectedAt = 0;

        state.status = hinted === 'previous'
          ? `Native Previous changed playback (${previousActual || expected.videoId} → ${actual}). Following True Shuffle backward.`
          : `Native/automatic advance changed playback (${previousActual || expected.videoId} → ${actual}). Following True Shuffle forward.`;
        saveSession();
        if (state.open) renderPanel();

        if (hinted === 'previous') previousTrueTrack();
        else nextTrueTrack();
        return;
      }

      // We have not yet seen the requested pass row become current, so this is
      // still a failed handoff rather than a user transport action.
      if (now - lastGuardActionAt < 900) return;
      lastGuardActionAt = now;
      state.status = `Waiting for True Shuffle #${state.index + 1}; YouTube is on ${actual}. Forcing ${expected.title || expected.videoId}.`;
      saveSession();
      if (state.open) renderPanel();

      if (!tryDirectPlayerLoad(expected)) {
        navigateToTrack(expected, { hard: true });
      }
    }, 250);
  }

  function installStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      #${LEGACY_ROOT_ID}{display:none!important}

      #${PLAYER_BUTTON_ID}{
        appearance:none;border:0;background:transparent;color:rgba(255,255,255,.78);
        width:40px;height:40px;padding:8px;border-radius:999px;display:inline-flex;
        align-items:center;justify-content:center;cursor:pointer;flex:0 0 auto;
        margin:0 1px;transition:background .12s ease,color .12s ease,transform .12s ease
      }
      #${PLAYER_BUTTON_ID}:hover,#${PLAYER_BUTTON_ID}[data-open="1"]{background:rgba(255,255,255,.09);color:#fff}
      #${PLAYER_BUTTON_ID}[data-active="1"]{color:#ff1744}
      #${PLAYER_BUTTON_ID}:active{transform:scale(.94)}
      #${PLAYER_BUTTON_ID} svg{display:block;width:24px;height:24px;overflow:visible}
      #${PLAYER_BUTTON_ID} .ts41-main{fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
      #${PLAYER_BUTTON_ID} .ts41-star{fill:currentColor;stroke:none}

      #${PANEL_ID}{
        position:fixed;right:18px;bottom:92px;width:min(760px,calc(100vw - 36px));
        height:min(690px,calc(100vh - 116px));z-index:2147483647;
        background:rgba(24,24,26,.985);color:#f3f3f3;border:1px solid rgba(255,255,255,.14);
        border-radius:16px;box-shadow:0 18px 60px rgba(0,0,0,.6);
        display:flex;flex-direction:column;overflow:hidden;backdrop-filter:blur(18px);
        font-family:Roboto,Arial,sans-serif
      }
      #${PANEL_ID}[hidden]{display:none!important}
      #${PANEL_ID} .ts-head{display:flex;align-items:center;gap:10px;padding:11px 12px;border-bottom:1px solid rgba(255,255,255,.09);cursor:move;user-select:none;touch-action:none}
      #${PANEL_ID} .ts-title{font-weight:700;font-size:14px;flex:1}
      #${PANEL_ID} .ts-sub{font-size:10px;color:rgba(255,255,255,.48);font-weight:400;margin-top:2px}
      #${PANEL_ID} button{font:inherit}
      #${PANEL_ID} .ts-x{width:30px;height:30px;border:0;border-radius:999px;background:transparent;color:#ddd;font-size:20px;cursor:pointer}
      #${PANEL_ID} .ts-x:hover{background:rgba(255,255,255,.08)}
      #${PANEL_ID} .ts-source{padding:10px 12px;border-bottom:1px solid rgba(255,255,255,.07);display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:7px;align-items:center}
      #${PANEL_ID} .ts-source-label{grid-column:1/-1;font-size:10px;color:rgba(255,255,255,.52)}
      #${PANEL_ID} .ts-source input,#${PANEL_ID} .ts-source select{min-width:0;border:1px solid rgba(255,255,255,.14);border-radius:9px;background:rgba(0,0,0,.28);color:#fff;padding:8px 10px;font:inherit;outline:none}
      #${PANEL_ID} .ts-source select{grid-column:1/-1}
      #${PANEL_ID} .ts-source .ts-btn{white-space:nowrap}
      #${PANEL_ID} .ts-toolbar{display:flex;gap:7px;flex-wrap:wrap;padding:10px 12px;border-bottom:1px solid rgba(255,255,255,.07)}
      #${PANEL_ID} .ts-btn{border:1px solid rgba(255,255,255,.14);border-radius:9px;background:rgba(255,255,255,.07);color:#fff;padding:8px 10px;cursor:pointer;font-size:12px}
      #${PANEL_ID} .ts-btn:hover{background:rgba(255,255,255,.12)}
      #${PANEL_ID} .ts-btn.primary{background:#ff1744;border-color:#ff365e;font-weight:700}
      #${PANEL_ID} .ts-btn:disabled{opacity:.45;cursor:default}
      #${PANEL_ID} .ts-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;padding:10px 12px}
      #${PANEL_ID} .ts-stat{background:rgba(255,255,255,.045);border-radius:9px;padding:8px}
      #${PANEL_ID} .ts-stat b{display:block;font-size:15px}
      #${PANEL_ID} .ts-stat span{font-size:9px;color:rgba(255,255,255,.5)}
      #${PANEL_ID} .ts-status{padding:0 12px 9px;font-size:11px;color:rgba(255,255,255,.68)}
      #${PANEL_ID} .ts-note{padding:0 12px 9px;font-size:10px;color:rgba(255,255,255,.44)}
      #${PANEL_ID} .ts-search{margin:0 12px 9px;padding:8px 10px;border-radius:9px;border:1px solid rgba(255,255,255,.12);background:rgba(0,0,0,.25);color:#fff;outline:none}
      #${PANEL_ID} .ts-list{flex:1;overflow:auto;border-top:1px solid rgba(255,255,255,.06)}
      #${PANEL_ID} .ts-row{display:grid;grid-template-columns:88px minmax(0,1fr) 120px;gap:8px;align-items:center;padding:7px 12px;border-bottom:1px solid rgba(255,255,255,.045)}
      #${PANEL_ID} .ts-row.clickable{cursor:pointer}
      #${PANEL_ID} .ts-row.clickable:hover{background:rgba(255,255,255,.06)}
      #${PANEL_ID} .ts-row.now{background:rgba(255,23,68,.13)}
      #${PANEL_ID} .ts-num{font-size:10px;color:rgba(255,255,255,.43)}
      #${PANEL_ID} .ts-name{min-width:0}
      #${PANEL_ID} .ts-name strong,#${PANEL_ID} .ts-name span{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      #${PANEL_ID} .ts-name strong{font-size:12px}
      #${PANEL_ID} .ts-name span{font-size:10px;color:rgba(255,255,255,.5);margin-top:2px}
      #${PANEL_ID} .ts-dur{text-align:right;font-size:10px;color:rgba(255,255,255,.45)}
      #${PANEL_ID} .ts-foot{padding:7px 12px;border-top:1px solid rgba(255,255,255,.07);font-size:9px;color:rgba(255,255,255,.35);text-align:right}
      @media(max-width:700px){
        #${PANEL_ID} .ts-stats{grid-template-columns:repeat(2,1fr)}
        #${PANEL_ID} .ts-row{grid-template-columns:44px minmax(0,1fr) 54px}
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  function make(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function filteredTracks() {
    const source = state.shuffled.length ? state.shuffled : state.tracks;
    const q = state.search.trim().toLowerCase();
    if (!q) return source.map((track, index) => ({ track, index }));
    return source.map((track, index) => ({ track, index })).filter(({track}) =>
      `${track.title} ${track.artist}`.toLowerCase().includes(q));
  }

  function hardClosePanel() {
    state.open = false;
    const panel = document.getElementById(PANEL_ID);
    if (panel) {
      panel.style.removeProperty('display');
      panel.style.removeProperty('visibility');
      panel.style.removeProperty('opacity');
      panel.hidden = true;
      panel.setAttribute('hidden', '');
    }
    updatePlayerButton();
  }

  function renderPanel() {
    const panel = document.getElementById(PANEL_ID);
    if (!panel) return;
    updatePlayerButton();
    if (!state.open) {
      panel.style.removeProperty('display');
      panel.style.removeProperty('visibility');
      panel.style.removeProperty('opacity');
      panel.hidden = true;
      panel.setAttribute('hidden', '');
      return;
    }
    panel.hidden = false;
    panel.removeAttribute('hidden');

    panel.replaceChildren();
    const head = make('div', 'ts-head');
    const title = make('div', 'ts-title');
    title.append(make('div', '', trueShuffleActive() ? 'True Shuffle — ACTIVE' : (state.active ? 'True Shuffle — reconnecting' : 'True Shuffle')));
    title.append(make('div', 'ts-sub', state.playlistTitle || (state.playlistId ? `Playlist ${state.playlistId}` : 'Choose Current or paste a playlist URL/ID, then press Start True Shuffle')));
    const close = make('button', 'ts-x', '×');
    close.type = 'button';
    close.title = 'Close True Shuffle controls';
    close.addEventListener('pointerdown', event => {
      event.preventDefault();
      event.stopPropagation();
      hardClosePanel();
    });
    head.append(title, close);
    panel.append(head);
    installDrag(head, panel);

    const source = make('div', 'ts-source');
    const nativeId = new URLSearchParams(location.search).get('ytmtk_playlist') || playlistIdFromUrl() || '';
    const sourceLabel = state.targetPlaylistId
      ? `Playlist Source: specific playlist • ${state.targetPlaylistId}`
      : (nativeId ? `Playlist Source: current playlist • ${nativeId}` : 'Playlist Source: current playlist • none open');
    source.append(make('div', 'ts-source-label', sourceLabel));

    const targetInput = make('input', 'ts-source-input');
    targetInput.type = 'text';
    targetInput.placeholder = 'Paste YouTube Music playlist URL or playlist ID';
    targetInput.value = state.targetInput || state.targetPlaylistId || '';
    targetInput.addEventListener('input', () => { state.targetInput = targetInput.value; });
    targetInput.addEventListener('keydown', event => {
      if (event.key === 'Enter') {
        event.preventDefault();
        selectTargetPlaylist(targetInput.value);
      }
    });

    const setTarget = make('button', 'ts-btn', 'Use This Playlist');
    setTarget.type = 'button';
    setTarget.onclick = () => selectTargetPlaylist(targetInput.value);

    const useCurrent = make('button', 'ts-btn', 'Use Current');
    useCurrent.type = 'button';
    useCurrent.onclick = useCurrentPlaylistTarget;

    source.append(targetInput, setTarget, useCurrent);

    const recents = recentTargets();
    if (recents.length) {
      const recent = make('select', 'ts-source-recent');
      recent.append(new Option('Recent playlist targets…', ''));
      for (const item of recents) {
        recent.append(new Option(item.title ? `${item.title} — ${item.id}` : item.id, item.id));
      }
      recent.onchange = () => {
        if (!recent.value) return;
        const selected = recents.find(x => x.id === recent.value);
        selectTargetPlaylist(recent.value, selected?.title || '');
      };
      source.append(recent);
    }
    panel.append(source);

    const toolbar = make('div', 'ts-toolbar');

    const start = make('button', 'ts-btn primary', state.busy ? 'Loading Playlist…' : 'Start True Shuffle');
    start.disabled = state.busy;
    start.title = 'Load the selected playlist source if needed, create a fresh random pass, and start playing.';
    start.onclick = startTrueShuffle;

    const newOrder = make('button', 'ts-btn', 'New Random Order');
    newOrder.disabled = state.busy || !verifiedPlaylistLoaded();
    newOrder.title = 'Throw away the current order and create a completely new random pass.';
    newOrder.onclick = () => reshuffle(true);

    const resume = make('button', 'ts-btn', 'Resume');
    resume.disabled = state.busy || !state.shuffled.length;
    resume.onclick = () => playIndex(Math.max(0, state.index));

    const refresh = make('button', 'ts-btn', 'Refresh Playlist');
    refresh.disabled = state.busy || !desiredPlaylistId();
    refresh.title = 'Reload the selected playlist directly from YouTube and verify every entry before shuffling.';
    refresh.onclick = scrapePlaylist;

    const stop = make('button', 'ts-btn', 'Stop');
    stop.disabled = !state.active;
    stop.onclick = stopTrueShuffle;

    const cancel = make('button', 'ts-btn', 'Cancel Load');
    cancel.hidden = !state.busy;
    cancel.disabled = !state.busy;
    cancel.onclick = () => { state.abortScrape = true; state.status = 'Cancelling…'; renderPanel(); };

    toolbar.append(start, newOrder, resume, refresh, stop, cancel);
    panel.append(toolbar);

    const stats = make('div', 'ts-stats');
    const stat = (n, label) => {
      const d = make('div', 'ts-stat');
      d.append(make('b', '', String(n)), make('span', '', label));
      return d;
    };
    const scanValue = state.expectedCount
      ? `${state.scannedEntries.toLocaleString()}/${state.expectedCount.toLocaleString()}`
      : (state.scannedEntries ? state.scannedEntries.toLocaleString() : '—');
    stats.append(
      stat(state.tracks.length.toLocaleString(), 'UNIQUE SONGS'),
      stat(scanValue, state.loadSettled ? 'PLAYLIST SCAN ✓' : 'PLAYLIST SCAN'),
      stat(state.shuffled.length && state.index >= 0 ? Math.max(0, state.shuffled.length - state.index - 1).toLocaleString() : '—', 'LEFT THIS PASS'),
      stat(state.shuffled.length && state.index >= 0 ? `${state.index + 1}/${state.shuffled.length}` : '—', 'POSITION')
    );
    panel.append(stats);

    panel.append(make('div', 'ts-status', state.status));
    panel.append(make(
      'div',
      'ts-note',
      'Every returned unique playable song gets exactly one slot per pass. Listening history, recent additions, and playlist position have zero weight. YouTube\'s Up Next panel may still show its native mix; True Shuffle controls Next and track-end while ACTIVE.'
    ));

    const search = make('input', 'ts-search');
    search.type = 'search';
    search.placeholder = 'Search loaded tracks…';
    search.value = state.search;
    search.oninput = () => { state.search = search.value; renderTrackList(panel); };
    panel.append(search);

    const list = make('div', 'ts-list');
    list.id = `${PANEL_ID}-list`;
    panel.append(list);
    renderTrackList(panel);

    const scanText = state.scannedEntries ? ` • scanned positions ${state.scannedEntries.toLocaleString()}` : '';
    panel.append(make(
      'div',
      'ts-foot',
      `Toolkit v4.2.0.1 • True Shuffle ${state.passId ? `pass ${state.passId.slice(-8)} • ` : ''}crypto-random Fisher–Yates • no-repeat pass${scanText}`
    ));
  }

  function renderTrackList(panel) {
    const list = panel.querySelector('.ts-list');
    if (!list) return;
    list.replaceChildren();
    const entries = filteredTracks();
    if (!entries.length) {
      list.append(make('div', 'ts-status', state.tracks.length ? 'No matching tracks.' : 'No playlist loaded yet.'));
      return;
    }
    const currentId = currentVideoId();
    const frag = document.createDocumentFragment();
    for (const {track, index} of entries) {
      const row = make('div', `ts-row${state.shuffled.length ? ' clickable' : ''}${state.shuffled.length && index === state.index ? ' now' : ''}`);
      const num = make('div', 'ts-num', state.shuffled.length ? `#${index + 1}  • src ${track.sourceIndex || '?'}` : `src ${track.sourceIndex || index + 1}`);
      const name = make('div', 'ts-name');
      name.append(make('strong', '', track.title || track.videoId), make('span', '', track.artist || ''));
      const dur = make('div', 'ts-dur', track.duration || (track.videoId === currentId ? 'PLAYING' : ''));
      row.append(num, name, dur);
      if (state.shuffled.length) {
        row.onclick = () => playIndex(index);
      }
      frag.append(row);
    }
    list.append(frag);
  }

  function installDrag(handle, panel) {
    if (handle.dataset.dragBound === '1') return;
    handle.dataset.dragBound = '1';
    handle.addEventListener('pointerdown', event => {
      if (event.button !== 0 || event.target.closest('button')) return;
      const rect = panel.getBoundingClientRect();
      const sx = event.clientX, sy = event.clientY, sl = rect.left, st = rect.top;
      panel.setPointerCapture?.(event.pointerId);
      const move = e => {
        const left = Math.max(4, Math.min(window.innerWidth - panel.offsetWidth - 4, sl + e.clientX - sx));
        const top = Math.max(4, Math.min(window.innerHeight - panel.offsetHeight - 4, st + e.clientY - sy));
        panel.style.left = `${left}px`; panel.style.top = `${top}px`; panel.style.right = 'auto'; panel.style.bottom = 'auto';
      };
      const up = () => {
        window.removeEventListener('pointermove', move, true); window.removeEventListener('pointerup', up, true);
        try { localStorage.setItem(POS_KEY, JSON.stringify({left:panel.getBoundingClientRect().left,top:panel.getBoundingClientRect().top})); } catch {}
      };
      window.addEventListener('pointermove', move, true); window.addEventListener('pointerup', up, true);
    });
  }

  function clampPanelPosition(panel, left, top) {
    const margin = 8;
    const width = panel.offsetWidth || 760;
    const height = panel.offsetHeight || 690;
    return {
      left: Math.max(margin, Math.min(Number(left) || margin, window.innerWidth - width - margin)),
      top: Math.max(margin, Math.min(Number(top) || margin, window.innerHeight - height - margin))
    };
  }

  function restorePanelPos(panel) {
    try {
      const pos = JSON.parse(localStorage.getItem(POS_KEY) || 'null');
      if (Number.isFinite(pos?.left) && Number.isFinite(pos?.top)) {
        const clamped = clampPanelPosition(panel, pos.left, pos.top);
        panel.style.left = `${Math.round(clamped.left)}px`;
        panel.style.top = `${Math.round(clamped.top)}px`;
        panel.style.right = 'auto';
        panel.style.bottom = 'auto';
      }
    } catch {}
  }

  function resetPanelPosition() {
    try { localStorage.removeItem(POS_KEY); } catch {}
    const panel = document.getElementById(PANEL_ID);
    if (!panel) return;
    panel.style.left = '';
    panel.style.top = '';
    panel.style.right = '18px';
    panel.style.bottom = '92px';
  }

  function playerButtonSvg() {
    return `
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path class="ts41-main" d="M3.5 7h2.8c2.7 0 3.8 1.5 5 3.3l1.6 2.4c1.2 1.8 2.3 3.3 5.2 3.3H21"/>
        <path class="ts41-main" d="M18.2 13.1 21 16l-2.8 2.9"/>
        <path class="ts41-main" d="M3.5 17h2.8c2.2 0 3.4-1.1 4.6-2.9"/>
        <path class="ts41-main" d="M14 8.1C15 7.4 16.2 7 18.1 7H21"/>
        <path class="ts41-main" d="M18.2 4.1 21 7l-2.8 2.9"/>
        <path class="ts41-star" d="M7.2 1.8 7.8 3.4 9.4 4 7.8 4.6 7.2 6.2 6.6 4.6 5 4 6.6 3.4Z"/>
      </svg>`;
  }

  function controlLabel(control) {
    return [
      control?.getAttribute?.('aria-label'),
      control?.getAttribute?.('title'),
      control?.textContent
    ].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  }

  function findNativeShuffleControl() {
    const bar = document.querySelector('ytmusic-player-bar');
    if (!bar) return null;
    const candidates = [...bar.querySelectorAll(
      'button, [role="button"], tp-yt-paper-icon-button, yt-icon-button'
    )];

    return candidates.find(control =>
      control.id !== PLAYER_BUTTON_ID &&
      !control.closest?.(`#${PLAYER_BUTTON_ID}`) &&
      /\bshuffle\b/i.test(controlLabel(control)) &&
      !/\btrue shuffle\b/i.test(controlLabel(control))
    ) || null;
  }

  function updatePlayerButton() {
    const button = document.getElementById(PLAYER_BUTTON_ID);
    if (!button) return;
    button.dataset.active = trueShuffleActive() ? '1' : '0';
    button.dataset.open = state.open ? '1' : '0';

    const pos = state.shuffled.length && state.index >= 0
      ? ` • ${state.index + 1}/${state.shuffled.length}`
      : '';

    button.title = trueShuffleActive()
      ? `True Shuffle ACTIVE${pos} — click to open`
      : 'True Shuffle — click to open';
    button.setAttribute('aria-label', button.title);
    button.setAttribute('aria-pressed', trueShuffleActive() ? 'true' : 'false');
  }

  function ensurePlayerButton() {
    if (!document.body) return;
    let button = document.getElementById(PLAYER_BUTTON_ID);

    if (!button) {
      button = document.createElement('button');
      button.id = PLAYER_BUTTON_ID;
      button.type = 'button';
      button.innerHTML = playerButtonSvg();
      button.addEventListener('click', event => {
        event.preventDefault();
        event.stopPropagation();
        if (state.open) hardClosePanel();
        else forceOpenPanel();
      });
    }

    const nativeShuffle = findNativeShuffleControl();
    if (nativeShuffle?.parentElement) {
      if (button.parentElement !== nativeShuffle.parentElement || nativeShuffle.nextElementSibling !== button) {
        nativeShuffle.insertAdjacentElement('afterend', button);
      }
    } else {
      const right = document.querySelector('ytmusic-player-bar #right-controls, ytmusic-player-bar .right-controls');
      if (right && button.parentElement !== right) right.append(button);
    }

    updatePlayerButton();
  }

  function ensureGui() {
    installStyle();
    let panel = document.getElementById(PANEL_ID);
    if (!panel) {
      panel = document.createElement('div');
      panel.id = PANEL_ID;
      panel.hidden = true;
      document.body.append(panel);
      restorePanelPos(panel);
    }
    ensurePlayerButton();
    renderPanel();
  }

  function desiredPlaylistId() {
    if (state.targetPlaylistId) return state.targetPlaylistId;

    const custom = new URLSearchParams(location.search).get('ytmtk_playlist') || '';
    if (custom) return custom;

    // When a True Shuffle pass is active, YouTube can rewrite `list=` to an
    // RD... mix. Prefer our persisted active source before trusting that native
    // list value, otherwise navigation can accidentally replace the real source.
    try {
      const activeId = localStorage.getItem(ACTIVE_KEY) || '';
      if (activeId) {
        const raw = localStorage.getItem(storageKey(activeId));
        const saved = raw ? JSON.parse(raw) : null;
        if (saved?.active === true && Array.isArray(saved?.shuffled) && saved.shuffled.length) {
          return activeId;
        }
      }
    } catch {}

    const native = playlistIdFromUrl();
    if (native) return native;

    try { return localStorage.getItem(ACTIVE_KEY) || ''; } catch { return ''; }
  }

  function syncForCurrentLocation() {
    const id = desiredPlaylistId();
    if (id && id !== state.playlistId) {
      resetForPlaylist(id);
    } else if (id && !state.active) {
      // Never let an unsolicited YouTube Mix navigation jump our pass index.
      // Active passes advance only through playIndex/Next/Previous/song-end.
      syncIndexToCurrentVideo();
    }
  }

  async function startTrueShuffle() {
    const targetPlaylistId = desiredPlaylistId();
    if (state.busy) return;

    state.status = 'Starting True Shuffle…';
    renderPanel();
    await sleep(0);

    if (targetPlaylistId && targetPlaylistId !== state.playlistId) {
      resetForPlaylist(targetPlaylistId);
    }

    const verifiedLoaded = verifiedPlaylistLoaded();
    if (!verifiedLoaded) {
      if (!targetPlaylistId) {
        state.status = state.shuffled.length
          ? 'A saved pass exists. Press Resume.'
          : 'Choose a playlist source above, then press Start True Shuffle.';
        renderPanel();
        return;
      }

      const loaded = await scrapePlaylist();
      if (!loaded || !state.tracks.length) return;
    }

    reshuffle(true);
  }

  function onNavigation() {
    syncForCurrentLocation();
    ensureGui();
  }

  function summaryText() {
    if (state.busy) return 'Loading full playlist…';
    if (trueShuffleActive()) {
      const pos = state.index >= 0 ? `${state.index + 1}/${state.shuffled.length}` : '';
      return `Active${pos ? ` • ${pos}` : ''}`;
    }
    if (state.shuffled.length) return `${state.shuffled.length.toLocaleString()} songs • saved pass`;
    if (state.tracks.length && state.loadSettled) return `${state.tracks.length.toLocaleString()} songs • playlist verified`;
    if (state.tracks.length) return `${state.tracks.length.toLocaleString()} songs • load NOT verified`;
    return state.targetPlaylistId ? `Target: ${state.targetPlaylistId}` : 'Full-playlist randomizer • choose current or specific playlist';
  }

  function forceOpenPanel() {
    try {
      syncForCurrentLocation();
      state.open = true;
      installStyle();

      let panel = document.getElementById(PANEL_ID);
      if (!panel) {
        panel = document.createElement('div');
        panel.id = PANEL_ID;
        document.body.append(panel);
      } else if (panel.parentElement !== document.body) {
        document.body.append(panel);
      }

      // Make the panel visible before rendering. Do not rely on the hidden
      // property alone; YouTube/Tampermonkey updates can leave stale inline or
      // inherited display state behind after a userscript upgrade.
      panel.hidden = false;
      panel.removeAttribute('hidden');
      panel.style.setProperty('display', 'flex', 'important');
      panel.style.setProperty('visibility', 'visible', 'important');
      panel.style.setProperty('opacity', '1', 'important');
      panel.style.setProperty('position', 'fixed', 'important');
      panel.style.setProperty('z-index', '2147483647', 'important');

      // Restore the saved location only after the element is visible. A hidden
      // panel reports zero dimensions and can be incorrectly clamped offscreen.
      restorePanelPos(panel);

      try {
        renderPanel();
      } catch (renderError) {
        // Never fail silently again. If the full renderer hits a YouTube DOM
        // change, show a visible diagnostic shell rather than making the click
        // appear to do nothing.
        console.error('[YouTube Music Toolkit] True Shuffle render failed:', renderError);
        panel.replaceChildren();
        const fallback = document.createElement('div');
        fallback.style.cssText = 'padding:18px;font:13px/1.45 Roboto,Arial,sans-serif;color:#fff;background:#18181a;min-width:420px;min-height:180px;box-sizing:border-box';
        const h = document.createElement('div');
        h.textContent = 'True Shuffle — panel error';
        h.style.cssText = 'font-weight:700;font-size:15px;margin-bottom:10px';
        const p = document.createElement('div');
        p.textContent = String(renderError?.message || renderError);
        p.style.cssText = 'color:#ff9cab;white-space:pre-wrap';
        fallback.append(h, p);
        panel.append(fallback);
        state.status = `True Shuffle panel error: ${renderError?.message || renderError}`;
      }

      // Force a sane on-screen position after layout. This deliberately ignores
      // a bad saved position rather than leaving the panel technically open but
      // invisible outside the viewport.
      requestAnimationFrame(() => {
        const current = document.getElementById(PANEL_ID);
        if (!current) return;
        if (!state.open) {
          hardClosePanel();
          return;
        }
        current.hidden = false;
        current.removeAttribute('hidden');
        current.style.setProperty('display', 'flex', 'important');
        current.style.setProperty('visibility', 'visible', 'important');
        current.style.setProperty('opacity', '1', 'important');
        current.style.setProperty('z-index', '2147483647', 'important');

        const rect = current.getBoundingClientRect();
        const invalid = !Number.isFinite(rect.left) || !Number.isFinite(rect.top) || rect.width < 120 || rect.height < 120;
        const offscreen = rect.right < 8 || rect.bottom < 8 || rect.left > window.innerWidth - 8 || rect.top > window.innerHeight - 8;
        if (invalid || offscreen) {
          try { localStorage.removeItem(POS_KEY); } catch {}
          current.style.left = 'auto';
          current.style.top = 'auto';
          current.style.right = '18px';
          current.style.bottom = '92px';
        }

        // Bring it to the end of body one more time so equal-z-index YouTube
        // overlays cannot paint over it.
        if (current.parentElement === document.body) document.body.append(current);
        current.focus?.({ preventScroll: true });
      });

      return true;
    } catch (err) {
      console.error('[YouTube Music Toolkit] True Shuffle panel open failed:', err);
      state.status = `True Shuffle window error: ${err?.message || err}`;
      try {
        window.alert(`True Shuffle window error:\n${err?.message || err}`);
      } catch {}
      return false;
    }
  }

  function openPanel() {
    return forceOpenPanel();
  }

  function togglePanel() {
    syncForCurrentLocation();
    ensureGui();
    if (!state.open) return forceOpenPanel();
    hardClosePanel();
    return true;
  }

  function resumeSavedPass() {
    if (!state.shuffled.length) {
      state.status = 'No saved True Shuffle pass is available yet.';
      renderPanel();
      return false;
    }
    playIndex(Math.max(0, state.index));
    return true;
  }

  function init() {
    if (state.initialized) return;
    state.initialized = true;
    state.targetPlaylistId = readTargetPlaylistId();
    state.targetInput = state.targetPlaylistId;

    deactivateLegacyAddonSessions();
    const id = desiredPlaylistId();
    if (id) {
      state.playlistId = id;
      loadSession(id);
    }

    ensureGui();
    installPlaybackHooks();

    window.addEventListener('yt-navigate-finish', () => setTimeout(onNavigation, 120), { passive: true });

    window.addEventListener('resize', () => {
      const panel = document.getElementById(PANEL_ID);
      if (panel && !panel.hidden && panel.style.left) {
        const rect = panel.getBoundingClientRect();
        const pos = clampPanelPosition(panel, rect.left, rect.top);
        panel.style.left = `${Math.round(pos.left)}px`;
        panel.style.top = `${Math.round(pos.top)}px`;
      }
      ensurePlayerButton();
    }, { passive: true });

    setInterval(() => {
      ensurePlayerButton();
      const legacyRoot = document.getElementById(LEGACY_ROOT_ID);
      if (legacyRoot) legacyRoot.style.setProperty('display', 'none', 'important');
    }, 1500);
  }

  function isActive() {
    return trueShuffleActive();
  }

  return {
    init,
    isActive,
    openPanel,
    forceOpenPanel,
    togglePanel,
    summaryText,
    resetPanelPosition,
    ensurePlayerButton,
    start: startTrueShuffle,
    resume: resumeSavedPass,
    stop: stopTrueShuffle
  };

  })();

  installStyle();
  applyVisualPrefs();

  function start() {
    createControls();
    TrueShuffle.init();
    focusCurrentQueueRow();
    observeRelevantChanges();
    installShuffleRefocus();
    installBetterShuffleGestures();
    installManualSkipTracking();
    installToolkitMenuEvents();

    setTimeout(() => {
      evaluateBetterShuffle();
    }, 700);

    /*
     * Lightweight fallback only:
     * - repairs the Toolkit button if YouTube rebuilds the player bar
     * - checks for the still-listening prompt
     *
     * Song/Video playback is left entirely to YouTube Music's native control.
     */
    setInterval(() => {
      createControls();
      evaluateBetterShuffle();
      focusCurrentQueueRow();

      if (antiPause) {
        handlePausePrompt(document);
      }
    }, 1500);

    window.addEventListener('yt-navigate-finish', () => {
      setTimeout(() => {
        createControls();
        TrueShuffle.ensurePlayerButton();
        evaluateBetterShuffle();
        focusCurrentQueueRow(false);
      }, 180);
    }, { passive: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();
