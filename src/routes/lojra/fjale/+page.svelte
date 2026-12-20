<script lang="ts">
  import '#lib/css/app.css';
  import '#lib/css/lojra.css';
  import CONFIG from '#lib/config.js';
  import { onDestroy, onMount } from 'svelte';
  import {
    IconArrowsShuffle,
    IconBackspace,
    IconBulb,
    IconFlag,
    IconHelp,
    IconPlayerPause,
    IconPlayerPlay,
  } from '@tabler/icons-svelte';
  import {
    isPractice,
    practiceId,
    todayId,
    MAX_HINT,
    TARGET_COUNT,
    type FjaleCheck,
    type Hint,
    type FjalePuzzle,
  } from '#lib/lojra/shared.js';
  import { results, saveResult, stats, type Stats } from '#lib/lojra/historia.js';

  interface Found {
    word: string;
    rare: boolean;
    /** Given up on: the word was revealed, not found. */
    skipped?: boolean;
  }

  interface Saved {
    found: Found[];
    seconds: number;
    hints?: number;
  }

  const description =
    '23 fjalë: rendit shkronjat dhe gjej 23 fjalë shqipe sa më shpejt. Lojë e re çdo ditë.';

  let puzzle = $state<FjalePuzzle | null>(null);
  let loadError = $state(false);
  let order: number[] = $state([]);
  let picked: number[] = $state([]);
  let found: Found[] = $state([]);
  let seconds = $state(0);
  let paused = $state(false);
  let shake = $state(false);
  let checking = $state(false);
  let copied = $state(false);
  let correct = $state('');
  let showIntro = $state(false);
  let record = $state<Stats | null>(null);
  let hint = $state<Hint | null>(null);
  let hintLevel = $state(0);
  let hintsUsed = $state(0);
  let revealed = $state('');
  let correctTimer: ReturnType<typeof setTimeout> | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;

  const PRACTICE_KEY = 'rrenje:praktike';
  const done = $derived(found.length >= TARGET_COUNT);
  const practice = $derived(!!puzzle && isPractice(puzzle.id));
  const round = $derived(puzzle && !done ? { letters: puzzle.rounds[found.length] } : null);
  const typed = $derived(round ? picked.map((i) => round.letters[i]).join('') : '');
  // Storage keys keep the game's original name so the intro flag survives.
  const key = $derived(`rrenje:v4:${puzzle?.id}`);
  const skipped = $derived(found.filter((f) => f.skipped).length);

  function save() {
    localStorage.setItem(key, JSON.stringify({ found, seconds, hints: hintsUsed } satisfies Saved));
  }

  function tick() {
    if (round && !paused && !showIntro && document.visibilityState === 'visible') {
      seconds += 1;
      if (seconds % 5 === 0) save();
    }
  }

  function resetRound() {
    picked = [];
    hint = null;
    hintLevel = 0;
    order = round ? round.letters.map((_, i) => i) : [];
  }

  function pick(i: number) {
    if (!round || paused || showIntro || shake || checking || picked.includes(i)) return;
    picked = [...picked, i];
    if (picked.length === round.letters.length) void check();
  }

  function reject() {
    shake = true;
    setTimeout(() => {
      shake = false;
      picked = [];
    }, 350);
  }

  // The server holds the intended words; it says whether an arrangement is a real word.
  async function check() {
    if (!puzzle) return;
    const word = typed;
    checking = true;
    try {
      const result: FjaleCheck = await post({ fjala: word }).catch(() => ({ ok: false }));
      if (!result.ok) return reject();
      found = [...found, { word, rare: !!result.rare }];
      correct = word;
      revealed = '';
      clearTimeout(correctTimer);
      correctTimer = setTimeout(() => (correct = ''), 700);
      resetRound();
      save();
      if (found.length >= TARGET_COUNT) await finish();
    } catch {
      reject();
    } finally {
      checking = false;
    }
  }

  async function post(body: Record<string, unknown>) {
    const res = await fetch('/lojra/api/fjale', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ data: puzzle?.id, raundi: found.length, ...body }),
    });
    if (!res.ok) throw new Error(String(res.status));
    return res.json();
  }

  /** First a short definition, then the first letter too. */
  async function askHint() {
    if (!round || paused || checking || hintLevel >= MAX_HINT) return;
    checking = true;
    try {
      hint = await post({ ndihme: hintLevel + 1 });
      hintLevel += 1;
      hintsUsed += 1;
      save();
    } catch {
      // No connection: the button just does nothing this time.
    } finally {
      checking = false;
    }
  }

  /** Give up on this round: show the word and move on. */
  async function skip() {
    if (!round || paused || checking) return;
    checking = true;
    try {
      const { word } = (await post({ kaloj: true })) as { word: string };
      found = [...found, { word, rare: false, skipped: true }];
      revealed = word;
      correct = '';
      clearTimeout(correctTimer);
      correctTimer = setTimeout(() => (revealed = ''), 1400);
      resetRound();
      save();
      if (found.length >= TARGET_COUNT) await finish();
    } catch {
      // No connection: stay on the round.
    } finally {
      checking = false;
    }
  }

  async function finish() {
    if (!puzzle) return;
    await saveResult({ game: 'fjale', id: puzzle.id, won: skipped === 0, score: seconds, finishedAt: Date.now() });
    if (practice) {
      localStorage.removeItem(key);
      localStorage.removeItem(PRACTICE_KEY);
    }
    record = stats(await results('fjale'));
  }

  // Plain keyboards lack ë and ç, so "e" and "c" stand in for them when no
  // unused plain letter is left to claim the key.
  const STAND_INS: Record<string, string> = { e: 'ë', c: 'ç' };

  function typeLetter(letter: string) {
    const free = (l: string) =>
      order.find((idx) => round?.letters[idx] === l && !picked.includes(idx));
    const i = free(letter) ?? (STAND_INS[letter] ? free(STAND_INS[letter]) : undefined);
    if (i !== undefined) pick(i);
  }

  /** Rows of at most three letters, split evenly: 4 → 2+2, 5 → 3+2, 6 → 3+3. */
  function rowsOf(items: number[]): number[][] {
    const first = Math.ceil(items.length / Math.ceil(items.length / 3));
    return [items.slice(0, first), items.slice(first)].filter((r) => r.length);
  }

  function shuffle() {
    const next = [...order];
    for (let i = next.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [next[i], next[j]] = [next[j], next[i]];
    }
    order = next;
  }

  async function share() {
    const marks = found.map((f) => (f.skipped ? '⬜' : f.rare ? '🟢' : '🟩'));
    const rows = [0, 8, 16].map((i) => marks.slice(i, i + 8).join('')).join('\n');
    const label = practice ? 'stërvitje' : puzzle?.id;
    const text = `23 fjalë ${label} · ${seconds}s\n${rows}\n${CONFIG.info.base_url}/lojra/fjale/`;
    if (navigator.share) {
      await navigator.share({ text }).catch(() => {});
    } else {
      await navigator.clipboard.writeText(text);
      copied = true;
      setTimeout(() => (copied = false), 1800);
    }
  }

  function closeIntro() {
    showIntro = false;
    localStorage.setItem('rrenje:intro', '1');
  }

  function onKeydown(e: KeyboardEvent) {
    if (showIntro) {
      if (e.key === 'Enter' || e.key === 'Escape' || e.key === '?') closeIntro();
      return;
    }
    if (e.key === '?') {
      showIntro = true;
      return;
    }
    if (!round || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Backspace') picked = picked.slice(0, -1);
    else if (e.key === ' ') {
      e.preventDefault();
      shuffle();
    } else if (e.key.length === 1) typeLetter(e.key.toLowerCase());
  }

  const sameLetters = (a: string, b: string[]) => [...a].sort().join('') === [...b].sort().join('');

  /** Load a puzzle (daily date or practice id) and any progress saved for it. */
  async function load(id: string): Promise<boolean> {
    let p: FjalePuzzle;
    try {
      const res = await fetch(`/lojra/api/fjale?data=${id}`);
      if (!res.ok) throw new Error(String(res.status));
      p = await res.json();
    } catch {
      loadError = true;
      return false;
    }
    found = [];
    seconds = 0;
    hintsUsed = 0;
    paused = false;
    correct = '';
    revealed = '';
    record = null;
    loadError = false;
    try {
      const saved = JSON.parse(localStorage.getItem(`rrenje:v4:${p.id}`) ?? 'null') as Partial<Saved> | null;
      if (Array.isArray(saved?.found)) {
        // Keep saved answers only while they still fit their rounds in order.
        const ok: Found[] = [];
        for (const f of saved.found) {
          const letters = p.rounds[ok.length];
          if (!letters || typeof f?.word !== 'string' || !sameLetters(f.word, letters)) break;
          ok.push({ word: f.word, rare: !!f.rare, skipped: !!f.skipped });
        }
        found = ok;
      }
      if (Number.isFinite(saved?.seconds)) seconds = saved!.seconds!;
      if (Number.isFinite(saved?.hints)) hintsUsed = saved!.hints!;
    } catch {
      // Unreadable progress just means a fresh start.
    }
    puzzle = p;
    resetRound();
    if (done) record = stats(await results('fjale'));
    return true;
  }

  /** A fresh puzzle of random words; the daily one keeps its progress. */
  async function newRound() {
    const id = practiceId();
    localStorage.setItem(PRACTICE_KEY, id);
    await load(id);
  }

  async function daily() {
    localStorage.removeItem(PRACTICE_KEY);
    await load(todayId());
  }

  onMount(async () => {
    showIntro = !localStorage.getItem('rrenje:intro');
    timer = setInterval(tick, 1000);
    if (!(await load(todayId()))) return;
    // Daily done: pick an unfinished practice round back up, if there is one.
    const active = localStorage.getItem(PRACTICE_KEY);
    if (done && active && isPractice(active)) await load(active);
  });

  onDestroy(() => clearInterval(timer));
</script>

<svelte:window onkeydown={onKeydown} />

<svelte:head>
  <title>23 fjalë | {CONFIG.info.title}</title>
  <link rel="canonical" href="{CONFIG.info.base_url}/lojra/fjale/" />
  <meta name="description" content={description} />
  <meta property="og:type" content="website" />
  <meta property="og:url" content="{CONFIG.info.base_url}/lojra/fjale/" />
  <meta property="og:title" content="23 fjalë | {CONFIG.info.title}" />
  <meta property="og:description" content={description} />
  <meta property="og:site_name" content={CONFIG.info.title} />
  <meta property="og:locale" content="sq_AL" />
</svelte:head>

<main>
  <div class="game">
    <div class="modes">
      {#if practice}
        <button class="mode-btn" onclick={daily}>Loja e ditës</button>
      {:else}
        <span class="mode">Loja e ditës</span>
      {/if}
      <button class="mode-btn primary" onclick={newRound}>Lojë e re</button>
    </div>
    <div class="grid" aria-label="{found.length} nga {TARGET_COUNT} fjalë">
      {#each { length: TARGET_COUNT } as _, i (i)}
        <span
          class="square"
          class:filled={i < found.length}
          class:rare={!!found[i]?.rare}
          class:skipped={!!found[i]?.skipped}
          class:correct={!!correct && i === found.length - 1}
          title={found[i]?.word ?? ''}
        ></span>
      {/each}
    </div>

    <div class="bar">
      <span class="left">
        <button
          class="ctl"
          onclick={() => (paused = !paused)}
          disabled={done}
          aria-label={paused ? 'Vazhdo' : 'Pushim'}
          data-tip={paused ? 'Vazhdo' : 'Pushim'}
        >
          {#if paused}<IconPlayerPlay size={22} stroke={1.5} />{:else}<IconPlayerPause
              size={22}
              stroke={1.5}
            />{/if}
        </button>
        <button class="ctl" onclick={() => (showIntro = true)} aria-label="Si luhet" aria-keyshortcuts="?" data-tip="Si luhet · ?">
          <IconHelp size={22} stroke={1.5} />
        </button>
      </span>
      <span class="time">{seconds}<small>s</small></span>
      <span class="right">
        <button class="ctl" onclick={shuffle} disabled={done} aria-label="Përziej shkronjat" data-tip="Përziej · Hapësirë">
          <IconArrowsShuffle size={22} stroke={1.5} />
        </button>
        <button class="ctl" onclick={() => (picked = [])} disabled={done} aria-label="Fshi fjalën" data-tip="Fshi · ⌫">
          <IconBackspace size={22} stroke={1.5} />
        </button>
      </span>
    </div>

    {#if done}
      <div class="end">
        <p class="end-label">{practice ? 'Stërvitje' : 'Loja e ditës'}</p>
        <p class="end-time">{seconds}<small>s</small></p>
        {#if skipped || hintsUsed}
          <p class="end-note">
            {#if skipped}{skipped} të kaluara{/if}{#if skipped && hintsUsed} · {/if}{#if hintsUsed}{hintsUsed}
              {hintsUsed === 1 ? 'ndihmë' : 'ndihma'}{/if}
          </p>
        {/if}
        <p class="words">
          {#each found as f, i (i)}{#if i}{' · '}{/if}<span class:skipped-word={f.skipped}>{f.word}</span>{/each}
        </p>
        {#if record}
          <dl class="stats">
            <div><dt>Luajtur</dt><dd>{record.played}</dd></div>
            <div><dt>Seri ditore</dt><dd>{record.streak}</dd></div>
            <div><dt>Më e shpejta</dt><dd>{record.best ?? '–'}<small>s</small></dd></div>
          </dl>
        {/if}
        <div class="end-actions">
          <button class="btn" onclick={share}>{copied ? 'U kopjua' : 'Ndaje'}</button>
          <button class="btn primary" onclick={newRound}>Lojë e re</button>
        </div>
        {#if practice}
          <p class="end-note">Loja e re e ditës vjen nesër.</p>
        {/if}
      </div>
    {:else if round}
      <p
        class="typed"
        class:shake
        class:correct={!!correct && !typed}
        class:revealed={!!revealed && !typed}
        aria-live="polite"
      >
        {typed || correct || revealed}
      </p>

      <div class="letters" class:hidden={paused}>
        {#each rowsOf(order) as row, r (r)}
          <div class="letter-row">
            {#each row as i (i)}
              <button class="letter" class:used={picked.includes(i)} onclick={() => pick(i)}>
                {round.letters[i]}
              </button>
            {/each}
          </div>
        {/each}
      </div>

      <div class="help" class:hidden={paused}>
        <p class="hint" aria-live="polite">
          {#if hint}
            {hint.hint}{#if hint.first}<span class="first">Fillon me <strong>{hint.first}</strong></span>{/if}
          {/if}
        </p>
        <div class="help-actions">
          <button class="btn btn-sm" onclick={askHint} disabled={checking || hintLevel >= MAX_HINT}>
            <IconBulb size={18} stroke={1.5} />
            {hintLevel === 0 ? 'Ndihmë' : 'Edhe një'}
          </button>
          <button class="btn btn-sm" onclick={skip} disabled={checking}>
            <IconFlag size={18} stroke={1.5} />
            Kaloje
          </button>
        </div>
      </div>
    {:else if loadError}
      <p class="status">Loja nuk u ngarkua. Kontrollo lidhjen dhe provo sërish.</p>
    {/if}
  </div>
  <p class="credit">
    Frymëzuar nga <a href="https://18words.com/" target="_blank" rel="noopener">18 Words</a>,
    përshtatur për shqipen.
  </p>
</main>

{#if showIntro}
  <div class="intro-backdrop" role="presentation" onclick={closeIntro}></div>
  <div class="intro" role="dialog" aria-modal="true" aria-labelledby="intro-title">
    <p class="eyebrow">Si luhet</p>
    <h2 id="intro-title">23 fjalë</h2>
    <ol>
      <li>
        <span class="demo"><span class="dot">T</span><span class="dot">R</span><span class="dot">A</span><span class="dot">I</span></span>
        <span>Çdo raund ka disa shkronja. Përdori të gjitha, një herë secilën.</span>
      </li>
      <li>
        <span class="demo word">ARTI</span>
        <span>Çdo fjalë e vërtetë vlen: <em>arti</em> apo <em>tari</em>. Kur gjen një, vijnë shkronjat e reja.</span>
      </li>
      <li>
        <span class="demo"><span class="sq filled"></span><span class="sq rare"></span><span class="sq"></span></span>
        <span>Gjej {TARGET_COUNT} fjalë sa më shpejt. Fjalët e rralla ngjyrosen ndryshe.</span>
      </li>
      <li>
        <span class="demo"><IconBulb size={22} stroke={1.5} /><IconFlag size={22} stroke={1.5} /></span>
        <span>Ngece? Kërko një ndihmë, ose kaloje fjalën dhe vazhdo.</span>
      </li>
    </ol>
    <button class="btn start" onclick={closeIntro}>Fillo</button>
  </div>
{/if}

<style>
  .game,
  .intro {
    --good: var(--olive);
    --sq-empty: var(--game-empty);
    --sq-filled: var(--olive-soft);
    --sq-rare: var(--olive-rare);
  }

  .left {
    display: flex;
    gap: var(--spacing-sm);
  }

  .square.filled.correct {
    background-color: var(--good);
    border-color: transparent;
    transform: scale(1.12);
  }

  .square {
    transition:
      background-color 0.25s ease,
      transform 0.2s ease;
  }

  .typed.correct {
    color: var(--good);
  }

  /* The page fills the viewport so the credit can sit at the bottom. */
  main {
    display: flex;
    flex-direction: column;
    overflow-x: clip;
  }

  .modes {
    width: 100%;
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin: 0 0 var(--spacing-xl);
  }

  .modes .mode {
    margin: 0;
  }

  .mode-btn {
    cursor: pointer;
    padding: var(--spacing-sm) var(--spacing-md);
    border-radius: var(--radius-md);
    font-size: var(--text-sm);
    font-weight: 600;
    color: var(--text-secondary);
  }

  .mode-btn.primary {
    color: var(--link-primary);
  }

  .mode-btn:hover {
    background-color: var(--bg-secondary);
  }

  .square.filled.skipped {
    background-color: transparent;
    border: 1px dashed color-mix(in srgb, var(--text-secondary) 60%, transparent);
  }

  .skipped-word {
    text-decoration: line-through;
    text-decoration-color: color-mix(in srgb, var(--text-secondary) 50%, transparent);
  }

  .typed.revealed {
    color: var(--text-secondary);
  }

  .help {
    width: 100%;
    margin-top: var(--spacing-xxl);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--spacing-lg);
  }

  .help.hidden {
    visibility: hidden;
  }

  .hint {
    min-height: 1.5em;
    margin: 0;
    max-width: 22rem;
    text-align: center;
    line-height: 1.45;
    color: var(--text-secondary);
    text-wrap: balance;
  }

  .first {
    display: block;
    margin-top: var(--spacing-sm);
  }

  .first strong {
    color: var(--text-primary);
    text-transform: uppercase;
  }

  .help-actions {
    display: flex;
    gap: var(--spacing-md);
  }

  .help-actions .btn {
    display: inline-flex;
    align-items: center;
    gap: var(--spacing-sm);
  }

  .help-actions .btn:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .mode,
  .end-label {
    font-size: var(--text-sm);
    font-weight: 600;
    letter-spacing: 0.16em;
    text-transform: uppercase;
    color: var(--text-secondary);
    margin: 0 0 var(--spacing-lg);
  }

  .stats {
    display: flex;
    justify-content: center;
    gap: var(--spacing-xxl);
    margin: 0 0 var(--spacing-xxl);
  }

  .stats div {
    display: flex;
    flex-direction: column-reverse;
    gap: var(--spacing-sm);
  }

  .stats dt {
    font-size: var(--text-sm);
    color: var(--text-secondary);
  }

  .stats dd {
    margin: 0;
    font-size: var(--text-lg2);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .end-actions {
    display: flex;
    justify-content: center;
    gap: var(--spacing-md);
  }

  .end-actions .primary {
    color: var(--link-primary);
    font-weight: 600;
  }

  .end-note {
    font-size: var(--text-sm);
    color: var(--text-secondary);
    margin: var(--spacing-lg) 0 0;
  }

  .status {
    color: var(--text-secondary);
    text-align: center;
  }

  .credit {
    font-family: var(--sans-serif);
    font-size: var(--text-sm);
    color: var(--text-secondary);
    text-align: center;
    margin: auto 0 0;
    padding: var(--spacing-xxl) var(--spacing-xxl) var(--spacing-xl);
  }

  .credit a {
    color: var(--text-secondary);
    text-decoration: underline;
    text-decoration-color: color-mix(in srgb, var(--text-secondary) 40%, transparent);
    text-underline-offset: 3px;
  }

  .credit a:hover {
    color: var(--link-primary);
  }

  .intro-backdrop {
    position: fixed;
    inset: 0;
    z-index: 10;
    background: color-mix(in srgb, var(--bg-primary) 70%, transparent);
    backdrop-filter: blur(4px);
    -webkit-backdrop-filter: blur(4px);
  }

  .intro {
    position: fixed;
    z-index: 11;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    width: min(92vw, 380px);
    padding: var(--spacing-xxl);
    border: 1px solid var(--border-color);
    border-radius: var(--radius-xl);
    background-color: var(--bg-primary);
    font-family: var(--sans-serif);
  }

  .eyebrow {
    text-transform: uppercase;
    letter-spacing: 0.16em;
    font-size: var(--text-sm);
    font-weight: 600;
    color: var(--link-primary);
    margin: 0 0 var(--spacing-md);
  }

  .intro h2 {
    font-family: var(--sans-serif);
    font-size: var(--text-xl);
    font-weight: 600;
    line-height: 1.1;
    letter-spacing: -0.025em;
    margin: 0 0 var(--spacing-xxl);
  }

  .intro ol {
    list-style: none;
    padding: 0;
    margin: 0 0 var(--spacing-xxl);
    display: flex;
    flex-direction: column;
    gap: var(--spacing-xl);
  }

  .intro li {
    display: grid;
    grid-template-columns: 5.5rem 1fr;
    gap: var(--spacing-lg);
    align-items: center;
    font-size: var(--text-md);
    line-height: 1.45;
    color: var(--text-secondary);
  }

  .demo {
    display: flex;
    gap: 3px;
  }

  .demo.word {
    font-weight: 600;
    letter-spacing: 0.08em;
    color: var(--good);
  }

  .dot {
    width: 1.6rem;
    height: 1.6rem;
    display: grid;
    place-items: center;
    box-sizing: border-box;
    border: 1px solid var(--border-color);
    border-radius: 50%;
    background-color: var(--sq-empty);
    color: var(--text-primary);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .sq {
    width: 1.1rem;
    height: 1.1rem;
    box-sizing: border-box;
    border: 1px solid var(--border-color);
    border-radius: var(--radius-sm);
    background-color: var(--sq-empty);
  }

  .sq.filled,
  .sq.rare {
    border-color: transparent;
  }

  .sq.filled {
    background-color: var(--sq-filled);
  }

  .sq.rare {
    background-color: var(--sq-rare);
  }


  .start {
    display: flex;
    justify-content: center;
    box-sizing: border-box;
    width: 100%;
    font-weight: 600;
    color: var(--link-primary);
  }

  .game {
    width: 100%;
    max-width: 420px;
    margin: 0 auto;
    padding: var(--spacing-3xxl) var(--spacing-xxl) var(--spacing-2xxl);
    display: flex;
    flex-direction: column;
    align-items: center;
    font-family: var(--sans-serif);
  }

  .grid {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--spacing-md);
    max-width: calc(8 * 2rem + 7 * var(--spacing-md));
  }

  .square {
    width: 2rem;
    height: 2rem;
    box-sizing: border-box;
    border: 1px solid var(--border-color);
    border-radius: var(--radius-md);
    background-color: var(--sq-empty);
  }

  .square.filled {
    background-color: var(--sq-filled);
    border-color: transparent;
  }

  .square.rare {
    background-color: var(--sq-rare);
  }

  .bar {
    width: 100%;
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    margin: var(--spacing-xxl) 0 var(--spacing-2xxl);
  }

  .right {
    justify-self: end;
    display: flex;
    gap: var(--spacing-sm);
  }

  .ctl {
    cursor: pointer;
    position: relative;
    display: flex;
    padding: var(--spacing-md);
    border-radius: var(--radius-md);
    color: var(--text-secondary);
    transition:
      color 0.15s ease,
      background-color 0.15s ease;
  }

  .ctl:hover {
    color: var(--text-primary);
    background-color: var(--bg-secondary);
  }

  .ctl:disabled {
    opacity: 0.3;
    cursor: default;
  }

  [data-tip]::after {
    content: attr(data-tip);
    position: absolute;
    top: calc(100% + var(--spacing-sm));
    left: 50%;
    transform: translateX(-50%);
    padding: var(--spacing-sm) var(--spacing-md);
    border-radius: var(--radius-sm);
    background-color: var(--text-primary);
    color: var(--bg-primary);
    font-family: var(--sans-serif);
    font-size: var(--text-sm);
    font-weight: 400;
    letter-spacing: 0;
    text-transform: none;
    line-height: 1.4;
    white-space: nowrap;
    pointer-events: none;
    opacity: 0;
    transition: opacity 0.15s ease;
  }

  @media (hover: none) {
    [data-tip]::after {
      display: none;
    }
  }

  @media (hover: hover) {
    [data-tip]:hover::after {
      opacity: 1;
      transition-delay: 0.4s;
    }
  }

  [data-tip]:focus-visible::after {
    opacity: 1;
  }

  .time,
  .end-time {
    font-size: var(--text-xl);
    font-weight: 600;
    letter-spacing: -0.011em;
    line-height: 1;
    font-variant-numeric: tabular-nums;
  }

  small {
    font-size: var(--text-sm);
    font-weight: 400;
    color: var(--text-secondary);
    margin-left: 2px;
  }

  .typed {
    min-height: 3rem;
    font-size: var(--text-xl);
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    margin: 0 0 var(--spacing-xxl);
  }

  .shake {
    animation: shake 0.3s ease;
    color: var(--link-primary);
  }

  @keyframes shake {
    25% { transform: translateX(-6px); }
    75% { transform: translateX(6px); }
  }

  .letters {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--spacing-md);
  }

  .letter-row {
    display: flex;
    justify-content: center;
    gap: var(--spacing-md);
  }

  .letters.hidden {
    visibility: hidden;
  }

  .letter {
    cursor: pointer;
    width: 4.5rem;
    height: 4.5rem;
    display: grid;
    place-items: center;
    box-sizing: border-box;
    border: 1px solid var(--border-color);
    border-radius: 50%;
    background-color: var(--sq-empty);
    color: var(--text-primary);
    font-size: var(--text-lg2);
    font-weight: 600;
    text-transform: uppercase;
    user-select: none;
    transition:
      transform 0.1s ease,
      background-color 0.15s ease,
      opacity 0.15s ease;
  }

  @media (hover: hover) {
    .letter:not(.used):hover {
      background-color: var(--bg-secondary);
    }
  }

  .letter.used {
    opacity: 0.2;
    cursor: default;
  }

  .letter:active {
    transform: scale(0.94);
  }

  .end {
    text-align: center;
  }

  .end-time {
    margin: 0 0 var(--spacing-lg);
  }

  .words {
    color: var(--text-secondary);
    line-height: 1.6;
    text-wrap: balance;
    margin: 0 0 var(--spacing-xxl);
  }

  .end .btn {
    display: inline-flex;
  }
</style>
