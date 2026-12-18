// Hero visual: an animated read-out of __check_auth that loops through Act 1. Decorative, with a text
// alternative (heroAlt) and a pause button. With reduced motion it starts paused on the blocked step.
import type { CopyKey } from '../copy';
import { t } from '../i18n';
import { HASH, type Code } from '../sim';
import { h, icon, setIcon, type IconName } from './dom';
import { reducedMotion, scramble } from './motion';

type Scene = {
  actor: CopyKey;
  actorIcon: IconName;
  msg: CopyKey;
  pinned: Code;
  running: Code;
  /** 'ok', a block code, or a note shown instead of a verdict. */
  verdict: 'ok' | 3 | CopyKey;
};

const SCENES: Scene[] = [
  { actor: 'actorAgent', actorIcon: 'bot', msg: 'heroS0', pinned: 'A', running: 'A', verdict: 'ok' },
  { actor: 'actorMainspring', actorIcon: 'tag', msg: 's1Flip', pinned: 'A', running: 'B', verdict: 'heroN1' },
  { actor: 'actorAgent', actorIcon: 'bot', msg: 's1Replay', pinned: 'A', running: 'B', verdict: 3 },
  { actor: 'actorOwner', actorIcon: 'key', msg: 's1Repin', pinned: 'B', running: 'B', verdict: 'heroN3' },
  { actor: 'actorAgent', actorIcon: 'bot', msg: 's1Withdraw2', pinned: 'B', running: 'B', verdict: 'ok' },
];

const SCENE_MS = 3600;
const CHECK_AT = 900;
const RESULT_AT = 1700;

/** First 32 hex characters in groups of 4: enough to see a difference at a glance. */
const shown = (code: Code) => HASH[code].slice(0, 32).replace(/(.{4})(?=.)/g, '$1 ');

function paint(node: HTMLElement, text: string, against?: string) {
  node.replaceChildren();
  let run = '';
  let runDiff = false;
  const flush = () => {
    if (!run) return;
    node.append(runDiff ? h('mark', {}, run) : document.createTextNode(run));
    run = '';
  };
  for (let i = 0; i < text.length; i += 1) {
    const differs = against !== undefined && text[i] !== ' ' && text[i] !== against[i];
    if (differs !== runDiff) {
      flush();
      runDiff = differs;
    }
    run += text[i];
  }
  flush();
}

export function createHero() {
  const actorIcon = icon('bot');
  const actor = h('span', { class: 'ins-actor' });
  const msg = h('span', { class: 'ins-msg' });
  const event = h('div', { class: 'ins-event' }, h('span', { class: 'ins-avatar' }, actorIcon), h('div', {}, actor, msg));

  const pinnedLabel = h('span', { class: 'ins-label' });
  const pinnedHash = h('code', { class: 'ins-hash' });
  const pinnedVer = h('span', { class: 'ins-ver' });
  const runLabel = h('span', { class: 'ins-label' });
  const runHash = h('code', { class: 'ins-hash' });
  const runVer = h('span', { class: 'ins-ver' });
  const regLabel = h('span', { class: 'ins-label' });
  const regValue = h('span', { class: 'ins-reg' });
  const ctxLabel = h('span', { class: 'ins-label' });

  const verdictIcon = icon('dot');
  const verdictText = h('span', { class: 'ins-verdict-text' });
  const verdictCode = h('span', { class: 'ins-verdict-code' });
  const verdict = h('div', { class: 'ins-verdict', 'data-tone': 'idle' }, h('span', { class: 'ins-verdict-icon' }, verdictIcon), verdictText, verdictCode);
  const scan = h('div', { class: 'ins-scan' });

  const dots = SCENES.map(() => h('li', {}));
  const frame = h('div', { class: 'inspector', role: 'img' },
    h('div', { class: 'ins-top', 'aria-hidden': 'true' },
      h('span', { class: 'ins-lights' }, h('i', {}), h('i', {}), h('i', {})),
      h('code', {}, '__check_auth'),
      h('ol', { class: 'ins-dots' }, ...dots)),
    h('div', { class: 'ins-body', 'aria-hidden': 'true' },
      event,
      h('div', { class: 'ins-grid' },
        ctxLabel, h('code', { class: 'ins-call' }, 'jar1.withdraw(1 XLM)'), h('span', {}),
        pinnedLabel, pinnedHash, pinnedVer,
        runLabel, runHash, runVer,
        regLabel, regValue, h('span', {})),
      scan,
      verdict));

  const toggleIcon = icon('pause');
  const toggle = h('button', { type: 'button', class: 'ins-toggle' }, toggleIcon);
  const el = h('div', { class: 'hero-visual' }, h('div', { class: 'hero-glow', 'aria-hidden': 'true' }), frame, toggle);

  let index = 0;
  let playing = !reducedMotion();
  let visible = true;
  let timers: number[] = [];
  let shownPinned = shown('A');
  let shownRunning = shown('A');
  let stopScramble: Array<() => void> = [];

  const clear = () => {
    timers.forEach(window.clearTimeout);
    timers = [];
    stopScramble.forEach((stop) => stop());
    stopScramble = [];
  };
  const later = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));

  function setVerdict(tone: string, iconName: IconName, text: string, code = '') {
    verdict.dataset.tone = tone;
    setIcon(verdictIcon, iconName);
    verdictText.textContent = text;
    verdictCode.textContent = code;
    verdict.classList.remove('pop');
    void verdict.offsetWidth;
    verdict.classList.add('pop');
  }

  function showResult(scene: Scene) {
    scan.classList.remove('on');
    if (scene.verdict === 'ok') setVerdict('ok', 'check', t('insAuthorized'));
    else if (scene.verdict === 3) setVerdict('bad', 'shield', t('insBlocked'), '#3 CodeChanged');
    else setVerdict('note', 'dot', t(scene.verdict));
  }

  function play(scene: Scene, instant: boolean) {
    frame.dataset.scene = String(index);
    dots.forEach((dot, i) => dot.toggleAttribute('data-on', i === index));
    setIcon(actorIcon, scene.actorIcon);
    actor.textContent = t(scene.actor);
    msg.textContent = t(scene.msg);
    event.classList.remove('in');
    void event.offsetWidth;
    event.classList.add('in');

    const nextPinned = shown(scene.pinned);
    const nextRunning = shown(scene.running);
    const against = scene.pinned === scene.running ? undefined : nextPinned;
    stopScramble.push(scramble(instant ? nextPinned : shownPinned, nextPinned, (text) => paint(pinnedHash, text)));
    stopScramble.push(scramble(instant ? nextRunning : shownRunning, nextRunning, (text, done) => paint(runHash, text, done ? against : undefined)));
    shownPinned = nextPinned;
    shownRunning = nextRunning;
    pinnedVer.textContent = scene.pinned;
    runVer.textContent = scene.running;
    runVer.dataset.diff = String(scene.pinned !== scene.running);

    if (instant) {
      showResult(scene);
      return;
    }
    setVerdict('idle', 'dot', '…');
    if (typeof scene.verdict === 'string' && scene.verdict !== 'ok') {
      later(CHECK_AT, () => showResult(scene));
    } else {
      later(CHECK_AT, () => {
        scan.classList.add('on');
        setVerdict('checking', 'dot', t('insChecking'));
      });
      later(RESULT_AT, () => showResult(scene));
    }
    later(SCENE_MS, () => {
      index = (index + 1) % SCENES.length;
      play(SCENES[index], false);
    });
  }

  function start() {
    clear();
    if (playing && visible) play(SCENES[index], false);
    else play(SCENES[index], true);
  }

  function labels() {
    frame.setAttribute('aria-label', t('heroAlt'));
    ctxLabel.textContent = t('insContext');
    pinnedLabel.textContent = t('cmpPinned');
    runLabel.textContent = t('cmpResolved');
    regLabel.textContent = t('registry');
    regValue.textContent = `A · B  ${t('regClean')}`;
    toggle.setAttribute('aria-label', t(playing ? 'heroPause' : 'heroPlay'));
    toggle.title = t(playing ? 'heroPause' : 'heroPlay');
    setIcon(toggleIcon, playing ? 'pause' : 'play');
  }

  toggle.addEventListener('click', () => {
    playing = !playing;
    labels();
    start();
  });

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      const now = entry.isIntersecting;
      if (now === visible) return;
      visible = now;
      if (playing) start();
    }).observe(el);
  }
  document.addEventListener('visibilitychange', () => {
    visible = !document.hidden;
    if (playing) start();
  });

  if (!playing) index = 2; // reduced motion: rest on the block, the point of the demo
  labels();
  start();

  /** Language change: relabel and redraw the current scene without restarting the loop timing. */
  function render() {
    labels();
    const scene = SCENES[index];
    actor.textContent = t(scene.actor);
    msg.textContent = t(scene.msg);
    if (verdict.dataset.tone !== 'idle' && verdict.dataset.tone !== 'checking') showResult(scene);
    else if (verdict.dataset.tone === 'checking') verdictText.textContent = t('insChecking');
  }

  return { el, render };
}
