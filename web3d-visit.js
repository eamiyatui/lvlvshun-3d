(function (window) {
  'use strict';
  if (window.location.origin !== 'https://lls.shuoyue.cloud' ||
      !/^\/3d\//.test(window.location.pathname) || window.__lvlvshunWeb3dVisitV1) return;
  window.__lvlvshunWeb3dVisitV1 = true;
  const document = window.document;
  const navigator = window.navigator || {};
  const ID_KEY = 'lvlvshun.web3d.visitor_id.v1';
  const ENABLED_KEY = 'lvlvshun.web3d.visit_stats_enabled.v1';
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const privateMode = navigator.globalPrivacyControl === true ||
    [navigator.doNotTrack, navigator.msDoNotTrack, window.doNotTrack].some(value => String(value) === '1');
  let enabled = true;
  let storageAvailable = true;
  let attempted = false;
  let transientVisitor = null;
  try { enabled = window.localStorage.getItem(ENABLED_KEY) !== '0'; }
  catch (_) { storageAvailable = false; }

  function randomId() {
    const crypto = window.crypto;
    if (crypto && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    if (!crypto || typeof crypto.getRandomValues !== 'function') throw new Error('UUID unavailable');
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    const hex = Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
  }
  function visitorId() {
    if (transientVisitor) return transientVisitor;
    try {
      const stored = window.localStorage.getItem(ID_KEY);
      if (UUID.test(stored || '')) return (transientVisitor = stored);
    } catch (_) { storageAvailable = false; }
    const id = randomId();
    if (!UUID.test(id)) throw new Error('Invalid UUID');
    transientVisitor = id;
    try { window.localStorage.setItem(ID_KEY, id); }
    catch (_) { storageAvailable = false; }
    return id;
  }
  function deviceCategory() {
    // User-agent data stays inside this function; only coarse enums leave it.
    const ua = String(navigator.userAgent || '');
    const platform = String(navigator.userAgentData?.platform || navigator.platform || '');
    const ipad = /iPad/i.test(ua) || (/Mac/i.test(platform + ' ' + ua) && navigator.maxTouchPoints > 1);
    let os = 'Unknown';
    if (ipad || /iPhone|iPod|iOS/i.test(ua + ' ' + platform)) os = 'iOS';
    else if (/Android/i.test(ua + ' ' + platform)) os = 'Android';
    else if (/Windows|Win32|Win64/i.test(ua + ' ' + platform)) os = 'Windows';
    else if (/Macintosh|Mac OS|macOS|MacIntel/i.test(ua + ' ' + platform)) os = 'macOS';
    else if (/CrOS/i.test(ua + ' ' + platform)) os = 'Other';
    else if (/Linux|X11/i.test(ua + ' ' + platform)) os = 'Linux';
    else if (ua || platform) os = 'Other';
    let device = 'unknown';
    if (ipad || /Tablet|Silk\//i.test(ua) || (os === 'Android' && !/Mobile/i.test(ua) && navigator.userAgentData?.mobile !== true)) device = 'tablet';
    else if (navigator.userAgentData?.mobile === true || /Mobi|iPhone|iPod/i.test(ua)) device = 'mobile';
    else if (['Windows','macOS','Linux'].includes(os) || /CrOS/i.test(ua)) device = 'desktop';
    const brands = (navigator.userAgentData?.brands || []).map(item => String(item.brand || '')).join(' ');
    let browser = 'Unknown';
    if (/OPR\/|OPiOS\/|Opera/i.test(ua + ' ' + brands)) browser = 'Opera';
    else if (/Edg(?:e|A|iOS)?\/|Microsoft Edge/i.test(ua + ' ' + brands)) browser = 'Edge';
    else if (/Firefox\/|FxiOS\//i.test(ua)) browser = 'Firefox';
    else if (/Chrome\/|CriOS\/|Google Chrome/i.test(ua + ' ' + brands)) browser = 'Chrome';
    else if (/Safari\//i.test(ua)) browser = 'Safari';
    else if (ua || brands) browser = 'Other';
    return {device_type: device, os_family: os, browser_family: browser};
  }
  function sendOnce() {
    if (attempted || !enabled || privateMode) return;
    // A failed attempt is not retried automatically or by toggling this page.
    attempted = true;
    try {
      const payload = {schema_version: 1, event: 'pageview', visitor_id: visitorId(), event_id: randomId(), ...deviceCategory()};
      if (!UUID.test(payload.event_id)) return;
      const body = JSON.stringify(payload);
      // All permitted values are ASCII enums or UUIDs, so chars equal UTF-8 bytes.
      if (body.length > 1024) return;
      Promise.resolve(window.fetch('/official/api/v1/web3d-usage/visit', {
        method: 'POST', credentials: 'omit', mode: 'same-origin', redirect: 'error', keepalive: true,
        headers: {'Content-Type': 'application/json'}, body
      })).catch(() => {});
    } catch (_) { /* Statistics never interrupt the preview. */ }
  }
  function mount() {
    if (document.getElementById('web3d-visit-privacy')) return;
    const widget = document.createElement('details');
    widget.id = 'web3d-visit-privacy';
    const summary = document.createElement('summary');
    summary.textContent = '访问统计';
    const panel = document.createElement('div');
    panel.className = 'web3d-visit-panel';
    const intro = document.createElement('p');
    intro.textContent = '为了解三维展示的使用情况，我们记录本浏览器的随机标识、设备类别、系统和浏览器类别，以及访问次数。不读取电脑名称或硬件信息。';
    const note = document.createElement('p');
    note.textContent = '清除浏览器数据或使用另一浏览器会视为新访客。关闭后不再发送后续统计，已发送的记录不受影响。';
    const label = document.createElement('label');
    const toggle = document.createElement('input');
    toggle.type = 'checkbox'; toggle.id = 'web3d-visit-enabled';
    const caption = document.createElement('span'); caption.textContent = '允许此浏览器发送访问统计';
    label.append(toggle, caption);
    const status = document.createElement('p'); status.className = 'web3d-visit-status'; status.setAttribute('aria-live', 'polite');
    panel.append(intro, note, label, status); widget.append(summary, panel);
    const header = document.querySelector('.app-header') || document.querySelector('header');
    if (header) header.append(widget);
    else { widget.className = 'web3d-visit-flow'; document.body.append(widget); }
    const style = document.createElement('style');
    style.textContent = '#web3d-visit-privacy{margin-inline-start:auto;flex:none;color:#62766c;font:12px/1.5 "Microsoft YaHei",sans-serif;z-index:40}#web3d-visit-privacy>summary{cursor:pointer;padding:5px 8px;white-space:nowrap;border-radius:6px}#web3d-visit-privacy>summary:focus-visible{outline:2px solid #719c89;outline-offset:2px}#web3d-visit-privacy.web3d-visit-flow{position:relative;display:block;width:max-content;margin:10px 16px}#web3d-visit-privacy .web3d-visit-panel{box-sizing:border-box;position:fixed;top:var(--web3d-visit-top,64px);left:var(--web3d-visit-left,16px);width:var(--web3d-visit-width,320px);max-height:calc(100dvh - 96px);overflow:auto;padding:16px;background:#fff;border:1px solid #dce5de;border-radius:12px;box-shadow:0 8px 30px #1d45371a;white-space:normal;text-align:left;z-index:40}#web3d-visit-privacy:not([open]) .web3d-visit-panel{display:none}#web3d-visit-privacy p{margin:0 0 10px;font:12px/1.75 "Microsoft YaHei",sans-serif;color:#64756c}#web3d-visit-privacy label{display:flex;align-items:center;gap:8px;font:12px/1.5 "Microsoft YaHei",sans-serif;cursor:pointer}#web3d-visit-privacy input{width:15px;height:15px;margin:0;accent-color:#386653}#web3d-visit-privacy .web3d-visit-status{margin:10px 0 0;color:#819087;font-size:11px}';
    document.head.append(style);
    function renderStatus() {
      toggle.checked = enabled && !privateMode; toggle.disabled = privateMode;
      if (privateMode) status.textContent = '已按浏览器隐私设置关闭统计。';
      else if (!storageAvailable) status.textContent = enabled ? '浏览器未允许保存设置，本页使用临时随机标识。' : '已关闭本页统计；浏览器未允许保存设置。';
      else status.textContent = enabled ? '已允许访问统计，可随时关闭。' : '已关闭此浏览器的访问统计。';
    }
    function positionPanel() {
      const stage = document.getElementById('stage');
      const rect = stage?.getBoundingClientRect();
      const width = Math.min(320, Math.max(160, window.innerWidth - 24));
      const center = rect && rect.width > 0 ? rect.left + rect.width / 2 : window.innerWidth / 2;
      const left = Math.max(12, Math.min(window.innerWidth - width - 12, center - width / 2));
      const belowHeader = (header?.getBoundingClientRect().bottom || 48) + 8;
      const belowTools = rect && Number.isFinite(rect.top) && rect.top >= 0 ? rect.top + 12 : belowHeader;
      const top = Math.max(12, Math.min(144, Math.max(belowHeader, belowTools)));
      widget.style.setProperty('--web3d-visit-width', width + 'px');
      widget.style.setProperty('--web3d-visit-left', left + 'px');
      widget.style.setProperty('--web3d-visit-top', top + 'px');
    }
    toggle.addEventListener('change', () => {
      if (privateMode) { renderStatus(); return; }
      enabled = toggle.checked;
      try { window.localStorage.setItem(ENABLED_KEY, enabled ? '1' : '0'); storageAvailable = true; }
      catch (_) { storageAvailable = false; }
      if (enabled) sendOnce();
      renderStatus();
    });
    widget.addEventListener('toggle', positionPanel);
    window.addEventListener('resize', positionPanel);
    document.addEventListener('pointerdown', event => { if (widget.open && !widget.contains(event.target)) widget.open = false; });
    document.addEventListener('keydown', event => { if (event.key === 'Escape') widget.open = false; });
    positionPanel(); sendOnce(); renderStatus();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, {once: true});
  else mount();
})(window);
