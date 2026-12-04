// ---------- CONFIG: the only place to change links, version and size ----------
const CONFIG = {
  // While githubUser is a placeholder, every download button shows "Coming soon" instead of a broken link.
  githubUser: 'Roweet1604',
  repo: 'Dobuddy',
  version: '0.1.1',
  // The installer's size, shown next to the direct-download button.
  size: '116 MB',
  // Dobuddy's Microsoft Store page (Store ID 9NQG3ZCD83WS). Store buttons always link here.
  storeUrl: 'https://apps.microsoft.com/detail/9NQG3ZCD83WS',
  // Points at the newest release, so it never changes between versions.
  get installerUrl() { return `https://github.com/${this.githubUser}/${this.repo}/releases/latest/download/Dobuddy-Setup.exe`; },
  get repoUrl() { return `https://github.com/${this.githubUser}/${this.repo}`; },
  get issuesUrl() { return `${this.repoUrl}/issues/new/choose`; },
};

const isPlaceholder = (url) => /YOUR-GITHUB-USERNAME|<|>/.test(url);

// ---------- Store and download buttons, size and version ----------

function setUpDownloads() {
  // The Store page always exists, so these are never shown as "Coming soon".
  for (const link of document.querySelectorAll('[data-store]')) link.href = CONFIG.storeUrl;
  const ready = !isPlaceholder(CONFIG.installerUrl);
  for (const link of document.querySelectorAll('[data-download]')) {
    if (ready) {
      link.href = CONFIG.installerUrl;
      link.setAttribute('download', 'Dobuddy-Setup.exe');
      continue;
    }
    // A broken link is worse than no link: say it is on the way instead.
    link.removeAttribute('href');
    link.setAttribute('role', 'link');
    link.setAttribute('aria-disabled', 'true');
    link.classList.add('is-soon');
    const label = link.querySelector('[data-download-label]');
    if (label) label.textContent = 'Coming soon';
    else link.textContent = 'Coming soon';
  }
  for (const node of document.querySelectorAll('[data-size]')) node.textContent = CONFIG.size;
  for (const node of document.querySelectorAll('[data-version]')) node.textContent = `v${CONFIG.version}`;
  // These links also have a working address in the HTML, for when scripts are off.
  for (const [selector, url] of [['[data-repo-link]', CONFIG.repoUrl], ['[data-issues-link]', CONFIG.issuesUrl]]) {
    for (const link of document.querySelectorAll(selector)) {
      if (isPlaceholder(url)) link.hidden = true;
      else link.href = url;
    }
  }
}

// ---------- Hero demo: the reminder bubble works like the app's ----------

function setUpDemo() {
  const bubble = document.getElementById('demo-bubble');
  const buddy = document.getElementById('demo-buddy');
  const line = document.getElementById('demo-line');
  const task = document.getElementById('demo-task');
  const buttons = document.getElementById('demo-buttons');
  const tasks = ['Water the plants', 'Finish the history essay', 'Call the dentist about Friday', '30 minute walk'];
  let next = 1;
  let timer;

  function showReminder() {
    line.textContent = 'Hey, quick thing for you.';
    task.textContent = tasks[next % tasks.length];
    next += 1;
    buttons.hidden = false;
    bubble.classList.remove('is-away');
    buddy.src = 'img/mascots/ohm-idle.png';
    buddy.classList.remove('is-cheering');
  }

  document.getElementById('demo-done').addEventListener('click', () => {
    clearTimeout(timer);
    line.textContent = 'Nice one!';
    task.textContent = `${task.textContent}: done ✓`;
    buttons.hidden = true;
    buddy.src = 'img/mascots/ohm-cheer0.png';
    buddy.classList.add('is-cheering');
    timer = setTimeout(() => {
      bubble.classList.add('is-away');
      timer = setTimeout(showReminder, 1600);
    }, 1800);
  });

  document.getElementById('demo-snooze').addEventListener('click', () => {
    clearTimeout(timer);
    bubble.classList.add('is-away');
    // In the app this is 10 minutes. Here, a few seconds.
    timer = setTimeout(() => {
      line.textContent = 'Back again!';
      buttons.hidden = false;
      bubble.classList.remove('is-away');
    }, 2500);
  });
}

// ---------- Screenshot tabs (arrow keys move between tabs) ----------

function setUpTabs() {
  const tabs = [...document.querySelectorAll('.tabs [role="tab"]')];
  function select(tab, focus) {
    for (const other of tabs) {
      const selected = other === tab;
      other.setAttribute('aria-selected', String(selected));
      other.tabIndex = selected ? 0 : -1;
      document.getElementById(other.getAttribute('aria-controls')).hidden = !selected;
    }
    if (focus) tab.focus();
  }
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => select(tab, false));
    tab.addEventListener('keydown', (event) => {
      const moves = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 };
      if (!(event.key in moves)) return;
      event.preventDefault();
      select(tabs[(moves[event.key] + tabs.length) % tabs.length], true);
    });
  });
}

// ---------- Buddies cheer on hover ----------

function setUpBuddies() {
  for (const card of document.querySelectorAll('.buddy[data-cheer]')) {
    const img = card.querySelector('img');
    const idle = img.src;
    new Image().src = card.dataset.cheer;
    card.addEventListener('mouseenter', () => { img.src = card.dataset.cheer; });
    card.addEventListener('mouseleave', () => { img.src = idle; });
  }
}

setUpDownloads();
setUpDemo();
setUpTabs();
setUpBuddies();
