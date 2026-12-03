/* Beginner guide: getting an Irminsul scan into the site. Facts from the Irminsul docs (konkers.github.io/irminsul). */
import { loadScan } from './scan.js';

const REL = 'https://github.com/konkers/irminsul/releases/latest';

export function renderGuide(app) {
  document.title = 'How to scan your account with Irminsul · Teyvat DPS Lab';
  const has = !!loadScan();
  app.innerHTML = `<a class="back" href="#/">← Home</a>
  <article class="guide">
    <header class="g-hero">
      <div class="lbl">Setup guide · about 3 minutes</div>
      <h1>Scan your account with Irminsul</h1>
      <p>Irminsul copies your characters, weapons and artifacts out of Genshin in a few seconds. You save that as a file, load it here, and every recommendation is built from <b>your</b> account.</p>
      <nav class="g-toc">
        <a href="#g-what">What it is</a><a href="#g-before">Before you start</a><a href="#g-steps">Step by step</a><a href="#g-data">What's in the scan</a><a href="#g-trouble">If it doesn't work</a>
      </nav>
    </header>

    <section class="panel pad" id="g-what">
      <h2>What is Irminsul?</h2>
      <p>Irminsul is a free, open-source program (MIT licence) by konkers. It exports your account in the <b>GOOD</b> format, the standard used by Genshin Optimizer and sites like this one.</p>
      <p>Most scanners take screenshots of your inventory and read them, which takes minutes and makes mistakes. Irminsul instead reads the account data the game server sends when you log in. That makes it near-instant, and it gets exact values (it even shows artifact rolls that haven't been revealed yet).</p>
      <p class="callout">Because it reads network traffic, Irminsul needs <b>administrator rights</b>, and it must be <b>running before you enter the game</b>. Those two things cause almost every problem people run into.</p>
      <p class="note">Irminsul works by watching network traffic rather than changing game files. Its documentation makes no statement about HoYoverse's terms of service, so like any third-party tool, use it at your own discretion.</p>
    </section>

    <section class="panel pad" id="g-before">
      <h2>Before you start</h2>
      <ul class="checklist">
        <li><b>A PC.</b> Windows is the main platform; there are also macOS (Apple Silicon) and Linux builds. It doesn't run on phones or consoles, but a scan made on PC covers the same account.</li>
        <li><b>Administrator access</b> on that PC, so you can accept the permission prompt.</li>
        <li><b>Genshin fully closed</b> (not just minimised) before you begin.</li>
        <li><b>The newest Irminsul release.</b> Game updates can break it until a new release adds support; the release notes say which game version each one supports.</li>
      </ul>
    </section>

    <section id="g-steps">
      <h2 class="g-h2">Step by step</h2>
      <ol class="g-steps">
        <li class="panel"><span class="g-n">1</span><div>
          <h3>Download Irminsul</h3>
          <p>Open the <a href="${REL}" target="_blank" rel="noopener">latest release on GitHub</a> and, under <b>Assets</b>, download the file for your system:</p>
          <ul><li>Windows: <code>irminsul-windows-x64.exe</code></li><li>Mac (Apple Silicon): <code>irminsul-macos-arm64</code></li><li>Linux: <code>irminsul-linux-x64</code></li></ul>
          <p class="note">Don't download the "Source code" archives. Only download it from that GitHub page. Nothing needs installing: the file is the whole program.</p>
        </div></li>
        <li class="panel"><span class="g-n">2</span><div>
          <h3>Run it and allow administrator access</h3>
          <p>Double-click the file. Windows asks whether to let it make changes: click <b>Yes</b>. Irminsul needs this to see the game's network traffic and won't work without it.</p>
          <p class="note">If Windows SmartScreen shows "Windows protected your PC", click <b>More info</b> → <b>Run anyway</b>, but only for a file you got from the official GitHub page.<br>On Linux, run it with <code>sudo</code>, or once run <code>sudo setcap cap_net_raw=ep ./irminsul-linux-x64</code>.</p>
        </div></li>
        <li class="panel"><span class="g-n">3</span><div>
          <h3>Start packet capture</h3>
          <p>On the right of the Irminsul window, in the <b>Packet Capture</b> section, click the <span class="kbd">▶</span> play button. Leave Irminsul open.</p>
          <div class="mock"><div class="mock-row"><span>Packet Capture</span><span class="kbd">▶</span><span class="kbd">⚙</span></div><div class="mock-row dim"><span>Genshin Optimizer</span><span class="kbd">⎘</span><span class="kbd">⤓</span><span class="kbd">⚙</span></div></div>
        </div></li>
        <li class="panel"><span class="g-n">4</span><div>
          <h3>Start Genshin and go through the door</h3>
          <p>Launch the game, log in, and click through the start screen until you <b>walk through the door</b> into the world. That's the moment Irminsul reads your account.</p>
          <p>Within a few seconds, green checkmarks appear under Packet Capture:</p>
          <div class="mock"><div class="mock-row"><span>Packet Capture</span></div><div class="mock-row ok">✔ Items</div><div class="mock-row ok">✔ Characters</div><div class="mock-row ok">✔ Achievements</div></div>
          <p class="note">No checkmarks? Irminsul probably wasn't capturing yet when you went through the door. Close the game completely and start again from step 3.</p>
        </div></li>
        <li class="panel"><span class="g-n">5</span><div>
          <h3>Export for Genshin Optimizer</h3>
          <p>In the <b>Genshin Optimizer</b> row, click the <span class="kbd">⤓</span> download icon to save a <code>.json</code> file. Alternatively, click the <span class="kbd">⎘</span> clipboard icon to copy it.</p>
          <p class="note">The <span class="kbd">⚙</span> gear on that row decides what's included. Keep <b>characters, weapons and artifacts</b>: this site needs all three. Materials aren't used here.</p>
        </div></li>
        <li class="panel"><span class="g-n">6</span><div>
          <h3>Load it here</h3>
          <p>Go to <a href="#/account">My account</a>. Drop the file onto the box (or click it and pick the file). If you copied it instead, open "Paste it here" and paste.</p>
          <p>Then press <b>Analyse my account</b>. In about a minute you'll have your best teams, how to play them, and what to build next.</p>
          <a class="btn primary" href="#/account">${has ? 'Open my account' : 'Load my scan now'}</a>
        </div></li>
      </ol>
    </section>

    <section class="panel pad" id="g-data">
      <h2>What's in the scan, and what this site does with it</h2>
      <div class="g-cols">
        <div><h3>In the file</h3><ul>
          <li><b>Characters:</b> level, ascension, constellation, talent levels</li>
          <li><b>Weapons:</b> type, level, refinement, who holds it</li>
          <li><b>Artifacts:</b> set, slot, main stat, substats, level, rarity, who wears it</li>
          <li><b>Materials</b> (unused here)</li>
        </ul><p class="note">An Irminsul export has no password, login or UID in it; it's only inventory data.</p></div>
        <div><h3>On this site</h3><ul>
          <li>Stored only in this browser. Remove it any time from My account.</li>
          <li>To find teams, the site asks the KQM database for line-ups made of characters you own, so <b>character names</b> are sent. Nothing else leaves your device.</li>
          <li>Simulations run on your own CPU.</li>
        </ul></div>
      </div>
      <p class="note">Each scan is a snapshot. After you level characters or swap artifacts, scan again and load the new file to refresh your recommendations.</p>
    </section>

    <section class="panel pad" id="g-trouble">
      <h2>If it doesn't work</h2>
      <dl class="faq">
        <dt>No green checkmarks appear</dt>
        <dd>Irminsul must be capturing <i>before</i> you enter the game. Close Genshin fully, make sure capture is running (step 3), then start the game and go through the door again.</dd>
        <dt>It says it needs administrator rights, or nothing happens when capture starts</dt>
        <dd>Close Irminsul and start it again, then click <b>Yes</b> on the permission prompt.</dd>
        <dt>It worked before, but stopped after a game update</dt>
        <dd>Download the newest release. Updates often need a new Irminsul version, which usually follows within days.</dd>
        <dt>Capture still finds nothing on Windows</dt>
        <dd>Irminsul normally uses Windows' built-in packet monitor. Advanced fix: install <a href="https://npcap.com/#download" target="_blank" rel="noopener">Npcap</a> and start Irminsul from a terminal with <code>--capture-backend pcap</code>. VPNs and "game boosters" reroute traffic and may also get in the way, so try without them.</dd>
        <dt>This site says the file isn't valid</dt>
        <dd>Use the <b>Genshin Optimizer</b> export (the GOOD format) and load the whole file without editing it. If you used the clipboard, paste everything, from the first <code>{</code> to the last <code>}</code>.</dd>
        <dt>Some of my characters are missing here</dt>
        <dd>Very new characters may not be in the simulator yet. Your account page lists how many were skipped.</dd>
        <dt>Still stuck?</dt>
        <dd>Irminsul's own help is on its <a href="https://discord.gg/aQqdZPHEpP" target="_blank" rel="noopener">Discord</a> and <a href="https://github.com/konkers/irminsul/issues" target="_blank" rel="noopener">GitHub issues</a>. Other scanners that export GOOD also work here, for example Inventory Kamera, or Genshin Optimizer's own database export.</dd>
      </dl>
    </section>
  </article>`;
  app.querySelectorAll('.g-toc a').forEach((a) => { a.onclick = (e) => { e.preventDefault(); const t = document.querySelector(a.getAttribute('href')); if (t) t.scrollIntoView({ behavior: 'smooth' }); }; });
}
