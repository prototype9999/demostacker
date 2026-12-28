import type { OfflineBoothConfig, Topic } from './types'

/**
 * Builds a fully self-contained single-file HTML app for offline use.
 * The output can be opened directly in any browser with no server required.
 *
 * @param topics  - Resolved topic/video list for the active event
 * @param logoSvg - Inline SVG string for the logo
 * @param booth   - Booth bundle: renders the landing (headline/tagline/buttons)
 *                  over a switcher across every referenced stack. Web-link
 *                  buttons stay (they work whenever the machine is online);
 *                  ROI buttons are dropped — the calculator only ships in the
 *                  server-based tier of the bundle (see the USB README).
 */
// Converts absolute local paths to relative so they work when offline.html
// is opened via file:// (e.g. '/videos/x.mp4' → 'videos/x.mp4')
function normalizeContentUrl(url: string): string {
  if (url && url.startsWith('/')) return url.slice(1)
  return url
}

function normalizeTopics(topics: Topic[]): Topic[] {
  return topics.map((t) => ({
    ...t,
    videos: t.videos.map((v) => ({ ...v, url: normalizeContentUrl(v.url) })),
  }))
}

export function buildOfflineHTML(topics: Topic[], logoSvg: string, booth?: OfflineBoothConfig | null): string {
  // Normalize local video paths to be relative (required for file:// access)
  const normalizedTopics = normalizeTopics(topics)

  // Booth bundles: resolve the landing copy up front (this file is
  // English-only by design, like the rest of the template) so the runtime
  // stays dumb, and keep only renderable buttons.
  const ov = booth?.page?.overrides ?? {}
  const boothData = booth
    ? {
        name: booth.name,
        headline: ov['booth.headline']?.text || "See What's Possible",
        tagline: ov['booth.tagline']?.hidden
          ? null
          : ov['booth.tagline']?.text || 'Interactive demos, videos and customer stories in one place',
        subline: ov['booth.subline']?.hidden
          ? null
          : ov['booth.subline']?.text || 'With DemoStacker, explore at your own pace',
        buttons: (booth.buttons ?? []).filter((b) => {
          if (!b.label?.trim()) return false
          if (b.target === 'hub') return !!(b.hub_id && booth.stacks?.[b.hub_id])
          if (b.target === 'url') return /^https?:\/\//i.test(b.url ?? '')
          return false
        }),
        stacks: Object.fromEntries(
          Object.entries(booth.stacks ?? {}).map(([id, s]) => [
            id,
            { name: s.name, topics: normalizeTopics(s.topics) },
          ]),
        ),
      }
    : null

  // Safely embed JSON in a script tag (prevent early tag close)
  const topicsJson = JSON.stringify(normalizedTopics).replace(/<\/script/gi, '<\\/script')
  const boothJson = JSON.stringify(boothData).replace(/<\/script/gi, '<\\/script')

  const sunIcon = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>`
  const moonIcon = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`
  const fsEnterIcon = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>`
  const fsExitIcon = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="10" y1="14" x2="3" y2="21"/><line x1="21" y1="3" x2="14" y2="10"/></svg>`

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>DemoStacker</title>
<style>
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;padding:0;height:100%;overflow:hidden;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif}
:root{
  --brand-bar:#14213D;--brand-accent:#FA7A05;
  --hub-bg:#000000;--hub-sidebar-bg:#0D1B2E;--hub-sidebar-border:#1E3460;
  --hub-sidebar-hover:#1E3460;--hub-sidebar-active-expanded:#0A1628;
  --hub-sidebar-subtopic-bg:#060E1C;--hub-text-warm:#E5E5E5;
  --hub-text-warm-dim:rgba(229,229,229,0.55);--text-dim:rgba(255,255,255,0.25);
}
html.light{
  --hub-bg:#D8D8D8;--hub-sidebar-bg:#CACACA;--hub-sidebar-border:rgba(0,0,0,0.15);
  --hub-sidebar-hover:rgba(0,0,0,0.10);--hub-sidebar-active-expanded:rgba(250, 122, 5,0.12);
  --hub-sidebar-subtopic-bg:rgba(0,0,0,0.04);--hub-text-warm:#14213D;
  --hub-text-warm-dim:rgba(20,33,61,0.65);--text-dim:rgba(0,0,0,0.30);
}
#app{display:flex;height:calc(100vh - 48px)}
header{height:48px;background:#14213D;display:flex;align-items:center;justify-content:space-between;padding:0 16px;user-select:none;-webkit-user-select:none;position:relative}
.banner-logo{flex-shrink:0;display:flex;align-items:center;z-index:1}
.banner-logo svg{width:160px;height:44px;margin-left:-8px}
.banner-title{color:#fff;font-weight:600;font-size:20px;letter-spacing:.025em;pointer-events:none}
.banner-right{min-width:0;margin-left:12px;display:flex;align-items:center;gap:12px;z-index:1}
.banner-btn{flex-shrink:0;background:none;border:none;cursor:pointer;color:rgba(255,255,255,.5);padding:4px;border-radius:4px;transition:color .15s;display:flex;align-items:center;justify-content:center;line-height:1}
.banner-btn:hover{color:rgba(255,255,255,.9)}
#video-area{flex:1;display:flex;flex-direction:column;overflow:hidden;background:var(--hub-bg);min-width:0}
#video-container{flex:1;position:relative;background:#000;overflow:hidden}
#video-wrapper{position:absolute;inset:0}
#video-wrapper iframe{width:100%;height:100%;border:none;display:block;background:#000}
#video-wrapper video{width:100%;height:100%;display:block;background:#000}
#iframe-blocker{position:absolute;inset:0;z-index:10;display:none}
#iframe-blocker.active{display:block}
#annotation-canvas{position:absolute;inset:0;z-index:20;pointer-events:none;touch-action:none;cursor:crosshair}
#annotation-canvas.active{pointer-events:auto}
#paused-badge{position:absolute;top:12px;left:12px;z-index:30;padding:6px 12px;border-radius:9999px;background:#FA7A05;color:#fff;font-size:12px;font-weight:600;display:none}
#paused-badge.visible{display:block}
#text-input{position:absolute;z-index:31;background:transparent;border:none;border-bottom:2px solid #fff;color:#fff;font-weight:700;min-width:120px;outline:none;display:none;font-family:Inter,sans-serif;padding:0 2px}
#empty-state{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px}
#empty-icon{font-size:64px;color:var(--text-dim)}
#empty-label{font-size:14px;color:var(--text-dim);margin:0}
#annotation-toolbar{display:none;justify-content:center;padding:12px 16px;background:var(--hub-bg)}
#annotation-toolbar.visible{display:flex}
.tb{display:flex;align-items:center;gap:12px;padding:10px 16px;border-radius:12px;background:rgba(13,27,46,0.95);backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,.1);box-shadow:0 25px 50px -12px rgba(0,0,0,.5)}
.tb-sep{width:1px;height:32px;background:rgba(255,255,255,.1);flex-shrink:0}
.tb-tools,.tb-colors,.tb-strokes,.tb-actions{display:flex;align-items:center;gap:4px}
.tool-btn{width:44px;height:44px;border:2px solid transparent;border-radius:8px;background:transparent;color:#E5E5E5;cursor:pointer;font-size:18px;font-weight:700;display:flex;align-items:center;justify-content:center;transition:all .1s;padding:0}
.tool-btn:hover{background:#1E3460}
.tool-btn.active{background:#FA7A05;color:#fff;border-color:#FA7A05}
.tool-btn[data-tool="text"]{font-size:16px}
.color-btn{border-radius:50%;border:2px solid transparent;cursor:pointer;transition:all .1s;width:22px;height:22px;padding:0;flex-shrink:0}
.color-btn.active{width:28px;height:28px;border-color:#FA7A05;box-shadow:0 0 0 1px #FA7A05}
.color-btn[data-color="#FFFFFF"]{border-color:rgba(255,255,255,.3)}
.color-btn[data-color="#FFFFFF"].active{border-color:#FA7A05}
.stroke-btn{width:40px;height:44px;border:2px solid transparent;border-radius:8px;background:transparent;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:all .1s;padding:0}
.stroke-btn:hover{background:#1E3460}
.stroke-btn.active{background:#FA7A05;border-color:#FA7A05}
.stroke-dot{border-radius:9999px;background:#E5E5E5;transition:background .1s}
.stroke-btn.active .stroke-dot{background:#fff}
.action-btn{width:44px;height:44px;border:none;border-radius:8px;background:transparent;color:#E5E5E5;cursor:pointer;font-size:16px;display:flex;align-items:center;justify-content:center;transition:background .1s;padding:0}
.action-btn:hover{background:#1E3460}
.action-btn:disabled{opacity:.3;cursor:default}
.action-btn:disabled:hover{background:transparent}
#video-title-bar{padding:8px 16px;background:var(--hub-bg);border-top:1px solid var(--hub-sidebar-border);font-size:14px;font-weight:500;color:rgba(229,201,160,.5);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:none}
#video-title-bar.visible{display:block}
.title-topic{color:rgba(229,201,160,.25);margin-right:8px}
#sidebar{width:256px;flex-shrink:0;display:flex;flex-direction:column;background:var(--hub-sidebar-bg);border-left:1px solid var(--hub-sidebar-border);height:100%;user-select:none;-webkit-user-select:none}
#topic-list{flex:1;overflow-y:auto;scrollbar-width:thin;scrollbar-color:#FA7A05 #1E3460}
.topic-btn{width:100%;text-align:left;padding:16px 20px;border:none;border-bottom:1px solid rgba(255,255,255,.05);cursor:pointer;background:transparent;color:var(--hub-text-warm);font-size:18px;font-weight:600;display:flex;align-items:center;justify-content:space-between;transition:background .15s;font-family:inherit}
.topic-btn:hover{background:var(--hub-sidebar-hover)}
.topic-btn.active{background:#FA7A05;color:#fff}
.topic-btn.active-exp{background:var(--hub-sidebar-active-expanded);color:#fff}
.topic-chevron{font-size:11px;color:#FA7A05;transition:transform .15s;flex-shrink:0;margin-left:8px;display:inline-block}
.topic-btn.active .topic-chevron,.topic-btn.active-exp .topic-chevron{color:#fff}
.topic-chevron.open{transform:rotate(90deg)}
.subtopic-list{background:var(--hub-sidebar-subtopic-bg)}
.subtopic-btn{width:100%;text-align:left;padding:10px 16px 10px 28px;border:none;border-bottom:1px solid rgba(255,255,255,.04);cursor:pointer;background:transparent;color:var(--hub-text-warm-dim);font-size:14px;font-weight:500;display:flex;align-items:center;gap:8px;transition:background .15s;font-family:inherit}
.subtopic-btn:last-child{border-bottom:none}
.subtopic-btn:hover{background:var(--hub-sidebar-hover)}
.subtopic-btn.active{background:#FA7A05;color:#fff}
.subtopic-tree{font-size:12px;color:#FA7A05;opacity:.7;flex-shrink:0}
.subtopic-btn.active .subtopic-tree{color:#fff;opacity:1}
.subtopic-title{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#controls{padding:12px;border-top:1px solid rgba(255,255,255,.1);display:flex;flex-direction:column;gap:8px}
.ctrl-btn{width:100%;border-radius:4px;font-weight:600;cursor:pointer;transition:all .15s;display:flex;align-items:center;justify-content:center;gap:8px;font-family:inherit}
#btn-annotate{background:transparent;color:#FA7A05;border:2px solid #FA7A05;font-size:14px;padding:10px 16px}
#btn-annotate.active{background:#FA7A05;color:#fff}
#btn-annotate:disabled{opacity:.3;cursor:default}
#btn-loop{background:transparent;color:#FA7A05;border:2px solid #FA7A05;font-size:18px;padding:12px 16px}
#btn-loop.active{background:#FA7A05;color:#fff}
#btn-reset{background:transparent;color:var(--hub-text-warm);border:1px solid var(--hub-sidebar-border);font-size:18px;padding:10px 16px}
#btn-reset:hover{background:var(--hub-sidebar-hover)}
/* booth bundle — header pill nav + attract landing */
#booth-nav{display:flex;gap:4px;align-items:center;z-index:1;min-width:0}
#booth-nav button{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;border:none;border-radius:9999px;padding:6px 13px;font-size:13px;font-weight:700;cursor:pointer;background:rgba(255,255,255,.08);color:rgba(255,255,255,.75);font-family:inherit}
#booth-nav button:first-child{flex-shrink:0}
#booth-nav button:hover{color:#fff}
#booth-nav button.on{background:#FA7A05;color:#fff}
#landing{display:none;height:calc(100vh - 48px);flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:24px;background:linear-gradient(160deg,#f0f0f0 0%,#fafafa 60%,#f5f0eb 100%)}
#landing.visible{display:flex}
#landing h1{font-size:clamp(2.6rem,7vw,5.6rem);color:#14213D;letter-spacing:-.03em;margin:0 0 18px;font-weight:800}
#landing .tag{font-size:clamp(1.1rem,2.4vw,1.7rem);color:#5a6a7a;margin:0 0 6px;line-height:1.5}
#landing .sub{font-size:clamp(1.1rem,2.4vw,1.7rem);color:#14213D;font-weight:600;margin:0 0 42px}
#landing .ctas{display:flex;gap:20px;flex-wrap:wrap;justify-content:center}
#landing .ctas button{border-radius:12px;padding:16px 36px;font-size:clamp(1rem,1.8vw,1.35rem);font-weight:700;cursor:pointer;font-family:inherit;transition:all .15s}
#landing .ctas button.primary{background:#F47B20;border:none;color:#fff;box-shadow:0 4px 20px rgba(244,123,32,.35)}
#landing .ctas button.primary:hover{background:#e06d18}
#landing .ctas button.secondary{background:transparent;border:2.5px solid #14213D;color:#14213D}
#landing .ctas button.secondary:hover{background:#14213D;color:#fff}
</style>
</head>
<body>
<header>
  <div class="banner-logo">${logoSvg || '<span class="banner-title">DemoStacker</span>'}</div>
  <div class="banner-right">
    <div id="booth-nav"></div>
    <button class="banner-btn" id="theme-btn" title="Toggle theme">${sunIcon}</button>
    <button class="banner-btn" id="fs-btn" title="Toggle fullscreen">${fsEnterIcon}</button>
  </div>
</header>
<div id="landing">
  <h1 id="landing-h1"></h1>
  <p class="tag" id="landing-tag"></p>
  <p class="sub" id="landing-sub"></p>
  <div class="ctas" id="landing-ctas"></div>
</div>
<div id="app">
  <div id="video-area">
    <div id="video-container">
      <div id="video-wrapper"></div>
      <div id="iframe-blocker"></div>
      <canvas id="annotation-canvas"></canvas>
      <div id="paused-badge">⏸ PAUSED — Draw freely</div>
      <input type="text" id="text-input" placeholder="Type here…">
      <div id="empty-state">
        <div id="empty-icon">▶</div>
        <p id="empty-label">Select a topic to begin</p>
      </div>
    </div>
    <div id="annotation-toolbar">
      <div class="tb">
        <div class="tb-tools">
          <button class="tool-btn active" data-tool="pen" title="Pen">✏️</button>
          <button class="tool-btn" data-tool="line" title="Line">╱</button>
          <button class="tool-btn" data-tool="arrow" title="Arrow">→</button>
          <button class="tool-btn" data-tool="circle" title="Circle">○</button>
          <button class="tool-btn" data-tool="rect" title="Rectangle">□</button>
          <button class="tool-btn" data-tool="text" title="Text">T</button>
          <button class="tool-btn" data-tool="eraser" title="Undo last">⌫</button>
        </div>
        <div class="tb-sep"></div>
        <div class="tb-colors">
          <button class="color-btn active" data-color="#EF4444" style="background:#EF4444" title="Red"></button>
          <button class="color-btn" data-color="#FACC15" style="background:#FACC15" title="Yellow"></button>
          <button class="color-btn" data-color="#3B82F6" style="background:#3B82F6" title="Blue"></button>
          <button class="color-btn" data-color="#22C55E" style="background:#22C55E" title="Green"></button>
          <button class="color-btn" data-color="#FFFFFF" style="background:#FFFFFF" title="White"></button>
          <button class="color-btn" data-color="#111111" style="background:#111111" title="Black"></button>
        </div>
        <div class="tb-sep"></div>
        <div class="tb-strokes">
          <button class="stroke-btn" data-stroke="1" title="Thin"><div class="stroke-dot" style="width:3px;height:2px"></div></button>
          <button class="stroke-btn active" data-stroke="2" title="Medium"><div class="stroke-dot" style="width:6px;height:4px"></div></button>
          <button class="stroke-btn" data-stroke="4" title="Thick"><div class="stroke-dot" style="width:12px;height:7px"></div></button>
        </div>
        <div class="tb-sep"></div>
        <div class="tb-actions">
          <button class="action-btn" id="btn-undo" title="Undo" disabled>↩</button>
          <button class="action-btn" id="btn-clear" title="Clear all" disabled>🗑</button>
        </div>
      </div>
    </div>
    <div id="video-title-bar"></div>
  </div>
  <aside id="sidebar">
    <div id="topic-list"></div>
    <div id="controls">
      <button class="ctrl-btn" id="btn-annotate" disabled>✏ Annotate</button>
      <button class="ctrl-btn" id="btn-loop">▶ Play Loop</button>
      <button class="ctrl-btn" id="btn-reset">↺ Reset</button>
    </div>
  </aside>
</div>
<script>
(function(){
'use strict';

// ── Embedded data ─────────────────────────────────────────────────
var TOPICS = ${topicsJson};
var BOOTH = ${boothJson};
var activeStackId = null;

// ── State ─────────────────────────────────────────────────────────
var activeTopic = null;
var activeVideo = null;
var isAnnotating = false;
var isLooping = false;
var loopQueue = [];
var shapes = [];
var currentTool = 'pen';
var currentColor = '#EF4444';
var currentStroke = 2;
var isDrawing = false;
var currentShape = null;
var textInputPos = null;
var videoEl = null;
var expandedTopicId = null;
var isDark = true;

// ── DOM refs ──────────────────────────────────────────────────────
var videoWrapper = document.getElementById('video-wrapper');
var iframeBlocker = document.getElementById('iframe-blocker');
var canvas = document.getElementById('annotation-canvas');
var ctx = canvas.getContext('2d');
var pausedBadge = document.getElementById('paused-badge');
var annoToolbar = document.getElementById('annotation-toolbar');
var videoTitleBar = document.getElementById('video-title-bar');
var emptyState = document.getElementById('empty-state');
var topicListEl = document.getElementById('topic-list');
var textInputEl = document.getElementById('text-input');
var btnAnnotate = document.getElementById('btn-annotate');
var btnLoop = document.getElementById('btn-loop');
var btnUndo = document.getElementById('btn-undo');
var btnClear = document.getElementById('btn-clear');

// ── Helpers ───────────────────────────────────────────────────────
function escHtml(s) {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function toYouTubeEmbed(url) {
  if (!url) return null;
  var m = url.match(/[?&]v=([^&]+)/);
  if (m) return 'https://www.youtube.com/embed/' + m[1];
  m = url.match(/youtu\\.be\\/([^?#]+)/);
  if (m) return 'https://www.youtube.com/embed/' + m[1];
  if (url.indexOf('youtube.com/embed/') !== -1) return url;
  return null;
}

function detectType(url, explicit) {
  if (explicit) return explicit;
  if (!url) return 'video';
  if (/\\.(png|jpe?g|gif|svg|webp|avif|bmp)(\\?|#|$)/i.test(url)) return 'image';
  if (/\\.pdf(\\?|#|$)/i.test(url)) return 'pdf';
  if (/\\.pptx?(\\?|#|$)/i.test(url)) return 'slides';
  return 'video';
}

// ── Content loading ───────────────────────────────────────────────
function loadContent(item) {
  var url = item.url;
  var type = detectType(url, item.content_type);
  videoWrapper.innerHTML = '';
  videoEl = null;
  setAnnotating(false);

  if (!url) {
    emptyState.style.display = 'flex';
    return;
  }
  emptyState.style.display = 'none';

  if (type === 'image') {
    var img = document.createElement('img');
    img.src = url;
    img.alt = item.title || '';
    img.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000';
    videoWrapper.appendChild(img);
    btnAnnotate.disabled = true;
    return;
  }

  if (type === 'pdf') {
    var iframe = document.createElement('iframe');
    iframe.src = url;
    iframe.style.cssText = 'width:100%;height:100%;border:none;background:#fff';
    videoWrapper.appendChild(iframe);
    btnAnnotate.disabled = true;
    return;
  }

  if (type === 'slides' || type === 'embed') {
    var iframe = document.createElement('iframe');
    iframe.src = type === 'slides'
      ? 'https://view.officeapps.live.com/op/embed.aspx?src=' + encodeURIComponent(url)
      : url;
    iframe.style.cssText = 'width:100%;height:100%;border:none';
    iframe.allow = 'fullscreen';
    videoWrapper.appendChild(iframe);
    btnAnnotate.disabled = true;
    return;
  }

  // Default: video
  btnAnnotate.disabled = false;
  var ytEmbed = toYouTubeEmbed(url);
  if (ytEmbed) {
    var iframe = document.createElement('iframe');
    iframe.src = ytEmbed + '?autoplay=1&rel=0';
    iframe.allow = 'autoplay; fullscreen; picture-in-picture';
    iframe.allowFullscreen = true;
    videoWrapper.appendChild(iframe);
  } else {
    var video = document.createElement('video');
    video.src = url;
    video.controls = true;
    video.autoplay = true;
    video.loop = isLooping && loopQueue.length <= 1;
    video.addEventListener('ended', handleEnded);
    videoWrapper.appendChild(video);
    videoEl = video;
  }
}

// ── Annotation mode ───────────────────────────────────────────────
function setAnnotating(on) {
  isAnnotating = on;
  if (on) {
    canvas.classList.add('active');
    iframeBlocker.classList.add('active');
    pausedBadge.classList.add('visible');
    annoToolbar.classList.add('visible');
    btnAnnotate.classList.add('active');
    btnAnnotate.textContent = '✏ Stop Annotating';
    if (videoEl) videoEl.pause();
  } else {
    canvas.classList.remove('active');
    iframeBlocker.classList.remove('active');
    pausedBadge.classList.remove('visible');
    annoToolbar.classList.remove('visible');
    btnAnnotate.classList.remove('active');
    btnAnnotate.textContent = '✏ Annotate';
    textInputEl.style.display = 'none';
    textInputPos = null;
  }
}

function toggleAnnotate() {
  if (!activeVideo) return;
  setAnnotating(!isAnnotating);
}

// ── Topic/Video selection ─────────────────────────────────────────
function selectTopic(topic) {
  activeTopic = topic;
  isLooping = false;
  loopQueue = [];
  shapes = [];
  redrawAll();
  updateLoopBtn();
  if (topic.videos.length > 0) {
    activeVideo = topic.videos[0];
    loadContent(topic.videos[0]);
    updateTitleBar();
  }
  renderTopics();
}

function selectVideo(topic, video) {
  activeTopic = topic;
  activeVideo = video;
  isLooping = false;
  loopQueue = [];
  shapes = [];
  setAnnotating(false);
  loadContent(video);
  updateTitleBar();
  updateLoopBtn();
  renderTopics();
}

function updateTitleBar() {
  if (!activeVideo) { videoTitleBar.classList.remove('visible'); return; }
  videoTitleBar.classList.add('visible');
  videoTitleBar.innerHTML = activeTopic
    ? '<span class="title-topic">' + escHtml(activeTopic.name) + ' /</span>' + escHtml(activeVideo.title)
    : escHtml(activeVideo.title);
}

// ── Loop ──────────────────────────────────────────────────────────
function toggleLoop() {
  if (isLooping) {
    isLooping = false;
    loopQueue = [];
    if (videoEl) videoEl.loop = false;
    updateLoopBtn();
    renderTopics();
    return;
  }
  var marked = activeTopic ? activeTopic.videos.filter(function(v){ return v.loop; }) : [];
  if (marked.length > 0) {
    loopQueue = marked;
    activeVideo = marked[0];
    shapes = [];
    setAnnotating(false);
    loadContent(activeVideo);
    updateTitleBar();
  } else {
    if (!activeVideo) return;
    loopQueue = [];
    if (videoEl) videoEl.loop = true;
  }
  isLooping = true;
  updateLoopBtn();
  renderTopics();
}

function handleEnded() {
  if (!isLooping || loopQueue.length <= 1) return;
  var i = -1;
  if (activeVideo) {
    for (var k = 0; k < loopQueue.length; k++) {
      if (loopQueue[k].id === activeVideo.id) { i = k; break; }
    }
  }
  activeVideo = loopQueue[(i + 1) % loopQueue.length];
  loadContent(activeVideo);
  updateTitleBar();
  renderTopics();
}

function updateLoopBtn() {
  btnLoop.classList.toggle('active', isLooping);
  btnLoop.innerHTML = isLooping ? '⏸ Looping\u2026' : '▶ Play Loop';
}

// ── Reset ─────────────────────────────────────────────────────────
function reset() {
  activeTopic = null;
  activeVideo = null;
  isLooping = false;
  loopQueue = [];
  shapes = [];
  setAnnotating(false);
  videoWrapper.innerHTML = '';
  videoEl = null;
  emptyState.style.display = 'flex';
  videoTitleBar.classList.remove('visible');
  expandedTopicId = null;
  btnAnnotate.disabled = true;
  updateLoopBtn();
  renderTopics();
  redrawAll();
}

// ── Render sidebar ────────────────────────────────────────────────
function renderTopics() {
  topicListEl.innerHTML = '';
  TOPICS.forEach(function(topic) {
    var isActive = activeTopic && activeTopic.id === topic.id;
    var isExpanded = expandedTopicId === topic.id;
    var hasMulti = topic.videos.length > 1;
    var wrapper = document.createElement('div');

    var btn = document.createElement('button');
    btn.className = 'topic-btn' + (isActive && !isExpanded ? ' active' : '') + (isActive && isExpanded ? ' active-exp' : '');
    btn.innerHTML = '<span>' + escHtml(topic.name) + '</span>' +
      (hasMulti ? '<span class="topic-chevron' + (isExpanded ? ' open' : '') + '">▶</span>' : '');

    (function(t) {
      btn.addEventListener('click', function() {
        if (hasMulti) {
          var willExpand = expandedTopicId !== t.id;
          expandedTopicId = willExpand ? t.id : null;
          if (willExpand) selectTopic(t);
          else renderTopics();
        } else {
          expandedTopicId = t.id;
          selectTopic(t);
        }
      });
    })(topic);

    wrapper.appendChild(btn);

    if (hasMulti && isExpanded) {
      var subList = document.createElement('div');
      subList.className = 'subtopic-list';
      topic.videos.forEach(function(video, idx) {
        var isVidActive = activeVideo && activeVideo.id === video.id;
        var subBtn = document.createElement('button');
        subBtn.className = 'subtopic-btn' + (isVidActive ? ' active' : '');
        var isLast = idx === topic.videos.length - 1;
        subBtn.innerHTML =
          '<span class="subtopic-tree">' + (isLast ? '└' : '├') + '</span>' +
          '<span class="subtopic-title">' + escHtml(video.title) + '</span>';
        (function(tp, vd) {
          subBtn.addEventListener('click', function() { selectVideo(tp, vd); });
        })(topic, video);
        subList.appendChild(subBtn);
      });
      wrapper.appendChild(subList);
    }

    topicListEl.appendChild(wrapper);
  });
}

// ── Canvas ────────────────────────────────────────────────────────
function resizeCanvas() {
  var rect = canvas.getBoundingClientRect();
  canvas.width = rect.width || canvas.offsetWidth;
  canvas.height = rect.height || canvas.offsetHeight;
  redrawAll();
}

function getPoint(e) {
  var rect = canvas.getBoundingClientRect();
  var cx = e.clientX, cy = e.clientY;
  return {
    x: (cx - rect.left) * (canvas.width / rect.width),
    y: (cy - rect.top) * (canvas.height / rect.height)
  };
}

function drawShape(s) {
  ctx.save();
  ctx.strokeStyle = s.color; ctx.fillStyle = s.color;
  ctx.lineWidth = s.strokeWidth; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  switch (s.type) {
    case 'pen':
      if (!s.points || s.points.length < 2) break;
      ctx.beginPath(); ctx.moveTo(s.points[0].x, s.points[0].y);
      for (var i = 1; i < s.points.length; i++) ctx.lineTo(s.points[i].x, s.points[i].y);
      ctx.stroke(); break;
    case 'line':
      if (!s.start || !s.end) break;
      ctx.beginPath(); ctx.moveTo(s.start.x, s.start.y); ctx.lineTo(s.end.x, s.end.y); ctx.stroke(); break;
    case 'arrow': {
      if (!s.start || !s.end) break;
      var dx = s.end.x - s.start.x, dy = s.end.y - s.start.y;
      var ang = Math.atan2(dy, dx), hl = Math.max(16, s.strokeWidth * 5);
      ctx.beginPath(); ctx.moveTo(s.start.x, s.start.y); ctx.lineTo(s.end.x, s.end.y); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(s.end.x, s.end.y);
      ctx.lineTo(s.end.x - hl * Math.cos(ang - Math.PI/6), s.end.y - hl * Math.sin(ang - Math.PI/6));
      ctx.moveTo(s.end.x, s.end.y);
      ctx.lineTo(s.end.x - hl * Math.cos(ang + Math.PI/6), s.end.y - hl * Math.sin(ang + Math.PI/6));
      ctx.stroke(); break;
    }
    case 'circle': {
      if (!s.start || !s.end) break;
      var rx = Math.abs(s.end.x - s.start.x) / 2, ry = Math.abs(s.end.y - s.start.y) / 2;
      var cx2 = (s.start.x + s.end.x) / 2, cy2 = (s.start.y + s.end.y) / 2;
      ctx.beginPath(); ctx.ellipse(cx2, cy2, rx, ry, 0, 0, Math.PI * 2); ctx.stroke(); break;
    }
    case 'rect':
      if (!s.start || !s.end) break;
      ctx.beginPath();
      ctx.strokeRect(s.start.x, s.start.y, s.end.x - s.start.x, s.end.y - s.start.y); break;
    case 'text':
      if (!s.start || !s.text) break;
      ctx.font = 'bold ' + (s.strokeWidth * 8 + 16) + 'px Inter,sans-serif';
      ctx.fillText(s.text, s.start.x, s.start.y); break;
  }
  ctx.restore();
}

function redrawAll() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  shapes.forEach(function(s) { drawShape(s); });
  if (currentShape) drawShape(currentShape);
  updateActionBtns();
}

function updateActionBtns() {
  var has = shapes.length > 0;
  btnUndo.disabled = !has;
  btnClear.disabled = !has;
}

canvas.addEventListener('pointerdown', function(e) {
  if (!isAnnotating) return;
  canvas.setPointerCapture(e.pointerId);
  if (currentTool === 'text') { showTextInput(getPoint(e)); return; }
  if (currentTool === 'eraser') return;
  isDrawing = true;
  var pt = getPoint(e);
  currentShape = currentTool === 'pen'
    ? { type: 'pen', color: currentColor, strokeWidth: currentStroke, points: [pt] }
    : { type: currentTool, color: currentColor, strokeWidth: currentStroke, start: pt, end: pt };
});

canvas.addEventListener('pointermove', function(e) {
  if (!isAnnotating || !isDrawing || !currentShape) return;
  var pt = getPoint(e);
  if (currentShape.type === 'pen') {
    currentShape = { type: 'pen', color: currentShape.color, strokeWidth: currentShape.strokeWidth,
      points: currentShape.points.concat([pt]) };
  } else {
    currentShape = { type: currentShape.type, color: currentShape.color,
      strokeWidth: currentShape.strokeWidth, start: currentShape.start, end: pt };
  }
  redrawAll();
});

canvas.addEventListener('pointerup', function() {
  if (!isAnnotating) return;
  if (currentTool === 'eraser') { shapes = shapes.slice(0, -1); redrawAll(); return; }
  if (!isDrawing || !currentShape) return;
  isDrawing = false;
  var s = currentShape; currentShape = null;
  var trivial = s.type !== 'pen' && s.start && s.end &&
    Math.abs(s.end.x - s.start.x) < 3 && Math.abs(s.end.y - s.start.y) < 3;
  if (!trivial) { shapes.push(s); }
  redrawAll();
});

function showTextInput(pt) {
  textInputPos = pt;
  textInputEl.value = '';
  textInputEl.style.display = 'block';
  textInputEl.style.left = pt.x + 'px';
  textInputEl.style.top = (pt.y - 28) + 'px';
  textInputEl.style.fontSize = (currentStroke * 8 + 16) + 'px';
  textInputEl.style.color = currentColor;
  textInputEl.style.borderBottomColor = currentColor;
  textInputEl.focus();
}

function commitText() {
  if (!textInputPos || !textInputEl.value.trim()) {
    textInputEl.style.display = 'none'; textInputPos = null; return;
  }
  shapes.push({ type: 'text', color: currentColor, strokeWidth: currentStroke,
    start: textInputPos, text: textInputEl.value.trim() });
  redrawAll();
  textInputEl.style.display = 'none'; textInputPos = null;
}

textInputEl.addEventListener('keydown', function(e) {
  if (e.key === 'Enter') { e.preventDefault(); commitText(); }
  if (e.key === 'Escape') { textInputEl.style.display = 'none'; textInputPos = null; }
});
textInputEl.addEventListener('blur', commitText);

if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(resizeCanvas).observe(canvas);
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// ── Toolbar ───────────────────────────────────────────────────────
document.querySelectorAll('.tool-btn').forEach(function(btn) {
  btn.addEventListener('click', function() {
    var tool = btn.getAttribute('data-tool');
    currentTool = tool;
    document.querySelectorAll('.tool-btn').forEach(function(b) { b.classList.remove('active'); });
    btn.classList.add('active');
    if (tool === 'eraser') canvas.style.cursor = 'cell';
    else if (tool === 'text') canvas.style.cursor = 'text';
    else canvas.style.cursor = 'crosshair';
  });
});

document.querySelectorAll('.color-btn').forEach(function(btn) {
  btn.addEventListener('click', function() {
    currentColor = btn.getAttribute('data-color');
    document.querySelectorAll('.color-btn').forEach(function(b) { b.classList.remove('active'); });
    btn.classList.add('active');
  });
});

document.querySelectorAll('.stroke-btn').forEach(function(btn) {
  btn.addEventListener('click', function() {
    currentStroke = parseInt(btn.getAttribute('data-stroke'), 10);
    document.querySelectorAll('.stroke-btn').forEach(function(b) { b.classList.remove('active'); });
    btn.classList.add('active');
  });
});

btnUndo.addEventListener('click', function() { shapes = shapes.slice(0, -1); redrawAll(); });
btnClear.addEventListener('click', function() { shapes = []; redrawAll(); });

// ── Controls ──────────────────────────────────────────────────────
btnAnnotate.addEventListener('click', toggleAnnotate);
btnLoop.addEventListener('click', toggleLoop);
document.getElementById('btn-reset').addEventListener('click', reset);

// ── Theme ─────────────────────────────────────────────────────────
var SUN_SVG = '${sunIcon.replace(/'/g, "\\'")}';
var MOON_SVG = '${moonIcon.replace(/'/g, "\\'")}';
var themeBtn = document.getElementById('theme-btn');

function applyTheme(dark) {
  isDark = dark;
  document.documentElement.classList.toggle('light', !dark);
  themeBtn.innerHTML = dark ? SUN_SVG : MOON_SVG;
  try { localStorage.setItem('demostacker_theme', dark ? 'dark' : 'light'); } catch(e) {}
}

themeBtn.addEventListener('click', function() { applyTheme(!isDark); });

// Load saved theme
try {
  var t = localStorage.getItem('demostacker_theme');
  if (t === 'dark') applyTheme(true);
  else applyTheme(false);
} catch(e) { applyTheme(false); }

// ── Fullscreen ────────────────────────────────────────────────────
var FS_ENTER = '${fsEnterIcon.replace(/'/g, "\\'")}';
var FS_EXIT = '${fsExitIcon.replace(/'/g, "\\'")}';
var fsBtn = document.getElementById('fs-btn');

fsBtn.addEventListener('click', function() {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen && document.documentElement.requestFullscreen();
  } else {
    document.exitFullscreen && document.exitFullscreen();
  }
});

document.addEventListener('fullscreenchange', function() {
  fsBtn.innerHTML = document.fullscreenElement ? FS_EXIT : FS_ENTER;
});

// ── Booth bundle: landing + stack switcher ────────────────────────
var landingEl = document.getElementById('landing');
var appEl = document.getElementById('app');
var boothNavEl = document.getElementById('booth-nav');

function showLanding() {
  if (!BOOTH) return;
  activeStackId = null;
  reset();
  landingEl.classList.add('visible');
  appEl.style.display = 'none';
  renderBoothNav();
}

function openStack(id) {
  var stack = BOOTH && BOOTH.stacks[id];
  if (!stack) return;
  activeStackId = id;
  TOPICS = stack.topics;
  landingEl.classList.remove('visible');
  appEl.style.display = 'flex';
  reset();
  renderBoothNav();
}

function boothAction(b) {
  if (b.target === 'url') { window.open(b.url, '_blank'); return; }
  if (b.target === 'hub') openStack(b.hub_id);
}

function boothLabel(b) {
  return b.target === 'url' ? b.label + ' \\u2197' : b.label;
}

function renderBoothNav() {
  if (!BOOTH) return;
  boothNavEl.innerHTML = '';
  var home = document.createElement('button');
  home.textContent = 'Landing';
  home.className = activeStackId === null ? 'on' : '';
  home.addEventListener('click', showLanding);
  boothNavEl.appendChild(home);
  BOOTH.buttons.forEach(function(b) {
    var btn = document.createElement('button');
    btn.textContent = boothLabel(b);
    btn.title = b.label;
    btn.className = b.target === 'hub' && b.hub_id === activeStackId ? 'on' : '';
    btn.addEventListener('click', function() { boothAction(b); });
    boothNavEl.appendChild(btn);
  });
}

if (BOOTH) {
  document.getElementById('landing-h1').textContent = BOOTH.headline;
  var tagEl = document.getElementById('landing-tag');
  if (BOOTH.tagline) tagEl.textContent = BOOTH.tagline; else tagEl.style.display = 'none';
  var subEl = document.getElementById('landing-sub');
  if (BOOTH.subline) subEl.textContent = BOOTH.subline; else subEl.style.display = 'none';
  var ctasEl = document.getElementById('landing-ctas');
  BOOTH.buttons.forEach(function(b, i) {
    var btn = document.createElement('button');
    btn.className = i === 0 ? 'primary' : 'secondary';
    btn.textContent = boothLabel(b);
    btn.title = b.label;
    btn.addEventListener('click', function() { boothAction(b); });
    ctasEl.appendChild(btn);
  });
}

// ── Init ──────────────────────────────────────────────────────────
renderTopics();
updateActionBtns();
updateLoopBtn();
if (BOOTH) showLanding();

})();
</script>
</body>
</html>`
}
