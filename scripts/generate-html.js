#!/usr/bin/env node
/**
 * generate-html.js
 * Generates a fully self-contained offline HTML file from the default config.json.
 *
 * Usage:
 *   node scripts/generate-html.js
 *
 * Output:
 *   public/offline.html  — open directly in any browser, no server required
 */

'use strict'

const fs = require('fs')
const path = require('path')

const ROOT = path.resolve(__dirname, '..')
const CONFIG_PATH = path.join(ROOT, 'public', 'config.json')
const LOGO_PATH = path.join(ROOT, 'public', 'demostacker-logo.svg')
const OUT_PATH = path.join(ROOT, 'public', 'offline.html')

// ── Load assets ──────────────────────────────────────────────────
let config
try {
  config = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'))
} catch (e) {
  console.error('❌ Could not read public/config.json:', e.message)
  process.exit(1)
}

let logoSvg = ''
try {
  logoSvg = fs.readFileSync(LOGO_PATH, 'utf8').trim()
} catch {
  console.warn('⚠  Could not read demostacker-logo.svg — logo will be blank')
}

// ── Resolve config format ────────────────────────────────────────
// Supports both old format { topics } and new { events, activeEventId }
function resolveConfig(raw) {
  if (raw && Array.isArray(raw.events) && raw.events.length > 0) {
    const activeEvent =
      raw.events.find(e => e.id === raw.activeEventId) || raw.events[0]
    return {
      topics: activeEvent.topics || [],
    }
  }
  if (raw && Array.isArray(raw.topics)) {
    return {
      topics: raw.topics,
    }
  }
  return { topics: [] }
}

const { topics } = resolveConfig(config)

// ── Build HTML ───────────────────────────────────────────────────
const html = buildOfflineHTML(topics, logoSvg)
fs.writeFileSync(OUT_PATH, html, 'utf8')
console.log('✅ Generated: public/offline.html')
console.log(`   Topics: ${topics.length}`)
console.log('   Open offline.html directly in any browser — no server required.')

// ── Template ─────────────────────────────────────────────────────
function buildOfflineHTML(topics, logoSvg) {
  // Local paths must be relative to work when the file is opened via file://
  const localTopics = topics.map(t => ({
    ...t,
    videos: t.videos.map(v => ({ ...v, url: (v.url || '').replace(/^\//, '') })),
  }))
  const topicsJson = JSON.stringify(localTopics).replace(/<\/script/gi, '<\\/script')

  const sunIcon = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>'
  const moonIcon = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>'
  const fsEnterIcon = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>'
  const fsExitIcon = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="10" y1="14" x2="3" y2="21"/><line x1="21" y1="3" x2="14" y2="10"/></svg>'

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
  --hub-bg:#000000;--hub-sidebar-bg:#0D1B2E;--hub-sidebar-border:#1E3460;
  --hub-sidebar-hover:#1E3460;--hub-sidebar-active-expanded:#0A1628;
  --hub-sidebar-subtopic-bg:#060E1C;--hub-text-warm:#E5E5E5;
  --hub-text-warm-dim:rgba(229,229,229,0.55);--text-dim:rgba(255,255,255,0.25);
}
html.light{
  --hub-bg:#D8D8D8;--hub-sidebar-bg:#CACACA;--hub-sidebar-border:rgba(0,0,0,0.15);
  --hub-sidebar-hover:rgba(0,0,0,0.10);--hub-sidebar-active-expanded:rgba(99,102,241,0.12);
  --hub-sidebar-subtopic-bg:rgba(0,0,0,0.04);--hub-text-warm:#14213D;
  --hub-text-warm-dim:rgba(20,33,61,0.65);--text-dim:rgba(0,0,0,0.30);
}
#app{display:flex;height:calc(100vh - 48px)}
header{height:48px;background:#14213D;display:flex;align-items:center;justify-content:space-between;padding:0 16px;user-select:none;-webkit-user-select:none;position:relative}
.banner-logo{display:flex;align-items:center;z-index:1}
.banner-logo svg{width:36px;height:36px}
.banner-title{position:absolute;left:50%;transform:translateX(-50%);color:#fff;font-weight:600;font-size:20px;letter-spacing:.025em;pointer-events:none}
.banner-right{display:flex;align-items:center;gap:12px;z-index:1}
.banner-btn{background:none;border:none;cursor:pointer;color:rgba(255,255,255,.5);padding:4px;border-radius:4px;transition:color .15s;display:flex;align-items:center;justify-content:center;line-height:1}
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
#paused-badge{position:absolute;top:12px;left:12px;z-index:30;padding:6px 12px;border-radius:9999px;background:#6366F1;color:#fff;font-size:12px;font-weight:600;display:none}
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
.tool-btn.active{background:#6366F1;color:#fff;border-color:#6366F1}
.tool-btn[data-tool="text"]{font-size:16px}
.color-btn{border-radius:50%;border:2px solid transparent;cursor:pointer;transition:all .1s;width:22px;height:22px;padding:0;flex-shrink:0}
.color-btn.active{width:28px;height:28px;border-color:#6366F1;box-shadow:0 0 0 1px #6366F1}
.color-btn[data-color="#FFFFFF"]{border-color:rgba(255,255,255,.3)}
.color-btn[data-color="#FFFFFF"].active{border-color:#6366F1}
.stroke-btn{width:40px;height:44px;border:2px solid transparent;border-radius:8px;background:transparent;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:all .1s;padding:0}
.stroke-btn:hover{background:#1E3460}
.stroke-btn.active{background:#6366F1;border-color:#6366F1}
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
#topic-list{flex:1;overflow-y:auto;scrollbar-width:thin;scrollbar-color:#6366F1 #1E3460}
.topic-btn{width:100%;text-align:left;padding:16px 20px;border:none;border-bottom:1px solid rgba(255,255,255,.05);cursor:pointer;background:transparent;color:var(--hub-text-warm);font-size:18px;font-weight:600;display:flex;align-items:center;justify-content:space-between;transition:background .15s;font-family:inherit}
.topic-btn:hover{background:var(--hub-sidebar-hover)}
.topic-btn.active{background:#6366F1;color:#fff}
.topic-btn.active-exp{background:var(--hub-sidebar-active-expanded);color:#fff}
.topic-chevron{font-size:11px;color:#6366F1;transition:transform .15s;flex-shrink:0;margin-left:8px;display:inline-block}
.topic-btn.active .topic-chevron,.topic-btn.active-exp .topic-chevron{color:#fff}
.topic-chevron.open{transform:rotate(90deg)}
.subtopic-list{background:var(--hub-sidebar-subtopic-bg)}
.subtopic-btn{width:100%;text-align:left;padding:10px 16px 10px 28px;border:none;border-bottom:1px solid rgba(255,255,255,.04);cursor:pointer;background:transparent;color:var(--hub-text-warm-dim);font-size:14px;font-weight:500;display:flex;align-items:center;gap:8px;transition:background .15s;font-family:inherit}
.subtopic-btn:last-child{border-bottom:none}
.subtopic-btn:hover{background:var(--hub-sidebar-hover)}
.subtopic-btn.active{background:#6366F1;color:#fff}
.subtopic-tree{font-size:12px;color:#6366F1;opacity:.7;flex-shrink:0}
.subtopic-btn.active .subtopic-tree{color:#fff;opacity:1}
.subtopic-title{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#controls{padding:12px;border-top:1px solid rgba(255,255,255,.1);display:flex;flex-direction:column;gap:8px}
.ctrl-btn{width:100%;border-radius:4px;font-weight:600;cursor:pointer;transition:all .15s;display:flex;align-items:center;justify-content:center;gap:8px;font-family:inherit}
#btn-annotate{background:transparent;color:#6366F1;border:2px solid #6366F1;font-size:14px;padding:10px 16px}
#btn-annotate.active{background:#6366F1;color:#fff}
#btn-annotate:disabled{opacity:.3;cursor:default}
#btn-loop{background:transparent;color:#6366F1;border:2px solid #6366F1;font-size:18px;padding:12px 16px}
#btn-loop.active{background:#6366F1;color:#fff}
#btn-reset{background:transparent;color:var(--hub-text-warm);border:1px solid var(--hub-sidebar-border);font-size:18px;padding:10px 16px}
#btn-reset:hover{background:var(--hub-sidebar-hover)}
</style>
</head>
<body>
<header>
  <div class="banner-logo">${logoSvg}</div>
  <span class="banner-title">DemoStacker</span>
  <div class="banner-right">
    <button class="banner-btn" id="theme-btn" title="Toggle theme">${sunIcon}</button>
    <button class="banner-btn" id="fs-btn" title="Toggle fullscreen">${fsEnterIcon}</button>
  </div>
</header>
<div id="app">
  <div id="video-area">
    <div id="video-container">
      <div id="video-wrapper"></div>
      <div id="iframe-blocker"></div>
      <canvas id="annotation-canvas"></canvas>
      <div id="paused-badge">&#9208; PAUSED &#8212; Draw freely</div>
      <input type="text" id="text-input" placeholder="Type here&#8230;">
      <div id="empty-state">
        <div id="empty-icon">&#9654;</div>
        <p id="empty-label">Select a topic to begin</p>
      </div>
    </div>
    <div id="annotation-toolbar">
      <div class="tb">
        <div class="tb-tools">
          <button class="tool-btn active" data-tool="pen" title="Pen">&#9998;</button>
          <button class="tool-btn" data-tool="line" title="Line">&#9585;</button>
          <button class="tool-btn" data-tool="arrow" title="Arrow">&#8594;</button>
          <button class="tool-btn" data-tool="circle" title="Circle">&#9675;</button>
          <button class="tool-btn" data-tool="rect" title="Rectangle">&#9633;</button>
          <button class="tool-btn" data-tool="text" title="Text">T</button>
          <button class="tool-btn" data-tool="eraser" title="Undo last">&#9003;</button>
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
          <button class="action-btn" id="btn-undo" title="Undo" disabled>&#8617;</button>
          <button class="action-btn" id="btn-clear" title="Clear all" disabled>&#128465;</button>
        </div>
      </div>
    </div>
    <div id="video-title-bar"></div>
  </div>
  <aside id="sidebar">
    <div id="topic-list"></div>
    <div id="controls">
      <button class="ctrl-btn" id="btn-annotate" disabled>&#9998; Annotate</button>
      <button class="ctrl-btn" id="btn-loop">&#9654; Play Loop</button>
      <button class="ctrl-btn" id="btn-reset">&#8634; Reset</button>
    </div>
  </aside>
</div>
<script>
(function(){
'use strict';
var TOPICS=${topicsJson};
var activeTopic=null,activeVideo=null,isAnnotating=false,isLooping=false,loopQueue=[];
var shapes=[],currentTool='pen',currentColor='#EF4444',currentStroke=2;
var isDrawing=false,currentShape=null,textInputPos=null,videoEl=null;
var expandedTopicId=null,isDark=true;
var videoWrapper=document.getElementById('video-wrapper');
var iframeBlocker=document.getElementById('iframe-blocker');
var canvas=document.getElementById('annotation-canvas');
var ctx=canvas.getContext('2d');
var pausedBadge=document.getElementById('paused-badge');
var annoToolbar=document.getElementById('annotation-toolbar');
var videoTitleBar=document.getElementById('video-title-bar');
var emptyState=document.getElementById('empty-state');
var topicListEl=document.getElementById('topic-list');
var textInputEl=document.getElementById('text-input');
var btnAnnotate=document.getElementById('btn-annotate');
var btnLoop=document.getElementById('btn-loop');
var btnUndo=document.getElementById('btn-undo');
var btnClear=document.getElementById('btn-clear');
function escHtml(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function toYTEmbed(url){
  if(!url)return null;
  var m=url.match(/[?&]v=([^&]+)/);if(m)return 'https://www.youtube.com/embed/'+m[1];
  m=url.match(/youtu\\.be\\/([^?#]+)/);if(m)return 'https://www.youtube.com/embed/'+m[1];
  if(url.indexOf('youtube.com/embed/')!==-1)return url;
  return null;
}
function isLocal(url){return url&&(url.indexOf('/videos/')!==-1||/\\.(mp4|webm|ogg|mov)$/i.test(url));}
function loadVideo(url){
  videoWrapper.innerHTML='';videoEl=null;setAnnotating(false);
  if(!url){emptyState.style.display='flex';return;}
  emptyState.style.display='none';
  var yt=toYTEmbed(url);
  if(yt){var f=document.createElement('iframe');f.src=yt+'?autoplay=1&rel=0';f.allow='autoplay;fullscreen;picture-in-picture';f.allowFullscreen=true;videoWrapper.appendChild(f);}
  else if(/\\.(png|jpe?g|gif|svg|webp|avif|bmp)([?#]|$)/i.test(url)){var im=document.createElement('img');im.src=url;im.alt='';im.style.cssText='position:absolute;inset:0;width:100%;height:100%;object-fit:contain';videoWrapper.appendChild(im);}
  else{var v=document.createElement('video');v.src=url;v.controls=true;v.autoplay=true;v.loop=isLooping&&loopQueue.length<=1;v.addEventListener('ended',handleEnded);videoWrapper.appendChild(v);videoEl=v;}
}
function setAnnotating(on){
  isAnnotating=on;
  if(on){canvas.classList.add('active');iframeBlocker.classList.add('active');pausedBadge.classList.add('visible');annoToolbar.classList.add('visible');btnAnnotate.classList.add('active');btnAnnotate.textContent='\\u270f Stop Annotating';if(videoEl)videoEl.pause();}
  else{canvas.classList.remove('active');iframeBlocker.classList.remove('active');pausedBadge.classList.remove('visible');annoToolbar.classList.remove('visible');btnAnnotate.classList.remove('active');btnAnnotate.textContent='\\u270f Annotate';textInputEl.style.display='none';textInputPos=null;}
}
function selectTopic(topic){
  activeTopic=topic;isLooping=false;loopQueue=[];shapes=[];redrawAll();updateLoopBtn();
  if(topic.videos.length>0){activeVideo=topic.videos[0];loadVideo(topic.videos[0].url);updateTitleBar();}
  btnAnnotate.disabled=!activeVideo;renderTopics();
}
function selectVideo(topic,video){
  activeTopic=topic;activeVideo=video;isLooping=false;loopQueue=[];shapes=[];setAnnotating(false);loadVideo(video.url);updateTitleBar();updateLoopBtn();btnAnnotate.disabled=false;renderTopics();
}
function updateTitleBar(){
  if(!activeVideo){videoTitleBar.classList.remove('visible');return;}
  videoTitleBar.classList.add('visible');
  videoTitleBar.innerHTML=activeTopic?'<span class="title-topic">'+escHtml(activeTopic.name)+' /</span>'+escHtml(activeVideo.title):escHtml(activeVideo.title);
}
function toggleLoop(){
  if(isLooping){isLooping=false;loopQueue=[];if(videoEl)videoEl.loop=false;updateLoopBtn();renderTopics();return;}
  var marked=activeTopic?activeTopic.videos.filter(function(v){return v.loop;}):[];
  if(marked.length>0){loopQueue=marked;activeVideo=marked[0];shapes=[];setAnnotating(false);loadVideo(activeVideo.url);updateTitleBar();btnAnnotate.disabled=false;}
  else{if(!activeVideo)return;loopQueue=[];if(videoEl)videoEl.loop=true;}
  isLooping=true;updateLoopBtn();renderTopics();
}
function handleEnded(){
  if(!isLooping||loopQueue.length<=1)return;
  var i=-1;if(activeVideo){for(var k=0;k<loopQueue.length;k++){if(loopQueue[k].id===activeVideo.id){i=k;break;}}}
  activeVideo=loopQueue[(i+1)%loopQueue.length];loadVideo(activeVideo.url);updateTitleBar();renderTopics();
}
function updateLoopBtn(){btnLoop.classList.toggle('active',isLooping);btnLoop.innerHTML=isLooping?'\\u23f8 Looping\\u2026':'\\u25b6 Play Loop';}
function reset(){
  activeTopic=null;activeVideo=null;isLooping=false;loopQueue=[];shapes=[];setAnnotating(false);
  videoWrapper.innerHTML='';videoEl=null;emptyState.style.display='flex';
  videoTitleBar.classList.remove('visible');expandedTopicId=null;btnAnnotate.disabled=true;updateLoopBtn();renderTopics();redrawAll();
}
function renderTopics(){
  topicListEl.innerHTML='';
  TOPICS.forEach(function(topic){
    var isActive=activeTopic&&activeTopic.id===topic.id;
    var isExp=expandedTopicId===topic.id;
    var hasMulti=topic.videos.length>1;
    var wrap=document.createElement('div');
    var btn=document.createElement('button');
    btn.className='topic-btn'+(isActive&&!isExp?' active':'')+(isActive&&isExp?' active-exp':'');
    btn.innerHTML='<span>'+escHtml(topic.name)+'</span>'+(hasMulti?'<span class="topic-chevron'+(isExp?' open':'')+'">\\u25b6</span>':'');
    (function(t){btn.addEventListener('click',function(){
      if(hasMulti){var we=expandedTopicId!==t.id;expandedTopicId=we?t.id:null;if(we)selectTopic(t);else renderTopics();}
      else{expandedTopicId=t.id;selectTopic(t);}
    });})(topic);
    wrap.appendChild(btn);
    if(hasMulti&&isExp){
      var sub=document.createElement('div');sub.className='subtopic-list';
      topic.videos.forEach(function(video,idx){
        var isVA=activeVideo&&activeVideo.id===video.id;
        var sb=document.createElement('button');
        sb.className='subtopic-btn'+(isVA?' active':'');
        var last=idx===topic.videos.length-1;
        sb.innerHTML='<span class="subtopic-tree">'+(last?'\\u2514':'\\u251c')+'</span><span class="subtopic-title">'+escHtml(video.title)+'</span>';
        (function(tp,vd){sb.addEventListener('click',function(){selectVideo(tp,vd);});})(topic,video);
        sub.appendChild(sb);
      });
      wrap.appendChild(sub);
    }
    topicListEl.appendChild(wrap);
  });
}
function resizeCanvas(){var r=canvas.getBoundingClientRect();canvas.width=r.width||canvas.offsetWidth;canvas.height=r.height||canvas.offsetHeight;redrawAll();}
function getPoint(e){var r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)*(canvas.width/r.width),y:(e.clientY-r.top)*(canvas.height/r.height)};}
function drawShape(s){
  ctx.save();ctx.strokeStyle=s.color;ctx.fillStyle=s.color;ctx.lineWidth=s.strokeWidth;ctx.lineCap='round';ctx.lineJoin='round';
  if(s.type==='pen'&&s.points&&s.points.length>=2){ctx.beginPath();ctx.moveTo(s.points[0].x,s.points[0].y);for(var i=1;i<s.points.length;i++)ctx.lineTo(s.points[i].x,s.points[i].y);ctx.stroke();}
  else if(s.type==='line'&&s.start&&s.end){ctx.beginPath();ctx.moveTo(s.start.x,s.start.y);ctx.lineTo(s.end.x,s.end.y);ctx.stroke();}
  else if(s.type==='arrow'&&s.start&&s.end){var dx=s.end.x-s.start.x,dy=s.end.y-s.start.y,a=Math.atan2(dy,dx),hl=Math.max(16,s.strokeWidth*5);ctx.beginPath();ctx.moveTo(s.start.x,s.start.y);ctx.lineTo(s.end.x,s.end.y);ctx.stroke();ctx.beginPath();ctx.moveTo(s.end.x,s.end.y);ctx.lineTo(s.end.x-hl*Math.cos(a-Math.PI/6),s.end.y-hl*Math.sin(a-Math.PI/6));ctx.moveTo(s.end.x,s.end.y);ctx.lineTo(s.end.x-hl*Math.cos(a+Math.PI/6),s.end.y-hl*Math.sin(a+Math.PI/6));ctx.stroke();}
  else if(s.type==='circle'&&s.start&&s.end){var rx=Math.abs(s.end.x-s.start.x)/2,ry=Math.abs(s.end.y-s.start.y)/2,cx=(s.start.x+s.end.x)/2,cy=(s.start.y+s.end.y)/2;ctx.beginPath();ctx.ellipse(cx,cy,rx,ry,0,0,Math.PI*2);ctx.stroke();}
  else if(s.type==='rect'&&s.start&&s.end){ctx.beginPath();ctx.strokeRect(s.start.x,s.start.y,s.end.x-s.start.x,s.end.y-s.start.y);}
  else if(s.type==='text'&&s.start&&s.text){ctx.font='bold '+(s.strokeWidth*8+16)+'px Inter,sans-serif';ctx.fillText(s.text,s.start.x,s.start.y);}
  ctx.restore();
}
function redrawAll(){ctx.clearRect(0,0,canvas.width,canvas.height);shapes.forEach(function(s){drawShape(s);});if(currentShape)drawShape(currentShape);updateActionBtns();}
function updateActionBtns(){var h=shapes.length>0;btnUndo.disabled=!h;btnClear.disabled=!h;}
canvas.addEventListener('pointerdown',function(e){
  if(!isAnnotating)return;canvas.setPointerCapture(e.pointerId);
  if(currentTool==='text'){showTextInput(getPoint(e));return;}
  if(currentTool==='eraser')return;
  isDrawing=true;var pt=getPoint(e);
  currentShape=currentTool==='pen'?{type:'pen',color:currentColor,strokeWidth:currentStroke,points:[pt]}:{type:currentTool,color:currentColor,strokeWidth:currentStroke,start:pt,end:pt};
});
canvas.addEventListener('pointermove',function(e){
  if(!isAnnotating||!isDrawing||!currentShape)return;var pt=getPoint(e);
  if(currentShape.type==='pen')currentShape={type:'pen',color:currentShape.color,strokeWidth:currentShape.strokeWidth,points:currentShape.points.concat([pt])};
  else currentShape={type:currentShape.type,color:currentShape.color,strokeWidth:currentShape.strokeWidth,start:currentShape.start,end:pt};
  redrawAll();
});
canvas.addEventListener('pointerup',function(){
  if(!isAnnotating)return;
  if(currentTool==='eraser'){shapes=shapes.slice(0,-1);redrawAll();return;}
  if(!isDrawing||!currentShape)return;isDrawing=false;var s=currentShape;currentShape=null;
  var triv=s.type!=='pen'&&s.start&&s.end&&Math.abs(s.end.x-s.start.x)<3&&Math.abs(s.end.y-s.start.y)<3;
  if(!triv)shapes.push(s);redrawAll();
});
function showTextInput(pt){
  textInputPos=pt;textInputEl.value='';textInputEl.style.display='block';
  textInputEl.style.left=pt.x+'px';textInputEl.style.top=(pt.y-28)+'px';
  textInputEl.style.fontSize=(currentStroke*8+16)+'px';textInputEl.style.color=currentColor;
  textInputEl.style.borderBottomColor=currentColor;textInputEl.focus();
}
function commitText(){
  if(!textInputPos||!textInputEl.value.trim()){textInputEl.style.display='none';textInputPos=null;return;}
  shapes.push({type:'text',color:currentColor,strokeWidth:currentStroke,start:textInputPos,text:textInputEl.value.trim()});
  redrawAll();textInputEl.style.display='none';textInputPos=null;
}
textInputEl.addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();commitText();}if(e.key==='Escape'){textInputEl.style.display='none';textInputPos=null;}});
textInputEl.addEventListener('blur',commitText);
if(typeof ResizeObserver!=='undefined')new ResizeObserver(resizeCanvas).observe(canvas);
window.addEventListener('resize',resizeCanvas);resizeCanvas();
document.querySelectorAll('.tool-btn').forEach(function(b){b.addEventListener('click',function(){
  currentTool=b.getAttribute('data-tool');
  document.querySelectorAll('.tool-btn').forEach(function(x){x.classList.remove('active');});b.classList.add('active');
  canvas.style.cursor=currentTool==='eraser'?'cell':currentTool==='text'?'text':'crosshair';
});});
document.querySelectorAll('.color-btn').forEach(function(b){b.addEventListener('click',function(){
  currentColor=b.getAttribute('data-color');document.querySelectorAll('.color-btn').forEach(function(x){x.classList.remove('active');});b.classList.add('active');
});});
document.querySelectorAll('.stroke-btn').forEach(function(b){b.addEventListener('click',function(){
  currentStroke=parseInt(b.getAttribute('data-stroke'),10);document.querySelectorAll('.stroke-btn').forEach(function(x){x.classList.remove('active');});b.classList.add('active');
});});
btnUndo.addEventListener('click',function(){shapes=shapes.slice(0,-1);redrawAll();});
btnClear.addEventListener('click',function(){shapes=[];redrawAll();});
btnAnnotate.addEventListener('click',function(){if(!activeVideo)return;setAnnotating(!isAnnotating);});
btnLoop.addEventListener('click',toggleLoop);
document.getElementById('btn-reset').addEventListener('click',reset);
var SUN='${sunIcon.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}';
var MOON='${moonIcon.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}';
var themeBtn=document.getElementById('theme-btn');
function applyTheme(dark){isDark=dark;document.documentElement.classList.toggle('light',!dark);themeBtn.innerHTML=dark?SUN:MOON;try{localStorage.setItem('demostacker_theme',dark?'dark':'light');}catch(e){}}
themeBtn.addEventListener('click',function(){applyTheme(!isDark);});
try{var t=localStorage.getItem('demostacker_theme');applyTheme(t==='light'?false:true);}catch(e){applyTheme(true);}
var FSE='${fsEnterIcon.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}';
var FSX='${fsExitIcon.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}';
var fsBtn=document.getElementById('fs-btn');
fsBtn.addEventListener('click',function(){if(!document.fullscreenElement)document.documentElement.requestFullscreen&&document.documentElement.requestFullscreen();else document.exitFullscreen&&document.exitFullscreen();});
document.addEventListener('fullscreenchange',function(){fsBtn.innerHTML=document.fullscreenElement?FSX:FSE;});
renderTopics();updateActionBtns();updateLoopBtn();
})();
</script>
</body>
</html>`
}
