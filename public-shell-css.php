<?php
/* The shell every public document page wears: the header, the tab strip and
 * the page column. Shared by legal.php and requirements.php so the two
 * cannot drift into looking like different sites.
 *
 * Echoed inline rather than bundled, deliberately. One rule below has to win
 * a tie against stack-table.css and only does so because this text lands
 * after it in the document; moving it into a bundle would change that order
 * and quietly undo the fix it describes.
 */
?>
:root{--navy:#163E33;--navy-2:#1F5344;--gold:#D98E3B;--gold-deep:#96591A;
  --cream:#F7F3EC;--paper:#fff;--line:#E3DED4;--ink:#12241E;--muted:#63726C}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:var(--cream);
  color:var(--ink);line-height:1.7;padding-bottom:calc(40px + env(safe-area-inset-bottom))}
header{background:var(--navy);color:#fff;padding:26px 20px 22px}
.hw{max-width:780px;margin:0 auto;display:flex;align-items:center;gap:13px;flex-wrap:wrap}
.mark{width:44px;height:44px;border-radius:11px;background:linear-gradient(145deg,#E8AE6E,var(--gold-deep));
  display:grid;place-items:center;font-weight:800;color:var(--navy);font-size:15px}
.hw h1{font-size:17px;font-weight:800;letter-spacing:-.2px}
.hw p{font-size:11px;color:rgba(255,255,255,.62);letter-spacing:.5px;text-transform:uppercase}
.hw a.back{margin-left:auto;font-size:12px;display:inline-flex;align-items:center;min-height:24px;color:#e3aa6c;text-decoration:none;font-weight:700}
nav.tabs{background:var(--paper);border-bottom:1px solid var(--line);position:sticky;top:0;z-index:10}
nav.tabs div{max-width:780px;margin:0 auto;display:flex;gap:2px;overflow-x:auto;padding:0 12px}
nav.tabs a{flex:0 0 auto;padding:14px 15px 12px;font-size:13px;font-weight:600;color:var(--muted);
  text-decoration:none;border-bottom:3px solid transparent;white-space:nowrap}
nav.tabs a.on{color:var(--navy);font-weight:800;border-bottom-color:var(--gold)}
/* On a phone this row was 399px wide inside 320px, so "Terms & Conditions"
   and "Complaints" were off the edge of a strip that gives no sign it
   scrolls — the two documents a borrower is most likely to be looking for.
   It wraps instead. Lives here rather than in stack-table.css because this
   <style> block loads after that file and would otherwise win the tie. */
@media screen and (max-width:640px){
  nav.tabs div{flex-wrap:wrap;overflow-x:visible;gap:0 4px;padding:0 10px}
  nav.tabs a{padding:10px 8px 8px}
}
main{max-width:780px;margin:0 auto;padding:28px 20px 10px}
