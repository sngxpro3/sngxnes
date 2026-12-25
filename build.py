#!/usr/bin/env python3
"""Bundle JSNES (Apache-2.0) + open-source homebrew ROMs into single HTML.
ROMs: LJ65 + Concentration Room (Damian Yerrick, GPL), Protector (Khopa, MIT).
"""
import base64, json
from pathlib import Path

HERE = Path(__file__).parent
CAND = Path.home() / "workspace/scripting-study/port-candidates"

roms = {
    "lfw": ("Light From Within Demo", HERE / "lfw.nes"),
}
rom_js = "window.ROMS = {\n" + ",\n".join(
    f'  {k}: {{ name: {json.dumps(name, ensure_ascii=False)}, '
    f'data: "{base64.b64encode(p.read_bytes()).decode()}" }}'
    for k, (name, p) in roms.items()) + "\n};"

bundle = (HERE / "jsnes.bundle.js").read_text()

html = """<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover">
<title>少年歌行 · 红白机</title>
<style>
* { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
body { margin:0; min-height:100dvh; background:linear-gradient(180deg,#1a1a2e,#16213e 60%,#0f3460);
  color:#fff; font-family:-apple-system,'PingFang SC',sans-serif; user-select:none; -webkit-user-select:none;
  display:flex; flex-direction:column; align-items:center;
  padding:calc(env(safe-area-inset-top,0px) + 10px) 10px calc(env(safe-area-inset-bottom,0px) + 10px); overflow:hidden; }
h1 { font-size:20px; margin:2px 0 8px; letter-spacing:2px; }
h1 span { color:#e94560; }
#screenWrap { width:min(96vw, calc((100dvh - 330px) * 1.0667)); background:#000; border-radius:10px;
  border:3px solid rgba(255,255,255,.18); box-shadow:0 18px 44px rgba(0,0,0,.55); overflow:hidden; }
canvas { display:block; width:100%; aspect-ratio:256/240; image-rendering:pixelated; }
#bar { display:flex; gap:8px; margin:10px 0 4px; flex-wrap:wrap; justify-content:center; }
.chip { border:2px solid rgba(255,255,255,.3); background:rgba(255,255,255,.08); color:#fff;
  border-radius:999px; padding:7px 13px; font-size:13px; font-weight:700; }
.chip.on { background:#e94560; border-color:#e94560; }
#pad { flex:1; width:min(96vw,480px); display:flex; align-items:center; justify-content:space-between; padding:6px 4px 0; }
#dpad { position:relative; width:200px; height:200px; }
.dbtn { position:absolute; width:56px; height:56px; background:rgba(255,255,255,.12);
  border:2px solid rgba(255,255,255,.3); color:#fff; font-size:19px; border-radius:12px; touch-action:none; }
.dbtn:active, .abtn:active, .sbtn:active { background:rgba(233,69,96,.75); }
#btnUp { left:72px; top:0; } #btnDown { left:72px; bottom:0; }
#btnLeft { left:0; top:72px; } #btnRight { right:0; top:72px; }
#ab { display:flex; gap:16px; align-items:flex-end; }
.abtn { width:68px; height:68px; border-radius:50%; background:rgba(233,69,96,.85);
  border:3px solid rgba(255,255,255,.45); color:#fff; font-size:21px; font-weight:900; touch-action:none; }
#btnB { margin-bottom:34px; background:rgba(245,158,11,.9); }
#sys { display:flex; gap:14px; margin-top:2px; }
.sbtn { border:2px solid rgba(255,255,255,.3); background:rgba(255,255,255,.1); color:#fff;
  border-radius:999px; padding:8px 20px; font-size:12px; font-weight:800; letter-spacing:1px; touch-action:none; }
#credit { font-size:10px; color:rgba(255,255,255,.55); margin-top:8px; text-align:center; line-height:1.5; }
</style>
</head>
<body>
<h1>红白机 <span>NES</span></h1>
<div id="screenWrap"><canvas id="screen" width="256" height="240"></canvas></div>
<div id="bar"></div>
<div id="pad">
  <div id="dpad">
    <button class="dbtn" id="btnUp">▲</button>
    <button class="dbtn" id="btnDown">▼</button>
    <button class="dbtn" id="btnLeft">◀</button>
    <button class="dbtn" id="btnRight">▶</button>
  </div>
  <div id="ab">
    <button class="abtn" id="btnB">B</button>
    <button class="abtn" id="btnA">A</button>
  </div>
</div>
<div id="sys">
  <button class="sbtn" id="btnSelect">SELECT</button>
  <button class="sbtn" id="btnStart">START</button>
  <button class="sbtn" id="btnReset">复位</button>
</div>
<div id="credit">少年歌行 · JSNES 模拟器（Apache-2.0）+ 开源自制 ROM<br>Light From Within Demo © Atarath（免费试玩版）</div>
<script>__ROM_JS__</script>
<script>__BUNDLE__</script>
<script>
(function(){
  var canvas = document.getElementById('screen');
  var ctx = canvas.getContext('2d');
  var img = ctx.createImageData(256, 240);
  var buf32 = new Uint32Array(img.data.buffer);
  var audioCtx = null, audioNode = null;
  var ringL = new Float32Array(16384), ringR = new Float32Array(16384);
  var ringW = 0, ringRpos = 0;
  function ensureAudio(){
    if (audioCtx) {
      if (audioCtx.state !== 'running') {
        ringRpos = ringW;
        var pr = audioCtx.resume(); if (pr && pr.catch) pr.catch(function(){});
      }
      return;
    }
    try {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      audioCtx.onstatechange = function(){
        if (audioCtx.state !== 'running') setTimeout(ensureAudio, 300);
      };
      audioNode = audioCtx.createScriptProcessor(1024, 0, 2);
      audioNode.onaudioprocess = function(e){
        var l = e.outputBuffer.getChannelData(0), r = e.outputBuffer.getChannelData(1);
        for (var i = 0; i < l.length; i++) {
          if (ringRpos < ringW) { var p = ringRpos & 16383; l[i] = ringL[p]; r[i] = ringR[p]; ringRpos++; }
          else { l[i] = 0; r[i] = 0; }
        }
      };
      audioNode.connect(audioCtx.destination);
    } catch(e) {}
  }
  var nes = new window.JSNES.NES({
    onFrame: function(frame){
      for (var i = 0; i < frame.length; i++) buf32[i] = 0xFF000000 | frame[i];
      ctx.putImageData(img, 0, 0);
    },
    onAudioSample: function(l, r){
      var p = ringW & 16383; ringL[p] = l; ringR[p] = r; ringW++;
      if (ringW - ringRpos > 12000) ringRpos = ringW - 8000;
    }
  });
  var C = window.JSNES.Controller;
  function loadRom(key){
    nes.loadROM(atob(window.ROMS[key].data));
    document.querySelectorAll('.chip').forEach(function(c){ c.classList.toggle('on', c.dataset.key === key); });
  }
  var bar = document.getElementById('bar');
  Object.keys(window.ROMS).forEach(function(key){
    var b = document.createElement('button');
    b.className = 'chip'; b.dataset.key = key; b.textContent = window.ROMS[key].name;
    b.addEventListener('click', function(){ ensureAudio(); loadRom(key); });
    bar.appendChild(b);
  });
  function bind(id, btn){
    var el = document.getElementById(id);
    function down(e){ e.preventDefault(); ensureAudio(); nes.buttonDown(1, btn); }
    function up(e){ e.preventDefault(); nes.buttonUp(1, btn); }
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', up);
    el.addEventListener('contextmenu', function(e){ e.preventDefault(); });
  }
  bind('btnUp', C.BUTTON_UP); bind('btnDown', C.BUTTON_DOWN);
  bind('btnLeft', C.BUTTON_LEFT); bind('btnRight', C.BUTTON_RIGHT);
  bind('btnA', C.BUTTON_A); bind('btnB', C.BUTTON_B);
  bind('btnStart', C.BUTTON_START); bind('btnSelect', C.BUTTON_SELECT);
  function extractNes(bytes){
    if (!(bytes[0] === 0x50 && bytes[1] === 0x4b)) return Promise.resolve(bytes);
    var dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    var eocd = -1;
    for (var i = bytes.length - 22; i >= 0; i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) return Promise.reject(new Error('bad zip'));
    var count = dv.getUint16(eocd + 10, true);
    var pos = dv.getUint32(eocd + 16, true);
    for (var n = 0; n < count; n++) {
      var method = dv.getUint16(pos + 10, true);
      var compSize = dv.getUint32(pos + 20, true);
      var nameLen = dv.getUint16(pos + 28, true);
      var extraLen = dv.getUint16(pos + 30, true);
      var commentLen = dv.getUint16(pos + 32, true);
      var localOff = dv.getUint32(pos + 42, true);
      var name = new TextDecoder().decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
      if (/\.nes$/i.test(name)) {
        var lNameLen = dv.getUint16(localOff + 26, true);
        var lExtraLen = dv.getUint16(localOff + 28, true);
        var dataStart = localOff + 30 + lNameLen + lExtraLen;
        var comp = bytes.subarray(dataStart, dataStart + compSize);
        if (method === 0) return Promise.resolve(comp);
        var stream = new DecompressionStream('deflate-raw');
        return new Response(new Blob([comp]).stream().pipeThrough(stream))
          .arrayBuffer().then(function(buf){ return new Uint8Array(buf); });
      }
      pos += 46 + nameLen + extraLen + commentLen;
    }
    return Promise.reject(new Error('no nes in zip'));
  }
  var fileBtn = document.createElement('button');
  fileBtn.className = 'chip'; fileBtn.textContent = '载入自己的游戏 (.nes/.zip)';
  var fileInput = document.createElement('input');
  fileInput.type = 'file'; fileInput.style.display = 'none';
  document.body.appendChild(fileInput);
  fileBtn.addEventListener('click', function(){ ensureAudio(); fileInput.click(); });
  fileInput.addEventListener('change', function(){
    var f = fileInput.files[0]; if (!f) return;
    var reader = new FileReader();
    reader.onload = function(){
      extractNes(new Uint8Array(reader.result)).then(function(bytes){
        if (!(bytes[0] === 0x4e && bytes[1] === 0x45 && bytes[2] === 0x53 && bytes[3] === 0x1a)) {
          fileBtn.textContent = '不是 NES 游戏文件'; return;
        }
        var s = '';
        for (var i = 0; i < bytes.length; i += 8192)
          s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
        try { nes.loadROM(s); fileBtn.textContent = f.name.slice(0, 18); }
        catch(e) { fileBtn.textContent = '不支持：' + e.message.slice(0, 24); }
        document.querySelectorAll('.chip').forEach(function(c){ c.classList.toggle('on', c === fileBtn); });
      }).catch(function(){ fileBtn.textContent = '文件读取失败'; });
    };
    reader.readAsArrayBuffer(f);
  });
  bar.appendChild(fileBtn);
  document.getElementById('btnReset').addEventListener('click', function(){ nes.reloadROM(); });
  var keymap = { ArrowUp:C.BUTTON_UP, ArrowDown:C.BUTTON_DOWN, ArrowLeft:C.BUTTON_LEFT, ArrowRight:C.BUTTON_RIGHT,
                 KeyX:C.BUTTON_A, KeyZ:C.BUTTON_B, Enter:C.BUTTON_START, ShiftRight:C.BUTTON_SELECT };
  document.addEventListener('keydown', function(e){ if (keymap[e.code] !== undefined) { ensureAudio(); nes.buttonDown(1, keymap[e.code]); e.preventDefault(); } });
  document.addEventListener('keyup', function(e){ if (keymap[e.code] !== undefined) nes.buttonUp(1, keymap[e.code]); });
  document.addEventListener('visibilitychange', function(){ if (!document.hidden) ensureAudio(); });
  window.addEventListener('pageshow', ensureAudio);
  window.addEventListener('focus', ensureAudio);
  window.addEventListener('pointerdown', ensureAudio);
  window.addEventListener('touchstart', ensureAudio);
  loadRom('lfw');
  var last = 0;
  function loop(t){
    requestAnimationFrame(loop);
    if (t - last < 15) return;
    last = t;
    try { nes.frame(); } catch(e) {}
  }
  requestAnimationFrame(loop);
})();
</script>
</body>
</html>"""
html = html.replace("__ROM_JS__", rom_js).replace("__BUNDLE__", bundle)
module = ("// Generated by build.py — JSNES (Apache-2.0) + open-source homebrew ROMs, "
          "bundled single-file. Do not edit by hand.\n"
          f"export const GAME_HTML = {json.dumps(html, ensure_ascii=False)}\n")
(HERE / "game-html.ts").write_text(module)
print("html bytes", len(html.encode()))
