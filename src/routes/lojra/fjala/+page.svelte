<script lang="ts">
  import '#lib/css/app.css';
  import '#lib/css/lojra.css';
  import CONFIG from '#lib/config.js';
  import { onMount } from 'svelte';
  import { cubicOut } from 'svelte/easing';
  import { fade, scale, slide } from 'svelte/transition';
  import { ms, rise, sheet } from '#lib/lojra/motion.js';
  import { IconBackspace, IconBulb, IconHelp, IconX } from '@tabler/icons-svelte';
  import { results, saveResult, stats, type Stats } from '#lib/lojra/historia.js';
  import {
    isPractice,
    lengthOf,
    nextPracticeId,
    todayId,
    KEYBOARD,
    LETTERS,
    MAX_GUESSES,
    MAX_HINT,
    WORD_LENGTH,
    type FjalaResult,
    type Hint,
    type Mark,
  } from '#lib/lojra/shared.js';

  const description =
    'Fjala: gjej fjalën shqipe të ditës me pesë shkronja në gjashtë prova.';
  const RANK: Record<Mark, number> = { absent: 0, present: 1, correct: 2 };

  let id = $state('');
  let ready = $state(false);
  let busy = $state(false);
  let guesses: string[] = $state([]);
  let marks: Mark[][] = $state([]);
  let answer = $state('');
  let current: string[] = $state([]);
  let message = $state('');
  let shake = $state(false);
  let revealRow = $state(-1);
  let copied = $state(false);
  let showIntro = $state(false);
  let record = $state<Stats | null>(null);
  let hint = $state<Hint | null>(null);
  let hintLevel = $state(0);
  let hinting = $state(false);
  /** Rows the keyboard already shows colours for: a row counts once its flip ends. */
  let shown = $state(0);
  /** False while a row is still flipping over. */
  let settled = $state(true);
  let celebrate = $state(false);
  let settleTimer: ReturnType<typeof setTimeout> | undefined;
  /** Five staggered flips: the last starts at 4 × 120ms and takes 450ms. */
  const REVEAL_MS = 4 * 120 + 450;
  const PRACTICE_KEY = 'fjala:praktike';
  const practice = $derived(isPractice(id));
  let messageTimer: ReturnType<typeof setTimeout> | undefined;

  const won = $derived(marks.length > 0 && marks[marks.length - 1].every((m) => m === 'correct'));
  const done = $derived(won || guesses.length >= MAX_GUESSES);
  const showEnd = $derived(done && settled);

  /** Best mark seen per letter, for colouring the keyboard. */
  const keys = $derived.by(() => {
    const best = new Map<string, Mark>();
    guesses.slice(0, shown).forEach((g, r) =>
      [...g].forEach((c, i) => {
        const m = marks[r]?.[i];
        const prev = best.get(c);
        if (m && (!prev || RANK[m] > RANK[prev])) best.set(c, m);
      }),
    );
    return best;
  });

  const rows = $derived(
    Array.from({ length: MAX_GUESSES }, (_, r) => {
      if (r < guesses.length) {
        return [...guesses[r]].map((char, i) => ({ char, mark: (marks[r]?.[i] ?? null) as Mark | null }));
      }
      const chars = r === guesses.length ? current : [];
      return Array.from({ length: WORD_LENGTH }, (_, i) => ({
        char: chars[i] ?? '',
        mark: null as Mark | null,
      }));
    }),
  );

  function save() {
    localStorage.setItem(`fjala:v3:${id}`, JSON.stringify({ guesses, hints: hintLevel }));
  }

  function flash(text: string, ms = 1600) {
    message = text;
    clearTimeout(messageTimer);
    if (ms) messageTimer = setTimeout(() => (message = ''), ms);
  }

  function bump() {
    shake = true;
    setTimeout(() => (shake = false), 350);
  }

  function type(letter: string) {
    if (!ready || done || busy || showIntro || current.length >= WORD_LENGTH) return;
    current = [...current, letter];
  }

  function erase() {
    if (!done && !busy) current = current.slice(0, -1);
  }

  // The server holds the answer: send every guess, get back only the marks.
  async function score(all: string[]): Promise<FjalaResult> {
    const res = await fetch('/lojra/api/fjala', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ data: id, provat: all }),
    });
    if (!res.ok) throw new Error(String(res.status));
    return res.json();
  }

  async function fetchHint(level: number): Promise<Hint> {
    const res = await fetch('/lojra/api/fjala', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ data: id, ndihme: level }),
    });
    if (!res.ok) throw new Error(String(res.status));
    return res.json();
  }

  /** First a short definition, then the first letter too. */
  async function askHint() {
    if (!ready || done || hinting || hintLevel >= MAX_HINT) return;
    hinting = true;
    try {
      hint = await fetchHint(hintLevel + 1);
      hintLevel += 1;
      save();
    } catch {
      flash('Pa lidhje. Provo sërish.');
    } finally {
      hinting = false;
    }
  }

  async function finish() {
    await saveResult({ game: 'fjala', id, won, score: guesses.length, finishedAt: Date.now() });
    if (practice) {
      localStorage.removeItem(`fjala:v3:${id}`);
      localStorage.removeItem(PRACTICE_KEY);
    }
    record = stats(await results('fjala'));
  }

  function announce() {
    if (won) flash(['Gjeni!', 'Shkëlqyeshëm!', 'Bukur!', 'Mirë!', 'Për pak!', 'Uf!'][guesses.length - 1], 0);
    else if (done) flash(answer.toUpperCase(), 0);
  }

  async function submit() {
    if (!ready || done || busy || showIntro) return;
    const word = current.join('');
    if (current.length < WORD_LENGTH) return (bump(), flash('Duhen pesë shkronja'));

    busy = true;
    try {
      const result = await score([...guesses, word]);
      if (result.invalid !== undefined) return (bump(), flash('Nuk është në fjalor'));
      revealRow = guesses.length;
      guesses = [...guesses, word];
      marks = result.marks;
      answer = result.answer ?? '';
      current = [];
      settled = false;
      clearTimeout(settleTimer);
      settleTimer = setTimeout(() => {
        shown = guesses.length;
        settled = true;
        celebrate = won;
      }, ms(REVEAL_MS));
      save();
      announce();
      if (done) await finish();
    } catch {
      bump();
      flash('Pa lidhje. Provo sërish.');
    } finally {
      busy = false;
    }
  }

  function press(key: string) {
    if (key === 'enter') submit();
    else if (key === 'backspace') erase();
    else type(key);
  }

  async function share() {
    const emoji: Record<Mark, string> = { correct: '🟩', present: '🟧', absent: '⬜' };
    const grid = marks.map((row) => row.map((m) => emoji[m]).join('')).join('\n');
    const label = practice ? 'stërvitje' : id;
    const text = `Fjala ${label} ${won ? guesses.length : 'X'}/${MAX_GUESSES}\n${grid}\n${CONFIG.info.base_url}/lojra/fjala/`;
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
    localStorage.setItem('fjala:intro', '1');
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
    if (!ready || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Enter') submit();
    else if (e.key === 'Backspace') erase();
    else if (LETTERS.has(e.key.toLowerCase())) type(e.key.toLowerCase());
  }

  /** Load a puzzle (daily date or practice id) and re-score any saved guesses. */
  async function load(puzzle: string): Promise<boolean> {
    ready = false;
    id = puzzle;
    guesses = [];
    marks = [];
    answer = '';
    current = [];
    revealRow = -1;
    shown = 0;
    settled = true;
    celebrate = false;
    clearTimeout(settleTimer);
    record = null;
    message = '';
    hint = null;
    hintLevel = 0;
    let saved: string[] = [];
    let savedHints = 0;
    try {
      const raw = JSON.parse(localStorage.getItem(`fjala:v3:${id}`) ?? 'null');
      if (Array.isArray(raw?.guesses)) {
        saved = raw.guesses
          .filter((g: unknown) => typeof g === 'string' && lengthOf(g) === WORD_LENGTH)
          .slice(0, MAX_GUESSES);
      }
      if (Number.isInteger(raw?.hints)) savedHints = Math.min(MAX_HINT, Math.max(0, raw.hints));
    } catch {
      // Unreadable progress just means a fresh start.
    }
    if (saved.length) {
      try {
        // One request re-scores saved progress; anything past an invalid guess is dropped.
        const result = await score(saved);
        guesses = saved.slice(0, result.marks.length);
        marks = result.marks;
        answer = result.answer ?? '';
        shown = guesses.length;
        if (done) {
          flash(won ? 'E gjete.' : answer.toUpperCase(), 0);
          record = stats(await results('fjala'));
        }
      } catch {
        flash('Pa lidhje. Rifresko faqen.', 0);
        return false;
      }
    }
    if (savedHints && !done) {
      hint = await fetchHint(savedHints).catch(() => null);
      if (hint) hintLevel = savedHints;
    }
    ready = true;
    return true;
  }

  async function daily() {
    localStorage.removeItem(PRACTICE_KEY);
    await load(todayId());
  }

  /** The next word from this browser's practice deck; the daily one keeps its progress. */
  async function newRound() {
    const next = nextPracticeId('fjala');
    localStorage.setItem(PRACTICE_KEY, next);
    await load(next);
  }

  onMount(async () => {
    showIntro = !localStorage.getItem('fjala:intro');
    if (!(await load(todayId()))) return;
    // Daily done: pick an unfinished practice round back up, if there is one.
    const active = localStorage.getItem(PRACTICE_KEY);
    if (done && active && isPractice(active)) await load(active);
  });
</script>

<svelte:window onkeydown={onKeydown} />

<svelte:head>
  <title>Fjala | {CONFIG.info.title}</title>
  <link rel="canonical" href="{CONFIG.info.base_url}/lojra/fjala/" />
  <meta name="description" content={description} />
  <meta property="og:type" content="website" />
  <meta property="og:url" content="{CONFIG.info.base_url}/lojra/fjala/" />
  <meta property="og:title" content="Fjala | {CONFIG.info.title}" />
  <meta property="og:description" content={description} />
  <meta property="og:site_name" content={CONFIG.info.title} />
  <meta property="og:locale" content="sq_AL" />
</svelte:head>

<main>
  <div class="game">
    <div class="toolbar">
      <span class="tools">
        <button class="ctl" onclick={() => (showIntro = true)} aria-label="Si luhet" aria-keyshortcuts="?" data-tip="Si luhet · ?">
          <IconHelp size={22} stroke={1.5} />
        </button>
        <button
          class="ctl"
          onclick={askHint}
          disabled={!ready || done || hinting || hintLevel >= MAX_HINT}
          aria-label="Ndihmë"
          data-tip="Ndihmë"
        >
          <IconBulb size={22} stroke={1.5} />
        </button>
      </span>
      <span class="title">
        <span class="name">Fjala</span>
        <span class="mode">{practice ? 'Stërvitje' : 'Loja e ditës'}</span>
      </span>
      <span class="tools right">
        {#if practice}
          <button class="mode-btn" onclick={daily}>Sot</button>
        {/if}
        <button class="mode-btn primary" onclick={newRound}>Lojë e re</button>
      </span>
    </div>

    {#if hint && !done}
      <p class="hint" aria-live="polite" transition:slide={{ duration: ms(220) }}>
        {hint.hint}{#if hint.first}<span class="first">Fillon me <strong>{hint.first}</strong></span>{/if}
      </p>
    {/if}

    <div class="stage">
      <p class="toast" class:show={!!message && !done} aria-live="polite">{done ? '' : message}</p>
      {#key id}
      <div class="board" aria-label="Provat" in:scale={{ start: 0.96, duration: ms(260), easing: cubicOut }}>
        {#each rows as row, r (r)}
          <div
            class="row"
            class:shake={shake && r === guesses.length}
            class:win={celebrate && r === guesses.length - 1}
          >
            {#each row as cell, i (i)}
              <span
                class="tile {cell.mark ?? ''}"
                class:typed={!!cell.char && !cell.mark}
                class:reveal={r === revealRow}
                style="--i: {i}"
              >
                {cell.char}
              </span>
            {/each}
          </div>
        {/each}
      </div>
      {/key}
    </div>

    {#if showEnd}
      <div class="end" in:rise={{ delay: won ? 500 : 150 }}>
        <p class="end-title">
          {#if won}{message}{:else}Fjala ishte <em>{answer}</em>{/if}
        </p>
        {#if record}
          <dl class="stats">
            <div><dt>Luajtur</dt><dd>{record.played}</dd></div>
            <div>
              <dt>Fituar</dt>
              <dd>{Math.round((100 * record.won) / Math.max(1, record.played))}<small>%</small></dd>
            </div>
            <div><dt>Seri ditore</dt><dd>{record.streak}</dd></div>
          </dl>
        {/if}
        <div class="end-actions">
          <button class="btn" onclick={share}>{copied ? 'U kopjua' : 'Ndaje'}</button>
          <button class="btn primary" onclick={newRound}>Lojë e re</button>
        </div>
        {#if practice}
          <p class="end-note">Fjala e re e ditës vjen nesër.</p>
        {/if}
      </div>
    {:else}
      <div class="keyboard" class:inactive={!ready} in:rise>
        {#each KEYBOARD as keyRow, r (r)}
          <div class="key-row">
            {#each keyRow as key (key)}
              <button
                class="key {keys.get(key) ?? ''}"
                class:wide={key === 'enter' || key === 'backspace'}
                onclick={() => press(key)}
                aria-label={key === 'enter' ? 'Dërgo' : key === 'backspace' ? 'Fshi' : key}
              >
                {#if key === 'backspace'}
                  <IconBackspace size={20} stroke={1.5} />
                {:else if key === 'enter'}
                  Dërgo
                {:else}
                  {key}
                {/if}
              </button>
            {/each}
          </div>
        {/each}
      </div>
    {/if}
  </div>
</main>

{#if showIntro}
  <div class="intro-backdrop" role="presentation" onclick={closeIntro} transition:fade={{ duration: ms(200) }}></div>
  <div class="intro" role="dialog" aria-modal="true" aria-labelledby="intro-title" transition:sheet>
    <p class="eyebrow">Si luhet</p>
    <h2 id="intro-title">Fjala</h2>
    <p class="intro-lede">
      Gjej fjalën e ditës me {WORD_LENGTH} shkronja. Ke {MAX_GUESSES} prova, dhe çdo provë
      duhet të jetë fjalë e vërtetë.
    </p>
    <ol>
      <li>
        <span class="demo"
          ><span class="mini correct">D</span><span class="mini">I</span><span class="mini">T</span
          ><span class="mini">A</span><span class="mini">R</span></span
        >
        <span><strong>D</strong> është në vendin e duhur.</span>
      </li>
      <li>
        <span class="demo"
          ><span class="mini">L</span><span class="mini present">U</span><span class="mini">M</span
          ><span class="mini">E</span><span class="mini">T</span></span
        >
        <span><strong>U</strong> është në fjalë, por në vend tjetër.</span>
      </li>
      <li>
        <span class="demo"
          ><span class="mini">V</span><span class="mini">E</span><span class="mini">N</span><span
            class="mini absent">D</span
          ><span class="mini">E</span></span
        >
        <span><strong>D</strong> nuk është fare në fjalë.</span>
      </li>
      <li>
        <span class="demo"><IconBulb size={22} stroke={1.5} /></span>
        <span>Ngece? Ndihma të jep një përkufizim të shkurtër, pastaj shkronjën e parë.</span>
      </li>
    </ol>
    <button class="btn start" onclick={closeIntro}>Fillo</button>
    <p class="credit">
      Frymëzuar nga <a href="https://www.nytimes.com/games/wordle" target="_blank" rel="noopener"
        >Wordle</a
      >, përshtatur për shqipen.
    </p>
  </div>
{/if}

<style>
  main {
    display: flex;
    flex-direction: column;
    overflow-x: clip;
  }

  .game,
  .intro {
    --present: var(--link-primary);
    --absent: color-mix(in srgb, var(--text-secondary) 30%, var(--bg-primary));
    --ink-ring: color-mix(in srgb, var(--text-secondary) 55%, transparent);
  }

  /* The game fills the screen below the header: toolbar on top, board in the
     middle sized to whatever height is left, keyboard at thumb height. */
  .game {
    flex: 1 0 auto;
    width: 100%;
    max-width: 480px;
    margin: 0 auto;
    /* 16px under the header: the toolbar is its own row, not part of the bar above. */
    padding: var(--spacing-xl) var(--spacing-md) max(var(--spacing-md), env(safe-area-inset-bottom));
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: var(--spacing-md);
    font-family: var(--sans-serif);
    -webkit-user-select: none;
    user-select: none;
    -webkit-touch-callout: none;
  }

  /* Size containment lets the tiles scale to the room this box is given. */
  .stage {
    position: relative;
    flex: 1 1 0;
    min-height: 13rem;
    container-type: size;
    display: grid;
    place-items: center;
  }

  .board {
    --gap: 6px;
    --tile: min(3.6rem, calc((100cqw - 4 * var(--gap)) / 5), calc((100cqh - 5 * var(--gap)) / 6));
    display: grid;
    gap: var(--gap);
  }

  .row {
    display: grid;
    grid-template-columns: repeat(5, var(--tile));
    gap: var(--gap);
  }

  /* Letters on the board are game pieces, set in the heading face so they
     read bold and plain at a glance; the keyboard below stays in Inter. The border is
     always there but clear, so inking a tile never shifts its letter. */
  .tile {
    box-sizing: border-box;
    aspect-ratio: 1;
    display: grid;
    place-items: center;
    border: 1.5px solid transparent;
    border-radius: var(--tile-radius);
    background-color: var(--game-empty);
    font-family: var(--sans-heading);
    font-size: calc(var(--tile) * 0.5);
    font-weight: 600;
    line-height: 1;
    text-transform: uppercase;
    transition:
      border-color 0.15s ease,
      background-color 0.15s ease;
  }

  /* A typed letter sits in a blank slot ringed in ink, waiting to be judged. */
  .tile.typed {
    background-color: var(--bg-primary);
    border-color: var(--ink-ring);
    animation: pop 0.14s cubic-bezier(0.3, 1.6, 0.5, 1);
  }

  .tile.correct,
  .tile.present,
  .tile.absent {
    border-color: transparent;
    color: var(--bg-primary);
  }

  .tile.correct {
    background-color: var(--olive);
  }

  .tile.present {
    background-color: var(--present);
  }

  .tile.absent {
    background-color: var(--absent);
    color: var(--text-secondary);
  }

  .tile.reveal {
    animation: flip 0.45s ease-in-out both;
    animation-delay: calc(var(--i) * 0.12s);
  }

  /* After the last flip lands, the winning row hops one tile after another. */
  .row.win .tile {
    animation: hop 0.5s cubic-bezier(0.3, 0.8, 0.4, 1) both;
    animation-delay: calc(var(--i) * 0.08s);
  }

  @keyframes pop {
    0% {
      transform: scale(0.88);
    }
    60% {
      transform: scale(1.1);
    }
  }

  @keyframes flip {
    0% {
      transform: perspective(240px) rotateX(0);
      background-color: var(--bg-primary);
      border-color: var(--ink-ring);
      color: var(--text-primary);
    }
    49% {
      background-color: var(--bg-primary);
      border-color: var(--ink-ring);
      color: var(--text-primary);
    }
    50% {
      transform: perspective(240px) rotateX(-90deg);
    }
    100% {
      transform: perspective(240px) rotateX(0);
    }
  }

  @keyframes hop {
    40% {
      transform: translateY(-28%);
    }
    70% {
      transform: translateY(4%);
    }
    100% {
      transform: translateY(0);
    }
  }

  .shake {
    animation: shake 0.4s cubic-bezier(0.36, 0.07, 0.19, 0.97);
  }

  @keyframes shake {
    20%,
    60% {
      transform: translateX(-6px);
    }
    40%,
    80% {
      transform: translateX(6px);
    }
  }

  .keyboard {
    display: flex;
    flex-direction: column;
    gap: 6px;
    transition: opacity 0.3s ease;
  }

  .keyboard.inactive {
    opacity: 0.4;
    pointer-events: none;
  }

  .key-row {
    display: flex;
    justify-content: center;
    gap: 5px;
  }

  .key {
    cursor: pointer;
    flex: 1;
    max-width: 2.75rem;
    height: clamp(2.75rem, 7dvh, 3.5rem);
    display: grid;
    place-items: center;
    border-radius: var(--tile-radius);
    background-color: var(--game-empty);
    color: var(--text-primary);
    font-size: var(--text-md);
    font-weight: 600;
    text-transform: uppercase;
    transition:
      background-color 0.3s ease,
      color 0.3s ease,
      transform 0.08s ease;
  }

  .key.wide {
    flex: 1.6;
    max-width: 4.4rem;
    font-size: var(--text-sm);
    text-transform: none;
  }

  .key:active {
    transform: scale(0.92);
    background-color: color-mix(in srgb, var(--game-empty) 70%, var(--text-secondary));
  }

  .key.correct,
  .key.present,
  .key.absent {
    color: var(--bg-primary);
  }

  .key.correct {
    background-color: var(--olive);
  }

  .key.present {
    background-color: var(--present);
  }

  .key.absent {
    background-color: var(--absent);
    color: var(--text-secondary);
  }

  .end {
    padding: var(--spacing-md) 0 var(--spacing-lg);
  }

  .intro li {
    display: flex;
    flex-direction: column;
    gap: var(--spacing-sm);
  }

  .demo {
    display: flex;
    gap: 4px;
  }

  .mini {
    width: 2rem;
    height: 2rem;
    display: grid;
    place-items: center;
    border-radius: var(--radius-md);
    background-color: var(--game-empty);
    color: var(--text-primary);
    font-family: var(--sans-heading);
    font-size: 0.95rem;
    font-weight: 600;
    font-style: normal;
  }

  .mini.correct,
  .mini.present {
    color: var(--bg-primary);
  }

  .mini.correct {
    background-color: var(--olive);
  }

  .mini.present {
    background-color: var(--present);
  }

  .mini.absent {
    background-color: var(--absent);
    color: var(--text-secondary);
  }

  /* On wide screens keep the keyboard close to the board instead of at the
     bottom of a tall window. */
  @media (min-width: 601px) {
    .game {
      padding-top: var(--spacing-xxl);
    }
    .stage {
      max-height: calc(6 * 3.6rem + 5 * 6px + var(--spacing-md));
    }
  }

  @media (max-width: 600px) {
    .key-row {
      gap: 4px;
    }
  }
</style>
