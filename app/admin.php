<?php
require_once __DIR__ . '/../asset-version.php';
require_once __DIR__ . '/../asset-bundles.php';
/**
 * Second line of defence. .htaccess is not honoured by nginx, and some hosts
 * ignore it entirely — so this file guards itself rather than trusting the
 * web server to hide it. Fetching it directly still hits the login.
 */
require_once __DIR__ . '/../auth.php';
// Root-absolute, not '../login.php'. This file is never served from /app/ —
// app/.htaccess refuses that, because reaching it directly would skip the line
// above. It is only ever included by /portal.php at the web root, where '..'
// points above the document root and only resolves because browsers clamp it
// back. /apply.php passes the same absolute path.
$me = av_require_login(['super_admin', 'admin', 'staff'], '/login.php');
echo '<script>window.AV_USER=' . json_encode([
    'id' => $me['id'], 'name' => $me['name'], 'username' => $me['username'], 'role' => $me['role'],
], JSON_UNESCAPED_SLASHES) . ';</script>';
?>
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<?= av_bundle_css('admin-head') ?>
<?= av_bundle_js('admin-head') ?>
<title>Avesta Enterprises — Admin Portal</title>
<style>
:root{
  --navy:#163E33;--navy2:#0F2E24;--gold:#D98E3B;--gold2:#E8AE6E;
  --green:#198754;--red:#c0392b;--orange:#e67e22;--blue:#2980b9;
  --lgray:#F7F3EC;--mgray:#e0e0e0;--dgray:#444;--white:#fff;
  --sidebar:260px;--radius:10px;
}
*{box-sizing:border-box;margin:0;padding:0}
html{scroll-behavior:smooth}
body{font-family:Arial,sans-serif;background:#eef1f5;color:var(--dgray);min-height:100vh;-webkit-font-smoothing:antialiased}
::selection{background:var(--gold);color:var(--navy)}
::-webkit-scrollbar{width:5px;height:5px}
::-webkit-scrollbar-track{background:transparent}
::-webkit-scrollbar-thumb{background:rgba(217,142,59,.45);border-radius:99px}
::-webkit-scrollbar-thumb:hover{background:var(--navy)}

/* ── GLOBAL MOTION BASELINE ─────────────────────────────────────────────── */
button,.nav-item,.record-card,.doc-tile,.stat-card{transition:transform .15s ease,box-shadow .2s ease,background-color .2s ease,border-color .2s ease,opacity .2s ease}
button:not(:disabled):active{transform:scale(.97)}

/* ── SIDEBAR ── */
.sidebar{position:fixed;left:0;top:0;bottom:0;width:var(--sidebar);background:var(--navy2);display:flex;flex-direction:column;z-index:220;overflow-y:auto;transition:transform .3s cubic-bezier(.22,.61,.36,1)}
.sidebar-header{padding:20px 18px 16px;border-bottom:1px solid rgba(255,255,255,.08)}
.sb-logo{display:flex;align-items:center;gap:8px;margin-bottom:4px}
.sb-ae{background:var(--gold);color:var(--navy);font-weight:700;font-size:13pt;padding:3px 8px;border-radius:4px;font-family:Georgia,serif}
.sb-name{color:white;font-family:Georgia,serif;font-size:10pt;font-weight:700}
.sb-tag{color:rgba(255,255,255,.4);font-size:6.5pt;letter-spacing:1.5px;text-transform:uppercase;margin-top:2px}
.sb-admin-badge{margin-top:10px;display:inline-block;background:rgba(217,142,59,.15);border:1px solid rgba(217,142,59,.4);color:var(--gold);font-size:7pt;letter-spacing:1.5px;text-transform:uppercase;padding:3px 10px;border-radius:20px}
.sidebar-nav{flex:1;padding:12px 0}
.nav-section{padding:8px 18px 4px;color:rgba(255,255,255,.3);font-size:6pt;letter-spacing:2px;text-transform:uppercase;font-weight:600;margin-top:8px}
.nav-item{display:flex;align-items:center;gap:10px;padding:11px 18px;color:rgba(255,255,255,.65);cursor:pointer;transition:all .15s;border-left:3px solid transparent;font-size:9.5pt;text-decoration:none}
.nav-item:hover{background:rgba(255,255,255,.06);color:white}
.nav-item.active{background:rgba(217,142,59,.12);color:var(--gold);border-left-color:var(--gold)}
.nav-icon{font-size:13pt;min-width:20px;text-align:center}
svg.nav-icon{width:18px;height:18px;vertical-align:-3px;flex:0 0 auto}
svg.panel-icon{width:17px;height:17px;vertical-align:-2px;margin-right:7px;opacity:.75}
.nav-badge{background:var(--red);color:white;font-size:7pt;padding:2px 6px;border-radius:20px;margin-left:auto;font-weight:700}
.sidebar-footer{padding:14px 18px;border-top:1px solid rgba(255,255,255,.08)}
.lock-btn{display:flex;align-items:center;gap:8px;color:rgba(255,255,255,.5);font-size:8.5pt;cursor:pointer;background:none;border:none;font-family:Arial,sans-serif;padding:0;transition:color .2s;width:100%}
.lock-btn:hover{color:var(--gold)}

/* ── MAIN ── */
/* No sidebar to sit beside any more. */
.main{margin-left:0;min-height:100vh;display:flex;flex-direction:column}
.topbar{background:rgba(255,255,255,.97);backdrop-filter:blur(8px);padding:0 16px 0 28px;height:60px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid rgba(0,0,0,.07);box-shadow:0 2px 8px rgba(0,0,0,.06);position:sticky;top:0;z-index:170;overflow:visible}
/* An <h1> now — the portal had no level-one heading at all. The size
   is the bar's, not the browser's. */
.topbar-title{margin:0;font-size:13pt;font-weight:700;color:var(--navy)}
.topbar-right{display:flex;align-items:center;gap:14px}
.topbar-search{padding:8px 14px;border:1.5px solid var(--mgray);border-radius:20px;font-size:9pt;outline:none;width:220px;transition:border-color .2s}
.topbar-search:focus{border-color:var(--gold)}
.topbar-date{color:#646464;font-size:8.5pt}
.content{flex:1;padding:28px;overflow-y:auto}

/* ── PAGES ── */
.page{display:none}
.page.active{display:block;opacity:1;animation:pageIn .4s cubic-bezier(.22,.61,.36,1) backwards}
@keyframes pageIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}}

/* ── STAT CARDS ── */
.stats-row{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:18px;margin-bottom:28px}
/* One meaning for colour. These six cards carried top borders in gold,
 * orange, green, blue, gold and red, which made a lending dashboard look
 * like a toy and told the reader nothing: every card was a different colour,
 * so no colour meant anything. Now the default is quiet, and colour is spent
 * only where it says do something -- amber for work waiting, red for
 * refused. The rest are counts, and counts are not a warning. */
.stat-card{background:white;border-radius:14px;padding:16px 18px;box-shadow:0 1px 2px rgba(16,42,34,.06),0 4px 14px rgba(16,42,34,.05);border:1px solid var(--line,#dfe8e3);position:relative;overflow:hidden;transition:transform .2s,box-shadow .2s}
.stat-card:hover{transform:translateY(-3px);box-shadow:0 8px 24px rgba(0,0,0,.1)}
/* The emoji watermark is gone rather than redrawn: at 8% opacity behind the
 * figure it was noise, and the label already says what the number is. */
.sc-value{font-size:26pt;font-weight:700;color:var(--navy);line-height:1}
/* The money card carries ten characters where the count cards carry one. */
#s-total-amt{font-size:20pt;letter-spacing:-.015em;white-space:nowrap}
.sc-label{font-size:8pt;color:#646464;text-transform:uppercase;letter-spacing:.5px;margin-top:6px}
.sc-sub{font-size:8pt;color:#6a6a6a;margin-top:4px}
.stat-card.green .sc-value{color:var(--navy)}
.stat-card.red .sc-value{color:var(--red)}
.stat-card.orange .sc-value{color:var(--orange)}
.stat-card.blue .sc-value{color:var(--navy)}

/* ── TABLE ── */
.card{background:white;border-radius:14px;box-shadow:0 4px 20px rgba(0,0,0,.07),0 1px 4px rgba(0,0,0,.04);overflow:hidden;margin-bottom:24px}
.card-header{padding:16px 20px;border-bottom:1px solid #f0f0f0;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px}
.card-title{font-size:11pt;font-weight:700;color:var(--navy)}
.card-actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.btn{padding:8px 16px;border-radius:8px;font-size:8.5pt;font-weight:700;cursor:pointer;border:none;font-family:Arial,sans-serif;transition:all .2s cubic-bezier(.22,.61,.36,1);display:inline-flex;align-items:center;gap:5px}
.btn-primary{background:var(--navy);color:white}.btn-primary:hover{background:var(--gold);color:var(--navy)}
/* Navy on the brand gold measures 4.45:1 — just under the AA floor. A
   half-step lighter takes it to 5.37 and still reads as the gold button. */
.btn-gold{background:#E3A157;color:var(--navy);box-shadow:0 2px 10px rgba(217,142,59,.3)}.btn-gold:hover{background:var(--gold2);box-shadow:0 4px 14px rgba(217,142,59,.4);transform:translateY(-1px)}
.btn-ghost{background:transparent;border:1.5px solid var(--mgray);color:#666}.btn-ghost:hover{border-color:#6a6a6a}
.btn-danger{background:var(--red);color:white}.btn-danger:hover{background:#a93226}
.btn-sm{padding:5px 10px;font-size:7.5pt}
.filter-row{display:flex;gap:10px;flex-wrap:wrap;align-items:center;padding:14px 20px;background:#fafafa;border-bottom:1px solid #f0f0f0}
.filter-select{padding:7px 10px;border:1.5px solid var(--mgray);border-radius:6px;font-size:8.5pt;outline:none;background:white}
.filter-select:focus{border-color:var(--gold)}
.filter-label{font-size:8pt;color:#646464;white-space:nowrap}
table{width:100%;border-collapse:collapse;font-size:8.5pt}
th{background:#f8f8f8;color:var(--navy);padding:10px 14px;text-align:left;font-size:7.5pt;text-transform:uppercase;letter-spacing:.5px;font-weight:700;white-space:nowrap;border-bottom:2px solid var(--mgray)}
td{padding:11px 14px;border-bottom:1px solid #f5f5f5;vertical-align:middle;color:#444}
tr:hover td{background:#fafbfc}
tr:last-child td{border-bottom:none}
.td-name{font-weight:700;color:var(--navy)}
.td-amount{font-weight:700;color:var(--navy);font-family:Georgia,serif}

/* ── STATUS BADGE ── */
.badge{display:inline-block;padding:3px 10px;border-radius:20px;font-size:7pt;font-weight:700;letter-spacing:.5px;text-transform:uppercase;white-space:nowrap}
@keyframes pulse-dot{0%,100%{box-shadow:0 0 0 2px rgba(37,211,102,.3)}50%{box-shadow:0 0 0 5px rgba(37,211,102,.1)}}
.badge-new{background:#e8f4f8;color:#2980b9}
.badge-review{background:#fef9e7;color:#e67e22}
.badge-approved{background:#eafaf1;color:#198754}
.badge-disbursed{background:#d5f5e3;color:#0e6b3c}
.badge-repaid{background:#d1f2eb;color:#0a5c4a}
.badge-rejected{background:#fdf2f2;color:#c0392b}

/* ── STATUS SELECT ── */
.status-sel{border:1px solid var(--mgray);border-radius:4px;padding:4px 8px;font-size:8pt;outline:none;background:white;cursor:pointer}
.status-sel:focus{border-color:var(--gold)}

/* ── EMPTY STATE ── */
.empty-state{text-align:center;padding:60px 20px;color:#6a6a6a}
.empty-icon{font-size:48pt;margin-bottom:12px}
.empty-title{font-size:12pt;color:#6a6a6a;margin-bottom:6px;font-weight:600}
.empty-sub{font-size:9pt}

/* ── DETAIL MODAL ── */
.modal-overlay{display:none;position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:9000;align-items:flex-start;justify-content:center;padding:24px;overflow-y:auto}
.modal-overlay.open{display:flex}
.modal{background:white;border-radius:14px;width:100%;max-width:820px;overflow:hidden;margin:auto}
.modal-header{background:var(--navy);color:white;padding:18px 24px;display:flex;align-items:center;justify-content:space-between}
.modal-title{font-size:12pt;font-weight:700}
.modal-close{background:rgba(255,255,255,.15);border:none;color:white;width:32px;height:32px;border-radius:50%;font-size:14pt;cursor:pointer;display:flex;align-items:center;justify-content:center;line-height:1}
.modal-close:hover{background:rgba(255,255,255,.25)}
.modal-body{padding:24px;max-height:75vh;overflow-y:auto}
.modal-section{margin-bottom:22px}
.modal-section-title{font-size:9pt;font-weight:700;color:var(--gold);text-transform:uppercase;letter-spacing:1px;border-bottom:1px solid #f0f0f0;padding-bottom:6px;margin-bottom:12px}
.detail-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px 20px}
.detail-item label{font-size:7pt;color:#6a6a6a;text-transform:uppercase;letter-spacing:.5px;display:block;margin-bottom:2px}
.detail-item span{font-size:9.5pt;color:#333;font-weight:600;word-break:break-word}
.doc-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:10px;margin-top:8px}
.doc-tile{border:2px dashed #ddd;border-radius:8px;padding:14px 8px;text-align:center;cursor:pointer;transition:all .2s;background:#fafafa}
.doc-tile:hover{border-color:var(--gold);background:#fffbf5}
.doc-tile.has-doc{border-style:solid;border-color:var(--green);background:#f0fff4}
.doc-tile-icon{font-size:20pt;margin-bottom:6px}
.doc-tile-label{font-size:7pt;color:#555;font-weight:700;text-transform:uppercase;letter-spacing:.3px}
.doc-tile-status{font-size:7pt;margin-top:4px}
.sig-preview{border:1px solid #e8e8e8;border-radius:6px;padding:10px;text-align:center;background:#f9f9f9;margin-top:6px}
.sig-preview img{max-height:60px;max-width:100%}
.modal-footer{padding:16px 24px;background:#f8f8f8;border-top:1px solid #f0f0f0;display:flex;gap:10px;justify-content:flex-end}

/* ── DOC VIEWER ── */
#doc-viewer{display:none;position:fixed;inset:0;background:rgba(0,0,0,.92);z-index:9999;align-items:center;justify-content:center;padding:20px}
#doc-viewer.open{display:flex}
.dv-wrap{background:white;border-radius:12px;max-width:92vw;max-height:90vh;overflow:hidden;position:relative;min-width:320px;display:flex;flex-direction:column}
.dv-header{background:var(--navy);padding:12px 18px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-shrink:0}
/* Wraps rather than truncating. This is the document viewer's header, so the
   text is a filename — "NRC_front_…" tells you nothing about which applicant's
   scan is open, which is the one thing the header exists to say. */
.dv-title{color:white;font-weight:700;font-size:9.5pt;flex:1;min-width:0;white-space:normal;overflow-wrap:anywhere}
.dv-body{overflow:auto;text-align:center;padding:16px;flex:1}

/* ── CHARTS / MINI BARS ── */
.mini-bar-wrap{display:flex;flex-direction:column;gap:8px;margin-top:4px}
.mini-bar-row{display:flex;align-items:center;gap:10px;font-size:8pt}
.mini-bar-label{min-width:90px;color:#666;white-space:nowrap}
.mini-bar-track{flex:1;background:#f0f0f0;border-radius:4px;height:10px;overflow:hidden}
.mini-bar-fill{height:100%;background:linear-gradient(to right,var(--navy),var(--gold));border-radius:4px;transition:width .5s ease}
.mini-bar-val{min-width:50px;text-align:right;color:var(--navy);font-weight:700}

/* ── SPIN ANIMATION ── */
@keyframes spin { to { transform: rotate(360deg); } }

/* ── SYNC BANNER ── */
#sync-banner { pointer-events: none; }

/* ── MODAL SECTION ENHANCEMENTS ── */
.modal-section-title{font-size:8.5pt;font-weight:700;color:var(--gold);text-transform:uppercase;letter-spacing:1px;border-bottom:2px solid var(--gold);padding-bottom:6px;margin-bottom:12px}
.detail-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px 20px}
.detail-item label{font-size:7pt;color:#6a6a6a;text-transform:uppercase;letter-spacing:.5px;display:block;margin-bottom:2px}
.detail-item span{font-size:9.5pt;color:#333;font-weight:600;word-break:break-word;line-height:1.4}
.rv-divider-admin{grid-column:1/-1;font-size:8pt;font-weight:700;color:var(--gold);text-transform:uppercase;letter-spacing:.8px;padding:8px 0 4px;border-top:1px dashed #e0e0e0;margin-top:4px}

/* ── PRINT ── */
@media print{
  .sidebar,.topbar,.modal-overlay,.btn,.card-actions,.filter-row{display:none!important}
  .main{margin-left:0}
  .content{padding:0}
  body{background:white}
}

/* ── RESPONSIVE ── */
@media(max-width:768px){
  .sidebar{transform:translateX(-100%);z-index:1002;visibility:hidden;pointer-events:none;box-shadow:10px 0 32px rgba(0,0,0,.28)}
  .sidebar.open{transform:translateX(0);visibility:visible;pointer-events:auto}
  .main{margin-left:0}
  .stats-row{grid-template-columns:1fr 1fr}
  .detail-grid{grid-template-columns:1fr 1fr}
}


/* Keep the mobile header compact and notification settings within the viewport. */
#wa-panel{max-height:calc(100dvh - 160px);overflow-y:auto!important}
@media(max-width:768px){
  .topbar{height:auto;min-height:60px;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;padding:10px 12px}
  .topbar>div:first-child{min-width:0}
  /* Was a one-line ellipsis, which clipped the longer page names on a phone —
     the title is how you know which page you are on, so it wraps instead. */
  .topbar-title{font-size:11pt;white-space:normal;overflow-wrap:anywhere;line-height:1.25}
  /* Three controls on this row now, not two: the actions menu joined the
     search and the notifications button when the sidebar became a tab strip.
     Left at two columns, the menu wrapped onto a row of its own and the
     header grew to four rows deep before the tabs even started. */
  .topbar-right{grid-column:1/-1;width:100%;display:grid;
    grid-template-columns:minmax(0,1fr) auto auto;gap:8px;align-items:center}
  .topbar-search{width:100%;min-width:0;min-height:42px;font-size:16px}
  #wa-btn{min-width:44px;min-height:42px}
  /* The date is the one thing here nobody came for, and on a phone the
     header has to earn its height. */
  .topbar-date{display:none}
  /* Just the monogram: the words beside it are the page they are already on. */
  .tb-names{display:none}
  .tb-more-btn{min-width:44px;min-height:42px}
  .content{padding:16px 12px}
  #wa-panel{position:fixed!important;top:12px!important;right:12px!important;left:12px!important;width:auto!important;max-height:calc(100dvh - 24px);z-index:1100!important;border-radius:14px!important}
}
@media(max-width:520px){
  .stats-row,.detail-grid{grid-template-columns:1fr}
  .card-header{align-items:flex-start}
  .card-actions{width:100%}
  .card-actions .btn{flex:1 1 140px}
}

/* ── ADMIN FINE POLISH ─────────────────────────────────────────────────────── */
.modal-overlay{backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px)}
.modal{border-radius:16px;box-shadow:0 24px 64px rgba(0,0,0,.25)}
.filter-row input,.filter-row select{border:1.5px solid #e0e0e0;border-radius:8px;padding:8px 12px;font-size:9pt;outline:none;transition:border-color .2s,box-shadow .2s;background:white}
.filter-row input:focus,.filter-row select:focus{border-color:var(--gold);box-shadow:0 0 0 3px rgba(217,142,59,.12)}
.status-sel:focus{border-color:var(--gold);box-shadow:0 0 0 3px rgba(217,142,59,.12)}
.nav-section{padding:16px 18px 6px;font-size:7pt;color:rgba(255,255,255,.35);text-transform:uppercase;letter-spacing:1.2px;font-weight:700}
/* ── Currency converter (page-fx) ── */
.afx-row{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end}
.afx-f label{display:block;font-size:8pt;color:#646464;font-weight:700;text-transform:uppercase;letter-spacing:.5px;margin-bottom:6px}
.afx-f input,.afx-f select{width:100%;padding:10px 12px;border:1.5px solid #ddd;border-radius:7px;font-size:10pt;color:var(--navy);background:#fff;outline:none;font-family:inherit}
.afx-f input{font-weight:700;font-size:12pt}
.afx-f input:focus,.afx-f select:focus{border-color:var(--gold)}
.afx-swap{width:38px;height:38px;flex:0 0 38px;border-radius:50%;border:1.5px solid #ddd;background:var(--lgray);color:var(--navy);font-size:13pt;line-height:1;cursor:pointer}
.afx-swap:hover{border-color:var(--gold);color:var(--gold)}
.afx-out{margin-top:18px;background:var(--navy);color:#fff;border-radius:8px;padding:16px 18px}
.afx-out>div:first-child{display:flex;align-items:baseline;justify-content:space-between;gap:12px;flex-wrap:wrap}
.afx-out-lbl{font-size:8pt;font-weight:700;letter-spacing:.7px;text-transform:uppercase;opacity:.6}
.afx-out-val{font-size:19pt;font-weight:800;color:var(--gold2);letter-spacing:-.4px;overflow-wrap:anywhere}
.afx-out-pair{margin-top:8px;padding-top:9px;border-top:1px solid rgba(255,255,255,.13);font-size:8.5pt;opacity:.75}
.afx-board-head{margin-top:24px;margin-bottom:9px;font-size:8pt;color:#646464;font-weight:700;text-transform:uppercase;letter-spacing:.6px}
.afx-board{width:100%;border-collapse:collapse;font-size:9pt}
.afx-board th{text-align:left;padding:8px 10px;background:var(--lgray);color:var(--navy);font-size:7.5pt;text-transform:uppercase;letter-spacing:.5px;border-bottom:1.5px solid #e5e0d6}
.afx-board td{padding:9px 10px;border-bottom:1px solid #f0f0f0;color:#444}
.afx-board .num{text-align:right;font-variant-numeric:tabular-nums}
.afx-board tr:hover td{background:#fcfaf6}
.afx-board .cc{font-weight:700;color:var(--navy)}
.afx-board .cn{color:#6a6a6a;font-size:8pt}
.afx-dot{display:inline-block;width:7px;height:7px;border-radius:50%;background:#ccc;margin-right:7px;vertical-align:middle}
.afx-dot.good{background:var(--green)}.afx-dot.bad{background:var(--red)}.afx-dot.warn{background:var(--gold)}
@keyframes afxPulse{0%,100%{opacity:.3}50%{opacity:1}}
.afx-dot.busy{background:var(--gold);animation:afxPulse 1s infinite}
@media(max-width:600px){.afx-swap{transform:rotate(90deg);margin:0 auto}.afx-out-val{font-size:16pt}}
</style>

<!-- ═══════════════════════════════════════════════════════════════════════
     AVESTA UI KIT — shared design layer
     Tokens, toasts, dialogs, skeletons, empty states, motion, mobile.
     Namespaced .av-* so it cannot collide with existing page styles.
     ═══════════════════════════════════════════════════════════════════ -->
<style id="av-ui-kit">
:root{
  /* ── Ink & brand. Navy and gold are Avesta's; the rest are derived ── */
  --av-ink:#0C231C;
  --av-navy:#163E33;
  --av-navy-soft:#1E5244;
  --av-navy-wash:#EDF2F0;
  --av-gold:#D98E3B;
  --/* #A9661F measured 3.47:1 on the pale gold pill it labels. */
  av-gold-deep:#854E12;
  --av-gold-wash:#FDF3E4;
  --av-cream:#F7F3EC;
  --av-paper:#FFFFFF;
  --av-rule:#E4DED3;
  --/* #66766F measured 4.33:1 on the cream cards, under the 4.5 floor at
     the 7.5pt these labels use. One shade down clears it at 5.48 and
     is indistinguishable at that size. */
  av-muted:#566660;

  /* ── Semantic ── */
  --av-ok:#1B7A4F;      --av-ok-wash:#E8F5EE;
  --av-warn:#946219;    --av-warn-wash:#FDF4E3;
  --av-danger:#B5352B;  --av-danger-wash:#FBECEA;
  --av-info:#2B6C8C;    --av-info-wash:#E9F2F6;

  /* ── Elevation: layered, low-opacity. One light source, top-left ── */
  --av-e1:0 1px 2px rgba(12,35,28,.06), 0 1px 1px rgba(12,35,28,.04);
  --av-e2:0 2px 4px rgba(12,35,28,.06), 0 4px 12px rgba(12,35,28,.05);
  --av-e3:0 4px 8px rgba(12,35,28,.07), 0 12px 28px rgba(12,35,28,.08);
  --av-e4:0 8px 16px rgba(12,35,28,.09), 0 24px 56px rgba(12,35,28,.14);
  --av-ring:0 0 0 3px rgba(217,142,59,.28);

  /* ── Radius & motion ── */
  --av-r-sm:6px; --av-r:10px; --av-r-lg:16px; --av-r-pill:999px;
  --av-fast:120ms; --av-mid:220ms; --av-slow:380ms;
  --av-ease:cubic-bezier(.22,1,.36,1);
  --av-spring:cubic-bezier(.34,1.4,.64,1);
}

/* Money and any figure the eye compares down a column reads as tabular. */
.av-num,.r-val,.sc-value,.num,.fxc-res-val,#fx_out,#afx_out,
.mini-bar-val,.rv-val,.afx-out-val{font-variant-numeric:tabular-nums}

/* ═══ TOASTS ═══════════════════════════════════════════════════════════ */
#av-toasts{
  position:fixed;z-index:99999;display:flex;flex-direction:column;gap:10px;
  pointer-events:none;
  left:50%;transform:translateX(-50%);
  bottom:calc(18px + env(safe-area-inset-bottom));
  width:min(440px,calc(100vw - 24px));
}
@media(min-width:820px){
  #av-toasts{left:auto;right:24px;top:24px;bottom:auto;transform:none;width:400px}
}
.av-toast{
  pointer-events:auto;position:relative;overflow:hidden;
  display:flex;gap:12px;align-items:flex-start;
  background:var(--av-paper);border:1px solid var(--av-rule);
  border-left:4px solid var(--av-navy);
  border-radius:var(--av-r);box-shadow:var(--av-e3);
  padding:13px 40px 13px 14px;cursor:pointer;
  animation:avToastIn var(--av-mid) var(--av-spring) both;
}
@media(min-width:820px){.av-toast{animation-name:avToastInRight}}
.av-toast.av-out{animation:avToastOut 180ms ease-in forwards}
@keyframes avToastIn{from{opacity:0;transform:translateY(16px) scale(.97)}to{opacity:1;transform:none}}
@keyframes avToastInRight{from{opacity:0;transform:translateX(24px) scale(.97)}to{opacity:1;transform:none}}
@keyframes avToastOut{to{opacity:0;transform:scale(.96)}}
.av-toast-ico{
  flex:0 0 22px;height:22px;border-radius:50%;display:grid;place-items:center;
  font-size:12px;font-weight:800;color:var(--av-paper);background:var(--av-navy);
  margin-top:1px;
}
.av-toast-body{flex:1;min-width:0}
.av-toast-title{font-size:13.5px;font-weight:700;color:var(--av-ink);line-height:1.35}
.av-toast-msg{font-size:12.5px;color:var(--av-muted);line-height:1.5;margin-top:2px;
  white-space:pre-line;overflow-wrap:anywhere}
.av-toast-x{
  position:absolute;top:8px;right:8px;width:24px;height:24px;border:0;border-radius:6px;
  background:transparent;color:#9AA8A2;font-size:16px;line-height:1;cursor:pointer;
}
.av-toast-x:hover{background:var(--av-navy-wash);color:var(--av-ink)}
.av-toast-bar{position:absolute;left:0;bottom:0;height:2px;background:var(--av-navy);opacity:.35;
  animation:avToastBar linear forwards}
@keyframes avToastBar{from{width:100%}to{width:0}}
.av-toast.ok{border-left-color:var(--av-ok)}
.av-toast.ok .av-toast-ico,.av-toast.ok .av-toast-bar{background:var(--av-ok)}
.av-toast.warn{border-left-color:var(--av-warn)}
.av-toast.warn .av-toast-ico,.av-toast.warn .av-toast-bar{background:var(--av-warn)}
.av-toast.danger{border-left-color:var(--av-danger)}
.av-toast.danger .av-toast-ico,.av-toast.danger .av-toast-bar{background:var(--av-danger)}
.av-toast.info{border-left-color:var(--av-info)}
.av-toast.info .av-toast-ico,.av-toast.info .av-toast-bar{background:var(--av-info)}

/* ═══ DIALOGS ══════════════════════════════════════════════════════════ */
.av-dlg-back{
  position:fixed;inset:0;z-index:99998;display:flex;align-items:center;justify-content:center;
  padding:20px;background:rgba(9,26,21,.55);backdrop-filter:blur(4px);
  -webkit-backdrop-filter:blur(4px);
  animation:avFade var(--av-fast) ease-out both;
}
@keyframes avFade{from{opacity:0}to{opacity:1}}
.av-dlg-back.av-out{animation:avFade var(--av-fast) ease-in reverse forwards}
.av-dlg{
  background:var(--av-paper);border-radius:var(--av-r-lg);box-shadow:var(--av-e4);
  width:100%;max-width:420px;overflow:hidden;
  animation:avDlgIn var(--av-mid) var(--av-spring) both;
}
@keyframes avDlgIn{from{opacity:0;transform:translateY(14px) scale(.95)}to{opacity:1;transform:none}}
.av-dlg-head{display:flex;gap:14px;align-items:flex-start;padding:22px 22px 0}
.av-dlg-ico{
  flex:0 0 40px;height:40px;border-radius:12px;display:grid;place-items:center;font-size:19px;
  background:var(--av-navy-wash);color:var(--av-navy);
}
.av-dlg.danger .av-dlg-ico{background:var(--av-danger-wash);color:var(--av-danger)}
.av-dlg.warn .av-dlg-ico{background:var(--av-warn-wash);color:var(--av-warn)}
.av-dlg h4{margin:0;font-size:16px;font-weight:700;color:var(--av-ink);line-height:1.35}
.av-dlg p{margin:6px 0 0;font-size:13.5px;color:var(--av-muted);line-height:1.6;white-space:pre-line}
.av-dlg-in{margin:16px 22px 0}
.av-dlg-in input{
  width:100%;padding:11px 13px;border:1.5px solid var(--av-rule);border-radius:var(--av-r-sm);
  font-size:14px;color:var(--av-ink);font-family:inherit;background:var(--av-paper);
}
.av-dlg-in input:focus{outline:none;border-color:var(--av-gold);box-shadow:var(--av-ring)}
.av-dlg-foot{display:flex;gap:9px;justify-content:flex-end;padding:20px 22px 22px;margin-top:18px}
.av-dlg-foot button{
  border:1.5px solid transparent;border-radius:var(--av-r-sm);padding:10px 18px;
  font-size:13.5px;font-weight:700;cursor:pointer;font-family:inherit;
  transition:transform var(--av-fast) var(--av-ease),filter var(--av-fast),background var(--av-fast);
}
.av-dlg-foot button:active{transform:scale(.97)}
.av-dlg-cancel{background:var(--av-paper);border-color:var(--av-rule)!important;color:var(--av-ink)}
.av-dlg-cancel:hover{background:var(--av-navy-wash)}
.av-dlg-go{background:var(--av-navy);color:#fff}
.av-dlg-go:hover{filter:brightness(1.15)}
.av-dlg.danger .av-dlg-go{background:var(--av-danger)}
@media(max-width:520px){
  .av-dlg-back{align-items:flex-end;padding:0}
  .av-dlg{max-width:none;border-radius:var(--av-r-lg) var(--av-r-lg) 0 0;
    padding-bottom:env(safe-area-inset-bottom)}
  @keyframes avDlgIn{from{opacity:0;transform:translateY(100%)}to{opacity:1;transform:none}}
  .av-dlg-foot{flex-direction:column-reverse}
  .av-dlg-foot button{width:100%;padding:14px}
}

/* ═══ SKELETONS ════════════════════════════════════════════════════════ */
.av-sk{
  background:linear-gradient(90deg,#EFEBE3 25%,#F8F5EF 50%,#EFEBE3 75%);
  background-size:220% 100%;animation:avShimmer 1.3s linear infinite;
  border-radius:var(--av-r-sm);display:block;
}
@keyframes avShimmer{from{background-position:220% 0}to{background-position:-20% 0}}
.av-sk-line{height:11px;margin:7px 0}
.av-sk-line.w40{width:40%}.av-sk-line.w60{width:60%}.av-sk-line.w80{width:80%}

/* ═══ EMPTY STATES ═════════════════════════════════════════════════════ */
.av-empty{
  text-align:center;padding:52px 24px;color:var(--av-muted);
  animation:avRise var(--av-slow) var(--av-ease) both;
}
.av-empty-ico{
  width:56px;height:56px;margin:0 auto 16px;border-radius:16px;display:grid;place-items:center;
  font-size:24px;background:var(--av-navy-wash);color:var(--av-navy);
}
.av-empty h4{margin:0 0 6px;font-size:15px;font-weight:700;color:var(--av-ink)}
.av-empty p{margin:0 auto;font-size:13px;line-height:1.6;max-width:320px}
.av-empty .av-empty-act{
  margin-top:18px;display:inline-block;background:var(--av-navy);color:#fff;border:0;
  border-radius:var(--av-r-sm);padding:11px 20px;font-size:13px;font-weight:700;cursor:pointer;
  font-family:inherit;
}
.av-empty .av-empty-act:hover{filter:brightness(1.15)}

/* ═══ MOTION ═══════════════════════════════════════════════════════════ */
@keyframes avRise{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
.av-reveal{opacity:0;transform:translateY(18px)}
.av-reveal.av-in{opacity:1;transform:none;
  transition:opacity var(--av-slow) var(--av-ease),transform var(--av-slow) var(--av-ease)}

/* Buttons everywhere get a press response and a real focus ring */
button,.btn,input[type=submit]{
  transition:transform var(--av-fast) var(--av-ease),
             box-shadow var(--av-mid) var(--av-ease),
             background var(--av-fast),filter var(--av-fast),border-color var(--av-fast);
}
button:active:not(:disabled),.btn:active:not(:disabled){transform:scale(.975)}
:focus-visible{outline:2px solid var(--av-gold);outline-offset:2px;border-radius:4px}

/* Ripple origin for primary actions */
.av-ripple{position:relative;overflow:hidden}
.av-ripple>.av-rip{
  position:absolute;border-radius:50%;transform:scale(0);pointer-events:none;
  background:rgba(255,255,255,.42);animation:avRip 520ms var(--av-ease) forwards;
}
@keyframes avRip{to{transform:scale(2.6);opacity:0}}

/* Busy state for any button mid-request */
.av-busy{position:relative;color:transparent!important;pointer-events:none}
.av-busy::after{
  content:"";position:absolute;inset:0;margin:auto;width:16px;height:16px;border-radius:50%;
  border:2px solid currentColor;border-top-color:transparent;color:#fff;
  animation:avSpin .6s linear infinite;
}
@keyframes avSpin{to{transform:rotate(360deg)}}

/* ═══ THE SEAL — signature element ═════════════════════════════════════
   This product is a loan agreement, so the two figures that carry the
   commitment (total repayable, converted amount) are set like a stamp.
   Used in exactly two places so it stays meaningful.                    */
.av-seal{position:relative;display:inline-block;padding:2px 2px 2px 0}
.av-seal::before{
  content:"";position:absolute;inset:-9px -14px;border-radius:var(--av-r-sm);
  border:1.5px solid rgba(217,142,59,.42);
  background:linear-gradient(180deg,rgba(217,142,59,.10),rgba(217,142,59,.03));
  pointer-events:none;
}
.av-seal::after{
  content:"";position:absolute;inset:-5px -10px;border-radius:4px;
  border:1px dashed rgba(217,142,59,.34);pointer-events:none;
}

/* ═══ SCROLLBAR ════════════════════════════════════════════════════════ */
*::-webkit-scrollbar{width:10px;height:10px}
*::-webkit-scrollbar-track{background:transparent}
*::-webkit-scrollbar-thumb{background:#C9D3CE;border-radius:99px;border:3px solid transparent;
  background-clip:content-box}
*::-webkit-scrollbar-thumb:hover{background:#A9B7B1;background-clip:content-box}

@media(prefers-reduced-motion:reduce){
  *,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;
    transition-duration:.01ms!important}
  .av-reveal{opacity:1;transform:none}
}
</style>

<!-- ═══ AVESTA — ADMIN PORTAL REFINEMENT ═══════════════════════════════ -->
<style id="av-admin-polish">
body{
  font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;
  -webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;
}

/* ── Sidebar ────────────────────────────────────────────────────────── */
.nav-item{
  position:relative;border-radius:0 var(--av-r-sm) var(--av-r-sm) 0;
  transition:background var(--av-fast),color var(--av-fast),
             padding-left var(--av-mid) var(--av-ease);
}
.nav-item::before{
  content:"";position:absolute;left:0;top:6px;bottom:6px;width:3px;border-radius:0 3px 3px 0;
  background:var(--av-gold);transform:scaleY(0);transform-origin:center;
  transition:transform var(--av-mid) var(--av-spring);
}
.nav-item:hover{background:rgba(255,255,255,.06)}
.nav-item.active::before,.nav-item:hover::before{transform:scaleY(1)}
.nav-item.active{background:rgba(217,142,59,.14)}
.nav-icon{transition:transform var(--av-mid) var(--av-spring);display:inline-block}
.nav-item:hover .nav-icon{transform:scale(1.16)}
.nav-section{letter-spacing:.16em;opacity:.55}
.nav-badge{
  font-variant-numeric:tabular-nums;
  transition:transform var(--av-mid) var(--av-spring),background var(--av-fast);
}
.nav-item:hover .nav-badge{transform:scale(1.1)}

/* ── Cards ──────────────────────────────────────────────────────────── */
.card{
  box-shadow:var(--av-e1);border-radius:var(--av-r-lg)!important;
  transition:box-shadow var(--av-mid) var(--av-ease);
}
.card:hover{box-shadow:var(--av-e2)}
.card-header{border-bottom:1px solid var(--av-rule)}
.card-title{letter-spacing:-.01em}

/* ── Stat cards: the numbers are the dashboard, so give them room
      and a quiet accent rather than competing colour blocks. ────────── */
.stat-card{
  position:relative;overflow:hidden;box-shadow:var(--av-e1);
  border-radius:var(--av-r-lg)!important;
  transition:transform var(--av-mid) var(--av-ease),box-shadow var(--av-mid) var(--av-ease);
}
/* The accent bar. Neutral unless the card means something: amber for work
 * waiting, red for refused. A count is not a warning. */
.stat-card::before{
  content:"";position:absolute;left:0;top:0;bottom:0;width:3px;
  background:var(--sc-accent,#d7e2dc);
}
.stat-card.orange{--sc-accent:var(--orange)}
.stat-card.red{--sc-accent:var(--red)}

.stat-card:hover{transform:translateY(-3px);box-shadow:var(--av-e3)}
.sc-value{
  font-variant-numeric:tabular-nums;letter-spacing:-.03em;
  animation:avRise var(--av-slow) var(--av-ease) both;
}
.sc-label{letter-spacing:.1em;text-transform:uppercase}
.sc-sub{color:var(--av-muted)}

/* ── Table ──────────────────────────────────────────────────────────── */
.card table{border-collapse:separate;border-spacing:0}
.card thead th{
  position:sticky;top:0;z-index:2;background:var(--av-cream);
  border-bottom:1.5px solid var(--av-rule);
  letter-spacing:.09em;text-transform:uppercase;font-size:7.5pt;
  backdrop-filter:blur(6px);
}
#app-tbody tr{transition:background var(--av-fast),box-shadow var(--av-fast)}
#app-tbody tr:hover{background:var(--av-gold-wash)}
#app-tbody td{border-bottom:1px solid #F0ECE4;vertical-align:middle}
#app-tbody tr:last-child td{border-bottom:0}
.td-name{font-weight:700;color:var(--av-ink)}
.num{font-variant-numeric:tabular-nums}
.av-sk-row td{padding:14px 10px!important}

/* ── Status pills ───────────────────────────────────────────────────── */
.status-sel,select.status-sel{
  border-radius:var(--av-r-pill)!important;
  padding:5px 26px 5px 12px!important;font-weight:700;font-size:8pt;
  border-width:1.5px!important;cursor:pointer;
  transition:filter var(--av-fast),box-shadow var(--av-fast),transform var(--av-fast);
  appearance:none;-webkit-appearance:none;
  background-image:linear-gradient(45deg,transparent 50%,currentColor 50%),
                   linear-gradient(135deg,currentColor 50%,transparent 50%);
  background-position:right 12px center,right 7px center;
  background-size:5px 5px,5px 5px;background-repeat:no-repeat;
}
.status-sel:hover{filter:brightness(.97);transform:translateY(-1px)}
.status-sel:focus{outline:none;box-shadow:var(--av-ring)}

/* ── Filters ────────────────────────────────────────────────────────── */
.filter-select,#global-search{
  border-radius:var(--av-r-sm)!important;
  transition:border-color var(--av-fast),box-shadow var(--av-fast);
}
.filter-select:focus,#global-search:focus{
  outline:none;border-color:var(--av-gold)!important;box-shadow:var(--av-ring);
}
.filter-label{letter-spacing:.08em;text-transform:uppercase}

/* ── Buttons ────────────────────────────────────────────────────────── */
.btn{
  border-radius:var(--av-r-sm)!important;font-weight:700;letter-spacing:.02em;
  box-shadow:var(--av-e1);
}
.btn:hover:not(:disabled){box-shadow:var(--av-e2);filter:brightness(1.07)}
.btn-ghost{box-shadow:none}
.btn-ghost:hover{box-shadow:none;background:var(--av-navy-wash)}

/* ── Mini bars ──────────────────────────────────────────────────────── */
.mini-bar-track{border-radius:var(--av-r-pill);overflow:hidden;background:#EEEAE2}
.mini-bar-fill{
  border-radius:var(--av-r-pill);
  background:linear-gradient(90deg,var(--av-gold-deep),var(--av-gold));
  transition:width var(--av-slow) var(--av-ease);
}
.mini-bar-val{font-variant-numeric:tabular-nums}

/* ── Converter ──────────────────────────────────────────────────────── */
.afx-f input,.afx-f select{
  border-radius:var(--av-r-sm)!important;
  transition:border-color var(--av-fast),box-shadow var(--av-fast);
}
.afx-f input:focus,.afx-f select:focus{
  outline:none;border-color:var(--av-gold)!important;box-shadow:var(--av-ring);
}
.afx-swap{transition:transform var(--av-mid) var(--av-spring),border-color var(--av-fast)}
.afx-swap:hover{transform:rotate(180deg);border-color:var(--av-gold)}
.afx-out{
  border-radius:var(--av-r)!important;
  background:linear-gradient(150deg,#1B4A3C,var(--av-navy) 62%)!important;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.07);
}
.afx-out-val{
  position:relative;display:inline-block;
  font-variant-numeric:tabular-nums;letter-spacing:-.02em;
}
.afx-out-val::before{
  content:"";position:absolute;inset:-7px -12px;border-radius:var(--av-r-sm);
  border:1.5px solid rgba(232,174,110,.34);background:rgba(232,174,110,.07);
  pointer-events:none;
}
#afx_board tr{transition:background var(--av-fast)}
#afx_board tr:hover{background:var(--av-gold-wash)}
#afx_board .cc{font-weight:800;color:var(--av-navy)}
#afx_board .cn{color:var(--av-muted)}
.afx-board-head{letter-spacing:.1em;text-transform:uppercase}
.afx-dot{transition:background var(--av-fast)}

/* ── Modals ─────────────────────────────────────────────────────────── */
#backup-modal{backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px)}
#backup-modal>div{
  box-shadow:var(--av-e4)!important;
  animation:avDlgIn var(--av-mid) var(--av-spring) both;
}
#backup-modal button{transition:filter var(--av-fast),transform var(--av-fast) var(--av-ease)}

/* ── Sync banner ────────────────────────────────────────────────────── */
.sync-banner,#sync-banner{
  border-radius:var(--av-r-sm)!important;box-shadow:var(--av-e1);
  animation:avRise var(--av-mid) var(--av-ease) both;
}

/* ── Detail grid ────────────────────────────────────────────────────── */
.detail-grid{border-radius:var(--av-r)}
.detail-grid>div{transition:background var(--av-fast)}

/* ── Mobile ─────────────────────────────────────────────────────────── */
@media(max-width:900px){
  .nav-item{min-height:46px;display:flex;align-items:center}
  .stat-card{padding:16px}
  .sc-value{font-size:17pt}
  .card thead th{position:static;backdrop-filter:none}
  input,select{font-size:16px}   /* no iOS zoom-on-focus */
}
@media print{
  .sidebar,#av-toasts,.av-dlg-back,#backup-modal,.card-actions{display:none!important}
  .page{display:block!important}
  .card{box-shadow:none;border:1px solid #999}
}
</style>

<script>
/* ── Avesta network helpers ─────────────────────────────────────────────
   Defined in <head> so every consumer has them regardless of script order.

   A host with PHP disabled, a missing api.php, or a hosting error page all
   answer with HTML. Calling .json() on that throws the unhelpful
   "Unexpected token '<', "<!DOCTYPE "... is not valid JSON". These report
   what actually went wrong, and give the request a timeout that works. */
window.avReadJson = async function (res) {
  var body = null;
  if (res && typeof res.text === 'function') {
    try { body = await res.text(); } catch (e) { body = null; }
  }
  if (body === null) return res.json();            // stub or opaque response
  if (/^\s*<(!doctype|html|\?xml)/i.test(body)) {
    throw new Error(res.status === 404
      ? 'api.php was not found on the server'
      : 'The server sent a web page instead of data \u2014 check that PHP is running');
  }
  try { return JSON.parse(body); }
  catch (e) { throw new Error('The server sent data this page could not read'); }
};

window.avFetchJson = async function (url, opts, ms) {
  opts = opts || {};
  var ctrl = null, timer = null;
  if (typeof AbortController === 'function') {
    ctrl = new AbortController();
    opts.signal = ctrl.signal;
    timer = setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, ms || 12000);
  }
  try {
    var res = await fetch(url, opts);
    return { res: res, data: await window.avReadJson(res) };
  } finally { if (timer) clearTimeout(timer); }
};
</script>
<style>
.boz-panel{margin-top:20px;border:1px solid var(--av-line,#E3DED4);border-radius:12px;
  padding:18px;background:var(--av-paper,#fff);border-top:3px solid var(--av-gold,#D98E3B)}
.boz-head{display:flex;gap:12px;align-items:flex-start;margin-bottom:14px}
.boz-badge{flex:0 0 auto;font-size:7.5pt;font-weight:800;letter-spacing:.9px;text-transform:uppercase;
  /* Brand gold on navy is 4.45:1, just under the floor; the lighter gold is
     6.15 and reads the same at this size. */
  background:var(--av-navy,#163E33);color:#E9B06A;padding:5px 10px;border-radius:999px}
.boz-head strong{display:block;font-size:11pt;color:var(--av-navy,#163E33);margin-bottom:3px}
.boz-head p{margin:0;font-size:8.5pt;color:var(--av-muted,#566660);line-height:1.55}
.boz-current{font-size:9pt;padding:10px 12px;border-radius:8px;margin-bottom:14px;
  background:var(--av-cream,#F7F3EC);color:var(--av-navy,#163E33)}
.boz-current.stale{background:var(--av-warn-wash,#FDF4E3);color:var(--av-warn,#946219)}
.boz-current.none{background:var(--av-danger-wash,#FBEAE8);color:var(--av-danger,#C0392B)}
.boz-grid{display:grid;gap:12px;grid-template-columns:repeat(2,1fr)}
@media(min-width:680px){.boz-grid{grid-template-columns:repeat(4,1fr)}}
.boz-grid label{display:block;font-size:7.5pt;font-weight:700;letter-spacing:.7px;text-transform:uppercase;
  color:var(--av-muted,#566660);margin-bottom:5px}
.boz-grid input{width:100%;padding:9px 11px;border:1.5px solid var(--av-line,#E3DED4);border-radius:7px;
  font-size:10.5pt;font-weight:600;color:var(--av-navy,#163E33);background:#fff;font-family:inherit}
.boz-grid input:focus{outline:none;border-color:var(--av-gold,#D98E3B);
  box-shadow:0 0 0 3px rgba(217,142,59,.16)}
.boz-foot{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:14px}
.boz-save{background:var(--av-navy,#163E33);color:#E9B06A;border:none;border-radius:8px;
  padding:11px 20px;font-size:9pt;font-weight:700;letter-spacing:.4px;cursor:pointer;font-family:inherit}
.boz-save:hover:not(:disabled){background:#1F5344}
.boz-save:disabled{opacity:.55;cursor:default}
.boz-link{font-size:8.5pt;font-weight:600;color:var(--av-gold-deep,#96591A);text-decoration:none}
.boz-link:hover{text-decoration:underline}
.boz-mid{font-size:8.5pt;color:var(--av-muted,#566660);margin-left:auto}
</style>
<style>
/* === LOAN BOOK ========================================================= */
.book{background:var(--av-paper,#fff);border:1px solid var(--av-line,#E3DED4);
  border-radius:12px;padding:18px;margin:20px 0;border-top:3px solid var(--av-gold,#D98E3B)}
.book-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:16px}
.book-head h2,.book-head h3{font-size:12pt;color:var(--av-navy,#163E33);margin:0 0 2px}
.book-head p{margin:0;font-size:8.5pt;color:var(--av-muted,#566660)}
.book-refresh{font-size:8pt;font-weight:700;letter-spacing:.5px;text-transform:uppercase;
  color:var(--av-navy,#163E33);background:var(--av-cream,#F7F3EC);
  border:1.5px solid var(--av-line,#E3DED4);border-radius:7px;padding:8px 13px;
  cursor:pointer;font-family:inherit;white-space:nowrap}
.book-refresh:hover:not(:disabled){border-color:var(--av-gold,#D98E3B);color:var(--av-gold-deep,#96591A)}
.book-grid{display:grid;gap:10px;grid-template-columns:repeat(2,1fr)}
@media(min-width:760px){.book-grid{grid-template-columns:repeat(4,1fr)}}
.bk{background:var(--av-cream,#F7F3EC);border-radius:9px;padding:13px 14px;
  border-left:3px solid var(--av-navy,#163E33);display:flex;flex-direction:column;gap:3px}
.bk.danger{border-left-color:var(--av-danger,#C0392B);background:var(--av-danger-wash,#FBEAE8)}
.bk.warn{border-left-color:var(--av-warn,#946219);background:var(--av-warn-wash,#FDF4E3)}
.bk-lbl{font-size:7.5pt;font-weight:700;letter-spacing:.7px;text-transform:uppercase;
  color:var(--av-muted,#566660)}
.bk-val{font-size:15pt;font-weight:800;color:var(--av-navy,#163E33);letter-spacing:-.4px;
  font-variant-numeric:tabular-nums}
.bk.danger .bk-val{color:var(--av-danger,#C0392B)}
.bk.warn .bk-val{color:var(--av-warn,#946219)}
.bk-sub{font-size:8pt;color:var(--av-muted,#566660)}
.book-bar{height:8px;border-radius:99px;background:var(--av-cream,#F7F3EC);
  overflow:hidden;margin-top:16px;border:1px solid var(--av-line,#E3DED4)}
.book-bar-fill{height:100%;width:0;border-radius:99px;
  background:linear-gradient(90deg,var(--av-gold,#D98E3B),var(--av-ok,#1E7A4C));
  transition:width .5s cubic-bezier(.2,.8,.2,1)}
.book-note{margin:8px 0 0;font-size:8.5pt;color:var(--av-muted,#566660)}
@media(prefers-reduced-motion:reduce){.book-bar-fill{transition:none}}
</style>
<style>

/* A column heading that is there for a screen reader and not for the eye.
   An empty <th> leaves the column unannounceable. */
.th-quiet{font-size:0;color:transparent}

/* === TAB STRIP ========================================================
   Was a 21-item sidebar down the left. Gray asked for tabs across the top;
   the strip holds the pages only, and scrolls sideways on a narrow screen
   rather than wrapping to three rows or shrinking the labels to nothing. */
.tabstrip{position:sticky;top:60px;z-index:160;background:var(--navy2);
  border-bottom:3px solid var(--gold)}
.tabstrip-inner{display:flex;gap:2px;overflow-x:auto;scrollbar-width:none;
  padding:0 12px;-webkit-overflow-scrolling:touch}
.tabstrip-inner::-webkit-scrollbar{display:none}
.tabstrip .nav-item{
  display:inline-flex;align-items:center;gap:7px;white-space:nowrap;
  flex:0 0 auto;min-height:44px;padding:11px 15px;
  color:#cfdcd6;font-size:9pt;font-weight:600;text-decoration:none;cursor:pointer;
  border:0;border-bottom:3px solid transparent;margin-bottom:-3px;
  background:transparent;
}
.tabstrip .nav-item:hover{color:#fff;background:rgba(255,255,255,.06)}
.tabstrip .nav-item.active{color:var(--gold);border-bottom-color:var(--gold);background:rgba(217,142,59,.1)}
.tabstrip .nav-item:focus-visible{outline:3px solid var(--gold);outline-offset:-3px}
.tabstrip .nav-icon{font-size:11pt;line-height:1}
.tabstrip .nav-badge{background:#c0392b;color:#fff;border-radius:999px;
  padding:1px 7px;font-size:7.5pt;font-weight:800;line-height:1.6}

/* The brand moves out of the sidebar head and into the top bar. */
.tb-brand{display:flex;align-items:center;gap:9px;flex:0 0 auto}
/* Navy on brand gold measures 4.45:1 — just under the 4.5 floor. The
   lighter gold takes the same two letters to 6.15:1. */
.tb-ae{width:34px;height:34px;border-radius:8px;background:#E9B06A;color:var(--navy);
  display:grid;place-items:center;font-weight:800;font-size:10pt;letter-spacing:.5px}
.tb-names{min-width:0}
.tb-name{font-size:9pt;font-weight:800;color:var(--navy);line-height:1.15;white-space:nowrap}
.tb-tag{font-size:7pt;color:#5c6b64;text-transform:uppercase;letter-spacing:.1em;white-space:nowrap}

/* The actions that were sidebar items. */
.tb-more{position:relative;flex:0 0 auto}
.tb-more-btn{min-width:38px;min-height:38px;border:1.5px solid #ddd;border-radius:8px;
  background:none;cursor:pointer;font-size:14pt;line-height:1;color:var(--navy)}
.tb-more-btn:hover{background:#f5f5f5}
.tb-more-menu[hidden]{display:none}   /* a class display: beats [hidden] */
.tb-more-menu{position:absolute;right:0;top:46px;min-width:214px;background:#fff;
  border:1px solid #e3e3e3;border-radius:10px;box-shadow:0 10px 32px rgba(0,0,0,.18);
  padding:6px;z-index:300;display:flex;flex-direction:column}
.tb-more-menu button,.tb-more-menu a{
  display:block;width:100%;text-align:left;border:0;background:none;cursor:pointer;
  padding:9px 11px;border-radius:7px;font:inherit;font-size:9pt;color:var(--navy);
  text-decoration:none;min-height:36px}
.tb-more-menu button:hover,.tb-more-menu a:hover{background:#f3f6f4}
.tb-more-menu hr{border:0;border-top:1px solid #eee;margin:5px 2px}
.tb-more-menu .tb-signout{color:#b4232a;font-weight:700}

/* === STATUS CHIPS ======================================================
   The old "By Status" sidebar group, beside the table it filters. */
.status-chips{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px}
.status-chips .chip{
  display:inline-flex;align-items:center;gap:6px;min-height:34px;
  padding:7px 13px;border:1.5px solid var(--mgray,#e2e2e2);border-radius:999px;
  background:#fff;color:var(--navy);font:inherit;font-size:8.5pt;font-weight:650;
  cursor:pointer;white-space:nowrap}
.status-chips .chip:hover{border-color:var(--gold);background:#fffaf2}
.status-chips .chip:focus-visible{outline:3px solid var(--gold);outline-offset:2px}
.status-chips .chip.active{background:var(--navy);color:#fff;border-color:var(--navy)}
.status-chips .nav-badge{background:#c0392b;color:#fff;border-radius:999px;
  padding:1px 6px;font-size:7pt;font-weight:800}

@media(max-width:760px){
  .tb-names{display:none}
  .tabstrip{top:56px}
  .tabstrip .nav-item{padding:11px 12px;font-size:8.5pt}
}

/* === ACCOUNTS ========================================================== */
.acct-head{display:flex;align-items:flex-start;justify-content:space-between;gap:14px;margin-bottom:16px}
.acct-stats{display:grid;gap:10px;grid-template-columns:repeat(2,1fr);margin-bottom:18px}
/* ── Employers (salary check-off register) ──────────────────────────────
   The portal has its own stylesheet; .f-grid and .f-group belong to the
   public site and mean nothing here, which left these rows unstyled. Same
   idiom as the currency converter's .afx-f above. */
/* ── Under a company ───────────────────────────────────────────────────
   The stat cards had no rules of their own anywhere in this file — the
   accounts page has been rendering .acct-stat unstyled since it shipped.
   One definition here, used by both. */
.acct-stat{background:var(--paper,#fff);border:1px solid var(--mgray,#e6e6e6);
  border-radius:10px;padding:12px 14px;min-width:0}
.acct-stat b{display:block;font-size:13pt;font-weight:800;color:var(--navy);
  letter-spacing:-.3px;overflow-wrap:anywhere}
.acct-stat span{display:block;margin-top:2px;font-size:7.5pt;color:#5c6b64;
  text-transform:uppercase;letter-spacing:.07em}
/* Seven columns do not fit a phone, so the register scrolls in its own box
   rather than taking the page sideways with it. device-layout.js makes the
   container keyboard-reachable; this only gives it somewhere to scroll. */
#page-company .table-container{overflow-x:auto;-webkit-overflow-scrolling:touch;margin-top:4px}
#page-company tr.co-problem td{background:#fff8ee;color:#6b4a16;font-size:8pt;
  border-bottom:1px solid #f0e2cb;padding-top:7px;padding-bottom:9px}
#page-company .card{padding:18px 20px}
/* "Refresh" was wrapping to "Refr esh": the head is a flex row and the
   button had nothing stopping it being squeezed to nothing. */
#page-company .acct-head .btn{white-space:nowrap;flex:0 0 auto}
#page-company h3{color:var(--navy)}
#page-employers .card{padding:18px 20px}
#page-payroll .card{padding:18px 20px}
#page-payouts .card{padding:18px 20px}
#page-payouts h3{color:var(--navy);margin-bottom:4px}
#page-payouts h4{margin:0 0 6px;font-size:8.5pt;color:#b4232a;text-transform:uppercase;letter-spacing:.6px;font-weight:700}
#page-payouts ul{margin:8px 0 0;padding-left:20px;line-height:2.1;font-size:9.5pt}
#page-payroll h3{color:var(--navy);margin-bottom:4px}
#page-payroll h4{margin:0 0 6px;font-size:8.5pt;color:var(--navy);text-transform:uppercase;letter-spacing:.6px;font-weight:700}
#page-payroll ul{margin:6px 0 0;padding-left:20px;line-height:1.9;font-size:9.5pt}
.emp-row{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));margin:12px 0}
.emp-f label{display:block;font-size:7.5pt;color:#646464;font-weight:700;text-transform:uppercase;letter-spacing:.5px;margin-bottom:5px}
.emp-f input,.emp-f select{width:100%;padding:9px 11px;border:1.5px solid #ddd;border-radius:7px;font-size:9.5pt;color:var(--navy);background:#fff;outline:none;font-family:inherit}
.emp-f input:focus,.emp-f select:focus{border-color:var(--gold);box-shadow:0 0 0 3px rgba(217,142,59,.12)}
#page-employers h3{color:var(--navy);margin-bottom:4px}
#page-employers h4{margin:18px 0 4px;font-size:8pt;color:#646464;text-transform:uppercase;letter-spacing:.6px;font-weight:700}
#page-employers ul{margin:6px 0 12px;padding-left:20px;line-height:1.9;font-size:9.5pt}
#page-employers .table-container{margin-top:4px}
@media(min-width:760px){.acct-stats{grid-template-columns:repeat(5,1fr)}}
.acct-stat{background:var(--av-cream,#F7F3EC);border-radius:9px;padding:12px 14px;
  border-left:3px solid var(--av-navy,#163E33)}
.acct-stat b{display:block;font-size:15pt;font-weight:800;color:var(--av-navy,#163E33);
  font-variant-numeric:tabular-nums}
.acct-stat span{font-size:7.5pt;font-weight:700;letter-spacing:.7px;text-transform:uppercase;
  color:var(--av-muted,#566660)}
.acct-resets{background:var(--av-warn-wash,#FDF4E3);border:1px solid rgba(148,98,25,.35);
  border-radius:11px;padding:16px 18px;margin-bottom:18px}
.acct-resets h3{font-size:11pt;color:var(--av-warn,#946219);margin:0 0 4px}
.acct-resets > p{font-size:9pt;color:var(--av-muted,#566660);margin:0 0 12px;line-height:1.55}
.acct-reset-row{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;
  background:#fff;border-radius:8px;padding:10px 12px;margin-bottom:8px;font-size:9.5pt}
.acct-reset-row b{color:var(--av-navy,#163E33)}
.acct-reset-row .when{font-size:8.5pt;color:var(--av-muted,#566660)}
/* Add an account. Without this the labels and fields run inline and the
   card reads as one long sentence with boxes in it. */
.acct-new-grid{display:grid;gap:14px 18px;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));
  margin:14px 0 4px}
.acct-new-grid > div{display:flex;flex-direction:column;gap:5px;min-width:0}
.acct-new-grid label{font-size:9pt;font-weight:600;color:var(--av-navy,#163E33)}
.acct-new-grid input,.acct-new-grid select{width:100%;min-width:0;padding:9px 10px;font:inherit;
  font-size:10pt;border:1px solid rgba(22,62,51,.28);border-radius:6px;background:#fff}
.acct-new-grid input:focus-visible,.acct-new-grid select:focus-visible,
.acct-role-select:focus-visible{outline:2px solid #D98E3B;outline-offset:2px}
.acct-new-grid small{font-size:8pt;line-height:1.4}
/* The role control in each row. Sized so a tapped select is a real target. */
.acct-role-select{font:inherit;font-size:9pt;padding:6px 8px;min-height:34px;max-width:100%;
  border:1px solid rgba(22,62,51,.28);border-radius:6px;background:#fff}
.acct-pill{display:inline-block;font-size:7.5pt;font-weight:700;letter-spacing:.4px;
  text-transform:uppercase;padding:3px 8px;border-radius:999px}
.acct-pill.super_admin{background:rgba(22,62,51,.14);color:var(--av-navy,#163E33);border:1px solid rgba(22,62,51,.22)}
./* #96591A on the pale gold pill is 4.27:1; the pill tint is what makes it
   tight, so the ink goes one step darker rather than the tint lighter. */
.acct-pill.admin{background:rgba(217,142,59,.18);color:#7A470F}
.acct-pill.staff{background:rgba(91,155,255,.18);color:#1F5FA8}
.acct-pill.borrower{background:rgba(30,122,76,.14);color:#1E7A4C}
.acct-pill.off{background:var(--av-danger-wash,#FBEAE8);color:var(--av-danger,#C0392B)}
.acct-pill.temp{background:var(--av-warn-wash,#FDF4E3);color:var(--av-warn,#946219)}
.acct-temp{background:var(--av-navy,#163E33);color:#fff;border-radius:10px;padding:16px 18px;
  margin-top:10px;font-size:10pt;line-height:1.6}
.acct-temp code{display:block;font-size:16pt;font-weight:800;letter-spacing:1px;
  color:var(--av-gold-light,#E8AE6E);margin:8px 0;font-family:ui-monospace,Menlo,Consolas,monospace}
</style>
<?= av_bundle_css('admin-tail') ?>
</head>
<body>
<svg class="av-icons" aria-hidden="true" focusable="false" width="0" height="0" style="position:absolute"><symbol id="i-dashboard" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V11M10 20V5M16 20v-6M21 20H3"/></symbol><symbol id="i-applications" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3h7l5 5v13H7zM14 3v5h5M10 12h6M10 16h6"/></symbol><symbol id="i-company" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h16v11H4zM9 9V6a3 3 0 0 1 6 0v3M9 14h6"/></symbol><symbol id="i-employers" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 21V5l7-2v18M11 21h9V10h-9M7 8v0M7 12v0M7 16v0M15 13v0M15 17v0"/></symbol><symbol id="i-payroll" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7h18v10H3zM12 12a2.4 2.4 0 1 0 0-.01M6 10v0M18 14v0"/></symbol><symbol id="i-payouts" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11h18v9H3zM3 11l3-6h12l3 6M12 20v-6M9 17l3 3 3-3"/></symbol><symbol id="i-watchdog" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="2.6"/></symbol><symbol id="i-accounts" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.6"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/></symbol><symbol id="i-currency" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h13l-3-3M20 16H7l3 3"/><circle cx="12" cy="12" r="9" opacity=".35"/></symbol><symbol id="i-recycle" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13M10 11v6M14 11v6"/></symbol><symbol id="i-settings" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h10M18 7h2M4 12h3M11 12h9M4 17h8M16 17h4"/><circle cx="16" cy="7" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="14" cy="17" r="2"/></symbol></svg>

<!-- ═══ APP ═══ -->
<div id="app">

  <!-- SIDEBAR -->

  <!-- MAIN -->
  <div class="main">

    <?php /* <header>, so the brand, the page title and the actions sit in a
         banner landmark instead of outside every region. */ ?>
    <!-- TOP BAR -->
    <header class="topbar">
      <div style="display:flex;align-items:center;gap:10px">
      <div class="tb-brand">
        <div class="tb-ae">AE</div>
        <div class="tb-names">
          <div class="tb-name">Avesta Enterprises</div>
          <div class="tb-tag" id="tb-role">Admin Portal</div>
        </div>
      </div>
      <h1 class="topbar-title" id="topbar-title">Dashboard</h1>
      <span id="live-dot" title="Live sync active" style="width:8px;height:8px;background:#25D366;border-radius:50%;display:inline-block;box-shadow:0 0 0 2px rgba(37,211,102,.3);animation:pulse-dot 2s infinite"></span>
    </div>
      <div class="topbar-right">
        <input type="text" class="topbar-search" placeholder="🔍 Search applicants…" id="global-search" oninput="globalSearch()">
        <button onclick="toggleWaPanel()" title="Notification settings" aria-label="Notification settings" style="background:none;border:1.5px solid #ddd;border-radius:8px;padding:7px 12px;cursor:pointer;font-size:11pt;color:#163E33" id="wa-btn"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-3px"><path d="M18 8a6 6 0 1 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10.3 21a2 2 0 0 0 3.4 0"/></svg></button>
        <span class="topbar-date" id="topbar-date"></span>
        <?php /* The six action items from the old sidebar. A menu rather than
             six more buttons in a row that is already tight on a laptop. */ ?>
        <div class="tb-more">
          <button type="button" id="tb-more-btn" class="tb-more-btn" aria-haspopup="true"
                  aria-expanded="false" aria-controls="tb-more-menu" title="More actions">⋯</button>
          <div class="tb-more-menu" id="tb-more-menu" hidden role="menu" aria-labelledby="tb-more-btn">
            <button type="button" role="menuitem" onclick="fetchRemoteRecords(false)">🔄 Sync now</button>
            <button type="button" role="menuitem" onclick="exportRecords('xlsx')">Download Excel</button><button type="button" role="menuitem" onclick="exportRecords('pdf')">Download PDF</button><button type="button" role="menuitem" onclick="exportRecords('csv')">Download CSV</button>
            <button type="button" role="menuitem" onclick="window.print()">🖨️ Print report</button>
            <button type="button" role="menuitem" class="admin-only" onclick="openBackupModal()">📦 Backup / restore</button>
            <hr>
            <a role="menuitem" href="/recovery.php?setup=1">✉️ Recovery email</a>
            <a role="menuitem" href="/login.php?change=1">🔑 Change password</a>
            <button type="button" role="menuitem" class="tb-signout" onclick="doLogout()">🔒 Lock &amp; sign out</button>
          </div>
        </div>
      </div>
      <!-- Notification Settings Panel -->
      <div id="wa-panel" style="display:none;position:absolute;top:64px;right:24px;background:white;border-radius:12px;box-shadow:0 8px 32px rgba(0,0,0,.2);width:340px;z-index:200;border:1.5px solid #e0e0e0;overflow:hidden">
        <div style="background:#163E33;padding:14px 18px;display:flex;align-items:center;justify-content:space-between">
          <div style="color:white;font-weight:700;font-size:10pt">🔔 Notification Settings</div>
          <button onclick="toggleWaPanel(true)" style="background:rgba(255,255,255,.15);border:none;color:white;padding:3px 8px;border-radius:4px;cursor:pointer;font-size:11pt">✕</button>
        </div>
        <div style="display:flex;border-bottom:2px solid #f0f0f0">
          <button onclick="showNotifyTab('wa')" id="ntab-wa" style="flex:1;padding:10px;border:none;background:white;font-size:8pt;font-weight:700;color:#163E33;border-bottom:2px solid #163E33;cursor:pointer;margin-bottom:-2px">📱 WhatsApp</button>
          <button onclick="showNotifyTab('email')" id="ntab-email" style="flex:1;padding:10px;border:none;background:white;font-size:8pt;font-weight:600;color:#646464;cursor:pointer">📧 Email</button>
          <button onclick="showNotifyTab('browser')" id="ntab-browser" style="flex:1;padding:10px;border:none;background:white;font-size:8pt;font-weight:600;color:#646464;cursor:pointer">🖥 Browser</button>
        </div>
        <div id="ntab-content-wa" style="padding:16px 18px">
          <div id="wa-status" style="font-size:8pt;margin-bottom:12px;padding:8px 10px;border-radius:6px;background:#f5f5f5;color:#666">⚠️ Not configured yet</div>
          <div style="background:#e8f5e9;border-radius:7px;padding:10px 12px;margin-bottom:12px;font-size:8pt;color:#1b5e20;line-height:1.8">
            <strong>Setup (one time):</strong><br>
            1. Click the green button below to open WhatsApp<br>
            2. Send the pre-filled message to the bot<br>
            3. Bot replies with your API key in ~2 min<br>
            4. Paste your number + key below and Save
          </div>
          <button onclick="openWaFallback()" style="width:100%;background:#25D366;color:white;border:none;padding:10px;border-radius:6px;font-size:9pt;font-weight:700;cursor:pointer;margin-bottom:12px">🌐 Manage Numbers on TextMeBot</button>
          <label style="font-size:7pt;color:#646464;font-weight:700;display:block;margin-bottom:3px;text-transform:uppercase" for="wa-number-input">Your WhatsApp Number</label>
          <input id="wa-number-input" type="tel" placeholder="260971013108" value="260971013108" style="width:100%;padding:9px 11px;border:1.5px solid #ddd;border-radius:6px;font-size:9pt;margin-bottom:10px;outline:none">
          <label style="font-size:7pt;color:#646464;font-weight:700;display:block;margin-bottom:3px;text-transform:uppercase" for="wa-key-input">TextMeBot API Key</label>
          <input id="wa-key-input" type="text" placeholder="Enter API key after deployment" style="width:100%;padding:9px 11px;border:1.5px solid #ddd;border-radius:6px;font-size:9pt;margin-bottom:12px;outline:none">
          <div style="display:flex;gap:8px">
            <button onclick="saveWaSettings()" style="flex:1;background:#163E33;color:white;border:none;padding:9px;border-radius:6px;font-size:9pt;font-weight:700;cursor:pointer">💾 Save</button>
            <button onclick="testWa()" style="flex:1;background:#E3A157;color:#163E33;border:none;padding:9px;border-radius:6px;font-size:9pt;font-weight:700;cursor:pointer">🧪 Test</button>
          </div>
        </div>
        <!-- Sent by the server when the application is stored, so an
             application arriving overnight reaches somebody. What was here
             before opened a mailto: draft in this browser, which only worked
             if an admin already had the portal open. -->
        <div id="ntab-content-email" style="display:none;padding:16px 18px">
           <div style="font-size:9pt;font-weight:800;color:#163E33;margin:0 0 10px">Step 1 &middot; Let Avesta send email at all</div>
           <div style="font-size:8pt;color:#646464;margin:-4px 0 10px">Nothing below works until this one does &mdash; not the alerts, and not the sign-in codes your borrowers need.</div>
          <div style="border-top:1px solid #eee;margin-top:16px;padding-top:14px">
            <div id="mail-transport-status" style="font-size:8pt;margin-bottom:10px;padding:8px 10px;border-radius:6px;background:#f5f5f5;color:#666">Checking how email is sent…</div>
            <div style="background:#fff8ee;border-radius:7px;padding:10px 12px;margin-bottom:12px;font-size:8pt;color:#6b4a16;line-height:1.7">
              <strong>Outgoing mailbox.</strong> Avesta signs in to
              <code>smtp.hostinger.com</code> as <code>info@avesta.solutions</code> and sends as
              that address, so the domain's SPF record covers it and Gmail accepts it. Enter
              that mailbox's password — the same one you use in Hostinger webmail. It is stored
              on the server only, is never sent back to this page, and is kept out of backups
              and out of the code repository.
            </div>
            <label style="font-size:7pt;color:#646464;font-weight:700;display:block;margin-bottom:3px;text-transform:uppercase" for="mail-pass-input">Mailbox password for info@avesta.solutions</label>
            <input id="mail-pass-input" type="password" autocomplete="new-password" placeholder="Enter to save on the server" style="width:100%;padding:9px 11px;border:1.5px solid #ddd;border-radius:6px;font-size:9pt;margin-bottom:10px;outline:none">
            <div style="display:flex;gap:8px">
              <button onclick="saveMailPassword()" style="flex:1;background:#163E33;color:white;border:none;padding:9px;border-radius:6px;font-size:9pt;font-weight:700;cursor:pointer">Save password</button>
              <button onclick="testMailTransport()" style="flex:1;background:#E3A157;color:#163E33;border:none;padding:9px;border-radius:6px;font-size:9pt;font-weight:700;cursor:pointer">Send a test message</button>
            </div>
            <div id="mail-pass-status" style="margin-top:10px;font-size:8pt;color:#646464"></div>

           <div style="border-top:1px solid #eee;margin-top:18px;padding-top:14px">
           <div style="font-size:9pt;font-weight:800;color:#163E33;margin:0 0 10px">Step 2 &middot; Choose who gets told about new applications</div>
          <div style="background:#e3f2fd;border-radius:7px;padding:10px 12px;margin-bottom:14px;font-size:8pt;color:#0d47a1;line-height:1.7">
            <strong>Email alerts:</strong> Avesta sends these itself the moment an application
            is saved — you do not have to be signed in, or have this page open. The message
            carries the name, amount and reference and nothing else; everything about the
            applicant stays behind a sign-in.
          </div>
          <label style="font-size:7pt;color:#646464;font-weight:700;display:block;margin-bottom:3px;text-transform:uppercase" for="notify-email-input">Send alerts to</label>
          <input id="notify-email-input" type="text" placeholder="you@gmail.com, desk@avesta.solutions" style="width:100%;padding:9px 11px;border:1.5px solid #ddd;border-radius:6px;font-size:9pt;margin-bottom:6px;outline:none">
          <div style="font-size:7.5pt;color:#646464;margin-bottom:10px">Separate several addresses with commas.</div>
          <label style="display:flex;gap:8px;align-items:center;font-size:8.5pt;margin-bottom:12px;cursor:pointer">
            <input type="checkbox" id="notify-email-on"> <span>Email me when a new application arrives</span>
          </label>
          <button onclick="saveServerNotify()" style="width:100%;background:#163E33;color:white;border:none;padding:10px;border-radius:6px;font-size:9pt;font-weight:700;cursor:pointer;margin-bottom:8px">Save who gets alerted</button>
          <button onclick="testServerNotify()" style="width:100%;background:#E3A157;color:#163E33;border:none;padding:10px;border-radius:6px;font-size:9pt;font-weight:700;cursor:pointer">Send a test alert to those addresses</button>
          <div id="email-notify-status" style="margin-top:10px;font-size:8pt;color:#646464"></div>
           </div>
        </div>
        <div id="ntab-content-browser" style="display:none;padding:16px 18px">
          <div style="background:#f3e5f5;border-radius:7px;padding:10px 12px;margin-bottom:14px;font-size:8pt;color:#4a148c;line-height:1.7">
            <strong>Browser notifications:</strong> Instant desktop/phone popup when a borrower submits — even when the admin tab is in the background. Works on Chrome, Firefox, Edge.
          </div>
          <div id="browser-notif-status" style="font-size:8pt;color:#666;margin-bottom:12px;padding:8px;background:#f5f5f5;border-radius:6px">Checking status...</div>
          <button onclick="enableBrowserNotif()" style="width:100%;background:#163E33;color:white;border:none;padding:10px;border-radius:6px;font-size:9pt;font-weight:700;cursor:pointer;margin-bottom:8px">🔔 Enable Browser Notifications</button>
          <button onclick="testBrowserNotif()" style="width:100%;background:#E3A157;color:#163E33;border:none;padding:10px;border-radius:6px;font-size:9pt;font-weight:700;cursor:pointer">🧪 Send Test Notification</button>
        </div>
      </div>

    </header>

  <?php /* From the call: "let there be a tab for each information that can be
         clicked… let it not be vertically aligned. I feel let it be in tab
         format."

         So the sidebar is a strip of tabs across the top. Of the twenty-one
         things that used to be stacked down the left, nine were pages, six
         were status filters on the Applications page and six were actions —
         which is why the strip is not twenty-one tabs long. The filters moved
         into Applications as chips, where the thing they filter is; the
         actions moved into the menu at the top right. Nothing was dropped.

         Every tab keeps the class, the id and the onclick it had as a sidebar
         item, so showPage(), the role gates that unhide particular entries and
         the unread badges all go on working untouched. */ ?>
    <nav class="tabstrip" id="tabstrip" aria-label="Portal sections">
      <div class="tabstrip-inner" id="tabstrip-inner">
        <a class="nav-item active" onclick="showPage('dashboard')" href="javascript:void(0)">
          <svg class="nav-icon" aria-hidden="true"><use href="#i-dashboard"/></svg> Dashboard
        </a>
        <a class="nav-item" onclick="showPage('applications')" href="javascript:void(0)">
          <svg class="nav-icon" aria-hidden="true"><use href="#i-applications"/></svg> Applications
          <span class="nav-badge" id="nav-new-count">0</span>
        </a>
        <a class="nav-item" id="nav-company" hidden onclick="showPage('company')" href="javascript:void(0)">
          <svg class="nav-icon" aria-hidden="true"><use href="#i-company"/></svg> Under a company
          <span id="nb-company" class="nav-badge" style="background:#c0392b;display:none"></span>
        </a>
        <a class="nav-item" id="nav-employers" hidden onclick="showPage('employers')" href="javascript:void(0)">
          <svg class="nav-icon" aria-hidden="true"><use href="#i-employers"/></svg> Employers
        </a>
        <a class="nav-item" id="nav-payroll" hidden onclick="showPage('payroll')" href="javascript:void(0)">
          <svg class="nav-icon" aria-hidden="true"><use href="#i-payroll"/></svg> Payroll
        </a>
        <a class="nav-item" id="nav-payouts" hidden onclick="showPage('payouts')" href="javascript:void(0)">
          <svg class="nav-icon" aria-hidden="true"><use href="#i-payouts"/></svg> Payouts
          <span id="nb-payouts" class="nav-badge" style="background:#d98e3b;display:none"></span>
        </a>
        <a class="nav-item" id="nav-watchdog" hidden onclick="showPage('watchdog')" href="javascript:void(0)">
          <svg class="nav-icon" aria-hidden="true"><use href="#i-watchdog"/></svg> Needs a look
          <span id="nb-watchdog" class="nav-badge" style="background:#c0392b;display:none"></span>
        </a>
        <a class="nav-item" id="nav-accounts" hidden onclick="showPage('accounts')" href="javascript:void(0)">
          <svg class="nav-icon" aria-hidden="true"><use href="#i-accounts"/></svg> Accounts
        </a>
        <a class="nav-item" id="nav-recycle" hidden onclick="showPage('recycle')" href="javascript:void(0)">
          <svg class="nav-icon" aria-hidden="true"><use href="#i-recycle"/></svg> Recycle bin
          <span id="nb-recycle" class="nav-badge" style="background:#6b7a73;display:none"></span>
        </a>
        <a class="nav-item" onclick="showPage('fx')" href="javascript:void(0)">
          <svg class="nav-icon" aria-hidden="true"><use href="#i-currency"/></svg> Currency
        </a>
        <a class="nav-item admin-only" onclick="showPage('settings')" href="javascript:void(0)">
          <svg class="nav-icon" aria-hidden="true"><use href="#i-settings"/></svg> Settings
        </a>
      </div>
    </nav>

    <?php /* <main>, not a div: there was no main landmark on this portal at
         all, so there was nothing for a screen-reader user to skip to and
         every section counted as content outside any region. */ ?>
    <!-- CONTENT -->
    <main class="content" id="content">

      <!-- ── DASHBOARD PAGE ── -->
      <!-- ═══ UNDER A COMPANY ═════════════════════════════════════════ -->
      <?php /* The people signed under a company agreement, grouped by the
           company. "A company applying" means a company that has an agreement
           with Avesta for the employees on its register to borrow, repaid
           over a stipulated period of about a month.

           Staff needed this as a list of its own: who is on which register,
           what each owes, and what to ask each payroll office for. Every
           figure comes from av_company_book(), which is built on the same
           function as the employer's own portal — so what Avesta says down
           the phone and what the payroll office is looking at are the same
           number, worked out once. */ ?>
      <div class="page" id="page-company">
        <div class="acct-head">
          <div>
            <h2 class="page-title">Under a company</h2>
            <p class="page-sub">Everyone borrowing against an employer agreement, grouped by
               the company. The companies owing most this month come first, because the
               list is for deciding who to ring. Figures are the same ones each employer
               sees in their own portal.</p>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" id="co-refresh">Refresh</button>
        </div>

        <div class="card" style="margin-bottom:18px">
          <div class="emp-row">
            <div class="emp-f"><label for="co-period">Month</label>
              <input id="co-period" type="month"></div>
          </div>
          <div id="co-note" aria-live="polite"></div>
        </div>

        <div class="acct-stats" id="co-stats"></div>
        <div id="co-list"></div>
      </div>

      <!-- ═══ ACCOUNTS (admins only) ══════════════════════════════════════ -->
      <div class="page" id="page-recycle">
        <div class="panel">
          <h2><svg class="panel-icon" aria-hidden="true"><use href="#i-recycle"/></svg> Recycle bin</h2>
          <p class="muted" id="recycle-intro">A deleted application waits here for 48 hours with its
             documents, so a deletion made by mistake can be undone. After that it and the uploaded
             documents are destroyed for good and cannot be recovered from here.</p>
          <p class="muted" style="margin-top:6px">The clock is checked whenever an admin opens this
             screen, so a record is destroyed on the first visit after its 48 hours rather than at
             the exact minute.</p>
          <div style="margin:14px 0"><button type="button" class="btn-secondary" id="recycle-refresh">Refresh</button></div>
          <div id="recycle-list"><p class="muted">Loading&hellip;</p></div>
        </div>
      </div>
      <div class="page" id="page-accounts">
        <div class="acct-head">
          <div>
            <h2 class="page-title">Accounts</h2>
            <p class="page-sub" id="acct-sub">Everyone who has registered with Avesta.</p>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" id="acct-refresh">Refresh</button>
        </div>

        <div class="acct-stats" id="acct-stats"></div>

        <div class="acct-resets" id="acct-resets" hidden>
          <h3>Password help requested</h3>
          <p>These people could not sign in and asked for help. Confirm who they are on the phone
             &mdash; name, NRC and the number on the account &mdash; before resetting anything.</p>
          <div id="acct-reset-list"></div>
        </div>

        <div id="acct-temp-output" aria-live="polite"></div>

        <!-- There was no way to create an account from the portal at all:
             createUser existed in api.php and nothing ever called it, so the
             only accounts that could exist were the ones already there.
             Hidden for anyone who is not a Super Admin, and the server
             refuses it for them regardless. -->
        <div class="card" id="acct-new-card" hidden style="margin-top:20px">
          <h3>Add an account</h3>
          <p class="page-sub">An administrator can see and act on everything in the loan
             book. Only add one for somebody who needs all of it.</p>
          <form id="acct-new-form" autocomplete="off">
            <div class="acct-new-grid">
              <div>
                <label for="acct-new-name">Full name</label>
                <input id="acct-new-name" name="name" type="text" required
                       autocomplete="off" placeholder="Mary Banda">
              </div>
              <div>
                <label for="acct-new-username">Username</label>
                <input id="acct-new-username" name="username" type="text" required
                       autocomplete="off" placeholder="mary.banda"
                       pattern="[A-Za-z0-9._-]{3,32}">
                <small class="when">3&ndash;32 letters, numbers, dot, dash or underscore.</small>
              </div>
              <div>
                <label for="acct-new-email">Recovery email</label>
                <input id="acct-new-email" name="email" type="email"
                       autocomplete="off" placeholder="mary@example.com">
                <small class="when">Optional, but without one they cannot reset their own
                   password.</small>
              </div>
              <div>
                <label for="acct-new-role">Role</label>
                <select id="acct-new-role" name="role">
                  <option value="staff" selected>Staff</option>
                  <option value="admin">Administrator</option>
                  <option value="super_admin">Super Admin</option>
                </select>
                <small class="when" id="acct-new-role-means"></small>
              </div>
              <div>
                <label for="acct-new-password">First password</label>
                <input id="acct-new-password" name="password" type="text" required
                       autocomplete="off" placeholder="Read it to them, then they change it">
                <small class="when">Shown as you type so you can read it out. They are asked
                   to change it when they first sign in.</small>
              </div>
            </div>
            <p><button type="submit" class="btn btn-primary" id="acct-new-go">Create the account</button></p>
            <div id="acct-new-note" aria-live="polite"></div>
          </form>
        </div>

        <div class="table-container">
          <table>
            <thead>
              <tr>
                <th>Name</th><th>Username</th><th>Recovery email</th><th>Role</th><th>Registered</th>
                <th>Last signed in</th><th>Applications</th><th>Status</th><th>Actions</th>
              </tr>
            </thead>
            <tbody id="acct-tbody"></tbody>
          </table>
        </div>
        <div class="acct-resets" style="margin-top:20px"><h3>Recent account recovery activity</h3><div id="acct-recovery-history"></div></div>

        <!-- Removed from the page entirely for anyone who is not a Super Admin.
             One download is every application, every NRC scan and every
             password hash on the server. -->
        <div class="card" id="backup-card" hidden style="margin-top:20px">
          <h3>Download a backup</h3>
          <p>Applications and uploaded documents live only on this server &mdash; they are
             deliberately kept out of GitHub, because the code repository is public and sits
             outside Zambia. This is how you take your own copy.</p>
          <div id="backup-facts" class="acct-stats"></div>
          <p id="backup-last" class="page-sub"></p>
          <p><button type="button" class="btn btn-primary" id="backup-go">Download backup</button></p>
          <div id="backup-note" aria-live="polite"></div>
          <p class="page-sub"><strong>The file is not encrypted.</strong> It holds identity
             documents and password hashes in the clear. Keep it on an encrypted drive, do not
             email it, and delete old copies. Under the Data Protection Act 2021 it must stay
             in Zambia &mdash; a cloud drive hosted abroad is not a safe place for it.</p>
        </div>
      </div>

      <!-- ═══ EMPLOYERS (salary check-off register) ═══════════════════════ -->
      <div class="page" id="page-employers">
        <div class="acct-head">
          <div>
            <h2 class="page-title">Employers</h2>
            <p class="page-sub">Companies signed up for salary check-off, their branches, and
               who is on which payroll number. A repayment is matched to a person by that
               number, so it is the one field here that has to be right.</p>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" id="emp-refresh">Refresh</button>
        </div>

        <div class="acct-stats" id="emp-stats"></div>
        <div id="emp-note" aria-live="polite" style="margin:10px 0"></div>

        <!-- Registering a company is admin work; the script removes this for staff. -->
        <div class="card" id="emp-new-card" hidden style="margin-bottom:18px">
          <h3>Register an employer</h3>
          <p class="page-sub">It starts as <strong>pending</strong>. Nobody can take a check-off
             loan against it until someone has confirmed the company actually agreed to deduct
             and remit.</p>
          <div class="emp-row">
            <div class="emp-f"><label for="emp-name">Company name</label>
              <input id="emp-name" placeholder="Full registered company name"></div>
            <div class="emp-f"><label for="emp-reg">Registration number</label>
              <input id="emp-reg" placeholder="PACRA number"></div>
            <div class="emp-f"><label for="emp-contact">HR / payroll contact</label>
              <input id="emp-contact" placeholder="Name of the person who runs payroll"></div>
            <div class="emp-f"><label for="emp-phone">Contact phone</label>
              <input id="emp-phone" type="tel" placeholder="0XXXXXXXXX"></div>
          </div>
          <p><button type="button" class="btn btn-primary" id="emp-create">Register employer</button></p>
        </div>

        <div id="emp-list"></div>
      </div>

      <!-- ═══ PAYOUTS ═════════════════════════════════════════════════════ -->
      <div class="page" id="page-payouts">
        <div class="acct-head">
          <div>
            <h2 class="page-title">Payouts</h2>
            <p class="page-sub">Approved loans waiting to go out, and a record of each one that
               did. Avesta does not send the money from here &mdash; you send it the way you
               always do, then record it, and the loan starts running from that date.</p>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" id="payout-refresh">Refresh</button>
        </div>

        <div id="payout-note" aria-live="polite" style="margin-bottom:10px"></div>

        <!-- Loans marked Disbursed from the status dropdown that never got a
             date. Until one is set, the rate engine cannot work out when the
             loan is due, so it never goes overdue and the penalty never
             applies. These are real records, not a hypothetical. -->
        <div id="payout-undated"></div>

        <h3 style="margin-top:4px">Waiting to go out</h3>
        <div id="payout-queue"></div>
      </div>

      <!-- ═══ THE WATCHDOG ════════════════════════════════════════════════
           What the digest would say if it went out now. Reading only: the
           sending is a cron job (watchdog-cron.php), so nothing here can make
           the server send a message, and opening this page does not count as
           having been told — a standing problem will still be in tonight's
           digest. Admins only: this names the account that opened identity
           documents at two in the morning. -->
      <div class="page" id="page-watchdog">
        <div class="acct-head">
          <div>
            <h2 class="page-title">What needs a look</h2>
            <p class="page-sub">Rules over what the site already writes down &mdash; who
               opened which identity document and when, which loans are past their date,
               which money arrived and could not be matched to anybody. It is a checklist,
               not a judgement: everything here is something a person should decide about.</p>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" id="wd-refresh">Refresh</button>
        </div>

        <div id="wd-note" aria-live="polite" style="margin-bottom:10px"></div>
        <div id="wd-findings"></div>

        <div class="card" style="margin-top:18px">
          <h3 style="margin-top:0">What goes out, and to whom</h3>
          <p class="page-sub" id="wd-window" style="margin-bottom:10px"></p>
          <p class="page-sub">The digest is sent by a scheduled job on the server, to the
             same people who get told about a new application &mdash; set those under
             Sync Settings. It carries no applicant's name and no NRC number, because a
             forwarded message should not be able to.</p>
          <pre id="wd-preview" style="white-space:pre-wrap;font-size:9pt;background:#f6f7f6;
               border:1px solid #e2e6e2;border-radius:8px;padding:12px;margin:0;
               overflow-x:auto"></pre>
        </div>
      </div>

      <!-- ═══ PAYROLL DEDUCTIONS ══════════════════════════════════════════ -->
      <div class="page" id="page-payroll">
        <div class="acct-head">
          <div>
            <h2 class="page-title">Payroll deductions</h2>
            <p class="page-sub">What an employer should deduct this month, what they actually
               sent, and who is short. A payment that does not match what was asked for is
               never split by guesswork &mdash; it waits for you to say how.</p>
          </div>
        </div>

        <div class="card" style="margin-bottom:18px">
          <div class="emp-row">
            <div class="emp-f"><label for="pay-employer">Employer</label>
              <select id="pay-employer"></select></div>
            <div class="emp-f"><label for="pay-period">Month</label>
              <input id="pay-period" type="month"></div>
          </div>
          <p>
            <button type="button" class="btn btn-primary btn-sm" id="pay-load">Show the schedule</button>
            <button type="button" class="btn btn-ghost btn-sm" id="pay-copy" hidden>Copy for payroll</button>
          </p>
          <div id="pay-note" aria-live="polite"></div>
        </div>

        <div class="acct-stats" id="pay-stats"></div>
        <div id="pay-attention"></div>
        <div id="pay-table"></div>

        <!-- Recording moves money in the loan book, so the script removes this
             for anyone who is not an admin, and the server refuses them too. -->
        <div class="card" id="pay-record-card" hidden style="margin-top:18px">
          <h3>Record what arrived</h3>
          <p class="page-sub">Enter the single payment the employer sent. If it is exactly the
             amount asked for, it is split across their staff automatically. If it is not, it
             is held until you say how to split it &mdash; crediting the wrong person's loan is
             worse than waiting.</p>
          <div class="emp-row">
            <div class="emp-f"><label for="pay-received">Amount received (ZMW)</label>
              <input id="pay-received" type="number" step="0.01" min="0" placeholder="0.00"></div>
          </div>
          <p><button type="button" class="btn btn-primary" id="pay-record">Record remittance</button></p>
        </div>

        <div id="pay-history"></div>
      </div>

      <div class="page active" id="page-dashboard">
        <div class="stats-row" id="stats-row">
          <div class="stat-card" data-icon="📋">
            <div class="sc-value" id="s-total">0</div>
            <div class="sc-label">Total Applications</div>
            <div class="sc-sub" id="s-today">0 today</div>
          </div>
          <div class="stat-card orange" data-icon="🆕">
            <div class="sc-value" id="s-new">0</div>
            <div class="sc-label">New / Pending</div>
            <div class="sc-sub">Awaiting review</div>
          </div>
          <div class="stat-card green" data-icon="✅">
            <div class="sc-value" id="s-approved">0</div>
            <div class="sc-label">Approved</div>
            <div class="sc-sub" id="s-approved-amt">ZMW 0</div>
          </div>
          <div class="stat-card blue" data-icon="💰">
            <div class="sc-value" id="s-disbursed">0</div>
            <div class="sc-label">Disbursed</div>
            <div class="sc-sub" id="s-disbursed-amt">ZMW 0</div>
          </div>
          <div class="stat-card" data-icon="💵">
            <div class="sc-value" id="s-total-amt">ZMW 0</div>
            <div class="sc-label">Total Requested</div>
            <div class="sc-sub">All applications</div>
          </div>
          <div class="stat-card red" data-icon="❌">
            <div class="sc-value" id="s-rejected">0</div>
            <div class="sc-label">Rejected</div>
            <div class="sc-sub" id="s-repaid">0 repaid</div>
          </div>
        </div>

        <!-- ═══ LOAN BOOK ═══════════════════════════════════════════════ -->
        <div class="book">
          <div class="book-head">
            <div>
              <?php /* h2: the page's h1 is the title in the bar, and an h3 here
                   jumps a level. The size comes from .book-head, not the level. */ ?>
              <h2>Loan book</h2>
              <p id="book-sub">Working it out&hellip;</p>
            </div>
            <button type="button" class="book-refresh" id="book-refresh">Refresh</button>
          </div>

          <div class="book-grid">
            <div class="bk"><span class="bk-lbl">Out on loan</span>
              <span class="bk-val" id="bk-out">&mdash;</span>
              <span class="bk-sub" id="bk-out-sub">&nbsp;</span></div>
            <div class="bk"><span class="bk-lbl">Collected</span>
              <span class="bk-val" id="bk-col">&mdash;</span>
              <span class="bk-sub" id="bk-col-sub">&nbsp;</span></div>
            <div class="bk danger"><span class="bk-lbl">Overdue</span>
              <span class="bk-val" id="bk-late">&mdash;</span>
              <span class="bk-sub" id="bk-late-sub">&nbsp;</span></div>
            <div class="bk warn"><span class="bk-lbl">Due this week</span>
              <span class="bk-val" id="bk-soon">&mdash;</span>
              <span class="bk-sub" id="bk-soon-sub">&nbsp;</span></div>
          </div>

          <div class="book-bar" title="Share of what is owed that has been collected">
            <div class="book-bar-fill" id="bk-bar"></div>
          </div>
          <p class="book-note" id="bk-note">&nbsp;</p>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;flex-wrap:wrap">
          <!-- Loan amounts by duration -->
          <div class="card">
            <div class="card-header"><div class="card-title"><svg class="panel-icon" aria-hidden="true"><use href="#i-dashboard"/></svg> Loans by Duration</div></div>
            <div style="padding:20px"><div class="mini-bar-wrap" id="chart-duration"></div></div>
          </div>
          <!-- Recent applications -->
          <div class="card">
            <div class="card-header">
              <div class="card-title"><svg class="panel-icon" aria-hidden="true"><use href="#i-applications"/></svg> Recent Applications</div>
              <button class="btn btn-ghost btn-sm" onclick="showPage('applications')">View All →</button>
            </div>
            <div id="recent-list" style="padding:0"></div>
          </div>
        </div>

        <!-- Disbursement methods breakdown -->
        <div class="card" style="margin-top:20px">
          <div class="card-header"><div class="card-title"><svg class="panel-icon" aria-hidden="true"><use href="#i-payroll"/></svg> Disbursement Methods Breakdown</div></div>
          <div style="padding:20px"><div class="mini-bar-wrap" id="chart-methods"></div></div>
        </div>
      <!-- ── BORROWER NOTIFICATIONS ─────────────────────────────────────────── -->
      <div class="card" id="borrower-notifications" style="margin-top:14px">
        <div class="card-header" style="background:#163E33">
          <div class="card-title" style="color:white">📱 Borrower Notifications</div>
          <div style="font-size:8pt;color:rgba(255,255,255,.6)">Notify borrowers when their loan status changes</div>
        </div>
        <div style="padding:18px 18px 14px">
          <div style="background:#e8f5e9;border-radius:8px;padding:12px 14px;font-size:8pt;color:#1b5e20;line-height:1.9;margin-bottom:14px">
            <strong>How it works:</strong><br>
            When you change a borrower's status to <strong>Under Review, Approved, Disbursed</strong> or <strong>Rejected</strong>, an automatic WhatsApp message is sent to their registered phone number using the same TextMeBot API key saved in Notification Settings.<br><br>
            ✅ <strong>Approved</strong> — Congratulations message + disbursement notice<br>
            💰 <strong>Disbursed</strong> — Confirmation + repayment reminder<br>
            🔄 <strong>Under Review</strong> — Application received confirmation<br>
            ❌ <strong>Rejected</strong> — Polite decline with contact details
          </div>
          <div style="display:flex;align-items:center;gap:10px;padding:10px 12px;background:#f8f8f8;border-radius:7px;border:1px solid #e0e0e0">
            <span style="font-size:14pt">📱</span>
            <div style="flex:1">
              <div style="font-size:9pt;font-weight:700;color:#163E33">Auto-notify borrowers on status change</div>
              <div style="font-size:8pt;color:#646464;margin-top:2px">Requires TextMeBot in Notification Settings (WhatsApp tab)</div>
            </div>
            <label style="display:flex;align-items:center;gap:6px;cursor:pointer">
              <input type="checkbox" id="borrower-notif-enabled" aria-label="Notify borrowers automatically" onchange="saveBorrowerNotifPref()"
                style="width:18px;height:18px;accent-color:var(--navy);cursor:pointer">
              <span style="font-size:9pt;font-weight:700;color:#163E33">Enabled</span>
            </label>
          </div>
          <div id="borrower-notif-status" style="font-size:8pt;color:#646464;margin-top:10px;text-align:center"></div>
        </div>
      </div>
      </div>

      <!-- ── APPLICATIONS PAGE ── -->
      <div class="page" id="page-applications">
        <?php /* The six "By Status" entries from the old sidebar, moved to sit
             beside the thing they filter rather than in the navigation. Same
             filterByStatus() call, so each does exactly what it did; the
             counts are the same badge elements, kept by id so the code that
             updates them is untouched. */ ?>
        <div class="status-chips" role="group" aria-label="Filter by status">
          <button type="button" class="chip" onclick="filterByStatus('')">All</button>
          <button type="button" class="chip" onclick="filterByStatus('New Application')">
            🆕 New <span id="nb-new" class="nav-badge" style="display:none"></span></button>
          <button type="button" class="chip" onclick="filterByStatus('Under Review')">
            🔍 Under review <span id="nb-review" class="nav-badge" style="background:#e67e22;display:none"></span></button>
          <button type="button" class="chip" onclick="filterByStatus('Approved')">
            ✅ Approved <span id="nb-approved" class="nav-badge" style="background:#198754;display:none"></span></button>
          <button type="button" class="chip" onclick="filterByStatus('Disbursed')">
            💰 Disbursed <span id="nb-disbursed" class="nav-badge" style="background:#2980b9;display:none"></span></button>
          <button type="button" class="chip" onclick="filterByStatus('Repaid')">
            🏁 Repaid <span id="nb-repaid" class="nav-badge" style="background:#0e6b3c;display:none"></span></button>
          <button type="button" class="chip" onclick="filterByStatus('Rejected')">
            ❌ Rejected <span id="nb-rejected" class="nav-badge" style="background:#c0392b;display:none"></span></button>
        </div>
        <div class="card">
          <div class="card-header">
            <div class="card-title">All Loan Applications</div>
            <div class="card-actions">
              <button class="btn btn-primary btn-sm admin-only" onclick="openBackupModal()">📦 Backup / Restore</button>
              <button class="btn btn-gold btn-sm" onclick="exportRecords('xlsx')">Download Excel</button> <button class="btn btn-sm" onclick="exportRecords('pdf')">PDF</button> <button class="btn btn-sm" onclick="exportRecords('csv')">CSV</button> <button class="btn btn-sm" onclick="pickImportFile()">Upload Excel</button><input type="file" id="import-file" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden>
              <button class="btn btn-ghost btn-sm" onclick="clearFilters()">Clear Filters</button>
              <span id="app-count" style="font-size:8.5pt;color:#646464"></span>
            </div>
          </div>
          <div class="filter-row">
            <span class="filter-label">Status:</span>
            <select class="filter-select" id="filter-status" aria-label="Filter applications by status" onchange="applyFilters()">
              <option value="">All Statuses</option>
              <option>New Application</option>
              <option>Under Review</option>
              <option>Approved</option>
              <option>Disbursed</option>
              <option>Repaid</option>
              <option>Rejected</option>
            </select>
            <span class="filter-label">Duration:</span>
            <select class="filter-select" id="filter-dur" aria-label="Filter applications by loan duration" onchange="applyFilters()">
              <option value="">All Durations</option>
              <option>1 Week</option><option>2 Weeks</option>
              <option>3 Weeks</option><option>4 Weeks</option>
            </select>
            <span class="filter-label">Sort:</span>
            <select class="filter-select" id="filter-sort" aria-label="Sort applications" onchange="applyFilters()">
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="amount-high">Amount ↑</option>
              <option value="amount-low">Amount ↓</option>
              <option value="name">Name A–Z</option>
            </select>
          </div>
          <div style="overflow-x:auto">
            <table id="app-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Borrower</th>
                  <th>Loan</th>
                  <th>Total Repayable</th>
                  <th>Term</th>
                  <th>Documents</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody id="app-tbody"></tbody>
            </table>
            <div id="app-empty" class="empty-state" style="display:none">
              <div class="empty-icon">📭</div>
              <div class="empty-title">No applications found</div>
              <div class="empty-sub">Submitted applications from the loan form will appear here</div>
            </div>
          </div>
        </div>
      </div>


      <!-- ── CURRENCY / FX PAGE ── -->
      <div class="page" id="page-fx">
        <div class="card" style="max-width:760px">
          <div class="card-header">
            <div class="card-title">💱 Currency Converter</div>
            <div class="card-actions">
              <button id="afx-refresh" onclick="afxSync()"
                style="background:#E3A157;color:#163E33;border:none;padding:8px 16px;border-radius:6px;font-size:8.5pt;font-weight:700;cursor:pointer">🔄 Refresh Rates</button>
            </div>
          </div>
          <div style="padding:22px 24px 24px">

            <div id="afx-status" style="font-size:8.5pt;color:#646464;margin-bottom:18px">
              <span class="afx-dot"></span>Loading rates…
            </div>

            <div class="afx-row">
              <div class="afx-f" style="flex:1.3 1 150px">
                <label for="afx_amt">Amount</label>
                <input type="text" id="afx_amt" inputmode="decimal" value="10000" autocomplete="off">
              </div>
              <div class="afx-f" style="flex:1 1 130px">
                <label for="afx_from">From</label>
                <select id="afx_from"></select>
              </div>
              <button type="button" class="afx-swap" onclick="afxSwap()" title="Swap" aria-label="Swap currencies">⇄</button>
              <div class="afx-f" style="flex:1 1 130px">
                <label for="afx_to">To</label>
                <select id="afx_to"></select>
              </div>
            </div>

            <div class="afx-out">
              <div>
                <span class="afx-out-lbl">Converted</span>
                <span class="afx-out-val" id="afx_out">—</span>
              </div>
              <div class="afx-out-pair" id="afx_pair">—</div>
            </div>

            <div class="afx-board-head">Kwacha reference board</div>
            <table class="afx-board">
              <thead>
                <tr><th>Currency</th><th class="num">1 unit = ZMW</th><th class="num">K1,000 =</th></tr>
              </thead>
              <tbody id="afx_board">
                <tr><td colspan="3" style="text-align:center;color:#6a6a6a;padding:18px">Loading…</td></tr>
              </tbody>
            </table>

            <!-- ═══ OFFICIAL BANK OF ZAMBIA RATE ═══════════════════════════ -->
            <div class="boz-panel">
              <div class="boz-head">
                <span class="boz-badge">Official</span>
                <div>
                  <strong>Bank of Zambia rate</strong>
                  <p>boz.zm publishes no readable API, so the official rate is entered here. Use this figure for anything ZRA or audit facing.</p>
                </div>
              </div>

              <div class="boz-current" id="boz_current">Checking current rate&hellip;</div>

              <div class="boz-grid">
                <div>
                  <label for="boz_buy">Buy / bid</label>
                  <input type="text" id="boz_buy" inputmode="decimal" placeholder="19.5746" autocomplete="off">
                </div>
                <div>
                  <label for="boz_sell">Sell / ask</label>
                  <input type="text" id="boz_sell" inputmode="decimal" placeholder="19.6246" autocomplete="off">
                </div>
                <div>
                  <label for="boz_date">Rate date</label>
                  <input type="date" id="boz_date" autocomplete="off">
                </div>
                <div>
                  <label for="boz_token">Update token <span style="font-weight:600;text-transform:none;letter-spacing:0">(optional)</span></label>
                  <input type="password" id="boz_token" placeholder="Not needed while signed in" autocomplete="off">
                </div>
              </div>

              <div class="boz-foot">
                <button type="button" class="boz-save" id="boz_save">Save official rate</button>
                <a href="https://www.boz.zm/markets-securities" target="_blank" rel="noopener noreferrer"
                   class="boz-link">Open boz.zm &#8599;</a>
                <span class="boz-mid" id="boz_mid"></span>
              </div>
            </div>

            <p style="font-size:8pt;color:#6a6a6a;line-height:1.7;margin-top:14px">
              Rates are cached server-side in <code>rates_cache.json</code> and refresh hourly.
              For figures that go onto a loan agreement or statement, use the
              <code>fxConvert()</code> helper in <code>api.php</code> and store the rate used
              alongside the amount — never re-convert a stored figure later.
            </p>
          </div>
        </div>
      </div>

      <!-- ── SETTINGS PAGE ── -->
      <div class="page" id="page-settings">
        <div class="card" style="max-width:640px">
          <div class="card-header">
            <div class="card-title">⚙️ Records Sync — PHP API</div>
          </div>
          <div style="padding:24px">
            <div style="background:#e8f5e9;border-radius:8px;padding:14px 16px;margin-bottom:20px;font-size:8.5pt;color:#1b5e20;line-height:1.9">
              <strong>How it works:</strong><br>
              1. <code>api.php</code> lives in the same folder as this file on your server.<br>
              2. Every borrower submission is saved to <code>records_data.json</code> on the server automatically — no setup needed.<br>
              3. Any device that opens this admin portal or the staff tab fetches records from <code>api.php</code> directly — same domain, no login or CORS issues.<br>
              4. Status changes and deletes sync back to the server file instantly.
            </div>

            <label style="font-size:8pt;color:#646464;font-weight:700;text-transform:uppercase;letter-spacing:.5px;display:block;margin-bottom:6px" for="script-url-input">API Endpoint</label>
            <input id="script-url-input" type="text" placeholder="api.php"
              style="width:100%;padding:11px 13px;border:1.5px solid #ddd;border-radius:7px;font-size:9pt;outline:none;margin-bottom:14px"
              onfocus="this.style.borderColor='#D98E3B'" onblur="this.style.borderColor='#ddd'">
            <p style="font-size:7.5pt;color:#6a6a6a;margin:-10px 0 14px;line-height:1.6">Leave as <code>api.php</code> unless you moved the file to a different path. Only change this if your admin portal is hosted on a different domain than <code>api.php</code>.</p>

            <div style="display:flex;gap:10px;margin-bottom:20px">
              <button onclick="saveScriptUrl()" style="background:#163E33;color:white;border:none;padding:10px 22px;border-radius:7px;font-size:9pt;font-weight:700;cursor:pointer">💾 Save & Sync</button>
              <button onclick="fetchRemoteRecords(false)" style="background:#E3A157;color:#163E33;border:none;padding:10px 22px;border-radius:7px;font-size:9pt;font-weight:700;cursor:pointer">🔄 Test Connection</button>
            </div>
            <div id="script-url-status" style="font-size:8.5pt;color:#646464;margin-bottom:24px"></div>

            <div style="border-top:1px solid #f0f0f0;padding-top:20px">
              <div style="font-weight:700;color:#163E33;font-size:10pt;margin-bottom:10px">📋 Setup Checklist</div>
              <ul style="font-size:8.5pt;color:#555;line-height:2;padding-left:20px;margin:0">
                <li>Upload <code>api.php</code> to the same folder as <code>index.html</code> and <code>admin.html</code></li>
                <li>Visit <code>yourdomain.com/api.php?action=ping</code> in your browser — should show <code>{"ok":true,...}</code></li>
                <li>Make sure the folder is writable (cPanel File Manager → folder permissions → 755 or 775)</li>
                <li>A file called <code>records_data.json</code> will appear automatically next to <code>api.php</code> once the first application is submitted</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </main><!-- /content -->
  </div><!-- /main -->
</div><!-- /app -->

<!-- ═══ DETAIL MODAL ═══ -->
<div class="modal-overlay" id="detail-modal">
  <div class="modal">
    <div class="modal-header">
      <div class="modal-title" id="modal-title">Application Details</div>
      <button class="modal-close" onclick="closeModal()">✕</button>
    </div>
    <div class="modal-body" id="modal-body"></div>
    <div class="modal-footer">
      <button class="btn btn-ghost" onclick="closeModal()">Close</button>
      <button class="btn btn-primary" id="notify-borrower-btn" onclick="notifyBorrowerFromModal()" title="Send WhatsApp status update to borrower">📱 Notify Borrower</button>
      <button class="btn btn-gold" onclick="printRecord()">🖨 Print</button>
    </div>
  </div>
</div>

<!-- ═══ DOC VIEWER ═══ -->
<div id="doc-viewer" onclick="if(event.target===this)closeDV()">
  <div class="dv-wrap">
    <div class="dv-header">
      <div class="dv-title" id="dv-title"></div>
      <div style="display:flex;gap:8px;flex-shrink:0">
        <a id="dv-dl" download style="background:var(--gold);color:var(--navy);padding:6px 12px;border-radius:5px;font-size:8pt;font-weight:700;text-decoration:none">⬇ Download</a>
        <button onclick="closeDV()" style="background:rgba(255,255,255,.2);border:none;color:white;padding:6px 10px;border-radius:5px;cursor:pointer;font-size:11pt">✕</button>
      </div>
    </div>
    <div class="dv-body" id="dv-body"></div>
  </div>
</div>

<script>
// ─── CONFIG ──────────────────────────────────────────────────────────────────
// Access is authenticated by av_require_login on the server.
const STORAGE_KEY = 'avesta_submission_'; // Must match loan form storage key
// API endpoint (api.php) — same one used by the loan form for submissions.
// Stored in localStorage so it can be set from the UI without editing code.
function getScriptUrl() {
  return localStorage.getItem('avesta_script_url') || 'api.php';
}

// ─── AUTH ────────────────────────────────────────────────────────────────────

// ─── IDLE AUTO-LOCK (5 minutes) ──────────────────────────────────────────────
const IDLE_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes
const IDLE_WARNING_MS = 4 * 60 * 1000; // warn at 4 minutes
let idleTimer = null;
let idleWarnTimer = null;
let idleToastShown = false;

function resetIdleTimer() {
  clearTimeout(idleTimer);
  clearTimeout(idleWarnTimer);
  // Dismiss warning toast if it was showing
  if (idleToastShown) {
    idleToastShown = false;
    const t = document.getElementById('admin-toast');
    if (t) t.style.opacity = '0';
  }
  idleWarnTimer = setTimeout(() => {
    idleToastShown = true;
    showToast('Session will lock in 1 minute due to inactivity.', 'gold');
  }, IDLE_WARNING_MS);
  idleTimer = setTimeout(() => {
    idleToastShown = false;
    doLogout();
    showToast('Session locked after 5 minutes of inactivity.', 'red');
  }, IDLE_TIMEOUT_MS);
}

function startIdleWatch() {
  ['mousemove','mousedown','keydown','touchstart','scroll','click'].forEach(evt =>
    document.addEventListener(evt, resetIdleTimer, { passive: true })
  );
  resetIdleTimer();
}

function stopIdleWatch() {
  clearTimeout(idleTimer);
  clearTimeout(idleWarnTimer);
  ['mousemove','mousedown','keydown','touchstart','scroll','click'].forEach(evt =>
    document.removeEventListener(evt, resetIdleTimer)
  );
}

function doLogin() {
  if (!window.AV_USER || !['super_admin', 'admin', 'staff'].includes(window.AV_USER.role)) {
    window.location.href = '/login.php';     // served at /portal.php, not /app/
    return;
  }
  document.getElementById('app').style.display = 'block';
  if (window.AV_USER.role === 'staff') {
    document.querySelectorAll('.admin-only').forEach(function (el) { el.remove(); });
  }
  init();
  startIdleWatch();
}
document.addEventListener('DOMContentLoaded', doLogin);

/* The sidebar and its off-canvas drawer are gone: the navigation is a strip
   of tabs that scrolls sideways, so there is nothing to slide in, no overlay
   to dim behind it and no body scroll to lock. Kept as a no-op because
   several places still call it — the Escape handler among them — and a
   missing function there would take the rest of that handler with it. */
function toggleSidebar() {}

/* Tapping a tab scrolls it into view, so a tab half off the edge of a phone
   does not stay half off the edge after you have chosen it. */
document.addEventListener('DOMContentLoaded', function () {
  document.querySelectorAll('.tabstrip .nav-item').forEach(function (el) {
    el.addEventListener('click', function () {
      try { el.scrollIntoView({block: 'nearest', inline: 'nearest'}); } catch (e) {}
    });
  });

  /* The actions menu. Closes on Escape, on a click outside and after a
     choice, and hands focus back to the button it came from. */
  var btn = document.getElementById('tb-more-btn');
  var menu = document.getElementById('tb-more-menu');
  if (!btn || !menu) return;

  function setOpen(open) {
    menu.hidden = !open;
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  btn.addEventListener('click', function (e) {
    e.stopPropagation();
    setOpen(menu.hidden);
    if (!menu.hidden) {
      var first = menu.querySelector('[role="menuitem"]:not([hidden])');
      if (first) first.focus();
    }
  });
  menu.addEventListener('click', function (e) {
    if (e.target.closest('[role="menuitem"]')) setOpen(false);
  });
  document.addEventListener('click', function (e) {
    if (!menu.hidden && !menu.contains(e.target) && e.target !== btn) setOpen(false);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !menu.hidden) { setOpen(false); btn.focus(); }
  });
});

/* Which status chip is on. filterByStatus() is the portal's own function and
   is called from several places, so the highlight hangs off a wrapper rather
   than being threaded through it. */
(function () {
  var original = window.filterByStatus;
  if (typeof original !== 'function') return;
  window.filterByStatus = function (status) {
    var r = original.apply(this, arguments);
    document.querySelectorAll('.status-chips .chip').forEach(function (chip) {
      var oc = chip.getAttribute('onclick') || '';
      var mine = oc.indexOf("filterByStatus('" + (status || '') + "')") !== -1;
      chip.classList.toggle('active', mine);
    });
    return r;
  };
})();

function doLogout() {
  stopIdleWatch();
  window.location.href = '../logout.php';
}

// ─── DATA ────────────────────────────────────────────────────────────────────
let allRecords = [];
let filteredRecords = [];
let currentRecord = null;

const DOC_LABELS = {
  doc_nrc_front:      { icon:'🪪', label:'NRC — Front' },
  doc_nrc_back:       { icon:'🪪', label:'NRC — Back' },
  doc_passport:       { icon:'🖼️', label:'Passport Photo' },
  doc_collateral1:    { icon:'📦', label:'Collateral Photo 1' },
  doc_collateral2:    { icon:'📦', label:'Collateral Photo 2' },
  doc_collateral3:    { icon:'📦', label:'Collateral Photo 3' },
  doc_salary1:        { icon:'📄', label:'Salary Proof 1' },
  doc_salary2:        { icon:'📄', label:'Salary Proof 2' },
  doc_payslip:        { icon:'💼', label:'Payslip' },
  doc_bank_statement: { icon:'🏦', label:'Bank Statement' },
  doc_utility_bill:   { icon:'🏠', label:'Utility Bill' },
  doc_employer_letter:{ icon:'📋', label:'Employer Letter' },
  doc_gtr_nrc:        { icon:'🪪', label:'Guarantor NRC' },
};

const STATUS_CLASSES = {
  'New Application':'badge-new','Under Review':'badge-review',
  'Approved':'badge-approved','Disbursed':'badge-disbursed',
  'Repaid':'badge-repaid','Rejected':'badge-rejected'
};

// ─── NORMALISE RECORD FIELDS ─────────────────────────────────────────────────
function normalise(r) {
  r.full_name      = r.full_name      || r.b_name              || '—';
  r.national_id    = r.national_id    || r.b_id                || '—';
  r.phone          = r.phone          || r.b_phone             || '—';
  r.address        = r.address        || r.b_address           || '—';
  r.email          = r.email          || r.b_email             || '—';
  r.occupation     = r.occupation     || r.b_occupation        || '—';
  r.monthly_income = r.monthly_income || r.b_income            || '—';
  r.date_of_birth  = r.date_of_birth  || r.b_dob               || '—';
  r.loan_amount    = r.loan_amount    || r.loan_amt             || '0';
  r.loan_purpose   = r.loan_purpose                            || '—';
  r.loan_duration  = r.loan_duration  || r.sel_dur              || '—';
  r.interest_rate  = r.interest_rate  || r.int_rate             || '—';
  r.total_repayment= r.total_repayment|| r.total_repay          || '—';
  r.repay_method   = r.repay_method   || r.radio_repay_method   || '—';
  r.receive_method = r.receive_method || r.radio_disburse        || '—';
  r.status         = r.status                                   || 'New Application';
  return r;
}

// ─── LOAD RECORDS: Server (primary) + localStorage (cache/fallback) ────────
let isFetchingRemote = false;

function loadRecords() {
  // Always load from localStorage cache first (instant)
  allRecords = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith(STORAGE_KEY)) {
      try {
        const r = JSON.parse(localStorage.getItem(k));
        r._key = k;
        allRecords.push(normalise(r));
      } catch(e) {}
    }
  }
  allRecords.sort((a,b) => new Date(b.submitted_at||0) - new Date(a.submitted_at||0));
  filteredRecords = [...allRecords];
}

// Fetch all records from the server and merge into localStorage cache

async function fetchRemoteRecords(silent) {
  const url = getScriptUrl();

  // Always load local cache first — never block the UI on network
  loadRecords();
  applyFilters();
  renderDashboard();
  // On a cold start there is nothing cached, so show the shape of the table
  // rather than an empty box that looks like an error.
  if (!allRecords.length && typeof avSkeletonRows === 'function') {
    const sk = document.getElementById('app-tbody');
    const ek = document.getElementById('app-empty');
    if (ek) ek.style.display = 'none';
    avSkeletonRows(sk, 6, 8);
  } else {
    renderTable();
  }
  updateNavBadge();

  if (!url) {
    showSyncBanner('error', 'api.php not found — make sure it is uploaded to the same folder as this file');
    return;
  }
  if (isFetchingRemote) return;
  isFetchingRemote = true;
  if (!silent) showSyncBanner('syncing');

  try {
    // avFetchJson wires the abort signal to the request, so the timeout
    // actually cancels a hung call, and reports HTML error pages plainly.
    const json = (await window.avFetchJson(
      url + '?action=getRecords&t=' + Date.now(), {}, 10000)).data;
    if (!json.records || !Array.isArray(json.records)) throw new Error('Server returned: ' + JSON.stringify(json).slice(0,120));
    let newCount = 0;
    json.records.forEach(r => {
      /* The key must carry the prefix, not merely exist. loadRecords() finds
       * records by scanning localStorage for STORAGE_KEY, while the loan book
       * asks the server directly. So a record arriving with a key of another
       * shape - a seeded demo row, an import, anything written before the
       * prefix existed - was stored under that key, skipped by loadRecords,
       * and counted by the loan book: the dashboard then showed 0 applications
       * directly above a loan book reporting five loans and K19,760 out, with
       * no error to say which was wrong. Re-key anything that does not match,
       * keeping the original so the server is still addressed by its own id. */
      if (!r._key || String(r._key).indexOf(STORAGE_KEY) !== 0) {
        r._server_key = r._key || '';
        r._key = STORAGE_KEY + String(r._server_key || r.submitted_at || Date.now())
          .replace(/[^a-z0-9]/gi, '_');
      }
      normalise(r);
      const existing = localStorage.getItem(r._key);
      if (!existing) {
        localStorage.setItem(r._key, JSON.stringify(r));
        newCount++;
      } else {
        try {
          const local = JSON.parse(existing);
          const merged = Object.assign({}, r, {
            ...Object.fromEntries(Object.entries(local).filter(([k]) => k.endsWith('_base64'))),
            status: r.status || local.status || 'New Application'
          });
          merged._key = r._key;
          localStorage.setItem(r._key, JSON.stringify(merged));
        } catch(e) {}
      }
    });
    /* Drop anything the server no longer has.
     *
     * The merge above only ever adds. So a record deleted by one admin stayed
     * in every other admin's localStorage indefinitely, showing in their
     * dashboard and their table as though nothing had happened - the same
     * "deleted records reappear" complaint, seen from the other side of the
     * office. This cache is a copy of the server's loan book and nothing is
     * authored in it, so anything not in the response does not belong here. */
    const live = new Set(json.records.map(r => r._key));
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k && k.startsWith(STORAGE_KEY) && !live.has(k)) localStorage.removeItem(k);
    }

    loadRecords();
    applyFilters();
    renderDashboard();
    renderTable();
    updateNavBadge();
    showSyncBanner('ok', json.records.length + ' record' + (json.records.length!==1?'s':'') + ' synced' + (newCount>0?' · '+newCount+' new':''));
    if (newCount > 0) showToast('🔔 ' + newCount + ' new record(s) synced from server!', 'green');
  } catch(e) {
    const msg = e.name === 'AbortError' ? 'Request timed out after 10s' : e.message;
    showSyncBanner('error', 'Sheets sync failed: ' + msg + ' — showing ' + allRecords.length + ' cached record' + (allRecords.length!==1?'s':''));
    console.warn('fetchRemoteRecords error:', e);
  } finally {
    isFetchingRemote = false;
    // Always replace the loading skeleton, success or failure — otherwise a
    // failed cold-start sync leaves shimmer bars on screen indefinitely.
    renderTable();
  }
}

// Push a status change back to the server
async function pushStatusToRemote(r) {
  const url = getScriptUrl();
  if (!url) return;
  try {
    await fetch(url + '?action=updateStatus', {
      method: 'POST', credentials: 'same-origin',
      headers: {'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8'},
      body: new URLSearchParams({key:avServerKey(r), status:r.status, submitted_at:r.submitted_at || ''})
    });
  } catch(e) { console.warn('Status push failed:', e); }
}

// Push a delete to the server
/* Tell the server, and report whether it actually worked.
 *
 * This used to swallow every outcome: it did not read the response, so a 403,
 * a 500 or a dropped connection all looked exactly like success, and the
 * caller did not await it either. The record went from localStorage, stayed on
 * the server, and came back on the next sync. That is the whole of the
 * "deleted records reappear" problem.
 *
 * Throws on failure so the caller can leave the record alone. */
async function pushDeleteToRemote(key, submitted_at) {
  const url = getScriptUrl();
  if (!url) throw new Error('No server URL configured, so the deletion cannot be saved.');
  const res = await fetch(url + '?action=deleteRecord', {
    method: 'POST', credentials: 'same-origin',
    headers: {'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8'},
    body: new URLSearchParams({key:avServerKey(key), submitted_at:submitted_at || ''})
  });
  let data = {};
  try { data = await res.json(); } catch (e) {}
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || data.msg || ('The server refused the deletion (' + res.status + ').'));
  }
  return data;
}

/* The id the SERVER knows a record by.
 *
 * The portal re-keys anything whose key does not carry STORAGE_KEY, so that
 * loadRecords() can find it in localStorage at all. The server still knows it
 * by its original id, so every call that addresses one record - delete,
 * restore, status, payment, documents - has to send that one. Sending the
 * local key instead gets a 404 and, for a delete, used to leave the record on
 * the server to come back at the next sync.
 *
 * For a record that arrived correctly keyed there is no _server_key and this
 * returns the key unchanged, which is every record on the live site today. */
function avServerKey(keyOrRecord) {
  const r = (typeof keyOrRecord === 'string')
    ? (allRecords || []).find(x => x._key === keyOrRecord)
    : keyOrRecord;
  if (r && r._server_key) return r._server_key;
  if (typeof keyOrRecord === 'string') return keyOrRecord;
  return (r && r._key) || '';
}

function saveRecord(r) {
  try { localStorage.setItem(r._key, JSON.stringify(r)); } catch(e) {}
}

// ─── SYNC STATUS BANNER ───────────────────────────────────────────────────────
function showSyncBanner(state, msg) {
  let el = document.getElementById('sync-banner');
  if (!el) {
    el = document.createElement('div');
    el.id = 'sync-banner';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    /* left:260px was the width of the sidebar; with the tab strip there is
       nothing to clear, and it sits under the strip rather than the bar. */
    el.style.cssText = 'position:fixed;top:104px;left:0;right:0;z-index:40;padding:6px 20px;font-size:8pt;font-weight:600;text-align:center;transition:opacity .5s;pointer-events:none;display:flex;align-items:center;justify-content:center;gap:8px';
    document.body.appendChild(el);
  }
  clearTimeout(el._t);
  el.hidden = false;
  if (state === 'syncing') {
    el.style.background = '#163E33'; el.style.color = '#E9B06A'; el.style.opacity = '1';
    el.innerHTML = '<span style="animation:spin 1s linear infinite;display:inline-block">⟳</span> Syncing with server…';
  } else if (state === 'ok') {
    el.style.background = '#d4edda'; el.style.color = '#155724'; el.style.opacity = '1';
    el.innerHTML = '✅ ' + (msg || 'Synced');
    el._t = setTimeout(() => { el.style.opacity = '0'; el.hidden = true; }, 3000);
  } else if (state === 'error') {
    el.style.background = '#fff3cd'; el.style.color = '#856404'; el.style.opacity = '1';
    el.innerHTML = '⚠️ ' + (msg || 'Sync error');
    el._t = setTimeout(() => { el.style.opacity = '0'; el.hidden = true; }, 6000);
  }
}

// ─── INIT ────────────────────────────────────────────────────────────────────
function init() {
  document.getElementById('topbar-date').textContent = new Date().toLocaleDateString('en-ZM', {weekday:'short',year:'numeric',month:'short',day:'numeric'});
  loadRecords();
  applyFilters();
  renderDashboard();
  renderTable();
  updateNavBadge();

  loadBorrowerNotifPref(); // load borrower notification preference
  // ── Fetch from server immediately ────────────────────────────────────
  fetchRemoteRecords(false);

  // ── localStorage event (same-device cross-tab) ────────────────────────
  window.addEventListener('storage', function(e) {
    if (e.key && e.key.startsWith(STORAGE_KEY)) {
      liveRefresh('New submission received from applicant form');
    }
  });

  // ── Remote polling every 30 seconds (catches submissions from any device) ─
  let _lastRemoteHash = '';
  setInterval(async function() {
    // Also check local storage for same-device submissions
    const localHash = recordsHash();
    if (localHash !== _lastRemoteHash) {
      _lastRemoteHash = localHash;
      const prevCount = allRecords.length;
      loadRecords();
      if (allRecords.length > prevCount) {
        const toNotify = allRecords.filter(r => r._notify_pending);
        const targets  = toNotify.length ? toNotify : (allRecords[0] ? [allRecords[0]] : []);
        targets.forEach(r => {
          sendWhatsAppAlert(r);
          sendBrowserNotif(r);
          if (r._notify_pending) { r._notify_pending = false; saveRecord(r); }
        });
        liveRefresh('🔔 New application just submitted!');
        showToast('New application received. Review it from the dashboard.', 'green');
      } else {
        liveRefresh(null);
      }
    }
    // Silently sync remote every 30s
    await fetchRemoteRecords(true);
  }, 30000);
}

function recordsHash() {
  let h = 0;
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith(STORAGE_KEY)) h += k.length + (localStorage.getItem(k)||'').length;
  }
  return h;
}

function liveRefresh(toastMsg) {
  loadRecords();
  applyFilters();
  renderDashboard();
  renderTable();
  updateNavBadge();
  if (toastMsg) showToast(toastMsg, 'green');
}

function showToast(msg, color) {
  let t = document.getElementById('admin-toast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'admin-toast';
    t.setAttribute('role', 'status');
    t.setAttribute('aria-live', 'polite');
    t.style.cssText = 'position:fixed;bottom:24px;right:24px;z-index:99999;padding:14px 20px;border-radius:10px;font-size:9.5pt;font-weight:700;color:white;box-shadow:0 6px 24px rgba(0,0,0,.25);transition:opacity .4s;max-width:320px;line-height:1.5';
    document.body.appendChild(t);
  }
  t.style.background = color === 'green' ? '#163E33' : color === 'red' ? '#c0392b' : '#D98E3B';
  t.style.opacity = '1';
  t.textContent = msg;
  clearTimeout(t._timer);
  t._timer = setTimeout(() => { t.style.opacity = '0'; }, 4000);
}

// ─── NAVIGATION ──────────────────────────────────────────────────────────────
function showPage(id) {
  if (window.AV_USER && window.AV_USER.role === 'staff'
      && (id === 'settings' || id === 'accounts' || id === 'watchdog' || id === 'recycle')) {
    avToast('This section is available to administrators only.', 'warn'); id = 'dashboard';
  }
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.getElementById('page-' + id).classList.add('active');
  const titles = {dashboard:'Dashboard', applications:'All Applications', settings:'Settings — Sync',
                  fx:'Currency Rates', watchdog:'What needs a look', payouts:'Payouts',
                  payroll:'Payroll deductions', employers:'Employers', accounts:'Accounts',
                  company:'Under a company'};
  document.getElementById('topbar-title').textContent = titles[id] || id;
  // Mark the matching nav item active
  document.querySelectorAll('.nav-item').forEach(n => {
    if (n.getAttribute('onclick') && n.getAttribute('onclick').includes("showPage('" + id + "')") &&
        !n.getAttribute('onclick').includes('filterByStatus')) {
      n.classList.add('active');
    }
  });
  if (id === 'applications') { loadRecords(); applyFilters(); renderTable(); }
  if (id === 'settings') { showPage_settings_init(); }
  if (id === 'watchdog' && window.avWatchdogLoad) window.avWatchdogLoad();
  if (id === 'dashboard') renderDashboard();
  if (id === 'recycle') loadRecycleBin();
  if (id === 'fx') afxInit();
  if (window.innerWidth <= 768) toggleSidebar(true);
}

function updateNavBadge() {
  const statuses = {
    'New Application': 'nb-new',
    'Under Review':    'nb-review',
    'Approved':        'nb-approved',
    'Disbursed':       'nb-disbursed',
    'Repaid':          'nb-repaid',
    'Rejected':        'nb-rejected'
  };
  Object.entries(statuses).forEach(([status, id]) => {
    const count = allRecords.filter(r => r.status === status).length;
    const el = document.getElementById(id);
    if (el) { el.textContent = count; el.style.display = count > 0 ? '' : 'none'; }
  });
  // main new-count badge
  const newCount = allRecords.filter(r => r.status === 'New Application').length;
  const nc = document.getElementById('nav-new-count');
  if (nc) { nc.textContent = newCount; nc.style.display = newCount > 0 ? '' : 'none'; }
}

// ─── DASHBOARD ───────────────────────────────────────────────────────────────
function fmt(n) {
  return 'K' + parseFloat(n||0).toLocaleString('en-ZM',{minimumFractionDigits:2,maximumFractionDigits:2});
}
/* The headline figure only: the loan book's own form, so one screen does not
 * show two money formats, and short enough not to wrap in a stat card. */
function fmtK(n) {
  return 'K' + parseFloat(n||0).toLocaleString('en-ZM',{minimumFractionDigits:2,maximumFractionDigits:2});
}

function renderDashboard() {
  loadRecords();
  const today = new Date().toLocaleDateString('en-ZM');
  const todayCount = allRecords.filter(r => {
    try { return new Date(r.submitted_at).toLocaleDateString('en-ZM') === today; } catch(e){ return false; }
  }).length;

  const byStatus = s => allRecords.filter(r => r.status === s);
  const sumAmt   = arr => arr.reduce((t,r) => t + parseFloat(r.loan_amount||0), 0);
  const totalAmt = sumAmt(allRecords);

  document.getElementById('s-total').textContent      = allRecords.length;
  document.getElementById('s-today').textContent      = todayCount + ' today';
  document.getElementById('s-new').textContent        = byStatus('New Application').length;
  document.getElementById('s-approved').textContent   = byStatus('Approved').length;
  document.getElementById('s-approved-amt').textContent = fmt(sumAmt(byStatus('Approved')));
  document.getElementById('s-disbursed').textContent  = byStatus('Disbursed').length;
  document.getElementById('s-disbursed-amt').textContent = fmt(sumAmt(byStatus('Disbursed')));
  document.getElementById('s-total-amt').textContent  = fmtK(totalAmt);
  document.getElementById('s-rejected').textContent   = byStatus('Rejected').length;
  document.getElementById('s-repaid').textContent     = byStatus('Repaid').length + ' repaid';

  // Duration chart
  const durs = {'1 Week':0,'2 Weeks':0,'3 Weeks':0,'4 Weeks':0,'Other':0};
  allRecords.forEach(r => {
    const d = (r.loan_duration||'').slice(0,7);
    if (d.startsWith('1')) durs['1 Week']++;
    else if (d.startsWith('2')) durs['2 Weeks']++;
    else if (d.startsWith('3')) durs['3 Weeks']++;
    else if (d.startsWith('4')) durs['4 Weeks']++;
    else durs['Other']++;
  });
  const maxDur = Math.max(...Object.values(durs), 1);
  document.getElementById('chart-duration').innerHTML = Object.entries(durs)
    .filter(([,v]) => v > 0)
    .map(([k,v]) => `<div class="mini-bar-row">
      <span class="mini-bar-label">${k}</span>
      <div class="mini-bar-track"><div class="mini-bar-fill" style="width:${Math.round(v/maxDur*100)}%"></div></div>
      <span class="mini-bar-val">${v}</span>
    </div>`).join('') || '<div style="color:#6a6a6a;font-size:9pt;padding:8px 0">No data yet</div>';

  // Methods chart
  const methods = {};
  allRecords.forEach(r => {
    const m = r.receive_method || '—';
    methods[m] = (methods[m]||0) + 1;
  });
  const maxM = Math.max(...Object.values(methods), 1);
  document.getElementById('chart-methods').innerHTML = Object.entries(methods)
    .sort((a,b)=>b[1]-a[1])
    .map(([k,v]) => `<div class="mini-bar-row">
      <span class="mini-bar-label">${k}</span>
      <div class="mini-bar-track"><div class="mini-bar-fill" style="width:${Math.round(v/maxM*100)}%"></div></div>
      <span class="mini-bar-val">${v}</span>
    </div>`).join('') || '<div style="color:#6a6a6a;font-size:9pt;padding:8px 0">No data yet</div>';

  // Recent list
  const recent = allRecords.slice(0,6);
  document.getElementById('recent-list').innerHTML = recent.length ? recent.map(r =>
    `<div onclick="openModal('${r._key}')" style="padding:12px 20px;border-bottom:1px solid #f5f5f5;cursor:pointer;transition:background .15s" onmouseover="this.style.background='#fafbfc'" onmouseout="this.style.background=''">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px">
        <div>
          <div style="font-weight:700;color:var(--navy);font-size:9.5pt">${r.full_name}</div>
          <div style="font-size:8pt;color:#646464;margin-top:2px">${r.loan_duration||'—'} · ${r.submitted_at||'—'}</div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-shrink:0">
          <span style="font-weight:700;color:var(--navy);font-size:9pt">${fmt(r.loan_amount)}</span>
          <span class="badge ${STATUS_CLASSES[r.status]||'badge-new'}">${r.status||'New'}</span>
        </div>
      </div>
    </div>`
  ).join('') : '<div class="empty-state" style="padding:32px"><div class="empty-icon" style="font-size:28pt">📭</div><div class="empty-title">No applications yet</div></div>';
}

// ─── APPLICATIONS TABLE ───────────────────────────────────────────────────────
function applyFilters() {
  const status = document.getElementById('filter-status').value;
  const dur    = document.getElementById('filter-dur').value;
  const sort   = document.getElementById('filter-sort').value;
  const search = document.getElementById('global-search').value.toLowerCase();

  filteredRecords = allRecords.filter(r => {
    if (status && r.status !== status) return false;
    if (dur && !(r.loan_duration||'').startsWith(dur.slice(0,1))) return false;
    if (search) {
      const hay = [r.full_name,r.national_id,r.phone,r.address,r.loan_purpose,r.email].join(' ').toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  if (sort === 'newest')           filteredRecords.sort((a,b) => new Date(b.submitted_at||0) - new Date(a.submitted_at||0));
  else if (sort === 'oldest')      filteredRecords.sort((a,b) => new Date(a.submitted_at||0) - new Date(b.submitted_at||0));
  else if (sort === 'amount-high') filteredRecords.sort((a,b) => parseFloat(b.loan_amount||0) - parseFloat(a.loan_amount||0));
  else if (sort === 'amount-low')  filteredRecords.sort((a,b) => parseFloat(a.loan_amount||0) - parseFloat(b.loan_amount||0));
  else if (sort === 'name')        filteredRecords.sort((a,b) => (a.full_name||'').localeCompare(b.full_name||''));
}

function clearFilters() {
  document.getElementById('filter-status').value = '';
  document.getElementById('filter-dur').value = '';
  document.getElementById('filter-sort').value = 'newest';
  document.getElementById('global-search').value = '';
  // Reset nav — only highlight the All Applications nav item
  document.querySelectorAll('.nav-item').forEach(n => {
    n.classList.remove('active');
    const oc = n.getAttribute('onclick') || '';
    if (oc === "showPage('applications')") n.classList.add('active');
  });
  document.getElementById('topbar-title').textContent = 'All Applications';
  loadRecords();
  applyFilters();
  renderTable();
}

function globalSearch() {
  // Switch to applications page if not already there
  if (!document.getElementById('page-applications').classList.contains('active')) {
    showPage('applications');
    return; // showPage will call renderTable
  }
  loadRecords();
  applyFilters();
  renderTable();
}

function filterByStatus(s) {
  // Ensure we are on the applications page
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.getElementById('page-applications').classList.add('active');
  document.getElementById('topbar-title').textContent = s || 'All Applications';
  // Mark nav active
  document.querySelectorAll('.nav-item').forEach(n => {
    n.classList.remove('active');
    const oc = n.getAttribute('onclick') || '';
    if (oc.includes("filterByStatus('" + s + "')")) n.classList.add('active');
  });
  // Set filter dropdown and render
  document.getElementById('filter-status').value = s;
  loadRecords();
  applyFilters();
  renderTable();
}

function renderTable() {
  const tbody = document.getElementById('app-tbody');
  const empty = document.getElementById('app-empty');
  document.getElementById('app-count').textContent = filteredRecords.length + ' of ' + allRecords.length + ' records';

  if (!filteredRecords.length) {
    tbody.innerHTML = '';
    empty.style.display = 'block';
    // An empty screen should say which kind of empty it is, and offer the way out.
    const filtered = allRecords.length > 0;
    const ico = empty.querySelector('.empty-icon');
    const ttl = empty.querySelector('.empty-title');
    const sub = empty.querySelector('.empty-sub');
    if (ico) ico.textContent = filtered ? '\uD83D\uDD0D' : '\uD83D\uDCED';
    if (ttl) ttl.textContent = filtered ? 'No records match these filters'
                                        : 'No applications yet';
    if (sub) sub.textContent = filtered
      ? 'Try a different status, duration, or search term.'
      : 'Applications submitted from the loan form land here automatically.';
    let act = empty.querySelector('.av-empty-act');
    if (!act) {
      act = document.createElement('button');
      act.type = 'button'; act.className = 'av-empty-act';
      empty.appendChild(act);
    }
    act.textContent = filtered ? 'Clear filters' : 'Check for new applications';
    act.onclick = filtered
      ? function () { if (typeof clearFilters === 'function') clearFilters(); }
      : function () { fetchRemoteRecords(false); };
    return;
  }
  empty.style.display = 'none';

  /* The loan term cell below used to be .slice(0, 10) with nowrap. The value
     is built in the applicant portal as the week count, the word Weeks, and
     the rate in brackets — about 22 characters — so ten of them stopped
     inside the rate and every row read "2 Weeks (2". It prints in full now
     and is free to wrap; on a phone the stacked layout gives it its own line.

     Note for anyone editing the template literal that follows: it is a
     backtick string, so a comment inside it must not contain a backtick.
     One did, which closed the string and broke the whole script. */
  tbody.innerHTML = filteredRecords.map((r, i) => {
    const docCount = Object.keys(DOC_LABELS).filter(k => (r[k+'_base64'] && r[k+'_base64'].length > 0) || r[k+'_url']).length;
    const status = r.status || 'New Application';
    return `<tr>
      <td style="color:#6a6a6a;font-size:8pt">${i+1}</td>
      <td><div class="td-name">${escHtml(r.full_name)}</div><div style="font-size:7.5pt;color:#646464">${escHtml(r.phone||r.national_id||'—')}</div></td>
      <td class="td-amount">${fmt(r.loan_amount)}</td>
      <td class="td-amount">${r.total_repayment && r.total_repayment !== '—' ? fmt(r.total_repayment) : '—'}</td>
      <td style="font-size:8.5pt">${escHtml(r.loan_duration || '—')}</td>
      <td style="text-align:center">
        ${docCount > 0 ? `<span style="background:#eafaf1;color:#198754;font-size:7.5pt;font-weight:700;padding:3px 8px;border-radius:20px">📎 ${docCount}</span>` : '<span style="color:#ddd;font-size:8pt">—</span>'}
      </td>
      <td>
        <select class="status-sel" onchange="updateStatus('${r._key}',this.value)">
          ${['New Application','Under Review','Approved','Disbursed','Repaid','Rejected'].map(s =>
            `<option value="${s}" ${status===s?'selected':''}>${s}</option>`).join('')}
        </select>
      </td>
      <td>
        <button class="btn btn-primary btn-sm" onclick="openModal('${r._key}')">View</button>
        <button class="btn btn-danger btn-sm" style="margin-top:3px" onclick="deleteRecord('${r._key}')">Delete</button>
      </td>
    </tr>`;
  }).join('');
}

function updateStatus(key, newStatus) {
  const r = allRecords.find(r => r._key === key);
  if (!r) return;
  const prevStatus = r.status;
  r.status = newStatus;

  /* Marking it Disbursed is the moment the date is known, so record it then
     rather than waiting for somebody to remember. Today, because that is
     what marking it today means — and it stays editable above for the loan
     that gets marked up a day late. */
  if (newStatus === 'Disbursed' && !r.disburse_date) {
    const today = new Date();
    r.disburse_date = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()))
      .toISOString().slice(0, 10);
    if (!r.first_payment) r.first_payment = avAddWeeks(r.disburse_date, r.first_payment_weeks);
    if (!r.last_payment)  r.last_payment  = avAddWeeks(r.disburse_date, r.last_payment_weeks);
  }
  saveRecord(r);
  pushStatusToRemote(r); // sync to server
  updateNavBadge();
  renderDashboard();
  applyFilters();
  renderTable();
  showToast('Application status updated: ' + newStatus, 'gold');
  // Notify borrower on key status changes
  if (newStatus !== prevStatus) notifyBorrower(r, newStatus);
}

// ── BORROWER NOTIFICATION ────────────────────────────────────────────────────
// Uses TextMeBot to send a WhatsApp message directly to the borrower's phone.
// NOTE: For production, a proper SMS gateway (e.g. Airtel/MTN bulk SMS API)
// would be more reliable — but TextMeBot works great for Zambian WhatsApp numbers.
function notifyBorrower(r, newStatus) {
  // Check if borrower notifications are enabled
  const enabled = JSON.parse(localStorage.getItem('avesta_borrower_notif_enabled') || 'false');
  if (!enabled) return;
  // Only notify on meaningful status transitions
  const notifyStatuses = ['Approved','Disbursed','Rejected','Under Review'];
  if (!notifyStatuses.includes(newStatus)) return;

  const borrowerPhone = (r.phone || r.b_phone || '').replace(/[^0-9]/g,'');
  if (!borrowerPhone) return;

  // The key lives on the server now; the browser only needs to know one is set.
  if (!waKeyOnServer) return;

  const name   = (r.full_name || 'Valued Customer').split(' ')[0];
  const amt    = 'ZMW ' + parseFloat(r.loan_amount||0).toLocaleString();
  const ref    = (r._key||'').replace('avesta_submission_','AE-').slice(0,14).toUpperCase();

  const messages = {
    'Under Review':
      'Dear ' + name + ', your loan application (' + ref + ') has been received and is currently under review by Avesta Enterprises. We will update you shortly. Thank you.',
    'Approved':
      'Congratulations ' + name + '! Your loan of ' + amt + ' (Ref: ' + ref + ') has been APPROVED by Avesta Enterprises. Disbursement will be processed shortly. Please contact us if you have any questions.',
    'Disbursed':
      'Dear ' + name + ', your loan of ' + amt + ' (Ref: ' + ref + ') has been DISBURSED. Please confirm receipt and remember your repayment schedule. Thank you for choosing Avesta Enterprises - Ndola.',
    'Rejected':
      'Dear ' + name + ', we regret to inform you that your loan application (Ref: ' + ref + ') was not approved at this time. Please contact Avesta Enterprises for more information. Thank you.'
  };

  const text = messages[newStatus] || ('Your loan application status: ' + newStatus + '. Ref: ' + ref + ' - Avesta Enterprises.');
  // Sent by the server, which holds the key and records that it went.
  avSendWhatsApp(borrowerPhone, text).then(function (sent) {
    if (sent) showToast('📱 Borrower notified via WhatsApp (' +
      borrowerPhone.slice(-4).padStart(borrowerPhone.length, '*') + ')', 'green');
  });
}

function saveBorrowerNotifPref() {
  const enabled = document.getElementById('borrower-notif-enabled').checked;
  localStorage.setItem('avesta_borrower_notif_enabled', JSON.stringify(enabled));
  const st = document.getElementById('borrower-notif-status');
  const saved = JSON.parse(localStorage.getItem('avesta_wa_settings')||'{}');
  if (enabled && (!saved.number || !waKeyOnServer)) {
    st.style.color = '#c0392b';
    st.textContent = '⚠️ TextMeBot not configured yet — set up WhatsApp notifications above first';
  } else {
    st.style.color = enabled ? '#198754' : '#888';
    st.textContent = enabled
      ? '✅ Borrowers will be notified automatically when status changes'
      : '🔕 Borrower notifications are off';
  }
}

function loadBorrowerNotifPref() {
  const enabled = JSON.parse(localStorage.getItem('avesta_borrower_notif_enabled') || 'false');
  const cb = document.getElementById('borrower-notif-enabled');
  if (cb) cb.checked = enabled;
  saveBorrowerNotifPref();
}

async function deleteRecord(key) {
  const rec = allRecords.find(x => x._key === key);
  const who = rec && rec.full_name ? rec.full_name : 'this application';
  const go = await avConfirm('Delete ' + who + '?',
    'It moves to the recycle bin with its documents and can be restored for 48 hours. After that it and the uploaded documents are destroyed for good.',
    { okText: 'Delete record', cancelText: 'Keep it' });
  if (!go) return;
  const r = allRecords.find(x => x._key === key);
  const submitted_at = r ? r.submitted_at : '';

  /* Server first, and only then locally. Removing it here before the server
   * agreed is what made a failed delete look like a successful one until the
   * next sync put the record back. */
  try {
    await pushDeleteToRemote(key, submitted_at);
  } catch (e) {
    showToast('Not deleted: ' + (e.message || 'the server did not confirm it.'), 'red');
    return;
  }
  localStorage.removeItem(key);
  allRecords = allRecords.filter(r => r._key !== key);
  filteredRecords = filteredRecords.filter(r => r._key !== key);
  showToast(who + ' moved to the recycle bin. Restorable for 48 hours.', 'green');
  renderDashboard();
  updateNavBadge();
  renderTable();
}

/* ─── RECYCLE BIN ──────────────────────────────────────────────────────────
 * Lists what delete moved aside. Restoring puts the application back in the
 * loan book with its documents, which are still on disk: deleteRecord no
 * longer removes them, the purge does, and only once the 48 hours are up. */
async function loadRecycleBin() {
  const box = document.getElementById('recycle-list');
  if (!box) return;
  box.innerHTML = '<p class="muted">Loading&hellip;</p>';
  let data;
  try {
    data = (await window.avFetchJson(getScriptUrl() + '?action=listDeleted&t=' + Date.now(), {}, 12000)).data;
    if (!data || data.ok === false) throw new Error(data && data.error ? data.error : 'Could not read the recycle bin.');
  } catch (e) {
    box.innerHTML = '<p class="muted">' + escHtml(e.message || 'Could not read the recycle bin.') + '</p>';
    return;
  }
  const rows = data.deleted || [];
  const badge = document.getElementById('nb-recycle');
  if (badge) { badge.textContent = rows.length; badge.style.display = rows.length ? '' : 'none'; }
  if (!rows.length) {
    box.innerHTML = '<p class="muted">Nothing deleted in the last 48 hours.</p>';
    return;
  }
  const left = mins => {
    if (mins <= 0) return 'due to be destroyed';
    const h = Math.floor(mins / 60), m = mins % 60;
    return h ? (h + 'h ' + m + 'm left') : (m + 'm left');
  };
  box.innerHTML = '<table class="data-table"><thead><tr>'
    + '<th>Applicant</th><th>Amount</th><th>Deleted</th><th>By</th><th>Time left</th><th></th>'
    + '</tr></thead><tbody>'
    + rows.map(function (r) {
        const when = r.deleted_at ? new Date(r.deleted_at).toLocaleString('en-ZM') : '—';
        return '<tr><td>' + escHtml(r.full_name || '(no name)') + '</td>'
          + '<td>' + escHtml(fmt(r.loan_amount || 0)) + '</td>'
          + '<td>' + escHtml(when) + '</td>'
          + '<td>' + escHtml(r.deleted_by || '—') + '</td>'
          + '<td>' + escHtml(left(r.expires_in_minutes)) + '</td>'
          + '<td><button type="button" class="btn-secondary" data-restore="'
          + escHtml(r._key) + '">Restore</button></td></tr>';
      }).join('')
    + '</tbody></table>';
}

async function restoreRecord(key) {
  const go = await avConfirm('Restore this application?',
    'It goes back into the loan book with the documents it was deleted with.',
    { okText: 'Restore it', cancelText: 'Leave it' });
  if (!go) return;
  try {
    const res = await fetch(getScriptUrl() + '?action=restoreRecord', {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: new URLSearchParams({ key: avServerKey(key) })
    });
    let data = {};
    try { data = await res.json(); } catch (e) {}
    if (!res.ok || data.ok === false) throw new Error(data.error || 'The server refused the restore.');
    showToast('Restored to the loan book.', 'green');
    await fetchRemoteRecords(true);
    loadRecycleBin();
  } catch (e) {
    showToast('Not restored: ' + (e.message || 'unknown error'), 'red');
  }
}

document.addEventListener('click', function (ev) {
  const b = ev.target.closest('[data-restore]');
  if (b) restoreRecord(b.getAttribute('data-restore'));
  if (ev.target.id === 'recycle-refresh') loadRecycleBin();
});

// ─── DETAIL MODAL ─────────────────────────────────────────────────────────────
function openModal(key) {
  const r = allRecords.find(r => r._key === key);
  if (!r) return;
  currentRecord = r;
  document.getElementById('modal-title').textContent = r.full_name + ' — Application Detail';

  const docCount = Object.keys(DOC_LABELS).filter(k => (r[k+'_base64'] && r[k+'_base64'].length > 0) || r[k+'_url']).length;

  let html = '';

  // Status control
  html += `<div style="display:flex;align-items:center;gap:12px;margin-bottom:20px;padding:14px 16px;background:#f8f8f8;border-radius:8px;flex-wrap:wrap">
    <span style="font-size:8.5pt;color:#646464;font-weight:600;text-transform:uppercase;letter-spacing:.5px">Status:</span>
    <select class="status-sel" style="font-size:9.5pt;padding:6px 12px" onchange="updateStatus('${r._key}',this.value);renderDashboard();renderTable()">
      ${['New Application','Under Review','Approved','Disbursed','Repaid','Rejected'].map(s=>
        `<option value="${s}" ${(r.status||'New Application')===s?'selected':''}>${s}</option>`).join('')}
    </select>
    <span style="margin-left:auto;font-size:8pt;color:#6a6a6a">Submitted: ${escHtml(r.submitted_at||'—')}</span>
  </div>`;

  // ── STATUS BAR ────────────────────────────────────────────────────────────
  html += `<div style="display:flex;align-items:center;gap:12px;margin-bottom:20px;padding:14px 16px;background:#f8f8f8;border-radius:8px;border-left:4px solid var(--gold);flex-wrap:wrap">
    <span style="font-size:8pt;color:#646464;font-weight:700;text-transform:uppercase;letter-spacing:.5px">Status:</span>
    <select class="status-sel" style="font-size:9.5pt;padding:6px 12px;font-weight:700" onchange="updateStatus('${r._key}',this.value);renderDashboard();renderTable()">
      ${['New Application','Under Review','Approved','Disbursed','Repaid','Rejected'].map(s=>
        `<option value="${s}" ${(r.status||'New Application')===s?'selected':''}>${s}</option>`).join('')}
    </select>
    <span style="margin-left:auto;font-size:8pt;color:#6a6a6a">Ref: <strong style="color:var(--navy)">${escHtml((r._key||'').replace('avesta_submission_','AE-').slice(0,16))}</strong> &nbsp;|&nbsp; Submitted: ${escHtml(r.submitted_at||'—')}</span>
  </div>`;

  // ── BORROWER INFORMATION ───────────────────────────────────────────────────
  html += section('👤 Borrower Information', `<div class="detail-grid">
    ${di('Full Name', r.full_name)}
    ${di('NRC / National ID', r.national_id)}
    ${di('Date of Birth', r.date_of_birth)}
    ${di('Phone', r.phone)}
    ${di('Email', r.email)}
    ${di('Occupation / Employer', r.occupation)}
    ${di('Monthly Income', r.monthly_income ? 'ZMW ' + parseFloat(r.monthly_income||0).toLocaleString() : '—')}
    ${di('Effective Date', r.effective_date || '—')}
    ${di('Physical Address', r.address, true)}
  </div>`);

  // ── LOAN DETAILS ───────────────────────────────────────────────────────────
  html += section('💰 Loan Details', `<div class="detail-grid">
    ${di('Loan Amount', r.loan_amount ? 'ZMW ' + parseFloat(r.loan_amount||0).toLocaleString() : '—')}
    ${di('Amount in Words', r.loan_words || r.loan_amt_words || '—')}
    ${di('Purpose of Loan', r.loan_purpose, true)}
    ${di('Disbursement Method', r.receive_method || r.radio_disburse || '—')}
    ${diDisburseDate(r)}
  </div>`);

  // ── REPAYMENT TERMS ────────────────────────────────────────────────────────
  html += section('📅 Repayment Terms', `<div class="detail-grid">
    ${di('Loan Duration', r.loan_duration || '—')}
    ${di('Interest Rate', r.interest_rate ? r.interest_rate + '%' : '—')}
    ${di('Total Interest', r.total_interest ? 'ZMW ' + parseFloat(r.total_interest||0).toLocaleString() : r.total_int ? 'ZMW ' + parseFloat(r.total_int||0).toLocaleString() : '—')}
    ${di('Total Repayment', r.total_repayment ? 'ZMW ' + parseFloat(r.total_repayment||0).toLocaleString() : '—')}
    ${di('Repayment Schedule', r.repay_schedule || '—')}
    ${di('Repayment Method', r.repay_method || r.radio_repay_method || '—')}
    ${di('No. of Installments', r.installments || r.num_inst || '—')}
    ${di('Installment Amount', (r.installment_amt||r.inst_amt) ? 'ZMW ' + parseFloat(r.installment_amt||r.inst_amt||0).toLocaleString() : '—')}
    ${di('First Payment Date', avScheduleText(r.first_payment, r.first_payment_weeks) || '—')}
    ${di('Last Payment Date', avScheduleText(r.last_payment, r.last_payment_weeks) || '—')}
    ${di('Late Payment Rate', r.late_payment_rate || r.late_rate_display || '—')}
    ${di('Weeks Overdue', r.weeks_overdue || '0')}
    ${di('Late Fee Amount', r.late_fee ? 'ZMW ' + parseFloat(r.late_fee||0).toLocaleString() : '—')}
  </div>`);

  // ── SECURITY / GUARANTEE ───────────────────────────────────────────────────
  const secType = r.security_type || r['radio_security_type'] || '';
  let secBody = `<div class="detail-grid">
    ${di('Security Type', secType || '—')}
    ${di('Collateral Items', r.collateral_items || '—', true)}`;
  // Whether the employer on this application is a company Avesta actually has
  // an agreement with, or a name somebody typed. A clerk should not have to
  // guess which, because only one of them can be deducted against.
  function employerSource(rec) {
    if (rec.employer_source === 'register') {
      return 'Confirmed — this applicant is on the employer\u2019s register';
    }
    if (rec.employer_source === 'claimed') {
      return 'Chosen from the register, NOT yet enrolled \u2014 confirm with payroll before approving';
    }
    if (rec.employer_source === 'typed') {
      return 'Typed in \u2014 this employer is not registered with Avesta';
    }
    return 'Submitted before the employer register existed';
  }

  if (r.checkoff_employer || r.co_employer) {
    secBody += `${diDivider('Salary Check-off / Payroll Deduction')}
    ${di('Employer / Company', r.checkoff_employer || r.co_employer || '—')}
    ${di('HR / Payroll Contact', r.checkoff_hr_name || r.co_hr_name || '—')}
    ${di('HR Phone', r.checkoff_hr_phone || r.co_hr_phone || '—')}
    ${di('Payroll / Employee No.', r.checkoff_payroll_no || r.co_payroll_no || '—')}
    ${di('Branch', r.employer_branch || '—')}
    ${di('Employer record', employerSource(r))}`;
  }
  if (r.guarantor_name || r.gtr_name) {
    secBody += `${diDivider('Guarantor Details')}
    ${di('Guarantor Full Name', r.guarantor_name || r.gtr_name || '—')}
    ${di('Guarantor NRC / Passport', r.guarantor_id || r.gtr_id || '—')}
    ${di('Guarantor Phone', r.guarantor_phone || r.gtr_phone || '—')}
    ${di('Guarantor Relationship', r.guarantor_relationship || r.gtr_relationship || '—')}
    ${di('Guarantor Occupation', r.guarantor_occupation || r.gtr_occupation || '—')}
    ${di('Guarantor Monthly Income', (r.guarantor_income||r.gtr_income) ? 'ZMW ' + parseFloat(r.guarantor_income||r.gtr_income||0).toLocaleString() : '—')}`;
  }
  if (r.references && r.references !== '—') {
    secBody += `${diDivider('References')}${di('References', r.references, true)}`;
  }
  secBody += `</div>`;
  html += section('🔒 Security / Guarantee', secBody);

  // ── GPS LOCATION ───────────────────────────────────────────────────────────
  const hasGps = r.gps_latitude && r.gps_latitude !== '—';
  // A blank used to mean "nobody pressed the button". Now an application
  // either carries a position or says why it does not, so the absence of one
  // is a thing a clerk should read rather than skip past.
  const gpsDeclined = !hasGps && r.gps_status === 'declined';
  const gpsNote = gpsDeclined
    ? `<div class="detail-item" style="grid-column:1/-1"><label>No location, because</label>`
      + `<span style="color:#b4232a;font-weight:600">`
      + String(r.gps_declined_reason || 'no reason given').replace(/[<>&]/g, '') + `</span></div>`
    : (!hasGps
        ? `<div class="detail-item" style="grid-column:1/-1"><label>Location</label>`
          + `<span style="color:#b4232a">Not captured, and no reason recorded — `
          + `this application predates location being required.</span></div>`
        : '');
  html += section('📍 GPS Location', `<div class="detail-grid">${gpsNote}
    ${di('Latitude', r.gps_latitude || '—')}
    ${di('Longitude', r.gps_longitude || '—')}
    ${di('Accuracy', r.gps_accuracy_m && r.gps_accuracy_m !== '—' ? r.gps_accuracy_m + ' m' : '—')}
    <div class="detail-item"><label>Map Link</label><span>${hasGps
      ? `<a href="https://maps.google.com/?q=${r.gps_latitude},${r.gps_longitude}" target="_blank" style="color:var(--gold);font-weight:700">🗺 View on Google Maps ↗</a>`
      : '<span style="color:#ccc">Not captured</span>'}</span></div>
  </div>`);

  // ── SUPPORTING DOCUMENTS ───────────────────────────────────────────────────
  html += `<div class="modal-section">
    <div class="modal-section-title">📎 Supporting Documents <span style="background:${docCount>0?'#eafaf1':'#f5f5f5'};color:${docCount>0?'#198754':'#aaa'};font-size:7.5pt;padding:2px 8px;border-radius:20px;font-weight:700;margin-left:6px">${docCount} uploaded</span></div>
    <div class="doc-tiles">
      ${Object.entries(DOC_LABELS).map(([k,meta]) => {
        const has = !!((r[k+'_base64'] && r[k+'_base64'].length > 0) || r[k+'_url']);
        const fname = r[k+'_filename'] || meta.label;
        const mime  = r[k+'_mimetype'] || '';
        return '<div class="doc-tile ' + (has?'has-doc':'') + '"' + (has?' data-document-field="'+k+'" role="button" tabindex="0"':'') + '>' +
          '<div class="doc-tile-icon">' + meta.icon + '</div>' +
          '<div class="doc-tile-label">' + meta.label + '</div>' +
          '<div class="doc-tile-status" style="color:' + (has?'#198754':'#ccc') + '">' + (has?'✅ View / Download':'Not uploaded') + '</div>' +
        '</div>';
      }).join('')}
    </div>
  </div>`;

  // ── SIGNATURES & WITNESS ───────────────────────────────────────────────────
  const hasSig = r.borrower_signature && r.borrower_signature !== '—';
  html += section('✍️ Signatures & Witness', `<div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;flex-wrap:wrap">
    <div>
      <div style="font-size:8pt;color:#6a6a6a;font-weight:700;text-transform:uppercase;letter-spacing:.5px;margin-bottom:8px">Borrower Signature</div>
      ${hasSig
        ? `<div class="sig-preview" style="text-align:center;background:#f9f9f9;border:1px solid #eee;border-radius:6px;padding:10px"><img src="${r.borrower_signature}" alt="Borrower signature" style="max-height:70px;max-width:100%;object-fit:contain"></div>`
        : `<div style="background:#f9f9f9;border:1px dashed #ddd;border-radius:6px;padding:16px;text-align:center;color:#6a6a6a;font-size:8.5pt;font-style:italic">No signature captured</div>`}
      <div style="margin-top:10px;font-size:8.5pt;color:#555;line-height:2">
        ${di('Printed Name', r.borrower_printed_name || r.sig_borrower_name || '—')}
        ${di('Date Signed', r.borrower_sign_date || r.sig_borrower_date || '—')}
      </div>
    </div>
    <div>
      <div style="font-size:8pt;color:#6a6a6a;font-weight:700;text-transform:uppercase;letter-spacing:.5px;margin-bottom:8px">Witness</div>
      <div class="detail-grid" style="grid-template-columns:1fr">
        ${di('Witness Name', r.witness_name || r.wit_name || '—')}
        ${di('Witness Phone', r.witness_phone || r.wit_phone || '—')}
        ${di('Witness Date', r.witness_date || r.wit_date || '—')}
      </div>
    </div>
  </div>`);

  // ── OFFICE USE ─────────────────────────────────────────────────────────────
  if (r.ou_ref || r.ou_staff || r.ou_date) {
    html += section('🗂 Office Use Only', `<div class="detail-grid">
      ${di('Loan Reference #', r.ou_ref || '—')}
      ${di('Processed By', r.ou_staff || '—')}
      ${di('Date Processed', r.ou_date || '—')}
    </div>`);
  }

  document.getElementById('modal-body').innerHTML = html;
  document.getElementById('modal-body').dataset.recordKey = r._key || '';
  document.getElementById('detail-modal').classList.add('open');
}

function section(title, content) {
  return `<div class="modal-section"><div class="modal-section-title">${title}</div>${content}</div>`;
}

/* The date the whole repayment schedule is counted from, editable here
 * because this is the portal staff actually open — portal.php requires this
 * file, and the edit modal lives in the applicant one where no staff screen
 * can reach it.
 *
 * An application carries its schedule as weeks, because at application time
 * nobody knows when the money goes out. The moment that date exists, the
 * weeks become days. */
function diDisburseDate(r) {
  const v = r.disburse_date ? escHtml(String(r.disburse_date)) : '';
  return `<div class="detail-item"><label>Disbursement Date</label>`
    + `<span><input type="date" id="disburse-date-input" value="${v}"`
    + ` data-key="${escHtml(String(r._key))}"`
    + ` aria-label="Disbursement date — the repayment dates are counted from this day"`
    + ` onchange="avSetDisburseDate(this.dataset.key, this.value)"`
    + ` style="font:inherit;padding:4px 6px;border:1px solid #ccc;border-radius:4px"></span></div>`;
}

/** Add whole weeks to a yyyy-mm-dd date, in UTC so no timezone shifts it. */
function avAddWeeks(date, weeks) {
  const n = parseInt(weeks, 10);
  if (!date || !n || n < 1) return '';
  const d = new Date(date + 'T00:00:00Z');
  if (isNaN(d.getTime())) return '';
  d.setUTCDate(d.getUTCDate() + n * 7);
  return d.toISOString().slice(0, 10);
}

function avSetDisburseDate(key, value) {
  const r = allRecords.find(x => x._key === key);
  if (!r) return;
  r.disburse_date = value || '';

  /* The weeks were agreed when the application was signed, so they decide
     the dates — not a staff member typing two more dates by hand and
     getting one of them wrong. Anything already set by hand is left alone. */
  if (value) {
    if (!r.first_payment) r.first_payment = avAddWeeks(value, r.first_payment_weeks);
    if (!r.last_payment)  r.last_payment  = avAddWeeks(value, r.last_payment_weeks);
  }
  saveRecord(r);
  if (typeof pushStatusToRemote === 'function') pushStatusToRemote(r);
  if (typeof renderTable === 'function') renderTable();
  if (typeof showToast === 'function') {
    showToast(value ? 'Disbursement date set — repayment dates updated' : 'Disbursement date cleared', 'gold');
  }
}

function di(label, value, fullWidth) {
  const v = value && String(value).trim() && String(value) !== '—' ? escHtml(String(value)) : '<span style="color:#ccc">—</span>';
  return `<div class="detail-item" ${fullWidth?'style="grid-column:1/-1"':''}><label>${label}</label><span>${v}</span></div>`;
}
function diDivider(label) {
  return `<div class="rv-divider-admin">${label}</div>`;
}

function notifyBorrowerFromModal() {
  const key = document.getElementById('modal-body').dataset.recordKey;
  if (!key) return;
  const r = allRecords.find(x => x._key === key);
  if (!r) return;
  if (!waKeyOnServer) {
    showToast('WhatsApp notifications are not configured. Open Notification Settings to continue.', 'gold');
    return;
  }
  const borrowerPhone = (r.phone || r.b_phone || '').replace(/[^0-9]/g,'');
  if (!borrowerPhone) {
    showToast('No phone number is available for this borrower.', 'gold');
    return;
  }
  // Temporarily enable and notify regardless of toggle (manual override)
  const prevEnabled = localStorage.getItem('avesta_borrower_notif_enabled');
  localStorage.setItem('avesta_borrower_notif_enabled', 'true');
  notifyBorrower(r, r.status || 'Under Review');
  localStorage.setItem('avesta_borrower_notif_enabled', prevEnabled || 'false');
  showToast('📱 Notification sent to ' + borrowerPhone.slice(-4).padStart(8,'*'), 'green');
}

function closeModal() {
  document.getElementById('detail-modal').classList.remove('open');
  currentRecord = null;
}

function printRecord() {
  window.print();
}

// ─── DOC VIEWER ───────────────────────────────────────────────────────────────
function activateDocumentTile(event) {
  if (event.type === 'keydown' && !['Enter', ' '].includes(event.key)) return;
  const tile = event.target.closest('[data-document-field]');
  if (!tile || !tile.closest('#modal-body')) return;
  event.preventDefault();
  const key = document.getElementById('modal-body').dataset.recordKey;
  const r = allRecords.find(record => record._key === key);
  const field = tile.dataset.documentField;
  if (!r || !DOC_LABELS[field]) return;
  openDV(key, field, r[field + '_filename'] || DOC_LABELS[field].label, r[field + '_mimetype'] || '');
}
document.addEventListener('click', activateDocumentTile);
document.addEventListener('keydown', activateDocumentTile);

function openDV(key, docKey, filename, mimetype) {
  const r = allRecords.find(r => r._key === key);
  if (!r) return;
  const b64    = r[docKey + '_base64'];
  const docUrl = r[docKey + '_url']; // server-hosted file (works across devices)

  let src;
  if (b64) {
    src = b64.startsWith('data:') ? b64 : `data:${mimetype};base64,${b64}`;
  } else if (docUrl) {
    // Never the raw file path: documents/ is closed to the web. The endpoint
    // checks this person may see it, and logs that they did.
    src = getScriptUrl() + '?action=doc&key=' + encodeURIComponent(key)
        + '&field=' + encodeURIComponent(docKey);
  } else {
    return;
  }

  document.getElementById('dv-title').textContent = filename;
  document.getElementById('dv-dl').href = docUrl && !b64 ? src + '&download=1' : src;
  document.getElementById('dv-dl').download = filename;
  const body = document.getElementById('dv-body');
  if (mimetype.startsWith('image/') || /\.(jpe?g|png|gif|webp)$/i.test(filename)) {
    body.innerHTML = `<img src="${src}" style="max-width:100%;max-height:70vh;border-radius:6px">`;
  } else if (mimetype === 'application/pdf' || /\.pdf$/i.test(filename)) {
    body.innerHTML = `<embed src="${src}" type="application/pdf" width="700" height="500" style="max-width:100%;max-height:70vh;border-radius:6px">`;
  } else {
    body.innerHTML = `<p style="padding:40px;color:#646464;font-size:10pt">Preview not available for this file type.<br>Use the Download button above.</p>`;
  }
  document.getElementById('doc-viewer').classList.add('open');
}
function closeDV() {
  document.getElementById('doc-viewer').classList.remove('open');
  document.getElementById('dv-body').innerHTML = '';
}

// ─── SETTINGS PAGE ────────────────────────────────────────────────────────────
function showPage_settings_init() {
  const saved = localStorage.getItem('avesta_script_url') || getScriptUrl();
  const el = document.getElementById('script-url-input');
  if (el) el.value = saved;
  const st = document.getElementById('script-url-status');
  if (st) st.textContent = saved ? '✅ URL configured: ' + saved.slice(0,60) + '…' : '⚠️ No URL saved yet.';
}

function saveScriptUrl() {
  const val = (document.getElementById('script-url-input').value || '').trim();
  const st  = document.getElementById('script-url-status');
  if (!val) {
    if (st) { st.style.color='#c0392b'; st.textContent='⚠️ Enter the path to api.php (usually just "api.php").'; }
    return;
  }
  localStorage.setItem('avesta_script_url', val);
  if (st) { st.style.color='#198754'; st.textContent='✅ Saved! Syncing now…'; }
  showToast('API endpoint saved. Syncing records…', 'green');
  fetchRemoteRecords(false);
}

// ─── CSV EXPORT ───────────────────────────────────────────────────────────────
/* Reading a spreadsheet into the loan book.
 *
 * Always two steps. The file is sent once for a preview, which saves nothing
 * and comes back with what it would do; only after the person has read that
 * and agreed is it sent again to apply. Nobody should find out what an import
 * did by discovering it already done.
 *
 * The same file is uploaded twice rather than held on the server between the
 * two calls. That costs a second upload of at most a few hundred kilobytes and
 * saves keeping a file of applicant data in a temporary directory, waiting for
 * a confirmation that may never come.
 */
function pickImportFile() {
  const input = document.getElementById('import-file');
  if (!input) return;
  input.value = '';
  input.onchange = () => { if (input.files && input.files[0]) runImport(input.files[0]); };
  input.click();
}

async function sendImport(file, mode) {
  const body = new FormData();
  body.append('file', file);
  body.append('mode', mode);
  const res = await fetch(getScriptUrl() + '?action=importRecords', {
    method: 'POST', credentials: 'same-origin', body
  });
  let data = {};
  try { data = await res.json(); } catch (e) {}
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || ('The server refused the file (' + res.status + ').'));
  }
  return data;
}

async function runImport(file) {
  let pre;
  showToast('Reading ' + file.name + '\u2026', 'green');
  try {
    pre = await sendImport(file, 'preview');
  } catch (e) {
    showToast(e.message || 'That file could not be read.', 'red');
    return;
  }

  const bits = [];
  bits.push(pre.to_add + ' new application' + (pre.to_add === 1 ? '' : 's') + ' would be added.');
  if (pre.duplicates) bits.push(pre.duplicates + ' row' + (pre.duplicates === 1 ? ' is' : 's are')
    + ' already in the loan book and will be skipped, not overwritten.');
  if (pre.problems) bits.push(pre.problems + ' row' + (pre.problems === 1 ? '' : 's')
    + ' could not be read: ' + (pre.issues || []).filter(i => i.why !== 'already in the loan book')
        .slice(0, 3).map(i => 'line ' + i.line + ', ' + i.why).join('; ') + '.');
  if (pre.sample && pre.sample.length) {
    bits.push('First: ' + pre.sample.map(r => r.full_name + ' (' + fmt(r.loan_amount) + ')').join(', ') + '.');
  }
  bits.push('Imported rows arrive with no uploaded documents and are marked as imported, '
          + 'so nobody approves one thinking an applicant filled it in.');

  if (!pre.to_add) {
    await avConfirm('Nothing to import', bits.join(' '), { okText: 'Close', cancelText: '' });
    return;
  }
  const go = await avConfirm('Import ' + pre.to_add + ' application'
      + (pre.to_add === 1 ? '' : 's') + '?', bits.join(' '),
      { okText: 'Add them', cancelText: 'Cancel' });
  if (!go) { showToast('Nothing was imported.', 'green'); return; }

  try {
    const done = await sendImport(file, 'apply');
    showToast('Added ' + done.added + ' application' + (done.added === 1 ? '' : 's') + '.', 'green');
    await fetchRemoteRecords(true);
  } catch (e) {
    showToast('Not imported: ' + (e.message || 'the server did not confirm it.'), 'red');
  }
}

/* Ask the server for the file.
 *
 * The old exportCSV() built the file in the page from allRecords, which is
 * this browser's cache: whatever had synced, in whatever state. The server
 * holds the loan book, so the server writes the file - and a bulk export of
 * every applicant's name, NRC, phone and income is the most sensitive thing
 * this system emits, so it goes through an endpoint that records who took it.
 *
 * A plain link rather than fetch(), so the browser handles the download the
 * way the person expects and a large book does not have to sit in memory. */
function exportRecords(format) {
  const url = getScriptUrl() + '?action=exportRecords&format=' + encodeURIComponent(format)
            + '&t=' + Date.now();
  const a = document.createElement('a');
  a.href = url;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  showToast('Preparing the ' + format.toUpperCase() + ' download\u2026', 'green');
}

// ─── UTILS ────────────────────────────────────────────────────────────────────
function escHtml(s) {
  return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
function escAttr(s) {
  return String(s||'').replace(/'/g,'&apos;').replace(/"/g,'&quot;');
}

// Close modal on overlay click
document.getElementById('detail-modal').addEventListener('click', function(e) {
  if (e.target === this) closeModal();
});

// Keyboard
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { closeModal(); closeDV(); toggleWaPanel(true); toggleSidebar(true); }
});

// Click outside WA panel to close
document.addEventListener('click', e => {
  const panel = document.getElementById('wa-panel');
  const btn   = document.getElementById('wa-btn');
  if (panel && panel.style.display !== 'none' && !panel.contains(e.target) && e.target !== btn) {
    panel.style.display = 'none';
  }
});

function toggleWaPanel(forceClose) {
  const p = document.getElementById('wa-panel');
  if (!p) return;
  if (forceClose || p.style.display !== 'none') { p.style.display = 'none'; p.setAttribute('aria-hidden', 'true'); return; }
  // Load saved settings
  const saved = JSON.parse(localStorage.getItem('avesta_wa_settings')||'{}');
  let savedWa = JSON.parse(localStorage.getItem('avesta_wa_settings')||'{}');
  if (!savedWa.number) savedWa.number = '260971013108';
  if (!savedWa.key)    savedWa.key    = '';
  document.getElementById('wa-number-input').value = savedWa.number;
  document.getElementById('wa-key-input').value    = savedWa.key;
  updateWaStatus();
  p.style.display = 'block';
  p.setAttribute('aria-hidden', 'false');
}

// ── NOTIFICATION SYSTEM ──────────────────────────────────────────────────────

// Tab switcher
function showNotifyTab(tab) {
  ['wa','email','browser'].forEach(t => {
    document.getElementById('ntab-content-' + t).style.display = t === tab ? 'block' : 'none';
    const btn = document.getElementById('ntab-' + t);
    if (btn) {
      btn.style.color      = t === tab ? '#163E33' : '#888';
      btn.style.fontWeight = t === tab ? '700' : '600';
      btn.style.borderBottom = t === tab ? '2px solid #163E33' : 'none';
    }
  });
  if (tab === 'browser') updateBrowserNotifStatus();
  if (tab === 'wa') updateWaStatus();
  // From the server, not from this browser's localStorage: the old settings
  // only existed on whichever machine typed them, and did nothing when nobody
  // was signed in.
  if (tab === 'email') loadServerNotify();
}

// ── WHATSAPP (TextMeBot) ───────────────────────────────────────────────────
function openWaFallback() {
  /* TextMeBot's add-phone page wants the key in the query string, and the
     key is no longer in this browser. The server builds that URL and
     redirects, so nothing secret passes through the page. */
  window.open(getScriptUrl() + '?action=notifyManageNumbers', '_blank', 'noopener');
}

let waKeyOnServer = false;   // set from notifySettings; never the key itself

/* One way out for WhatsApp. The key lives on the server now, so the browser
   asks the server to send rather than calling TextMeBot with a secret of its
   own. Every send is audited server-side as a result. */
async function avSendWhatsApp(to, text) {
  try {
    const res = await window.avFetchJson(getScriptUrl() + '?action=notifyWhatsApp', {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({to: to, text: text})
    }, 15000);
    const d = (res && res.data) || {};
    if (d.needs_key) { showToast('No TextMeBot key saved on the server yet.', 'red'); return false; }
    if (!d.ok) { showToast(d.error || 'WhatsApp message was not accepted.', 'red'); return false; }
    return true;
  } catch (e) { showToast('Could not reach the server to send that message.', 'red'); return false; }
}

function saveWaSettings() {
  const number = (document.getElementById('wa-number-input').value||'').trim();
  const key    = (document.getElementById('wa-key-input').value||'').trim();
  if (!number || !key) {
    updateWaStatus('⚠️ Please enter both your number and API key');
    return;
  }
  // The number is not a secret and stays here; the key goes to the server,
  // where notify-lib.php can actually use it. It used to live in this
  // browser only, which is why alerts died whenever the cache was cleared.
  localStorage.setItem('avesta_wa_settings', JSON.stringify({number}));
  window.avFetchJson(getScriptUrl() + '?action=notifyKeySave', {
    method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({key: avServerKey(key)})
  }, 15000).then(function (res) {
    const d = (res && res.data) || {};
    if (!d.ok) { updateWaStatus('⚠️ ' + (d.error || 'The server would not save that key.')); return; }
    document.getElementById('wa-key-input').value = '';
    waKeyOnServer = true;
    updateWaStatus();
    showToast('Saved on the server — every device and the alerts now use it.', 'green');
    toggleWaPanel(true);
  }).catch(function () { updateWaStatus('⚠️ Could not reach the server.'); });
}

function updateWaStatus(msg) {
  const el = document.getElementById('wa-status');
  if (!el) return;
  if (msg) { el.style.background='#fff3cd'; el.style.color='#856404'; el.textContent = msg; return; }
  const saved = JSON.parse(localStorage.getItem('avesta_wa_settings')||'{}');
  if (saved.number && waKeyOnServer) {
    el.style.background = '#d4edda';
    el.style.color = '#155724';
    el.textContent = '✅ Active — alerts go to ' + saved.number;
  } else {
    el.style.background = '#f5f5f5';
    el.style.color = '#666';
    el.textContent = '⚠️ Not set up yet — follow the steps above';
  }
}

function sendWhatsAppAlert(r) {
  const saved = JSON.parse(localStorage.getItem('avesta_wa_settings')||'{}');
  if (!saved.number || !waKeyOnServer) return;
  const number = saved.number.replace(/[^0-9]/g,'');
  const name   = (r.full_name    || 'Unknown').slice(0,30);
  const amount = 'ZMW ' + parseFloat(r.loan_amount||0).toLocaleString();
  const phone  = r.phone || '-';
  const dur    = (r.loan_duration || '-').slice(0,10);
  const ref    = (r._key||'').replace('avesta_submission_','AE-').slice(0,14);
  const text   = 'New Loan Application - Avesta%0AApplicant: ' + 
                 encodeURIComponent(name) + '%0AAmount: ' + 
                 encodeURIComponent(amount) + '%0ADuration: ' + 
                 encodeURIComponent(dur) + '%0APhone: ' + 
                 encodeURIComponent(phone) + '%0ARef: ' + ref;
  avSendWhatsApp(number, decodeURIComponent(text.replace(/%0A/g, '\n')));
}

function testWa() {
  const saved = JSON.parse(localStorage.getItem('avesta_wa_settings')||'{}');
  if (!saved.number) { alert('Please save your WhatsApp number first.'); return; }
  if (!waKeyOnServer) { alert('No TextMeBot key is saved on the server yet.'); return; }
  avSendWhatsApp(saved.number.replace(/[^0-9]/g, ''),
    'Test from Avesta Admin - notifications are working!').then(function (sent) {
      if (sent) showToast('Test message sent. Check WhatsApp shortly.', 'green');
    });
}

// ── EMAIL ALERTS ────────────────────────────────────────────────────────────
// Sending moved to the server (notify-lib.php) so an application arriving
// overnight reaches somebody. The three functions that used to live here —
// saveEmailSettings, sendEmailAlert and testEmailNotify — opened a mailto:
// draft in this browser and are gone. sendEmailAlert also put the applicant's
// NRC number into the body, which is exactly what the new message leaves out.

function serverNotifyStatus(text, bad) {
  var el = document.getElementById('email-notify-status');
  if (!el) return;
  el.textContent = text || '';
  el.style.color = bad ? '#b4232a' : '#176b4d';
}

/* How email leaves the server. "Available" here means a mailbox password is
   configured — not that PHP has a mail() function, which it always does and
   which is what used to be reported. */
function showMailTransport(available, detail) {
  const el = document.getElementById('mail-transport-status');
  if (!el) return;
  if (available) {
    el.style.background = '#d4edda'; el.style.color = '#155724';
    el.textContent = '✅ ' + (detail || 'Outgoing email is configured.');
  } else {
    el.style.background = '#fdf1f1'; el.style.color = '#b4232a';
    el.textContent = '⚠️ ' + (detail || 'No mailbox password configured.')
      + ' Borrower sign-in codes cannot be sent until this is set.';
  }
}

function mailPassStatus(text, bad) {
  const el = document.getElementById('mail-pass-status');
  if (!el) return;
  el.textContent = text || '';
  el.style.color = bad ? '#b4232a' : '#176b4d';
}

function saveMailPassword() {
  const box = document.getElementById('mail-pass-input');
  const pass = (box.value || '');
  if (!pass.trim()) { mailPassStatus('Enter the mailbox password first.', true); return; }
  mailPassStatus('Saving…');
  window.avFetchJson(getScriptUrl() + '?action=notifyMailSave', {
    method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({password: pass})
  }, 15000).then(function (res) {
    const d = (res && res.data) || {};
    if (!d.ok) { mailPassStatus(d.error || 'The server would not save that.', true); return; }
    box.value = '';                      // never leave a password on screen
    showMailTransport(d.mail_available, d.detail);
    mailPassStatus('Saved on the server. Send a test to confirm it arrives.');
  }).catch(function () { mailPassStatus('Could not reach the server.', true); });
}

function testMailTransport() {
  const to = prompt('Send a test message to which address?\n\n'
    + 'Use an address you can check — a Gmail one is the useful test, since that '
    + 'is where the borrower codes are going.');
  if (!to) return;
  mailPassStatus('Sending…');
  window.avFetchJson(getScriptUrl() + '?action=notifyMailTest', {
    method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({to: to})
  }, 30000).then(function (res) {
    const d = (res && res.data) || {};
    if (!d.ok) { mailPassStatus('Not sent: ' + (d.error || 'the mail server refused it.'), true); return; }
    mailPassStatus('Accepted by the mail server. Check the inbox — and the spam folder, '
      + 'because that is the part that matters.');
  }).catch(function () { mailPassStatus('Could not reach the server.', true); });
}

function loadServerNotify() {
  return fetch('/api.php?action=notifySettings', { credentials: 'same-origin' })
    .then(function (r) { return r.json(); })
    .then(function (d) {
      if (!d || !d.ok) return;
      var box = document.getElementById('notify-email-input');
      var on  = document.getElementById('notify-email-on');
      if (box) box.value = (d.settings.email.to || []).join(', ');
      if (on)  on.checked = !!d.settings.email.on;

      waKeyOnServer = !!d.whatsapp_key_present;
      updateWaStatus();
      showMailTransport(d.mail_available, d.mail_detail);

      // Say plainly why WhatsApp is off, rather than letting somebody switch
      // it on and wonder why nothing arrives.
      if (!d.whatsapp_key_present) {
        var wa = document.getElementById('ntab-content-wa');
        if (wa && !document.getElementById('wa-key-note')) {
          var note = document.createElement('div');
          note.id = 'wa-key-note';
          note.style.cssText = 'background:#fdf1f1;border-radius:7px;padding:10px 12px;'
            + 'margin-top:10px;font-size:8pt;color:#b4232a;line-height:1.7';
          note.textContent = 'Server-sent WhatsApp alerts are off: no API key is saved on '
            + 'the server yet. Add it in the WhatsApp tab above — it is written to '
            + 'avesta-secrets.php, which is deliberately left out of backups and out of '
            + 'the public repository, so it never leaves this server.';
          wa.appendChild(note);
        }
      }
    })
    .catch(function () { /* the panel still works without it */ });
}

function saveServerNotify() {
  var box = document.getElementById('notify-email-input');
  var on  = document.getElementById('notify-email-on');
  var list = (box ? box.value : '').split(',').map(function (t) { return t.trim(); })
    .filter(function (t) { return t !== ''; });

  serverNotifyStatus('Saving…');
  fetch('/api.php?action=notifySave', {
    method: 'POST', credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: { on: on ? on.checked : false, to: list } }),
  }).then(function (r) { return r.json(); }).then(function (d) {
    if (!d || !d.ok) { serverNotifyStatus(d && d.error ? d.error : 'Could not save.', true); return; }
    serverNotifyStatus('Saved. Alerts go out from the server, whether or not you are signed in.');
  }).catch(function () { serverNotifyStatus('Could not reach the server.', true); });
}

function testServerNotify() {
  serverNotifyStatus('Sending…');
  fetch('/api.php?action=notifyTest', { method: 'POST', credentials: 'same-origin' })
    .then(function (r) { return r.json(); })
    .then(function (d) {
      if (!d || !d.ok) { serverNotifyStatus('Could not send a test.', true); return; }
      var sent = d.result.sent.length, failed = d.result.failed.length;
      if (sent) {
        serverNotifyStatus('Sent to ' + sent + ' recipient(s)'
          + (failed ? ', ' + failed + ' failed.' : '. Check your inbox and spam folder.'));
      } else {
        var why = (d.result.skipped[0] && d.result.skipped[0].why) || 'nothing is switched on';
        serverNotifyStatus('Nothing was sent — ' + why + '.', true);
      }
    })
    .catch(function () { serverNotifyStatus('Could not reach the server.', true); });
}

// ── BROWSER PUSH NOTIFICATIONS ──────────────────────────────────────────────
function updateBrowserNotifStatus() {
  const el = document.getElementById('browser-notif-status');
  if (!el) return;
  if (!('Notification' in window)) {
    el.textContent = '❌ Your browser does not support notifications.';
    return;
  }
  const perm = Notification.permission;
  if (perm === 'granted') {
    el.style.background = '#d4edda'; el.style.color = '#155724';
    el.textContent = '✅ Browser notifications enabled and active';
  } else if (perm === 'denied') {
    el.style.background = '#f8d7da'; el.style.color = '#721c24';
    el.textContent = '❌ Blocked — go to browser settings → Site Settings → Notifications → Allow this site';
  } else {
    el.style.background = '#fff3cd'; el.style.color = '#856404';
    el.textContent = '⚠️ Not enabled yet — click Enable below';
  }
}

function enableBrowserNotif() {
  if (!('Notification' in window)) { alert('Your browser does not support notifications.'); return; }
  Notification.requestPermission().then(perm => {
    updateBrowserNotifStatus();
    if (perm === 'granted') {
      localStorage.setItem('avesta_browser_notif', 'true');
      showToast('Browser notifications enabled.', 'green');
      testBrowserNotif();
    } else {
      showToast('Browser notification permission was not granted.', 'red');
    }
  });
}

function sendBrowserNotif(r) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  if (localStorage.getItem('avesta_browser_notif') !== 'true') return;
  const name   = r.full_name || 'Unknown Applicant';
  const amount = 'ZMW ' + parseFloat(r.loan_amount||0).toLocaleString();
  new Notification('🔔 New Loan Application — Avesta', {
    body: name + ' applied for ' + amount + '. Tap to review.',
    icon: 'data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22><rect width=%22100%22 height=%22100%22 rx=%2220%22 fill=%22%23163E33%22/><text y=%22.9em%22 font-size=%2280%22>🏦</text></svg>',
    tag: 'avesta-new-app',
    requireInteraction: true
  });
}

function testBrowserNotif() {
  if (!('Notification' in window) || Notification.permission !== 'granted') {
    enableBrowserNotif(); return;
  }
  new Notification('🧪 Test — Avesta Admin', {
    body: 'Browser notifications are working! You will be alerted when applications arrive.',
    tag: 'avesta-test'
  });
  showToast('Test notification sent.', 'green');
}

// ─── BACKUP / RESTORE MODAL ──────────────────────────────────────────────────
let adminImportData = null;

function openBackupModal() {
  if (!window.AV_USER || !['admin', 'super_admin'].includes(window.AV_USER.role)) {
    avToast('Backup and restore is available to administrators only.', 'warn'); return;
  }
  const m = document.getElementById('backup-modal');
  m.style.display = 'flex';
  document.getElementById('admin-export-status').textContent = '';
  document.getElementById('admin-import-status').textContent = '';
  switchBackupTab('export');
  // Show record count in export tab
  const count = allRecords.length;
  document.getElementById('admin-export-status').textContent =
    count + ' record' + (count !== 1 ? 's' : '') + ' available to export';
}

function closeBackupModal() {
  document.getElementById('backup-modal').style.display = 'none';
  adminClearImport();
}

function switchBackupTab(tab) {
  document.getElementById('btab-content-export').style.display = tab === 'export' ? 'block' : 'none';
  document.getElementById('btab-content-import').style.display = tab === 'import' ? 'block' : 'none';
  const exp = document.getElementById('btab-export');
  const imp = document.getElementById('btab-import');
  exp.style.color      = tab === 'export' ? '#163E33' : '#888';
  exp.style.fontWeight = tab === 'export' ? '700' : '600';
  exp.style.borderBottom = tab === 'export' ? '3px solid #163E33' : 'none';
  imp.style.color      = tab === 'import' ? '#163E33' : '#888';
  imp.style.fontWeight = tab === 'import' ? '700' : '600';
  imp.style.borderBottom = tab === 'import' ? '3px solid #163E33' : 'none';
}

// ── EXPORT ────────────────────────────────────────────────────────────────────
function adminExportJSON(includeDocs) {
  if (!allRecords.length) {
    document.getElementById('admin-export-status').textContent = '⚠️ No records to export.';
    return;
  }
  const records = allRecords.map(r => {
    if (includeDocs) return Object.assign({}, r);
    const clean = {};
    Object.keys(r).forEach(k => { if (!k.endsWith('_base64')) clean[k] = r[k]; });
    return clean;
  });
  const payload = {
    _avesta_backup: true,
    version: '2',
    exported_at: new Date().toISOString(),
    exported_by: 'Avesta Admin Portal',
    device: navigator.userAgent.slice(0, 60),
    record_count: records.length,
    include_docs: includeDocs,
    records
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  const tag = includeDocs ? 'full' : 'data';
  a.download = 'Avesta_Backup_' + tag + '_' + new Date().toISOString().slice(0, 10) + '.json';
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  document.getElementById('admin-export-status').textContent =
    '✅ Downloaded ' + records.length + ' record' + (records.length !== 1 ? 's' : '') +
    (includeDocs ? ' with documents.' : ' (data only).');
}

// ── IMPORT — drag & drop helpers ──────────────────────────────────────────────
function adminDragOver(e) {
  e.preventDefault();
  document.getElementById('admin-drop-zone').style.background = '#fff3e0';
  document.getElementById('admin-drop-zone').style.borderColor = '#163E33';
}
function adminDragLeave(e) {
  document.getElementById('admin-drop-zone').style.background = '#fffbf5';
  document.getElementById('admin-drop-zone').style.borderColor = '#D98E3B';
}
function adminDrop(e) {
  e.preventDefault();
  adminDragLeave(e);
  const file = e.dataTransfer.files[0];
  if (file) adminParseFile(file);
}
function adminImportFile(input) {
  if (input.files && input.files[0]) adminParseFile(input.files[0]);
}

function adminParseFile(file) {
  if (!file.name.endsWith('.json')) {
    document.getElementById('admin-import-status').style.color = '#c0392b';
    document.getElementById('admin-import-status').textContent = '❌ Please upload a .json backup file.';
    return;
  }
  const reader = new FileReader();
  reader.onload = function(e) {
    try {
      const parsed = JSON.parse(e.target.result);
      if (!parsed.records || !Array.isArray(parsed.records)) throw new Error('Invalid format');
      adminImportData = parsed;
      adminShowImportPreview(parsed);
    } catch(err) {
      document.getElementById('admin-import-status').style.color = '#c0392b';
      document.getElementById('admin-import-status').textContent = '❌ Invalid backup file: ' + err.message;
    }
  };
  reader.readAsText(file);
}

function adminShowImportPreview(parsed) {
  const preview = document.getElementById('admin-import-preview');
  const summary = document.getElementById('admin-import-summary');
  const list    = document.getElementById('admin-import-list');
  const btn     = document.getElementById('admin-import-btn');
  const clrBtn  = document.getElementById('admin-import-clear');
  const existing = new Set(allRecords.map(r => r._key));
  let newCount = 0, updateCount = 0;
  parsed.records.forEach(r => {
    if (!r._key) r._key = 'avesta_submission_' + (r.submitted_at||Date.now()).toString().replace(/[^a-z0-9]/gi,'_');
    if (!existing.has(r._key)) newCount++;
    else updateCount++;
  });
  summary.textContent = `📋 ${parsed.record_count || parsed.records.length} records in file · ${newCount} new · ${updateCount} existing (status will update if newer)`;
  summary.style.color = '#163E33';
  list.innerHTML = parsed.records.slice(0, 12).map(r =>
    `<div style="padding:4px 0;border-bottom:1px solid #f0f0f0;display:flex;justify-content:space-between;gap:8px">
      <span style="font-weight:600">${escHtml(r.full_name || r.b_name || '—')}</span>
      <span style="color:#646464">ZMW ${parseFloat(r.loan_amount||r.loan_amt||0).toLocaleString()} · ${escHtml(r.status||'New Application')} · ${escHtml((r.submitted_at||'').slice(0,16))}</span>
    </div>`
  ).join('') + (parsed.records.length > 12 ? `<div style="color:#6a6a6a;padding:6px 0;font-size:8pt">…and ${parsed.records.length - 12} more</div>` : '');
  preview.style.display = 'block';
  btn.style.display = 'block';
  clrBtn.style.display = 'inline-block';
  document.getElementById('admin-import-status').textContent = '';
}

function adminConfirmImport() {
  if (!adminImportData) return;
  const btn = document.getElementById('admin-import-btn');
  btn.disabled = true; btn.textContent = '⏳ Importing…';
  let added = 0, updated = 0, skipped = 0;
  adminImportData.records.forEach(r => {
    if (!r._key) r._key = 'avesta_submission_' + (r.submitted_at||Date.now()).toString().replace(/[^a-z0-9]/gi,'_');
    // Normalise field names
    r.full_name  = r.full_name  || r.b_name     || '—';
    r.national_id= r.national_id|| r.b_id       || '—';
    r.phone      = r.phone      || r.b_phone    || '—';
    r.loan_amount= r.loan_amount|| r.loan_amt   || '0';
    r.status     = r.status                     || 'New Application';
    const existing = localStorage.getItem(r._key);
    if (!existing) {
      localStorage.setItem(r._key, JSON.stringify(r));
      added++;
    } else {
      try {
        const local = JSON.parse(existing);
        // Merge: keep local base64 docs, prefer incoming status if different
        const merged = Object.assign({}, r, {
          ...Object.fromEntries(Object.entries(local).filter(([k]) => k.endsWith('_base64'))),
          status: r.status || local.status || 'New Application'
        });
        // Only update if something actually changed
        if (JSON.stringify(merged) !== JSON.stringify(local)) {
          localStorage.setItem(r._key, JSON.stringify(merged));
          updated++;
        } else {
          skipped++;
        }
      } catch(e) { skipped++; }
    }
  });
  // Reload
  loadRecords();
  applyFilters();
  renderDashboard();
  renderTable();
  updateNavBadge();
  btn.disabled = false; btn.textContent = '✅ Import Records';
  const st = document.getElementById('admin-import-status');
  st.style.color = '#198754';
  st.textContent = `✅ Done — ${added} added, ${updated} updated, ${skipped} unchanged.`;
  showToast(`📥 Import complete: ${added} new, ${updated} updated`, 'green');
  adminImportData = null;
}

function adminClearImport() {
  adminImportData = null;
  document.getElementById('admin-import-preview').style.display = 'none';
  document.getElementById('admin-import-btn').style.display = 'none';
  document.getElementById('admin-import-clear').style.display = 'none';
  document.getElementById('admin-import-status').textContent = '';
  document.getElementById('admin-import-file').value = '';
  document.getElementById('admin-drop-zone').style.background = '#fffbf5';
  document.getElementById('admin-drop-zone').style.borderColor = '#D98E3B';
}

// Close on backdrop click.
// Bound on DOMContentLoaded because #backup-modal is defined further down the
// page than this script — binding immediately returns null, and the resulting
// TypeError aborts the rest of this script block (which killed afxState and
// the currency converter along with it).
document.addEventListener('DOMContentLoaded', function () {
  var bm = document.getElementById('backup-modal');
  if (bm) bm.addEventListener('click', function (e) {
    if (e.target === this) closeBackupModal();
  });
});

// ─── WHATSAPP KEY STATE ON STARTUP ───────────────────────────────────────────
/* This used to copy the API key onto window.WA_API_KEY, where any script or
   extension on the page could read it — and nothing ever read those globals.
   What the browser actually needs is one bit: does the server hold a key? It
   has to be asked on load, not only when somebody opens the email tab, or the
   alerts below all skip silently on a fresh page. */
(function loadWaKeyState() {
  fetch('/api.php?action=notifySettings', {credentials: 'same-origin'})
    .then(function (r) { return r.json(); })
    .then(function (d) {
      if (!d || !d.ok) return;
      waKeyOnServer = !!d.whatsapp_key_present;
      updateWaStatus();
    })
    .catch(function () { /* leave it off; a send will say so plainly */ });
})();

// ─── CURRENCY CONVERTER (page-fx) ────────────────────────────────────────────
const AFX_FAVS = ['USD','ZAR','GBP','EUR','CNY','AED','INR','TZS','MWK','BWP','KES','JPY'];
const AFX_SEED = {ZMW:19.60, USD:1, EUR:0.92, GBP:0.79, ZAR:18.1, CNY:7.2}; // BoZ mid, Sep 2026
const AFX_KEY  = 'avesta_admin_fx';
let afxState = {from:'ZMW', to:'USD', amt:10000, table:null, at:null, label:null, official:false};
let afxBusy  = false;

let afxNamer = null;
try { afxNamer = new Intl.DisplayNames(['en'], {type:'currency'}); } catch(e) {}
function afxName(c){
  try { const n = afxNamer && afxNamer.of(c); return (n && n !== c) ? n : c; } catch(e){ return c; }
}
function afxMoney(n, code){
  if (!isFinite(n)) return '—';
  const o = {style:'currency', currency:code, currencyDisplay:'narrowSymbol'};
  try { return new Intl.NumberFormat('en-US', o).format(n); }
  catch(e){
    try { o.currencyDisplay = 'symbol'; return new Intl.NumberFormat('en-US', o).format(n); }
    catch(e2){ return code + ' ' + n.toLocaleString('en-US',{maximumFractionDigits:2}); }
  }
}
function afxNum(v){ const n = parseFloat(String(v).replace(/[^0-9.]/g,'')); return isFinite(n) ? n : 0; }
function afxAgo(ts){
  const m = Math.round((Date.now()-ts)/60000);
  if (m < 1) return 'just now';
  if (m < 60) return m + ' min ago';
  const h = Math.round(m/60);
  return h < 24 ? h + 'h ago' : Math.round(h/24) + ' days ago';
}
function afxStatus(state, text){
  const el = document.getElementById('afx-status');
  if (!el) return;
  el.style.color = state === 'good' ? '#198754' : state === 'bad' ? '#c0392b' : '#888';
  el.innerHTML = '<span class="afx-dot ' + state + '"></span>' + text;
}
function afxTable(){ return afxState.table || AFX_SEED; }
function afxRate(){
  const t = afxTable();
  if (!t[afxState.from] || !t[afxState.to]) return NaN;
  return t[afxState.to] / t[afxState.from];   // cross-rate through USD
}
function afxSave(){
  try { localStorage.setItem(AFX_KEY, JSON.stringify(afxState)); } catch(e){}
}
function afxLoad(){
  try {
    const d = JSON.parse(localStorage.getItem(AFX_KEY) || 'null');
    if (!d) return;
    if (d.from) afxState.from = d.from;
    if (d.to) afxState.to = d.to;
    if (d.table && d.table.USD) afxState.table = d.table;
    afxState.at = d.at || null;
    afxState.label = d.label || null;
    afxState.official = !!d.official;
  } catch(e){}
}
function afxFillSelects(){
  const t = afxTable();
  const codes = Object.keys(t).sort();
  const favs  = ['ZMW'].concat(AFX_FAVS).filter(c => codes.indexOf(c) > -1);
  const rest  = codes.filter(c => favs.indexOf(c) === -1);
  [['afx_from', afxState.from], ['afx_to', afxState.to]].forEach(function(p){
    const sel = document.getElementById(p[0]);
    if (!sel) return;
    sel.innerHTML = '';
    [['Common', favs], ['All currencies', rest]].forEach(function(g){
      if (!g[1].length) return;
      const grp = document.createElement('optgroup');
      grp.label = g[0];
      g[1].forEach(function(c){
        const o = document.createElement('option');
        o.value = c;
        o.textContent = c + ' — ' + afxName(c);
        grp.appendChild(o);
      });
      sel.appendChild(grp);
    });
    sel.value = p[1];
  });
}
function afxBoard(){
  const body = document.getElementById('afx_board');
  if (!body) return;
  const t = afxTable();
  const zmw = t.ZMW;
  if (!zmw) { body.innerHTML = '<tr><td colspan="3" style="text-align:center;color:#6a6a6a;padding:18px">No rates loaded</td></tr>'; return; }
  const rows = AFX_FAVS.filter(c => t[c]).map(function(c){
    const perUnit = zmw / t[c];              // 1 unit of c, in kwacha
    const k1000   = 1000 / perUnit;          // K1,000 in that currency
    return '<tr><td><span class="cc">' + c + '</span><br><span class="cn">' +
           afxName(c) + '</span></td><td class="num">' +
           perUnit.toLocaleString('en-US',{minimumFractionDigits:2, maximumFractionDigits:4}) +
           '</td><td class="num">' + afxMoney(k1000, c) + '</td></tr>';
  });
  body.innerHTML = rows.join('') ||
    '<tr><td colspan="3" style="text-align:center;color:#6a6a6a;padding:18px">No rates loaded</td></tr>';
}
function afxRender(){
  const out = document.getElementById('afx_out');
  if (!out) return;
  const r = afxRate();
  const v = afxState.amt * r;
  out.textContent = afxMoney(v, afxState.to);
  document.getElementById('afx_pair').textContent = isFinite(r)
    ? '1 ' + afxState.from + ' = ' + (r < 0.01 ? r.toPrecision(4) : r.toFixed(4)) + ' ' + afxState.to +
      '   •   1 ' + afxState.to + ' = ' + (1/r < 0.01 ? (1/r).toPrecision(4) : (1/r).toFixed(4)) + ' ' + afxState.from
    : 'No rate available for this pair — try refreshing.';
  const btn = document.getElementById('afx-refresh');
  if (btn) btn.disabled = afxBusy;
  afxSave();
}
function afxSwap(){
  const f = afxState.from;
  afxState.from = afxState.to;
  afxState.to = f;
  document.getElementById('afx_from').value = afxState.from;
  document.getElementById('afx_to').value = afxState.to;
  afxRender();
}
async function afxSync(){
  if (afxBusy) return;
  afxBusy = true; afxRender();
  afxStatus('busy', 'Fetching latest rates…');
  try {
    const url = getScriptUrl();
    const got = await window.avFetchJson(url + '?action=rates&t=' + Date.now(),
                                        {cache:'no-store'}, 12000);
    const res = got.res, d = got.data;
    if (!res.ok || d.ok === false) throw new Error(d.error || 'Rate service unavailable');
    if (!d.table || !d.table.USD) throw new Error('Rate table incomplete');

    afxState.table = d.table;
    afxState.label = 'Market rates';
    afxState.official = false;

    if (d.boz && d.boz.official && d.boz.zmw_per_usd > 0) {
      afxState.table.ZMW = d.boz.zmw_per_usd;   // one override covers every kwacha pair
      afxState.label = 'Bank of Zambia (kwacha) + market';
      afxState.official = true;
    }
    afxState.at = Date.now();
    afxStatus(d.stale ? 'warn' : 'good',
      afxState.label + ' • ' + Object.keys(afxState.table).length + ' currencies • ' +
      (d.stale ? 'server cache' : 'updated ' + afxAgo(afxState.at)));
    afxFillSelects();
  } catch (e) {
    let msg = (e && e.message) ? e.message : 'Could not load rates';
    if (!navigator.onLine) msg = 'You are offline — showing saved rates';
    else if (/failed to fetch|networkerror|load failed|aborted/i.test(msg))
      msg = 'Could not reach api.php — showing saved rates';
    afxStatus('bad', msg + (afxState.at ? ' • rates from ' + afxAgo(afxState.at) : ''));
  }
  afxBusy = false;
  afxBoard();
  afxRender();
}
function afxInit(){
  if (document.getElementById('afx_amt') && !document.getElementById('afx_amt')._afxBound) {
    afxLoad();
    document.getElementById('afx_amt').value = afxState.amt;
    document.getElementById('afx_amt').addEventListener('input', function(){
      afxState.amt = afxNum(this.value); afxRender();
    });
    document.getElementById('afx_from').addEventListener('change', function(){
      if (this.value === afxState.to) { afxState.to = afxState.from; document.getElementById('afx_to').value = afxState.to; }
      afxState.from = this.value; afxRender();
    });
    document.getElementById('afx_to').addEventListener('change', function(){
      if (this.value === afxState.from) { afxState.from = afxState.to; document.getElementById('afx_from').value = afxState.from; }
      afxState.to = this.value; afxRender();
    });
    document.getElementById('afx_amt')._afxBound = true;
    afxFillSelects(); afxBoard(); afxRender();
    if (afxState.at) afxStatus('', (afxState.label || 'Saved rates') + ' • updated ' + afxAgo(afxState.at));
  }
  if (!afxState.at || (Date.now() - afxState.at) > 3600000) afxSync();
}
</script>

<!-- ═══ BACKUP / RESTORE MODAL ═══ -->
<div id="backup-modal" style="display:none;position:fixed;inset:0;background:rgba(0,0,0,.65);z-index:9500;align-items:flex-start;justify-content:center;padding:24px;overflow-y:auto">
  <div style="background:white;border-radius:14px;width:100%;max-width:640px;overflow:hidden;margin:auto;box-shadow:0 20px 60px rgba(0,0,0,.3)">
    <!-- Header -->
    <div style="background:#163E33;padding:16px 22px;display:flex;align-items:center;justify-content:space-between">
      <div>
        <div style="color:white;font-weight:700;font-size:11pt">📦 Backup &amp; Restore Records</div>
        <div style="color:rgba(255,255,255,.55);font-size:8pt;margin-top:2px">Export to share with other devices · Import to merge records</div>
      </div>
      <button onclick="closeBackupModal()" style="background:rgba(255,255,255,.15);border:none;color:white;width:32px;height:32px;border-radius:50%;font-size:13pt;cursor:pointer;line-height:1">✕</button>
    </div>
    <!-- Tabs -->
    <div style="display:flex;border-bottom:2px solid #f0f0f0">
      <button onclick="switchBackupTab('export')" id="btab-export" style="flex:1;padding:12px;border:none;background:white;font-size:9pt;font-weight:700;color:#163E33;border-bottom:3px solid #163E33;cursor:pointer;margin-bottom:-2px">📤 Export / Download</button>
      <button onclick="switchBackupTab('import')" id="btab-import" style="flex:1;padding:12px;border:none;background:white;font-size:9pt;font-weight:600;color:#646464;cursor:pointer">📥 Import / Upload</button>
    </div>
    <!-- EXPORT TAB -->
    <div id="btab-content-export" style="padding:24px">
      <p style="font-size:8.5pt;color:#555;margin-bottom:18px;line-height:1.7">Download all records as a file to back up, share with another device, or hand off to another staff member.</p>
      <!-- JSON with docs -->
      <div style="border:1.5px solid #e0e0e0;border-radius:10px;padding:18px;margin-bottom:14px">
        <div style="display:flex;align-items:flex-start;gap:14px">
          <div style="font-size:22pt">📄</div>
          <div style="flex:1">
            <div style="font-weight:700;color:#163E33;font-size:10pt">Full Backup (JSON with Documents)</div>
            <div style="font-size:8pt;color:#646464;margin-top:3px;line-height:1.6">Includes all application data <strong>and</strong> uploaded files (NRC, payslips, etc). Use this to fully restore records on another device. File will be larger.</div>
          </div>
          <button onclick="adminExportJSON(true)" style="background:#163E33;color:white;border:none;padding:10px 18px;border-radius:7px;font-size:8.5pt;font-weight:700;cursor:pointer;white-space:nowrap;flex-shrink:0">⬇ Download</button>
        </div>
      </div>
      <!-- JSON no docs -->
      <div style="border:1.5px solid #e0e0e0;border-radius:10px;padding:18px;margin-bottom:14px">
        <div style="display:flex;align-items:flex-start;gap:14px">
          <div style="font-size:22pt">📋</div>
          <div style="flex:1">
            <div style="font-weight:700;color:#163E33;font-size:10pt">Data Only Backup (JSON, no documents)</div>
            <div style="font-size:8pt;color:#646464;margin-top:3px;line-height:1.6">Application data only — no file attachments. Much smaller file. Good for sharing a list of applicants or syncing status between devices.</div>
          </div>
          <button onclick="adminExportJSON(false)" style="background:#1F5645;color:white;border:none;padding:10px 18px;border-radius:7px;font-size:8.5pt;font-weight:700;cursor:pointer;white-space:nowrap;flex-shrink:0">⬇ Download</button>
        </div>
      </div>
      <!-- CSV -->
      <div style="border:1.5px solid #e0e0e0;border-radius:10px;padding:18px">
        <div style="display:flex;align-items:flex-start;gap:14px">
          <div style="font-size:22pt">📊</div>
          <div style="flex:1">
            <div style="font-weight:700;color:#163E33;font-size:10pt">Spreadsheet Export (CSV)</div>
            <div style="font-size:8pt;color:#646464;margin-top:3px;line-height:1.6">Open in Excel, Google Sheets, or any spreadsheet app. Good for reporting and analysis. Does not include uploaded documents.</div>
          </div>
          <button onclick="exportRecords('csv')" style="background:#E3A157;color:#163E33;border:none;padding:10px 18px;border-radius:7px;font-size:8.5pt;font-weight:700;cursor:pointer;white-space:nowrap;flex-shrink:0">⬇ Download</button>
        </div>
      </div>
      <div id="admin-export-status" style="margin-top:14px;font-size:8.5pt;color:#198754;font-weight:600;text-align:center"></div>
    </div>
    <!-- IMPORT TAB -->
    <div id="btab-content-import" style="display:none;padding:24px">
      <p style="font-size:8.5pt;color:#555;margin-bottom:16px;line-height:1.7">Upload a JSON backup file to merge records into this device. Existing records are kept — duplicates are skipped, newer status updates win.</p>
      <!-- Drop zone -->
      <div id="admin-drop-zone" ondragover="adminDragOver(event)" ondragleave="adminDragLeave(event)" ondrop="adminDrop(event)"
        style="border:2.5px dashed #D98E3B;border-radius:10px;padding:32px 20px;text-align:center;cursor:pointer;transition:all .2s;margin-bottom:16px;background:#fffbf5"
        onclick="document.getElementById('admin-import-file').click()">
        <div style="font-size:28pt;margin-bottom:8px">📂</div>
        <div style="font-weight:700;color:#163E33;font-size:10pt;margin-bottom:4px">Drop JSON file here or click to browse</div>
        <div style="font-size:8pt;color:#646464">Accepts .json backup files exported from this portal or the staff tab</div>
        <input type="file" id="admin-import-file" aria-label="Choose a backup file to import" accept=".json,application/json" style="display:none" onchange="adminImportFile(this)">
      </div>
      <div id="admin-import-preview" style="display:none;border:1.5px solid #e0e0e0;border-radius:8px;padding:14px;margin-bottom:14px;background:#f9f9f9">
        <div id="admin-import-summary" style="font-size:9pt;color:#163E33;font-weight:600;margin-bottom:10px"></div>
        <div id="admin-import-list" style="max-height:180px;overflow-y:auto;font-size:8.5pt;color:#555"></div>
      </div>
      <div style="display:flex;gap:10px">
        <button id="admin-import-btn" onclick="adminConfirmImport()" style="display:none;flex:1;background:#163E33;color:white;border:none;padding:12px;border-radius:7px;font-size:9.5pt;font-weight:700;cursor:pointer">✅ Import Records</button>
        <button id="admin-import-clear" onclick="adminClearImport()" style="display:none;background:transparent;color:#646464;border:1.5px solid #ddd;padding:12px 18px;border-radius:7px;font-size:9pt;cursor:pointer">Clear</button>
      </div>
      <div id="admin-import-status" style="margin-top:12px;font-size:8.5pt;font-weight:600;text-align:center"></div>
    </div>
  </div>
</div>


<!-- ═══ AVESTA UI KIT — behaviour ═══════════════════════════════════════ -->
<script id="av-ui-kit-js">
(function () {
  'use strict';
  if (window.avToast) return;                 // never double-install

  /* ── host ─────────────────────────────────────────────────────────── */
  function host() {
    var h = document.getElementById('av-toasts');
    if (!h) {
      h = document.createElement('div');
      h.id = 'av-toasts';
      h.setAttribute('role', 'status');
      h.setAttribute('aria-live', 'polite');
      (document.body || document.documentElement).appendChild(h);
    }
    return h;
  }

  /* Work out the tone from the message itself, so every existing
     alert() call site gets the right treatment with no edits. */
  var GLYPH = { ok: '\u2713', warn: '!', danger: '\u00d7', info: 'i' };
  function tone(msg) {
    var m = String(msg);
    if (/\u2705|\u2714|success|saved|updated|cleared|complete|sent|done|added/i.test(m)) return 'ok';
    if (/\u274c|\u26d4|fail|error|denied|invalid|could not|cannot|unable|too large|exceeds/i.test(m)) return 'danger';
    if (/\u26a0|warning|careful|please |first\.|no records|cancelled/i.test(m)) return 'warn';
    return 'info';
  }
  /* Split "Title. Rest of the detail" so the toast has a real hierarchy. */
  function split(msg) {
    var m = String(msg).replace(/^[\s\u2705\u2714\u274c\u26a0\u26d4\ufe0f]+/, '').trim();
    var nl = m.indexOf('\n');
    if (nl > 0 && nl < 70) return [m.slice(0, nl).trim(), m.slice(nl + 1).trim()];
    var dot = m.search(/[.!?]\s/);
    if (dot > 8 && dot < 62) return [m.slice(0, dot + 1).trim(), m.slice(dot + 2).trim()];
    return m.length > 74 ? [m.slice(0, 70).trim() + '\u2026', m] : [m, ''];
  }

  window.avToast = function (msg, type, ms) {
    if (msg === undefined || msg === null || msg === '') return;
    var t = type || tone(msg);
    var parts = split(msg);
    var life = ms || (t === 'danger' ? 7000 : t === 'warn' ? 5500 : 4200);

    var el = document.createElement('div');
    el.className = 'av-toast ' + t;
    var ico = document.createElement('div');
    ico.className = 'av-toast-ico'; ico.textContent = GLYPH[t] || 'i';
    var body = document.createElement('div');
    body.className = 'av-toast-body';
    var ttl = document.createElement('div');
    ttl.className = 'av-toast-title'; ttl.textContent = parts[0];
    body.appendChild(ttl);
    if (parts[1]) {
      var sub = document.createElement('div');
      sub.className = 'av-toast-msg'; sub.textContent = parts[1];
      body.appendChild(sub);
    }
    var x = document.createElement('button');
    x.className = 'av-toast-x'; x.type = 'button';
    x.setAttribute('aria-label', 'Dismiss'); x.textContent = '\u00d7';
    var bar = document.createElement('div');
    bar.className = 'av-toast-bar'; bar.style.animationDuration = life + 'ms';

    el.appendChild(ico); el.appendChild(body); el.appendChild(x); el.appendChild(bar);

    var timer, done = false;
    function close() {
      if (done) return; done = true;
      clearTimeout(timer);
      el.classList.add('av-out');
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 200);
    }
    el.__avClose = close;
    x.addEventListener('click', function (e) { e.stopPropagation(); close(); });
    el.addEventListener('click', close);
    el.addEventListener('mouseenter', function () {
      clearTimeout(timer); bar.style.animationPlayState = 'paused';
    });
    el.addEventListener('mouseleave', function () {
      bar.style.animationPlayState = 'running'; timer = setTimeout(close, 1600);
    });

    var h = host();
    // Cap the stack at three. On a phone a fourth toast covers the content
    // the person is trying to read, so the oldest steps aside first.
    // Ones already animating out don't count against the cap.
    var live = Array.prototype.filter.call(h.children, function (c) {
      return !c.classList.contains('av-out');
    });
    while (live.length >= 3) {
      var oldest = live.shift();
      if (oldest.__avClose) oldest.__avClose();
      else if (oldest.parentNode) oldest.parentNode.removeChild(oldest);
    }
    h.appendChild(el);
    while (h.children.length > 4) h.removeChild(h.firstChild);   // never stack forever
    timer = setTimeout(close, life);
    return close;
  };

  /* Every existing alert() now renders as a toast — no call sites changed. */
  var nativeAlert = window.alert;
  window.alert = function (m) { try { window.avToast(m); } catch (e) { nativeAlert(m); } };
  window.avNativeAlert = nativeAlert;

  /* ── dialogs ──────────────────────────────────────────────────────── */
  function dialog(o) {
    return new Promise(function (resolve) {
      var back = document.createElement('div');
      back.className = 'av-dlg-back';
      var dlg = document.createElement('div');
      dlg.className = 'av-dlg' + (o.tone ? ' ' + o.tone : '');
      dlg.setAttribute('role', 'dialog');
      dlg.setAttribute('aria-modal', 'true');

      var head = document.createElement('div');
      head.className = 'av-dlg-head';
      var ico = document.createElement('div');
      ico.className = 'av-dlg-ico';
      ico.textContent = o.tone === 'danger' ? '\u26a0' : o.tone === 'warn' ? '\u26a0' : '?';
      var txt = document.createElement('div');
      var h4 = document.createElement('h4'); h4.textContent = o.title || 'Are you sure?';
      txt.appendChild(h4);
      if (o.body) { var p = document.createElement('p'); p.textContent = o.body; txt.appendChild(p); }
      head.appendChild(ico); head.appendChild(txt);
      dlg.appendChild(head);

      var input = null;
      if (o.input) {
        var wrap = document.createElement('div');
        wrap.className = 'av-dlg-in';
        input = document.createElement('input');
        input.type = 'text';
        input.placeholder = o.placeholder || '';
        input.setAttribute('aria-label', o.placeholder || 'Confirmation');
        wrap.appendChild(input); dlg.appendChild(wrap);
      }

      var foot = document.createElement('div');
      foot.className = 'av-dlg-foot';
      var cancel = document.createElement('button');
      cancel.type = 'button'; cancel.className = 'av-dlg-cancel';
      cancel.textContent = o.cancelText || 'Cancel';
      var go = document.createElement('button');
      go.type = 'button'; go.className = 'av-dlg-go av-ripple';
      go.textContent = o.okText || 'Confirm';
      foot.appendChild(cancel); foot.appendChild(go);
      dlg.appendChild(foot);
      back.appendChild(dlg);
      (document.body || document.documentElement).appendChild(back);

      var prev = document.activeElement;
      setTimeout(function () { (input || go).focus(); }, 60);

      function shut(val) {
        document.removeEventListener('keydown', onKey);
        back.classList.add('av-out');
        setTimeout(function () {
          if (back.parentNode) back.parentNode.removeChild(back);
          if (prev && prev.focus) { try { prev.focus(); } catch (e) {} }
        }, 130);
        resolve(val);
      }
      function onKey(e) {
        if (e.key === 'Escape') shut(o.input ? null : false);
        else if (e.key === 'Enter' && (!o.input || document.activeElement === input)) accept();
        else if (e.key === 'Tab') {                       // keep focus inside
          var f = dlg.querySelectorAll('button,input');
          var first = f[0], last = f[f.length - 1];
          if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
          else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        }
      }
      function accept() { shut(o.input ? (input.value || '') : true); }

      cancel.addEventListener('click', function () { shut(o.input ? null : false); });
      go.addEventListener('click', accept);
      back.addEventListener('click', function (e) { if (e.target === back) shut(o.input ? null : false); });
      document.addEventListener('keydown', onKey);
    });
  }

  window.avConfirm = function (title, body, opts) {
    opts = opts || {};
    return dialog({ title: title, body: body, tone: opts.tone || 'danger',
                    okText: opts.okText || 'Delete', cancelText: opts.cancelText || 'Keep it' });
  };
  window.avPrompt = function (title, body, placeholder, opts) {
    opts = opts || {};
    return dialog({ title: title, body: body, input: true, placeholder: placeholder,
                    tone: opts.tone || 'danger', okText: opts.okText || 'Confirm',
                    cancelText: opts.cancelText || 'Cancel' });
  };

  /* ── ripple on solid actions ──────────────────────────────────────── */
  document.addEventListener('pointerdown', function (e) {
    var b = e.target && e.target.closest &&
            e.target.closest('.btn-primary,.calc-btn,.calc-apply-btn,.av-dlg-go,.wiz-next,.submit-btn,.av-ripple');
    if (!b || b.disabled) return;
    if (!b.classList.contains('av-ripple')) b.classList.add('av-ripple');
    var r = b.getBoundingClientRect(), size = Math.max(r.width, r.height);
    var s = document.createElement('span');
    s.className = 'av-rip';
    s.style.width = s.style.height = size + 'px';
    s.style.left = (e.clientX - r.left - size / 2) + 'px';
    s.style.top = (e.clientY - r.top - size / 2) + 'px';
    b.appendChild(s);
    setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, 540);
  }, true);

  /* ── scroll reveal ────────────────────────────────────────────────── */
  window.avReveal = function (scope) {
    if (!('IntersectionObserver' in window)) return;
    var sel = '.feat,.method-card,.stat-card,.card,.rate-tier,.nc-card,.step-card,.fxc,.calc-wrap';
    var nodes = (scope || document).querySelectorAll(sel);
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en, i) {
        if (!en.isIntersecting) return;
        var el = en.target;
        setTimeout(function () { el.classList.add('av-in'); }, Math.min(i, 6) * 55);
        io.unobserve(el);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: .06 });
    nodes.forEach(function (n) {
      if (n.classList.contains('av-reveal')) return;
      n.classList.add('av-reveal'); io.observe(n);
    });
  };

  /* ── helpers pages can call ───────────────────────────────────────── */

  window.avBusy = function (btn, on) {
    if (!btn) return;
    if (on) { btn.classList.add('av-busy'); btn.disabled = true; }
    else { btn.classList.remove('av-busy'); btn.disabled = false; }
  };
  window.avSkeletonRows = function (tbody, rows, cols) {
    if (!tbody) return;
    var html = '';
    for (var r = 0; r < (rows || 5); r++) {
      html += '<tr class="av-sk-row">';
      for (var c = 0; c < (cols || 6); c++) {
        html += '<td><span class="av-sk av-sk-line ' +
                (c === 1 ? 'w80' : c === 0 ? 'w40' : 'w60') + '"></span></td>';
      }
      html += '</tr>';
    }
    tbody.innerHTML = html;
  };
  window.avEmpty = function (title, body, actionLabel, onAction) {
    var d = document.createElement('div');
    d.className = 'av-empty';
    var i = document.createElement('div');
    i.className = 'av-empty-ico'; i.textContent = '\u25CE';
    var h = document.createElement('h4'); h.textContent = title;
    var p = document.createElement('p'); p.textContent = body || '';
    d.appendChild(i); d.appendChild(h); d.appendChild(p);
    if (actionLabel) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'av-empty-act'; b.textContent = actionLabel;
      if (onAction) b.addEventListener('click', onAction);
      d.appendChild(b);
    }
    return d;
  };

  function boot() { try { window.avReveal(); } catch (e) {} }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
</script>


<!-- ═══ OFFICIAL BoZ RATE PANEL ═════════════════════════════════════════ -->
<script>
(function () {
  var $ = function (id) { return document.getElementById(id); };
  if (!$('boz_save')) return;

  // The token is remembered per device so it isn't retyped daily. It is only
  // as private as this browser — treat it as a convenience, not a secret store.
  var TOKEN_KEY = 'avesta_boz_token';
  try {
    var saved = localStorage.getItem(TOKEN_KEY);
    if (saved) $('boz_token').value = saved;
  } catch (e) {}

  function midOf() {
    var b = parseFloat($('boz_buy').value), s = parseFloat($('boz_sell').value);
    if (isFinite(b) && isFinite(s) && b > 0 && s > 0) return (b + s) / 2;
    if (isFinite(b) && b > 0) return b;
    if (isFinite(s) && s > 0) return s;
    return NaN;
  }
  function showMid() {
    var m = midOf();
    $('boz_mid').textContent = isFinite(m) ? 'Mid: K' + m.toFixed(4) + ' per USD' : '';
  }
  $('boz_buy').addEventListener('input', showMid);
  $('boz_sell').addEventListener('input', showMid);

  function daysBetween(a, b) { return Math.round((a - b) / 86400000); }

  async function showCurrent() {
    var el = $('boz_current');
    try {
      var d = (await window.avFetchJson(getScriptUrl() + '?action=rates&t=' + Date.now(),
                                        { cache: 'no-store' }, 10000)).data;
      if (d && d.boz && d.boz.official) {
        var asOf = d.boz.as_of;
        var age = asOf ? daysBetween(Date.now(), new Date(asOf + 'T00:00:00').getTime()) : null;
        el.className = 'boz-current' + (age !== null && age > 3 ? ' stale' : '');
        el.textContent = 'Currently K' + Number(d.boz.zmw_per_usd).toFixed(4) +
          ' per USD, dated ' + asOf +
          (age !== null ? (age <= 0 ? ' (today)' : age === 1 ? ' (yesterday)'
                            : ' \u2014 ' + age + ' days old') : '');
        if (!$('boz_buy').value && d.boz.buy)  $('boz_buy').value  = d.boz.buy;
        if (!$('boz_sell').value && d.boz.sell) $('boz_sell').value = d.boz.sell;
      } else {
        el.className = 'boz-current none';
        el.textContent = 'No official rate stored \u2014 the converter is using market rates. ' +
                         'Enter today\u2019s figures from boz.zm below.';
      }
    } catch (e) {
      el.className = 'boz-current none';
      el.textContent = 'Could not read the current rate: ' + (e.message || 'request failed');
    }
  }

  $('boz_save').addEventListener('click', async function () {
    var btn = this;
    var buy = parseFloat($('boz_buy').value), sell = parseFloat($('boz_sell').value);
    var mid = midOf(), token = $('boz_token').value.trim();

    if (!isFinite(mid))      { avToast('Enter at least a buy or a sell rate.', 'warn'); return; }
    if (mid < 5 || mid > 200) {
      avToast('K' + mid.toFixed(2) + ' per dollar looks wrong \u2014 check the figures before saving.', 'warn');
      return;
    }

    if (!await avConfirm('Save K' + mid.toFixed(4) + ' per USD as the official rate? ' +
                         'Every kwacha conversion on the site will use it.',
                         { title: 'Update official rate', confirmLabel: 'Save rate' })) return;

    avBusy(btn, true);
    try {
      var got = await window.avFetchJson(getScriptUrl() + '?action=setBoz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: token,
          buy:   isFinite(buy)  ? buy  : undefined,
          sell:  isFinite(sell) ? sell : undefined,
          as_of: $('boz_date').value || undefined
        })
      }, 12000);

      if (!got.res.ok || got.data.ok === false) throw new Error(got.data.error || 'Save failed');

      try { localStorage.setItem(TOKEN_KEY, token); } catch (e) {}
      avToast(got.data.message || 'Official rate saved', 'ok');
      await showCurrent();
      if (typeof afxSync === 'function') afxSync();   // refresh the converter
    } catch (e) {
      avToast(e.message || 'Could not save the rate', 'danger');
    }
    avBusy(btn, false);
  });

  // Default the date to today, and load the stored rate when the page opens
  var t = new Date();
  $('boz_date').value = t.getFullYear() + '-' +
    String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
  showCurrent();
})();
</script>

<!-- ═══ LOAN BOOK + REPAYMENTS ═══════════════════════════════════════════ -->
<script>
(function () {
  var $ = function (id) { return document.getElementById(id); };
  if (!$('book-refresh')) return;

  function K(n) {
    return 'K' + Number(n || 0).toLocaleString('en-US',
      { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  async function loadBook() {
    var btn = $('book-refresh');
    avBusy(btn, true);
    try {
      var d = (await window.avFetchJson(getScriptUrl() + '?action=loanBook&t=' + Date.now(),
                                        { cache: 'no-store' }, 12000)).data;
      if (!d || d.ok === false) throw new Error((d && d.error) || 'Could not read the loan book');
      var b = d.book;

      $('bk-out').textContent  = K(b.outstanding);
      $('bk-out-sub').textContent = b.active + ' active loan' + (b.active === 1 ? '' : 's');
      $('bk-col').textContent  = K(b.collected);
      $('bk-col-sub').textContent = b.collection_rate + '% of ' + K(b.due) + ' owed';
      $('bk-late').textContent = K(b.overdue_amount);
      $('bk-late-sub').textContent = b.overdue_count + ' loan' + (b.overdue_count === 1 ? '' : 's') + ' past due';
      $('bk-soon').textContent = K(b.due_this_week);
      $('bk-soon-sub').textContent = b.due_this_week_count + ' falling due';

      $('bk-bar').style.width = Math.min(100, b.collection_rate) + '%';
      $('book-sub').textContent = b.loans + ' loan' + (b.loans === 1 ? '' : 's') +
        ' with figures \u2014 ' + K(b.lent) + ' lent, ' + b.settled + ' settled';

      var notes = [];
      if (b.overdue_count > 0) {
        notes.push(b.overdue_count + ' loan' + (b.overdue_count === 1 ? ' is' : 's are') +
                   ' past the agreed date.');
      }
      if (b.overpaid_count > 0) {
        // Surfaced rather than folded into "collected" — usually a typo,
        // occasionally money that should go back to the borrower.
        notes.push(K(b.overpaid) + ' paid above what was owed on ' +
                   b.overpaid_count + ' loan' + (b.overpaid_count === 1 ? '' : 's') +
                   ' \u2014 worth checking.');
      }
      if (!notes.length && b.loans > 0) notes.push('Nothing overdue.');
      $('bk-note').textContent = notes.join(' ');
    } catch (e) {
      $('book-sub').textContent = e.message || 'Could not read the loan book';
      $('bk-note').textContent = '';
    }
    avBusy(btn, false);
  }

  $('book-refresh').addEventListener('click', loadBook);

  // Record a payment against a loan. Exposed globally so the applications
  // table can call it from a row button.
  window.recordPayment = async function (key, borrowerName, balance) {
    // avPrompt(title, body, placeholder, opts) — positional, and its default
    // tone is 'danger', which is wrong for taking a customer's money.
    var amount = await avPrompt(
      'Record a payment',
      'From ' + (borrowerName || 'this borrower') + '. Outstanding balance is ' + K(balance) + '.',
      'Amount in kwacha',
      { tone: 'info', okText: 'Record payment', cancelText: 'Cancel' });
    if (!amount) return;

    var amt = parseFloat(String(amount).replace(/[^0-9.]/g, ''));
    if (!isFinite(amt) || amt <= 0) { avToast('Enter an amount greater than zero.', 'warn'); return; }
    if (amt > balance + 0.005 &&
        !await avConfirm('More than the balance',
                         K(amt) + ' is more than the ' + K(balance) + ' outstanding. Record it anyway?',
                         { tone: 'warn', okText: 'Record it', cancelText: 'Cancel' })) return;

    // One id for this attempt, made before anything is sent and reused by the
    // retry below. The server records an id once, so a request that arrives
    // twice adds one payment.
    //
    // This is the half that matters. avFetchJson gives up after twelve seconds
    // and on shared hosting, behind a lock, past twelve seconds happens — and
    // the request it gave up on may have finished. Telling the staff member
    // who just took K500 in cash that it failed is what makes them do it
    // again, so the retry happens here, quietly, with the id already sent,
    // instead of in their hands with a fresh one.
    var requestId = (window.crypto && window.crypto.randomUUID)
      ? window.crypto.randomUUID()
      : 'r-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10);

    try {
      var got = null, lastErr = null;
      for (var attempt = 0; attempt < 2; attempt++) {
        try {
          got = await window.avFetchJson(getScriptUrl() + '?action=addPayment', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ key: avServerKey(key), amount: amt, method: 'Cash',
                                   request_id: requestId })
          }, 12000);
          break;
        } catch (err) {
          // A timeout or a dropped connection says nothing about whether the
          // payment was recorded, so ask again with the same id: either it
          // records it, or it tells us it already did.
          lastErr = err;
          if (attempt === 0) avToast('Still working…', 'info');
        }
      }
      if (!got) throw lastErr || new Error('Could not reach the server');
      if (!got.res.ok || got.data.ok === false) throw new Error(got.data.error || 'Could not record it');
      avToast(got.data.message, 'ok');
      if (got.data.summary && got.data.summary.settled) {
        avToast('Loan settled in full.', 'ok');
      }
      loadBook();
      if (typeof fetchRemoteRecords === 'function') fetchRemoteRecords(true);
    } catch (e) {
      avToast(e.message || 'Could not record the payment', 'danger');
    }
  };

  // Load once the dashboard is on screen
  var seen = false;
  var origShow = window.showPage;
  window.showPage = function (p) {
    if (typeof origShow === 'function') origShow.apply(this, arguments);
    if (p === 'dashboard' && !seen) { seen = true; loadBook(); }
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { seen = true; loadBook(); });
  } else { seen = true; loadBook(); }
})();
</script>

<!-- ═══ ACCOUNTS ═════════════════════════════════════════════════════════ -->
<script>
(function () {
  var $ = function (id) { return document.getElementById(id); };
  if (!$('acct-refresh')) return;

  // The page exists in the markup for everyone, but only an admin is shown the
  // way in and only an admin gets past the server check.
  var role = (window.AV_USER && window.AV_USER.role) || 'staff';
  if (role !== 'admin' && role !== 'super_admin') {
    ['nav-accounts', 'page-accounts', 'nav-recycle', 'page-recycle'].forEach(function (id) {
      var el = $(id); if (el && el.parentNode) el.parentNode.removeChild(el);
    });
    return;
  }
  $('nav-accounts').hidden = false;
  if ($('nav-recycle')) $('nav-recycle').hidden = false;

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;     // textContent: names are people's own
    return e;
  }
  function when(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    return isNaN(d) ? '—' : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }
  function ago(iso) {
    if (!iso) return '';
    var days = Math.floor((Date.now() - new Date(iso)) / 86400000);
    return days <= 0 ? 'today' : days === 1 ? 'yesterday' : days + ' days ago';
  }

  async function load() {
    avBusy($('acct-refresh'), true);
    try {
      var d = (await window.avFetchJson(getScriptUrl() + '?action=accounts&t=' + Date.now(),
                                        { cache: 'no-store' }, 12000)).data;
      if (!d || d.ok === false) throw new Error((d && d.error) || 'Could not read the accounts');
      render(d);
    } catch (e) {
      $('acct-sub').textContent = e.message || 'Could not read the accounts';
    }
    avBusy($('acct-refresh'), false);
  }

  function render(d) {
    var c = d.counts || {};
    $('acct-sub').textContent = d.total + ' account' + (d.total === 1 ? '' : 's') +
      (d.open_resets ? ' — ' + d.open_resets + ' waiting for a password reset' : '');

    var stats = $('acct-stats');
    stats.textContent = '';
    [['Borrowers', c.borrower || 0], ['Staff', c.staff || 0], ['Admins', c.admin || 0], ['Super Admins', c.super_admin || 0],
     ['Never signed in', c.never_signed_in || 0], ['Switched off', c.inactive || 0]
    ].forEach(function (p) {
      var box = el('div', 'acct-stat');
      box.appendChild(el('b', null, String(p[1])));
      box.appendChild(el('span', null, p[0]));
      stats.appendChild(box);
    });

    var history = $('acct-recovery-history');
    history.textContent = '';
    var labels = {'user.self_password_reset':'Password reset by email', 'user.password_reset':'Administrator reset', 'recovery.mail_failed':'Email sending failed', 'recovery.email_verified':'Recovery email verified'};
    (d.recovery_events || []).forEach(function (event) {
      history.appendChild(el('div', 'acct-reset-row', (labels[event.action] || event.action) + ' · ' + event.target + ' · ' + new Date(event.ts).toLocaleString('en-GB') + ' · By ' + ((event.detail && event.detail.by) || event.user)));
    });
    if (!history.childNodes.length) history.textContent = 'No recovery activity recorded yet.';

    // Those waiting for help, first
    var pending = (d.accounts || []).filter(function (u) { return u.reset_pending; });
    $('acct-resets').hidden = pending.length === 0;
    var list = $('acct-reset-list');
    list.textContent = '';
    pending.forEach(function (u) {
      var row = el('div', 'acct-reset-row');
      var who = el('div');
      who.appendChild(el('b', null, u.name || u.username));
      who.appendChild(document.createTextNode('  ' + u.username));
      who.appendChild(el('div', 'when', 'Asked ' + ago(u.reset_pending) + ' · ' + when(u.reset_pending)));
      row.appendChild(who);
      var go = el('button', 'btn btn-sm', 'Reset password');
      go.type = 'button';
      go.addEventListener('click', function () { reset(u); });
      row.appendChild(go);
      list.appendChild(row);
    });

    var tb = $('acct-tbody');
    tb.textContent = '';
    (d.accounts || []).forEach(function (u) {
      var tr = el('tr');
      /* Worked out once per row: the Role cell and the Actions cell both
         need it. The server decides all of this again on every request —
         hiding a control is a courtesy, never the boundary. */
      var mine = window.AV_USER || {};
      var iAmSuper = mine.role === 'super_admin';
      var isMe = u.id === mine.id;
      var canManage = !isMe && (u.role !== 'super_admin' || iAmSuper);

      tr.appendChild(el('td', null, u.name || '—'));
      tr.appendChild(el('td', null, u.username));
      var email = el('td');
      email.appendChild(document.createTextNode(u.email || 'Not added'));
      email.appendChild(el('div', 'when', u.email_verified_at ? 'Verified' : 'Not verified'));
      tr.appendChild(email);

      var role = el('td');
      if (iAmSuper && canManage) {
        /* Editable in place, because "give admin access to another person"
           should not mean deleting their account and making a second one,
           which is what it meant before: the portal had no way to change a
           role at all, and no way to create an account either.

           A select rather than a typed box: the role names are fixed, and a
           typo in a promotion should not be possible in the first place.
           The change is confirmed before it is sent, and the select snaps
           back if the answer is no or the server refuses. */
        var sel = el('select', 'acct-role-select');
        sel.setAttribute('aria-label', 'Role for ' + (u.name || u.username));
        ['super_admin', 'admin', 'staff', 'borrower', 'employer'].forEach(function (r) {
          var o = el('option', null, ROLE_WORDS[r] || r);
          o.value = r;
          if (r === u.role) o.selected = true;
          sel.appendChild(o);
        });
        sel.addEventListener('change', function () { changeRole(u, sel); });
        role.appendChild(sel);
      } else {
        // ROLE_WORDS, not the raw value: "SUPER_ADMIN" is a database string.
        role.appendChild(el('span', 'acct-pill ' + u.role, ROLE_WORDS[u.role] || u.role));
        if (isMe) role.appendChild(el('div', 'when', 'Your own role'));
      }
      tr.appendChild(role);

      tr.appendChild(el('td', null, when(u.created_at)));

      var seen = el('td');
      seen.appendChild(document.createTextNode(u.last_login ? when(u.last_login) : 'Never'));
      if (u.last_login) seen.appendChild(el('div', 'when', ago(u.last_login)));
      tr.appendChild(seen);

      var apps = el('td');
      apps.appendChild(document.createTextNode(String(u.applications || 0)));
      if (u.latest_status) apps.appendChild(el('div', 'when', u.latest_status));
      tr.appendChild(apps);

      var st = el('td');
      if (!u.active) st.appendChild(el('span', 'acct-pill off', 'Switched off'));
      else if (u.must_change) st.appendChild(el('span', 'acct-pill temp', 'Temp password'));
      else st.appendChild(document.createTextNode('Active'));
      tr.appendChild(st);

      var act = el('td');
      if (canManage) {
        var r = el('button', 'btn btn-ghost btn-sm', 'Reset password');
        r.type = 'button';
        r.addEventListener('click', function () { reset(u); });
        act.appendChild(r);

        var t = el('button', 'btn btn-ghost btn-sm', u.active ? 'Switch off' : 'Switch on');
        t.type = 'button';
        t.style.marginLeft = '6px';
        t.addEventListener('click', function () { toggle(u); });
        act.appendChild(t);

      } else {
        act.appendChild(el('span', 'when', isMe ? 'This is you' : 'Super Admin only'));
      }
      tr.appendChild(act);
      tb.appendChild(tr);
    });
  }

  /* Plain words for each role. "super_admin" is a database value, not a
     thing to put in front of somebody deciding whether to grant it. */
  var ROLE_WORDS = {
    super_admin: 'Super Admin',
    admin: 'Administrator',
    staff: 'Staff',
    borrower: 'Borrower',
    employer: 'Employer'
  };
  var ROLE_MEANS = {
    super_admin: 'everything an administrator can do, plus taking backups, setting the '
      + 'mailbox password and changing other people’s roles.',
    admin: 'the whole loan book: approving and disbursing, the employer register, '
      + 'account resets and every applicant’s documents.',
    staff: 'day-to-day work on applications and the registers, without the settings '
      + 'or the backup.',
    borrower: 'their own applications and nothing else.',
    employer: 'one company’s payroll deductions and nothing else.'
  };

  async function changeRole(u, sel) {
    var to = sel.value;
    var from = u.role;
    if (to === from) return;

    var ok = await avConfirm(
      'Make ' + (u.name || u.username) + ' a ' + (ROLE_WORDS[to] || to) + '?',
      'They are ' + (ROLE_WORDS[from] || from) + ' now. As ' + (ROLE_WORDS[to] || to)
        + ' they will have ' + (ROLE_MEANS[to] || 'the rights of that role.')
        + '\n\nThey will be signed out straight away and will sign in again under the '
        + 'new role. This is written to the audit log with your name on it.',
      { tone: to === 'admin' || to === 'super_admin' ? 'danger' : 'warn',
        okText: 'Change the role', cancelText: 'Leave it as it is' });

    // Snap back on a no, so the row never shows a role the server does not have.
    if (!ok) { sel.value = from; return; }

    sel.disabled = true;
    try {
      // avFetchJson resolves to { res, data }, not to the body.
      var got = await window.avFetchJson(getScriptUrl() + '?action=setUserRole', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: u.id, role: to })
      }, 12000);
      if (!got.res.ok || got.data.ok === false) {
        throw new Error(got.data.error || 'The server refused the change.');
      }
      u.role = to;
      avToast((u.name || u.username) + ' is now ' + (ROLE_WORDS[to] || to), 'ok');
      load();
    } catch (e) {
      // The row must never show a role the server did not accept.
      sel.value = from;
      avToast(e.message || 'Could not change the role', 'danger');
    } finally {
      sel.disabled = false;
    }
  }

  async function reset(u) {
    if (!await avConfirm('Reset this password?',
        'A new temporary password will be created for ' + (u.name || u.username) +
        '. Their current password stops working straight away, and they must choose a new one ' +
        'when they next sign in. Only do this once you are sure who you are speaking to.',
        { tone: 'warn', okText: 'Reset it', cancelText: 'Cancel' })) return;
    try {
      var got = await window.avFetchJson(getScriptUrl() + '?action=resetPassword', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: u.id })
      }, 12000);
      if (!got.res.ok || got.data.ok === false) throw new Error(got.data.error || 'Could not reset it');

      // Shown once. It is not stored in readable form anywhere, so if it is
      // lost the reset is simply done again.
      var box = el('div', 'acct-temp');
      box.appendChild(document.createTextNode('Temporary password for ' + (u.name || u.username) + ':'));
      box.appendChild(el('code', null, got.data.temporary_password));
      box.appendChild(document.createTextNode(
        'Read it out now — it is not shown again and is not stored anywhere. They must change it ' +
        'when they sign in.'));
      var host = $('acct-temp-output');
      host.textContent = '';
      host.appendChild(box);
      setTimeout(function () { if (box.parentNode) box.parentNode.removeChild(box); }, 300000);
      avToast('Password reset', 'ok');
      load();
    } catch (e) {
      avToast(e.message || 'Could not reset it', 'danger');
    }
  }

  async function toggle(u) {
    var off = !!u.active;
    if (!await avConfirm(off ? 'Switch off this account?' : 'Switch this account back on?',
        off ? (u.name || u.username) + ' will not be able to sign in. Their application records stay.'
            : (u.name || u.username) + ' will be able to sign in again.',
        { tone: off ? 'danger' : 'info', okText: off ? 'Switch off' : 'Switch on', cancelText: 'Cancel' })) return;
    try {
      var got = await window.avFetchJson(getScriptUrl() + '?action=setUserActive', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: u.id, active: !u.active })
      }, 12000);
      if (!got.res.ok || got.data.ok === false) throw new Error(got.data.error || 'Could not change it');
      load();
    } catch (e) {
      avToast(e.message || 'Could not change it', 'danger');
    }
  }

  $('acct-refresh').addEventListener('click', load);

  var loaded = false;
  var orig = window.showPage;
  window.showPage = function (p) {
    if (typeof orig === 'function') orig.apply(this, arguments);
    if (p === 'accounts' && !loaded) { loaded = true; load(); }
  };
})();
</script>

<!-- ═══ EMPLOYERS ════════════════════════════════════════════════════════ -->
<script>
(function () {
  var $ = function (id) { return document.getElementById(id); };
  if (!$('emp-refresh')) return;

  var role = (window.AV_USER && window.AV_USER.role) || 'staff';
  if (!['staff', 'admin', 'super_admin'].includes(role)) {
    ['nav-employers', 'page-employers'].forEach(function (id) {
      var el = $(id); if (el && el.parentNode) el.parentNode.removeChild(el);
    });
    return;
  }
  var isAdmin = role === 'admin' || role === 'super_admin';
  $('nav-employers').hidden = false;
  // Registering and suspending a company is admin work; the server refuses
  // staff either way, so this only keeps a button out of their way.
  if (isAdmin) $('emp-new-card').hidden = false;

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;   // textContent: these are people's names
    return e;
  }
  function say(text, bad) {
    var n = $('emp-note');
    n.textContent = text || '';
    n.style.color = bad ? '#b4232a' : '#163e33';
  }
  function post(action, body) {
    return fetch('/api.php?action=' + action, {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    }).then(function (r) { return r.json().then(function (d) { return { status: r.status, d: d }; }); });
  }
  /** Run a change, then reload. A refusal is shown as written, not reworded. */
  function act(action, body, done) {
    say('Working…');
    post(action, body).then(function (r) {
      if (!r.d || !r.d.ok) { say(r.d && r.d.error ? r.d.error : 'That did not work.', true); return; }
      say(done || 'Done.');
      load();
    }).catch(function () { say('Could not reach the server.', true); });
  }

  function stat(value, label) {
    var d = el('div', 'stat-card');
    d.appendChild(el('div', 'sc-value', String(value)));
    d.appendChild(el('div', 'sc-label', label));
    return d;
  }

  function branchRow(emp, b) {
    var li = el('li');
    li.appendChild(el('strong', null, b.name));
    if (b.town) li.appendChild(el('span', 'when', ' — ' + b.town));
    var onIt = (emp.employees || []).filter(function (e) {
      return e.branch_id === b.id && e.status === 'active'; }).length;
    li.appendChild(el('span', 'when', '  ' + onIt + ' active'));
    if (isAdmin && onIt === 0) {
      // btn btn-ghost btn-sm, not the public site's .remove-row-btn: that class
      // is not in this stylesheet and renders as a bare browser button.
      var rm = el('button', 'btn btn-ghost btn-sm', 'Remove');
      rm.type = 'button';
      rm.onclick = function () {
        act('employerBranchRemove', { employer_id: emp.id, branch_id: b.id }, 'Branch removed.');
      };
      li.appendChild(document.createTextNode(' '));
      li.appendChild(rm);
    }
    return li;
  }

  function staffTable(emp) {
    var table = el('table');
    var head = el('thead');
    var hr = el('tr');
    ['Name', 'Payroll no.', 'Branch', 'Status', 'Actions'].forEach(function (h, i) {
      var th = el('th', null, h);
      // The last column holds buttons; the word belongs to the screen
      // reader, not to the design.
      if (i === 4) th.className = 'th-quiet';
      hr.appendChild(th);
    });
    head.appendChild(hr);
    table.appendChild(head);

    var body = el('tbody');
    (emp.employees || []).forEach(function (p) {
      var tr = el('tr');
      tr.appendChild(el('td', null, p.name));
      tr.appendChild(el('td', null, p.payroll_no));
      var branch = (emp.branches || []).filter(function (b) { return b.id === p.branch_id; })[0];
      tr.appendChild(el('td', null, branch ? branch.name : '—'));
      tr.appendChild(el('td', null, p.status === 'active' ? 'Active'
        : ('Left' + (p.left_at ? ' ' + p.left_at : ''))));
      var actions = el('td');
      if (p.status === 'active') {
        var left = el('button', 'btn btn-ghost btn-sm', 'Mark as left');
        left.type = 'button';
        left.onclick = function () {
          var when = prompt('Last day of employment (YYYY-MM-DD). '
            + 'Any balance is settled from the final pay.', new Date().toISOString().slice(0, 10));
          if (when === null) return;
          act('employerLeft', { employer_id: emp.id, enrolment_id: p.id, left_at: when.trim() },
              'Marked as left. The record is kept so a balance can still be settled.');
        };
        actions.appendChild(left);
      }
      tr.appendChild(actions);
      body.appendChild(tr);
    });
    table.appendChild(body);

    var wrap = el('div', 'table-container');
    wrap.appendChild(table);
    return wrap;
  }

  function enrolForm(emp) {
    var wrap = el('div');
    wrap.style.marginTop = '10px';
    if (!(emp.branches || []).length) {
      wrap.appendChild(el('p', 'page-sub', 'Add a branch before enrolling anyone — '
        + 'a deduction is collected at a branch.'));
      return wrap;
    }
    var row = el('div', 'emp-row');

    var name = el('input'); name.placeholder = 'Employee full name';
    var payroll = el('input'); payroll.placeholder = 'Payroll / staff number';
    var account = el('input'); account.placeholder = 'Avesta account id (optional)';
    var branch = el('select');
    (emp.branches || []).forEach(function (b) {
      var o = el('option', null, b.name + (b.town ? ' (' + b.town + ')' : ''));
      o.value = b.id;
      branch.appendChild(o);
    });

    /* for/id, not just a <label> sitting beside the control: without the
       pairing a screen reader reads four unnamed boxes, and the branch
       dropdown is unusable rather than merely unlabelled. The id is made
       unique per employer, because this row is rendered once per card. */
    [['Name', name], ['Payroll number', payroll], ['Branch', branch],
     ['Account id', account]].forEach(function (pair, i) {
      var g = el('div', 'emp-f');
      var id = 'enrol-' + String(emp.id || 'x').replace(/[^\w-]/g, '') + '-' + i;
      pair[1].id = id;
      var lab = el('label', null, pair[0]);
      lab.setAttribute('for', id);
      g.appendChild(lab);
      g.appendChild(pair[1]);
      row.appendChild(g);
    });
    wrap.appendChild(row);

    var add = el('button', 'btn btn-primary btn-sm', 'Enrol');
    add.type = 'button';
    add.onclick = function () {
      act('employerEnrol', { employer_id: emp.id, branch_id: branch.value,
        name: name.value.trim(), payroll_no: payroll.value.trim(),
        user_id: account.value.trim() }, 'Enrolled.');
    };
    wrap.appendChild(add);
    return wrap;
  }

  function card(emp) {
    var c = el('div', 'card');
    c.style.marginBottom = '16px';

    var head = el('div', 'acct-head');
    var left = el('div');
    left.appendChild(el('h3', null, emp.name));
    var sub = el('p', 'page-sub');
    sub.textContent = [emp.registration_no, emp.contact_name, emp.contact_phone]
      .filter(Boolean).join(' · ') || 'No contact details recorded.';
    left.appendChild(sub);
    head.appendChild(left);

    var statusWrap = el('div');
    var tag = el('span', 'when', emp.status.toUpperCase());
    tag.style.cssText = 'font-weight:700;color:'
      + (emp.status === 'active' ? '#176b4d' : emp.status === 'suspended' ? '#b4232a' : '#8a6d3b');
    statusWrap.appendChild(tag);
    if (isAdmin) {
      ['pending', 'active', 'suspended'].forEach(function (s) {
        if (s === emp.status) return;
        var b = el('button', 'btn btn-ghost btn-sm', s === 'active' ? 'Activate'
          : s === 'suspended' ? 'Suspend' : 'Back to pending');
        b.type = 'button';
        b.style.marginLeft = '6px';
        b.onclick = function () {
          act('employerStatus', { employer_id: emp.id, status: s },
              s === 'active' ? 'Active. Staff here can now apply through check-off.'
                             : 'Updated. No new check-off applications against this employer.');
        };
        statusWrap.appendChild(b);
      });
    }
    head.appendChild(statusWrap);
    c.appendChild(head);

    c.appendChild(el('h4', null, 'Branches'));
    var list = el('ul');
    list.style.cssText = 'margin:6px 0 10px;padding-left:20px;line-height:1.9';
    (emp.branches || []).forEach(function (b) { list.appendChild(branchRow(emp, b)); });
    if (!(emp.branches || []).length) list.appendChild(el('li', 'page-sub', 'None yet.'));
    c.appendChild(list);

    if (isAdmin) {
      var bname = el('input'); bname.placeholder = 'Branch name';
      var btown = el('input'); btown.placeholder = 'Town';
      var badd = el('button', 'btn btn-ghost btn-sm', 'Add branch');
      badd.type = 'button';
      badd.onclick = function () {
        act('employerBranchAdd', { employer_id: emp.id, name: bname.value.trim(),
          town: btown.value.trim() }, 'Branch added.');
      };
      var brow = el('div', 'emp-row');
      [['Branch name', bname], ['Town', btown]].forEach(function (pair) {
        var g = el('div', 'emp-f');
        g.appendChild(el('label', null, pair[0]));
        g.appendChild(pair[1]);
        brow.appendChild(g);
      });
      c.appendChild(brow);
      c.appendChild(badd);
    }

    c.appendChild(el('h4', null, 'Staff'));
    c.appendChild(staffTable(emp));
    c.appendChild(enrolForm(emp));

    // Giving a company a login hands a third party a standing view of their
    // staff's borrowing. That is a decision about somebody else's personal
    // data, so it is admin work and it says plainly what the company will see.
    if (isAdmin) {
      c.appendChild(el('h4', null, 'Their own login'));
      c.appendChild(el('p', 'page-sub',
        'Lets this company sign in and see its own staff, what to deduct this month and what '
        + 'is still owed. They never see documents, NRC numbers, addresses, or anything about '
        + 'anybody else’s staff.'));

      var user = el('input');
      user.placeholder = 'Username for the company, e.g. avantohr';
      var mail = el('input');
      mail.placeholder = 'Their email (optional, for password resets)';

      var loginRow = el('div', 'emp-row');
      [['Username', user], ['Email', mail]].forEach(function (pair) {
        var g = el('div', 'emp-f');
        g.appendChild(el('label', null, pair[0]));
        g.appendChild(pair[1]);
        loginRow.appendChild(g);
      });
      c.appendChild(loginRow);

      var out = el('div');
      out.style.cssText = 'margin-top:8px;font-size:9.5pt';
      var make = el('button', 'btn btn-ghost btn-sm', 'Create a login');
      make.type = 'button';
      make.onclick = function () {
        if (!user.value.trim()) { say('Choose a username for the company.', true); return; }
        say('Creating…');
        post('employerLogin', { employer_id: emp.id, username: user.value.trim(),
                                email: mail.value.trim() }).then(function (r) {
          if (!r.d || !r.d.ok) { say(r.d && r.d.error ? r.d.error : 'That did not work.', true); return; }
          say('');
          out.textContent = '';
          // Shown once. It is never stored in readable form, here or anywhere.
          var box = el('div', 'card');
          box.style.cssText = 'padding:12px 14px;border-left:4px solid #176b4d';
          box.appendChild(el('div', null, 'Username: ' + r.d.username));
          var pw = el('div');
          pw.innerHTML = '';
          pw.appendChild(el('strong', null, 'One-time password: ' + r.d.temporary_password));
          box.appendChild(pw);
          box.appendChild(el('p', 'page-sub', r.d.note
            + ' This is shown once — it is not stored anywhere you can read it again.'));
          out.appendChild(box);
          user.value = ''; mail.value = '';
        }).catch(function () { say('Could not reach the server.', true); });
      };
      c.appendChild(make);
      c.appendChild(out);
    }
    return c;
  }

  function load() {
    return fetch('/api.php?action=employers', { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d || !d.ok) { say('Could not read the employer register.', true); return; }
        var list = $('emp-list');
        list.textContent = '';
        var active = 0, staff = 0, branches = 0;
        d.employers.forEach(function (e) {
          if (e.status === 'active') active++;
          branches += (e.branches || []).length;
          staff += (e.employees || []).filter(function (p) { return p.status === 'active'; }).length;
          list.appendChild(card(e));
        });
        if (!d.employers.length) {
          list.appendChild(el('p', 'page-sub',
            'No employers registered yet. Register the first one above.'));
        }
        var stats = $('emp-stats');
        stats.textContent = '';
        stats.appendChild(stat(d.employers.length, 'Employers'));
        stats.appendChild(stat(active, 'Active'));
        stats.appendChild(stat(branches, 'Branches'));
        stats.appendChild(stat(staff, 'Staff enrolled'));
      })
      .catch(function () { say('Could not reach the server.', true); });
  }

  if (isAdmin) {
    $('emp-create').addEventListener('click', function () {
      var name = $('emp-name').value.trim();
      if (!name) { say('A company name is required.', true); return; }
      act('employerCreate', { name: name, registration_no: $('emp-reg').value.trim(),
        contact_name: $('emp-contact').value.trim(), contact_phone: $('emp-phone').value.trim() },
        'Registered, as pending. Activate it once you have confirmed they agreed to deduct and remit.');
      ['emp-name', 'emp-reg', 'emp-contact', 'emp-phone'].forEach(function (id) { $(id).value = ''; });
    });
  }
  $('emp-refresh').addEventListener('click', function () { say(''); load(); });

  var loaded = false;
  var orig = window.showPage;
  window.showPage = function (p) {
    if (typeof orig === 'function') orig.apply(this, arguments);
    if (p === 'employers' && !loaded) { loaded = true; load(); }
  };
})();
</script>

<!-- ═══ PAYOUTS ══════════════════════════════════════════════════════════ -->
<script>
(function () {
  var $ = function (id) { return document.getElementById(id); };
  if (!$('payout-refresh')) return;

  var role = (window.AV_USER && window.AV_USER.role) || 'staff';
  if (!['staff', 'admin', 'super_admin'].includes(role)) {
    ['nav-payouts', 'page-payouts'].forEach(function (id) {
      var el = $(id); if (el && el.parentNode) el.parentNode.removeChild(el);
    });
    return;
  }
  var isAdmin = role === 'admin' || role === 'super_admin';
  $('nav-payouts').hidden = false;

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;     // textContent: people's names
    return e;
  }
  function money(n) {
    return 'K ' + Number(n || 0).toLocaleString('en-ZM',
      { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function say(text, bad) {
    var n = $('payout-note');
    n.textContent = text || '';
    n.style.color = bad ? '#b4232a' : '#163e33';
  }

  // How the borrower asked to be paid, in the words the form used.
  var METHODS = [
    ['cash', 'Cash'], ['mobile_mtn', 'MTN MoMo'], ['mobile_airtel', 'Airtel Money'],
    ['zamtel', 'Zamtel Kwacha'], ['bank_zanaco', 'ZANACO'], ['bank_fnb', 'FNB Zambia'],
    ['bank_stanbic', 'Stanbic'], ['bank_other', 'Other bank'],
  ];
  function methodName(value) {
    for (var i = 0; i < METHODS.length; i++) if (METHODS[i][0] === value) return METHODS[i][1];
    return value || '—';
  }

  function payoutForm(rec) {
    var card = el('div', 'card');
    card.style.cssText = 'padding:18px 20px;margin-bottom:14px';

    var head = el('div', 'acct-head');
    var left = el('div');
    left.appendChild(el('h3', null, rec.full_name || rec._key));
    left.appendChild(el('p', 'page-sub',
      'Approved for ' + money(rec.loan_amt) + ' · ' + (rec.sel_dur || '')
      + ' · asked to be paid by ' + methodName(rec.disburse)));
    head.appendChild(left);
    card.appendChild(head);

    if (!isAdmin) {
      card.appendChild(el('p', 'page-sub',
        'An administrator records the payout once the money has been sent.'));
      return card;
    }

    var amount = document.createElement('input');
    amount.type = 'number'; amount.step = '0.01'; amount.min = '0';
    amount.value = Number(rec.loan_amt || 0).toFixed(2);

    var method = document.createElement('select');
    METHODS.forEach(function (m) {
      var o = document.createElement('option');
      o.value = m[0]; o.textContent = m[1];
      if (m[0] === rec.disburse) o.selected = true;
      method.appendChild(o);
    });

    var reference = document.createElement('input');
    reference.placeholder = 'MoMo or bank transaction id';

    var when = document.createElement('input');
    when.type = 'date';
    when.max = new Date().toISOString().slice(0, 10);
    when.value = when.max;

    var reason = document.createElement('input');
    reason.placeholder = 'Only if the amount differs from the approved one';

    var row = el('div', 'emp-row');
    [['Amount sent (ZMW)', amount], ['How', method], ['Reference', reference],
     ['Date sent', when]].forEach(function (pair) {
      var g = el('div', 'emp-f');
      g.appendChild(el('label', null, pair[0]));
      g.appendChild(pair[1]);
      row.appendChild(g);
    });
    card.appendChild(row);

    var reasonRow = el('div', 'emp-row');
    var rg = el('div', 'emp-f');
    rg.appendChild(el('label', null, 'Reason for a different amount'));
    rg.appendChild(reason);
    reasonRow.appendChild(rg);
    card.appendChild(reasonRow);

    // Reference stops mattering for cash, because there is nothing to quote.
    function syncReference() {
      var cash = method.value === 'cash';
      reference.disabled = cash;
      reference.placeholder = cash ? 'Not needed for cash' : 'MoMo or bank transaction id';
      if (cash) reference.value = '';
    }
    method.addEventListener('change', syncReference);
    syncReference();

    var go = el('button', 'btn btn-primary btn-sm', 'Record this payout');
    go.type = 'button';
    go.addEventListener('click', function () {
      say('Recording…');
      go.disabled = true;
      fetch('/api.php?action=disburse', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ _key: rec._key, amount: parseFloat(amount.value) || 0,
          method: method.value, reference: reference.value.trim(),
          date: when.value, override_reason: reason.value.trim() }),
      }).then(function (r) { return r.json(); }).then(function (d) {
        go.disabled = false;
        if (!d || !d.ok) { say(d && d.error ? d.error : 'That did not work.', true); return; }
        say('Recorded. The loan is now running from ' + d.record.disburse_date + '.');
        load();
      }).catch(function () { go.disabled = false; say('Could not reach the server.', true); });
    });
    card.appendChild(go);
    return card;
  }

  function undatedCard(list) {
    var card = el('div', 'card');
    card.style.cssText = 'padding:16px 18px;margin-bottom:18px;border-left:4px solid #b4232a';
    card.appendChild(el('h4', null, 'Marked as paid out, but with no date'));
    card.appendChild(el('p', 'page-sub',
      'Until one of these has a date, the system cannot work out when the loan is due — so it '
      + 'will never show as overdue and the late charge will never apply. Open each one and '
      + 'set the date the money actually went out.'));
    var ul = el('ul');
    list.forEach(function (r) {
      var li = el('li', null, (r.full_name || r._key) + ' · ' + money(r.loan_amt));
      var open = el('button', 'btn btn-ghost btn-sm', 'Open');
      open.type = 'button';
      open.style.marginLeft = '8px';
      open.onclick = function () {
        if (typeof window.showPage === 'function') window.showPage('applications');
        if (typeof window.openRecord === 'function') window.openRecord(r._key);
      };
      li.appendChild(open);
      ul.appendChild(li);
    });
    card.appendChild(ul);
    return card;
  }

  function load() {
    return fetch('/api.php?action=disbursementQueue', { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d || !d.ok) { say('Could not read the payout queue.', true); return; }

        var undated = $('payout-undated');
        undated.textContent = '';
        if (d.undated.length) undated.appendChild(undatedCard(d.undated));

        var queue = $('payout-queue');
        queue.textContent = '';
        if (!d.pending.length) {
          queue.appendChild(el('p', 'page-sub', 'Nothing is waiting to go out.'));
        } else {
          d.pending.forEach(function (r) { queue.appendChild(payoutForm(r)); });
        }

        var badge = $('nb-payouts');
        if (badge) {
          badge.textContent = String(d.pending.length);
          badge.style.display = d.pending.length ? '' : 'none';
        }
      })
      .catch(function () { say('Could not reach the server.', true); });
  }

  $('payout-refresh').addEventListener('click', function () { say(''); load(); });

  var loaded = false;
  var orig = window.showPage;
  window.showPage = function (p) {
    if (typeof orig === 'function') orig.apply(this, arguments);
    if (p === 'payouts' && !loaded) { loaded = true; load(); }
  };
  // The badge is the point of a queue, so it is filled in without waiting for
  // somebody to open the page.
  load();
})();
</script>

<!-- ═══ PAYROLL DEDUCTIONS ═══════════════════════════════════════════════ -->
<script>
(function () {
  var $ = function (id) { return document.getElementById(id); };
  if (!$('pay-load')) return;

  var role = (window.AV_USER && window.AV_USER.role) || 'staff';
  if (!['staff', 'admin', 'super_admin'].includes(role)) {
    ['nav-payroll', 'page-payroll'].forEach(function (id) {
      var el = $(id); if (el && el.parentNode) el.parentNode.removeChild(el);
    });
    return;
  }
  var isAdmin = role === 'admin' || role === 'super_admin';
  $('nav-payroll').hidden = false;

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;     // textContent: people's names
    return e;
  }
  function say(text, bad) {
    var n = $('pay-note');
    n.textContent = text || '';
    n.style.color = bad ? '#b4232a' : '#163e33';
  }
  /** Ngwee to kwacha, for reading. The arithmetic stays whole on the server. */
  function kwacha(ngwee) {
    // "K 1,200.00", spaced, to match av_money() in rates-lib.php. The refusal
    // messages from the server land on this same screen, and one product
    // should not write money two ways.
    return 'K ' + (ngwee / 100).toLocaleString('en-ZM',
      { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function stat(value, label) {
    var d = el('div', 'stat-card');
    d.appendChild(el('div', 'sc-value', value));
    d.appendChild(el('div', 'sc-label', label));
    return d;
  }
  function get(action, extra) {
    return fetch('/api.php?action=' + action + '&employer_id='
        + encodeURIComponent($('pay-employer').value)
        + '&period=' + encodeURIComponent(period()) + (extra || ''),
      { credentials: 'same-origin' }).then(function (r) { return r.json(); });
  }
  function period() {
    return $('pay-period').value || new Date().toISOString().slice(0, 7);
  }

  var current = null;

  function render(rec) {
    current = rec;
    var stats = $('pay-stats');
    stats.textContent = '';
    stats.appendChild(stat(kwacha(rec.expected_ngwee), 'Expected'));
    stats.appendChild(stat(kwacha(rec.received_ngwee), 'Received'));
    stats.appendChild(stat(kwacha(rec.shortfall_ngwee), 'Short'));
    stats.appendChild(stat(String(rec.lines.length), 'Staff deducted for'));

    var attention = $('pay-attention');
    attention.textContent = '';
    var flagged = rec.lines.filter(function (l) { return l.needs_attention; });
    if (flagged.length) {
      var box = el('div', 'card');
      box.style.cssText = 'padding:14px 16px;margin-bottom:14px;border-left:4px solid #d98e3b';
      box.appendChild(el('h4', null, 'Needs a look before you send this to payroll'));
      var ul = el('ul');
      flagged.forEach(function (l) {
        ul.appendChild(el('li', null, (l.payroll_no || '—') + ' · ' + l.name + ' — ' + l.problem));
      });
      box.appendChild(ul);
      attention.appendChild(box);
    }

    var table = el('table');
    var head = el('thead'), hr = el('tr');
    ['Payroll no.', 'Name', 'Loan', 'Expected', 'Received', 'Short'].forEach(function (h) {
      hr.appendChild(el('th', null, h)); });
    head.appendChild(hr); table.appendChild(head);

    var body = el('tbody');
    rec.lines.forEach(function (l) {
      var tr = el('tr');
      tr.appendChild(el('td', null, l.payroll_no || '—'));
      tr.appendChild(el('td', null, l.name));
      tr.appendChild(el('td', null, l.loan_key));
      tr.appendChild(el('td', null, kwacha(l.expected_ngwee)));
      tr.appendChild(el('td', null, kwacha(l.received_ngwee || 0)));
      var short = el('td', null, kwacha(l.shortfall_ngwee || 0));
      if (l.shortfall_ngwee > 0) short.style.cssText = 'color:#b4232a;font-weight:700';
      tr.appendChild(short);
      body.appendChild(tr);
    });
    table.appendChild(body);

    var wrap = el('div', 'table-container');
    wrap.appendChild(table);
    $('pay-table').textContent = '';
    if (!rec.lines.length) {
      $('pay-table').appendChild(el('p', 'page-sub',
        'Nobody at this employer has a loan being collected this month.'));
    } else {
      $('pay-table').appendChild(wrap);
    }
    $('pay-copy').hidden = !rec.lines.length;
    if (isAdmin) $('pay-record-card').hidden = false;
  }

  /**
   * The split screen for a payment that was held.
   *
   * Pre-filled with what was asked for, which is almost never right — that is
   * why it was held — so the clerk's job is to zero out whoever was not
   * deducted until the running total matches what actually arrived. The Save
   * button stays disabled until it does, because the server refuses anything
   * else and finding that out after typing is worse than being shown.
   */
  function splitForm(rem) {
    var wrap = el('div');
    wrap.style.cssText = 'margin-top:12px;border-top:1px solid #eee;padding-top:12px';
    wrap.appendChild(el('h4', null, 'Split this payment'));
    wrap.appendChild(el('p', 'page-sub',
      'Set each person to what was actually deducted from their salary. Somebody who was '
      + 'not deducted at all goes to zero. The parts have to come to exactly '
      + kwacha(rem.received_ngwee) + '.'));

    var inputs = [];
    var table = el('table');
    var head = el('thead'), hr = el('tr');
    ['Payroll no.', 'Name', 'Asked for', 'Deducted'].forEach(function (h) {
      hr.appendChild(el('th', null, h)); });
    head.appendChild(hr); table.appendChild(head);

    var body = el('tbody');
    (current ? current.lines : []).forEach(function (l) {
      var tr = el('tr');
      tr.appendChild(el('td', null, l.payroll_no || '—'));
      tr.appendChild(el('td', null, l.name));
      tr.appendChild(el('td', null, kwacha(l.expected_ngwee)));

      var cell = el('td');
      var box = document.createElement('input');
      box.type = 'number'; box.step = '0.01'; box.min = '0';
      box.value = (l.expected_ngwee / 100).toFixed(2);
      box.style.cssText = 'width:120px;padding:6px 9px;border:1.5px solid #ddd;border-radius:6px';
      box.addEventListener('input', recount);
      cell.appendChild(box);
      tr.appendChild(cell);
      body.appendChild(tr);
      inputs.push({ loan_key: l.loan_key, box: box });
    });
    table.appendChild(body);
    var tableWrap = el('div', 'table-container');
    tableWrap.appendChild(table);
    wrap.appendChild(tableWrap);

    var running = el('p');
    running.style.cssText = 'font-weight:700;margin:10px 0';
    wrap.appendChild(running);

    var save = el('button', 'btn btn-primary btn-sm', 'Save this split');
    save.type = 'button';
    wrap.appendChild(save);

    function total() {
      var n = 0;
      inputs.forEach(function (i) { n += Math.round((parseFloat(i.box.value) || 0) * 100); });
      return n;
    }
    function recount() {
      var sum = total();
      var diff = rem.received_ngwee - sum;
      running.textContent = 'Split so far ' + kwacha(sum) + ' of ' + kwacha(rem.received_ngwee)
        + (diff === 0 ? ' — that matches.'
           : diff > 0 ? ' — ' + kwacha(diff) + ' still to account for.'
                      : ' — ' + kwacha(-diff) + ' more than arrived.');
      running.style.color = diff === 0 ? '#176b4d' : '#b4232a';
      save.disabled = diff !== 0;
    }
    recount();

    save.addEventListener('click', function () {
      say('Saving the split…');
      fetch('/api.php?action=remittanceAllocate', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ remittance_id: rem.id, lines: inputs.map(function (i) {
          return { loan_key: i.loan_key, amount: parseFloat(i.box.value) || 0 }; }) }),
      }).then(function (r) { return r.json(); }).then(function (d) {
        if (!d || !d.ok) { say(d && d.error ? d.error : 'That did not work.', true); return; }
        say('Split and credited to ' + d.posted + ' loan(s).');
        load();
      }).catch(function () { say('Could not reach the server.', true); });
    });

    return wrap;
  }

  function history() {
    return get('remittances').then(function (d) {
      var host = $('pay-history');
      host.textContent = '';
      if (!d || !d.ok || !d.remittances.length) return;

      var card = el('div', 'card');
      card.style.cssText = 'padding:18px 20px;margin-top:18px';
      card.appendChild(el('h3', null, 'Payments recorded for this month'));
      var ul = el('ul');
      d.remittances.forEach(function (r) {
        var line = kwacha(r.received_ngwee) + ' on ' + r.received_at.slice(0, 10)
          + ' — ' + (r.status === 'allocated'
            ? 'split across ' + r.lines.length + ' loan(s)'
            : 'HELD: not split yet, so nobody has been credited')
          + ' · recorded by ' + r.recorded_by;
        var li = el('li', null, line);
        if (r.status !== 'allocated') li.style.color = '#b4232a';
        ul.appendChild(li);
      });
      card.appendChild(ul);

      // Splitting one credits loans, so it is admin work, same as recording.
      if (isAdmin) {
        d.remittances.forEach(function (r) {
          if (r.status !== 'allocated') card.appendChild(splitForm(r));
        });
      }
      host.appendChild(card);
    });
  }

  function load() {
    if (!$('pay-employer').value) { say('Choose an employer first.', true); return; }
    say('Working…');
    return get('remittanceReconcile').then(function (d) {
      if (!d || !d.ok) { say('Could not work out the schedule.', true); return; }
      say('');
      render(d.reconciliation);
      return history();
    }).catch(function () { say('Could not reach the server.', true); });
  }

  // A plain-text schedule to paste into an email to the payroll office. This
  // is the thing that actually gets sent to a person every month.
  $('pay-copy').addEventListener('click', function () {
    if (!current) return;
    var lines = ['Avesta Enterprises — payroll deduction schedule',
                 current.employer + ' — ' + current.period, ''];
    current.lines.forEach(function (l) {
      lines.push([l.payroll_no || '—', l.name, kwacha(l.expected_ngwee)].join('\t'));
    });
    lines.push('', 'Total to deduct and remit: ' + kwacha(current.expected_ngwee));
    var text = lines.join('\n');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { say('Copied.'); },
        function () { window.prompt('Copy this:', text); });
    } else { window.prompt('Copy this:', text); }
  });

  if (isAdmin) {
    $('pay-record').addEventListener('click', function () {
      var amount = parseFloat($('pay-received').value);
      if (!(amount > 0)) { say('Enter the amount the employer sent.', true); return; }
      say('Recording…');
      fetch('/api.php?action=remittanceRecord', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ employer_id: $('pay-employer').value,
                               period: period(), received: amount }),
      }).then(function (r) { return r.json(); }).then(function (d) {
        if (!d || !d.ok) { say(d && d.error ? d.error : 'That did not work.', true); return; }
        say(d.remittance.status === 'allocated'
          ? 'Recorded and split across ' + d.posted + ' loan(s).'
          : 'Recorded, but NOT split: it is not the amount that was asked for. '
            + 'Nothing has been credited to anyone yet.');
        $('pay-received').value = '';
        load();
      }).catch(function () { say('Could not reach the server.', true); });
    });
  }

  $('pay-load').addEventListener('click', load);

  var loaded = false;
  var orig = window.showPage;
  window.showPage = function (p) {
    if (typeof orig === 'function') orig.apply(this, arguments);
    if (p !== 'payroll' || loaded) return;
    loaded = true;
    $('pay-period').value = new Date().toISOString().slice(0, 7);
    fetch('/api.php?action=employers', { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        var sel = $('pay-employer');
        sel.textContent = '';
        var blank = document.createElement('option');
        blank.value = ''; blank.textContent = 'Choose an employer…';
        sel.appendChild(blank);
        (d && d.ok ? d.employers : []).forEach(function (e) {
          if (e.status !== 'active') return;
          var o = document.createElement('option');
          o.value = e.id; o.textContent = e.name;
          sel.appendChild(o);
        });
        if (!sel.options.length || sel.options.length === 1) {
          say('No active employers yet. Register one and activate it first.', true);
        }
      })
      .catch(function () { say('Could not reach the server.', true); });
  };
})();
</script>

<!-- ═══ ADD AN ACCOUNT (Super Admin only) ════════════════════════════════ -->
<script>
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var card = $('acct-new-card');
  if (!card) return;

  /* Removed from the document rather than hidden, the same way the backup
     card is: an administrator should not be able to find the form by opening
     the inspector and wonder why it refuses them. api.php refuses them too —
     that is the boundary, this is the courtesy. */
  if (!window.AV_USER || window.AV_USER.role !== 'super_admin') {
    card.parentNode.removeChild(card);
    return;
  }
  card.hidden = false;

  var MEANS = {
    staff: 'Applications and the registers. No settings, no backup.',
    admin: 'The whole loan book: approvals, disbursements, employers, account resets '
      + 'and every applicant’s documents.',
    super_admin: 'Everything an administrator can do, plus backups, the mailbox password '
      + 'and changing other people’s roles.'
  };
  var roleSel = $('acct-new-role');
  var means = $('acct-new-role-means');
  function describe() { means.textContent = MEANS[roleSel.value] || ''; }
  roleSel.addEventListener('change', describe);
  describe();

  $('acct-new-form').addEventListener('submit', async function (ev) {
    ev.preventDefault();
    var note = $('acct-new-note');
    var body = {
      name: $('acct-new-name').value.trim(),
      username: $('acct-new-username').value.trim(),
      email: $('acct-new-email').value.trim(),
      role: roleSel.value,
      password: $('acct-new-password').value
    };

    if (body.role === 'admin' || body.role === 'super_admin') {
      var ok = await window.avConfirm(
        'Create a ' + (body.role === 'admin' ? 'Administrator' : 'Super Admin') + ' account?',
        body.name + ' will have ' + MEANS[body.role]
          + '\n\nThis is written to the audit log with your name on it.',
        { tone: 'danger', okText: 'Create it', cancelText: 'Cancel' });
      if (!ok) return;
    }

    var go = $('acct-new-go');
    go.disabled = true;
    note.textContent = '';
    try {
      var got = await window.avFetchJson(location.pathname.replace(/[^/]*$/, '') + '../api.php?action=createUser', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      }, 12000);
      if (!got.res.ok || got.data.ok === false) {
        throw new Error(got.data.error || 'The account could not be created.');
      }
      window.avToast(body.name + ' can now sign in as ' + body.username, 'ok');
      $('acct-new-form').reset();
      describe();
      var refresh = $('acct-refresh');
      if (refresh) refresh.click();
    } catch (e) {
      note.textContent = e.message || 'The account could not be created.';
      note.className = 'when';
      window.avToast(e.message || 'Could not create the account', 'danger');
    } finally {
      go.disabled = false;
    }
  });
})();
</script>

<!-- ═══ BACKUP (Super Admin only) ════════════════════════════════════════ -->
<script>
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var card = $('backup-card');
  if (!card) return;

  // Taken out of the document rather than hidden: an admin should not be able
  // to find the button by opening the inspector. The server refuses them too.
  if (!window.AV_USER || window.AV_USER.role !== 'super_admin') {
    card.parentNode.removeChild(card);
    return;
  }
  card.hidden = false;

  function size(bytes) {
    if (!bytes) return '0 B';
    var units = ['B', 'KB', 'MB', 'GB'], i = 0, n = bytes;
    while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
    return (i === 0 ? n : n.toFixed(1)) + ' ' + units[i];
  }
  function stat(value, label) {
    var d = document.createElement('div');
    d.className = 'stat-card';
    var v = document.createElement('div'); v.className = 'sc-value'; v.textContent = value;
    var l = document.createElement('div'); l.className = 'sc-label'; l.textContent = label;
    d.appendChild(v); d.appendChild(l);
    return d;
  }
  function say(text, bad) {
    var note = $('backup-note');
    note.textContent = text;
    note.style.color = bad ? '#b4232a' : '#163e33';
  }

  var status = null;

  function refresh() {
    return fetch('/api.php?action=backupStatus', { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d || !d.ok) { say('Could not read the backup status.', true); return; }
        status = d;
        var facts = $('backup-facts');
        facts.textContent = '';
        facts.appendChild(stat(d.counts.records, 'Applications'));
        facts.appendChild(stat(d.counts.documents, 'Documents'));
        facts.appendChild(stat(d.counts.accounts, 'Accounts'));
        facts.appendChild(stat(size(d.size_bytes), 'Download size'));
        $('backup-last').textContent = d.last_taken
          ? 'Last taken ' + new Date(d.last_taken).toLocaleString() + ' by ' + (d.last_by || 'someone') + '.'
          : 'No backup has been taken yet.';
      })
      .catch(function () { say('Could not reach the server.', true); });
  }

  $('backup-go').addEventListener('click', function () {
    say('Checking…');
    refresh().then(function () {
      if (!status) return;
      if (status.retry_after > 0) {
        say('A backup was taken a few minutes ago. Try again in '
            + Math.ceil(status.retry_after / 60) + ' minute(s).', true);
        return;
      }
      // Handed to the browser rather than read through fetch: a folder of
      // scans should stream to disk, not through this page's memory.
      say('The download will start in a moment. Keep this tab open until it finishes.');
      window.location = '/api.php?action=backup';
      setTimeout(refresh, 4000);
    });
  });

  var loaded = false;
  var orig = window.showPage;
  window.showPage = function (p) {
    if (typeof orig === 'function') orig.apply(this, arguments);
    if (p === 'accounts' && !loaded) { loaded = true; refresh(); }
  };
})();
</script>

<!-- ═══ THE WATCHDOG ═══════════════════════════════════════════════════════
     Reads api.php?action=watchdogDigest, which applies the rules and returns
     what the digest would say without sending it and without marking anything
     as reported. Admins only, both here and at the server. -->
<script>
(function () {
  var $ = function (id) { return document.getElementById(id); };
  if (!$('wd-refresh')) return;

  var role = (window.AV_USER && window.AV_USER.role) || 'staff';
  if (role !== 'admin' && role !== 'super_admin') {
    // Taken out of the document rather than hidden. The digest names the
    // account that opened identity documents in the middle of the night, and
    // the person it is about is the last one who should be reading it.
    ['nav-watchdog', 'page-watchdog'].forEach(function (id) {
      var el = $(id); if (el && el.parentNode) el.parentNode.removeChild(el);
    });
    return;
  }
  $('nav-watchdog').hidden = false;

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;     // textContent: never innerHTML
    return e;
  }
  function say(text, bad) {
    var n = $('wd-note');
    n.textContent = text || '';
    n.style.color = bad ? '#c0392b' : '#4a5a52';
  }

  var COLOURS = { high: '#c0392b', medium: '#d98e3b', low: '#4a5a52' };
  var WORDS   = { high: 'Urgent', medium: 'Worth a look', low: 'For information' };

  function render(data) {
    var box = $('wd-findings');
    box.textContent = '';

    var findings = data.findings || [];
    var badge = $('nb-watchdog');
    var urgent = findings.filter(function (f) { return f.severity === 'high'; }).length;
    if (badge) {
      badge.textContent = urgent || findings.length || '';
      badge.style.display = findings.length ? 'inline-block' : 'none';
      badge.style.background = urgent ? '#c0392b' : '#d98e3b';
    }

    if (!findings.length) {
      var ok = el('div', 'card');
      ok.appendChild(el('h3', null, 'Nothing to report'));
      ok.appendChild(el('p', 'page-sub',
        'No failed sign-in bursts, no identity documents opened out of hours, no loans '
        + 'past their date and no money waiting to be matched. Nothing will be sent '
        + 'tonight either — a digest that arrives every day saying all is well is '
        + 'one nobody reads.'));
      box.appendChild(ok);
    }

    findings.forEach(function (f) {
      var card = el('div', 'card');
      card.style.borderLeft = '4px solid ' + (COLOURS[f.severity] || '#4a5a52');
      card.style.marginBottom = '10px';

      var tag = el('span', null, WORDS[f.severity] || f.severity);
      tag.style.cssText = 'display:inline-block;font-size:7.5pt;font-weight:700;'
        + 'text-transform:uppercase;letter-spacing:.6px;padding:2px 8px;border-radius:999px;'
        + 'color:#fff;margin-bottom:6px;background:' + (COLOURS[f.severity] || '#4a5a52');
      card.appendChild(tag);

      var h = el('h3', null, f.headline || '');
      h.style.margin = '2px 0 4px';
      card.appendChild(h);

      if (f.detail) card.appendChild(el('p', 'page-sub', f.detail));
      box.appendChild(card);
    });

    var w = data.window || {};
    var when = data.last_run
      ? 'Looking at everything since the watchdog last ran, ' + data.last_run.slice(0, 16).replace('T', ' ') + ' UTC.'
      : 'The watchdog has not run yet, so this is the last 24 hours. '
        + 'Until the scheduled job is set up in hPanel, nothing is sent — this page is all there is.';
    $('wd-window').textContent = when;
    $('wd-preview').textContent = (data.message && data.message.subject ? data.message.subject + '\n\n' : '')
      + ((data.message && data.message.text) || '');
  }

  function load() {
    say('Looking…');
    // avFetchJson answers { res, data } — the response and the parsed body, not
    // the body on its own. Reading .ok off the wrapper instead of off .data is
    // why this panel first shipped saying "Could not read the digest" while the
    // endpoint behind it was answering 200 perfectly well.
    window.avFetchJson(getScriptUrl() + '?action=watchdogDigest', {}, 15000)
      .then(function (out) {
        var data = out && out.data;
        if (!data || !data.ok) throw new Error((data && data.error) || 'Could not read the digest.');
        say('');
        render(data);
      })
      .catch(function (err) { say(err.message || String(err), true); });
  }

  $('wd-refresh').addEventListener('click', load);
  window.avWatchdogLoad = load;

  // Load once in the background so the sidebar count is right before anybody
  // opens the page.
  load();
})();
</script>

<script>
/* Under a company — the register of everyone borrowing against an employer
 * agreement, grouped by the company they work for.
 *
 * Every figure comes from the server's av_company_book(), which is built on
 * the same function as the employer's own portal. Nothing is recomputed here:
 * a second sum in the browser is a second answer to "what does this company
 * owe", and the two would disagree the first time either changed.
 *
 * Names and payroll numbers go in with textContent, never innerHTML. They are
 * typed by whoever registered the employee.
 */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  if (!$('co-refresh')) return;

  var role = (window.AV_USER && window.AV_USER.role) || 'staff';
  if (!['staff', 'admin', 'super_admin'].includes(role)) {
    ['nav-company', 'page-company'].forEach(function (id) {
      var el = $(id); if (el && el.parentNode) el.parentNode.removeChild(el);
    });
    return;
  }
  $('nav-company').hidden = false;

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function kw(ngwee) {
    return 'K ' + (Number(ngwee || 0) / 100).toLocaleString('en-ZM',
      {minimumFractionDigits: 2, maximumFractionDigits: 2});
  }
  function note(text, bad) {
    var n = $('co-note');
    if (!n) return;
    n.textContent = text || '';
    n.style.color = bad ? '#b4232a' : '#163e33';
  }

  function stat(box, value, label, tone) {
    var card = el('div', 'acct-stat');
    var v = el('b', null, value);          // <b>, as the accounts stats do
    if (tone) v.style.color = tone;
    card.appendChild(v);
    card.appendChild(el('span', null, label));
    box.appendChild(card);
  }

  function renderTotals(t) {
    var box = $('co-stats');
    box.textContent = '';
    stat(box, String(t.employers), 'companies with an agreement');
    stat(box, String(t.staff), 'people on their registers');
    stat(box, kw(t.due_this_month_ngwee), 'to collect this month');
    stat(box, kw(t.outstanding_ngwee), 'outstanding in total');
    if (t.overdue_loans > 0) stat(box, String(t.overdue_loans), 'loans past their date', '#b4232a');
    if (t.needs_attention > 0) stat(box, String(t.needs_attention), 'loans Avesta cannot price', '#8a5214');
  }

  function personRow(person) {
    var tr = el('tr');
    var nameCell = el('td');
    nameCell.appendChild(el('strong', null, person.name || '—'));
    if (person.left) {
      /* Leaving the job does not settle the loan. Saying so here stops
         somebody asking payroll for a deduction they cannot make. */
      var tag = el('span', null, 'has left');
      tag.style.cssText = 'margin-left:8px;font-size:7.5pt;background:#fdecea;color:#8a1c17;'
                        + 'padding:2px 7px;border-radius:999px;white-space:nowrap';
      nameCell.appendChild(tag);
    }
    tr.appendChild(nameCell);
    tr.appendChild(el('td', null, person.payroll_no || '—'));
    tr.appendChild(el('td', null, person.branch || '—'));

    var out = 0, due = 0, overdue = false, soonest = null, problems = [];
    (person.loans || []).forEach(function (l) {
      out += Number(l.outstanding_ngwee || 0);
      due += Number(l.due_this_month_ngwee || 0);
      if (l.overdue) overdue = true;
      if (l.due_date && (!soonest || l.due_date < soonest)) soonest = l.due_date;
      if (l.needs_attention && l.problem) problems.push(l.problem);
    });

    tr.appendChild(el('td', null, (person.loans || []).length
      ? String(person.loans.length) : 'none'));
    tr.appendChild(el('td', null, out ? kw(out) : '—'));
    tr.appendChild(el('td', null, due ? kw(due) : '—'));

    var when = el('td', null, soonest || '—');
    if (overdue) { when.style.color = '#b4232a'; when.style.fontWeight = '700'; }
    tr.appendChild(when);

    /* A due figure of nothing against a real balance reads as "nothing to
       collect" unless it says why. The engine already knows why and says it
       in a sentence; this shows that sentence rather than leaving a blank
       for somebody to misread down the phone. */
    if (problems.length) {
      var row = el('tr', 'co-problem');
      var cell = el('td');
      cell.colSpan = 7;
      cell.appendChild(el('strong', null, 'Needs a look: '));
      cell.appendChild(document.createTextNode(problems.join(' ')));
      row.appendChild(cell);
      return [tr, row];
    }
    return [tr];
  }

  function employerBlock(entry) {
    var card = el('div', 'card');
    card.style.marginBottom = '16px';

    var head = el('div');
    head.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px;align-items:baseline;'
                       + 'justify-content:space-between;margin-bottom:10px';
    var left = el('div');
    var h = el('h3', null, entry.employer.name || '—');
    h.style.margin = '0';
    left.appendChild(h);
    /* A bare "pending" after the counts reads as though a person is
       pending. Say what is pending. */
    var statusWord = {pending: 'agreement not active yet',
                      suspended: 'agreement suspended',
                      closed: 'agreement closed'};
    var state = entry.employer.status;
    var sub = el('div', null,
      entry.totals.staff + ' on the register · ' + entry.totals.with_loans + ' borrowing'
      + (state && state !== 'active'
          ? ' · ' + (statusWord[state] || state) : ''));
    sub.style.cssText = 'font-size:8.5pt;color:#5c6b64;margin-top:2px';
    left.appendChild(sub);
    head.appendChild(left);

    var right = el('div');
    right.style.textAlign = 'right';
    var amount = el('div', null, kw(entry.totals.due_this_month_ngwee));
    amount.style.cssText = 'font-size:13pt;font-weight:800;color:#163e33';
    right.appendChild(amount);
    var caption = el('div', null, 'to collect this month');
    caption.style.cssText = 'font-size:7.5pt;color:#5c6b64;text-transform:uppercase;letter-spacing:.08em';
    right.appendChild(caption);
    if (entry.overdue_loans > 0) {
      var warn = el('div', null, entry.overdue_loans + ' past the date');
      warn.style.cssText = 'font-size:8pt;color:#b4232a;font-weight:700;margin-top:3px';
      right.appendChild(warn);
    }
    if (entry.needs_attention > 0) {
      var look = el('div', null, entry.needs_attention
        + (entry.needs_attention === 1 ? ' loan needs a look' : ' loans need a look'));
      look.style.cssText = 'font-size:8pt;color:#8a5214;font-weight:700;margin-top:3px';
      right.appendChild(look);
    }
    head.appendChild(right);
    card.appendChild(head);

    if (!entry.staff.length) {
      /* A company that signed an agreement and never sent its register is
         exactly the one to chase, so it is listed rather than skipped. */
      var none = el('p', null,
        'Nobody has been put on this register yet. Until somebody is, none of this '
        + 'company’s staff can apply through the employer channel.');
      none.style.cssText = 'margin:0;color:#5c6b64;font-size:9pt';
      card.appendChild(none);
      return card;
    }

    /* The portal styles a bare <table> globally, and device-layout.js wraps
       any unwrapped table in a keyboard-scrollable region — recognising
       .table-container and leaving it alone. Using that class rather than a
       new one means one scroll container, not two nested. */
    var wrap = el('div', 'table-container');
    var table = el('table');
    var thead = el('thead');
    var hr = el('tr');
    ['Name', 'Payroll no.', 'Branch', 'Loans', 'Outstanding', 'Due this month', 'Next date']
      .forEach(function (label) { hr.appendChild(el('th', null, label)); });
    thead.appendChild(hr);
    table.appendChild(thead);

    var tbody = el('tbody');
    /* People with something to collect first; within that, the biggest.
       Somebody with nothing owing is on the register but not the reason
       anybody is looking at this page. */
    entry.staff.slice().sort(function (a, b) {
      var sum = function (p, k) {
        return (p.loans || []).reduce(function (t, l) { return t + Number(l[k] || 0); }, 0);
      };
      return sum(b, 'due_this_month_ngwee') - sum(a, 'due_this_month_ngwee')
          || sum(b, 'outstanding_ngwee') - sum(a, 'outstanding_ngwee')
          || String(a.name || '').localeCompare(String(b.name || ''));
    }).forEach(function (person) {
      personRow(person).forEach(function (row) { tbody.appendChild(row); });
    });

    table.appendChild(tbody);
    wrap.appendChild(table);
    card.appendChild(wrap);
    return card;
  }

  function render(book) {
    renderTotals(book.totals);
    var list = $('co-list');
    list.textContent = '';
    if (!book.employers.length) {
      var empty = el('div', 'card');
      empty.appendChild(el('p', null,
        'No company has an agreement on the register yet. Register one under Employers, '
        + 'then add its staff — they can apply through the employer channel once they are on it.'));
      list.appendChild(empty);
      return;
    }
    book.employers.forEach(function (entry) { list.appendChild(employerBlock(entry)); });

    var badge = $('nb-company');
    if (badge) {
      badge.textContent = book.totals.overdue_loans || '';
      badge.style.display = book.totals.overdue_loans > 0 ? '' : 'none';
    }
  }

  var loading = false;
  function load() {
    if (loading) return;
    loading = true;
    var period = ($('co-period') && $('co-period').value) || '';
    note('Loading…');
    fetch('/api.php?action=companyBook' + (period ? '&period=' + encodeURIComponent(period) : ''),
          {credentials: 'same-origin'})
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d || !d.ok) throw new Error((d && d.error) || 'The register could not be read.');
        if ($('co-period') && !$('co-period').value) $('co-period').value = d.period;
        render(d);
        note('');
      })
      .catch(function (e) {
        /* Say nothing was loaded rather than leaving the last figures on
           screen looking current — somebody would ring a payroll office
           with them. */
        $('co-list').textContent = '';
        $('co-stats').textContent = '';
        note(e.message || 'The register could not be read.', true);
      })
      .then(function () { loading = false; });
  }

  $('co-refresh').addEventListener('click', load);
  if ($('co-period')) $('co-period').addEventListener('change', load);

  window.avCompanyBookLoad = load;
  load();
})();
</script>
</body>
</html>
