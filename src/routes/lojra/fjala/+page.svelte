<script lang="ts">
  import '#lib/css/app.css';
  import '#lib/css/lojra.css';
  import CONFIG from '#lib/config.js';
  import { onMount } from 'svelte';
  import { IconBackspace, IconBulb, IconHelp } from '@tabler/icons-svelte';
  import { results, saveResult, stats, type Stats } from '#lib/lojra/historia.js';
  import {
    isPractice,
    lengthOf,
    practiceId,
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
  const PRACTICE_KEY = 'fjala:praktike';
  const practice = $derived(isPractice(id));
  let messageTimer: ReturnType<typeof setTimeout> | undefined;

  const won = $derived(marks.length > 0 && marks[marks.length - 1].every((m) => m === 'correct'));
  const done = $derived(won || guesses.length >= MAX_GUESSES);

  /** Best mark seen per letter, for colouring the keyboard. */
  const keys = $derived.by(() => {
    const best = new Map<string, Mark>();
    guesses.forEach((g, r) =>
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
    localStorage.setItem(`fjala:v2:${id}`, JSON.stringify({ guesses, hints: hintLevel }));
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
      localStorage.removeItem(`fjala:v2:${id}`);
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
    record = null;
    message = '';
    hint = null;
    hintLevel = 0;
    let saved: string[] = [];
    let savedHints = 0;
    try {
      const raw = JSON.parse(localStorage.getItem(`fjala:v2:${id}`) ?? 'null');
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

  /** A fresh random word; the daily one keeps its progress. */
  async function newRound() {
    const next = practiceId();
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
    <div class="modes">
      {#if practice}
        <button class="mode-btn" onclick={daily}>Loja e ditës</button>
      {:else}
        <span class="mode">Loja e ditës</span>
      {/if}
      <button class="mode-btn primary" onclick={newRound}>Lojë e re</button>
    </div>

    <div class="top">
      <button class="ctl" onclick={() => (showIntro = true)} aria-label="Si luhet" aria-keyshortcuts="?" data-tip="Si luhet · ?">
        <IconHelp size={22} stroke={1.5} />
      </button>
      <p class="message" aria-live="polite">{message}</p>
      <button
        class="ctl hint-btn"
        onclick={askHint}
        disabled={!ready || done || hinting || hintLevel >= MAX_HINT}
        aria-label="Ndihmë"
        data-tip="Ndihmë"
      >
        <IconBulb size={22} stroke={1.5} />
      </button>
    </div>

    {#if hint && !done}
      <p class="hint" aria-live="polite">
        {hint.hint}{#if hint.first}<span class="first">Fillon me <strong>{hint.first}</strong></span>{/if}
      </p>
    {/if}

    <div class="board" aria-label="Provat">
      {#each rows as row, r (r)}
        <div class="row" class:shake={shake && r === guesses.length}>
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

    {#if done}
      <div class="end">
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
    {/if}

    <div class="keyboard" class:inactive={!ready} class:hidden={done}>
      {#each KEYBOARD as keyRow, r (r)}
        <div class="key-row">
          {#each keyRow as key (key)}
            <button
              class="key {keys.get(key) ?? ''}"
              class:wide={key === 'enter' || key === 'backspace'}
              onclick={() => press(key)}
              disabled={done}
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
  </div>

  <p class="credit">
    Frymëzuar nga <a href="https://www.nytimes.com/games/wordle" target="_blank" rel="noopener"
      >Wordle</a
    >, përshtatur për shqipen.
  </p>
</main>

{#if showIntro}
  <div class="intro-backdrop" role="presentation" onclick={closeIntro}></div>
  <div class="intro" role="dialog" aria-modal="true" aria-labelledby="intro-title">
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
  </div>
{/if}

<style>
  main {
    display: flex;
    flex-direction: column;
    overflow-x: clip;
  }

  .modes {
    width: 100%;
    max-width: 330px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: calc(-1 * var(--spacing-lg));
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

  .top .hint-btn {
    justify-self: end;
    grid-column: 3;
  }

  .ctl:disabled {
    opacity: 0.3;
    cursor: default;
  }

  .hint {
    max-width: 330px;
    margin: calc(-1 * var(--spacing-md)) 0 0;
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

  .game,
  .intro {
    --present: var(--link-primary);
    --absent: color-mix(in srgb, var(--text-secondary) 28%, var(--bg-primary));
  }

  .game {
    width: 100%;
    max-width: 460px;
    margin: 0 auto;
    padding: var(--spacing-2xxl) var(--spacing-xl) var(--spacing-xl);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--spacing-xxl);
    font-family: var(--sans-serif);
  }

  .top {
    width: 100%;
    max-width: 330px;
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
  }

  .mode {
    padding: var(--spacing-sm) var(--spacing-md);
    font-size: var(--text-sm);
    font-weight: 600;
    letter-spacing: 0.16em;
    text-transform: uppercase;
    color: var(--text-secondary);
  }

  .keyboard.hidden {
    display: none;
  }

  .end {
    text-align: center;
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

  .stats small {
    font-size: var(--text-sm);
    color: var(--text-secondary);
    margin-left: 1px;
  }

  .end-actions {
    display: flex;
    justify-content: center;
    gap: var(--spacing-md);
  }

  .end-actions .btn {
    display: inline-flex;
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

  .message {
    min-height: 1.5rem;
    margin: 0;
    font-weight: 600;
    letter-spacing: 0.02em;
    text-align: center;
  }

  .ctl {
    cursor: pointer;
    position: relative;
    display: flex;
    justify-self: start;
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
    font-size: var(--text-sm);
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

  .board {
    display: grid;
    gap: 6px;
  }

  .row {
    display: grid;
    grid-template-columns: repeat(5, 3.6rem);
    gap: 6px;
  }

  .tile {
    box-sizing: border-box;
    aspect-ratio: 1;
    display: grid;
    place-items: center;
    border: 1px solid var(--border-color);
    border-radius: var(--radius-md);
    background-color: var(--game-empty);
    font-size: var(--text-xl);
    font-weight: 600;
    text-transform: uppercase;
    user-select: none;
  }

  .tile.typed {
    border-color: color-mix(in srgb, var(--text-secondary) 60%, transparent);
    animation: pop 0.1s ease;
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
    animation: flip 0.45s ease both;
    animation-delay: calc(var(--i) * 0.12s);
  }

  @keyframes pop {
    50% {
      transform: scale(1.08);
    }
  }

  @keyframes flip {
    0% {
      transform: rotateX(0);
      background-color: var(--game-empty);
      color: var(--text-primary);
    }
    49% {
      background-color: var(--game-empty);
      color: var(--text-primary);
    }
    50% {
      transform: rotateX(90deg);
    }
    100% {
      transform: rotateX(0);
    }
  }

  .shake {
    animation: shake 0.35s ease;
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
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 6px;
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
    max-width: 2.6rem;
    height: 3.25rem;
    display: grid;
    place-items: center;
    border-radius: var(--radius-md);
    background-color: var(--bg-secondary);
    color: var(--text-primary);
    font-size: var(--text-md);
    font-weight: 600;
    text-transform: uppercase;
    user-select: none;
    transition: background-color 0.2s ease;
  }

  .key.wide {
    flex: 1.6;
    max-width: 4.2rem;
    font-size: var(--text-sm);
    text-transform: none;
  }

  .key:active {
    transform: scale(0.95);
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

  .key:disabled {
    cursor: default;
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
    font-size: var(--text-xl);
    font-weight: 600;
    line-height: 1.1;
    letter-spacing: -0.025em;
    margin: 0 0 var(--spacing-md);
  }

  .intro-lede {
    color: var(--text-secondary);
    line-height: 1.45;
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
    display: flex;
    flex-direction: column;
    gap: var(--spacing-md);
    line-height: 1.45;
    color: var(--text-secondary);
  }

  .intro strong {
    color: var(--text-primary);
  }

  .demo {
    display: flex;
    gap: 4px;
  }

  .mini {
    box-sizing: border-box;
    width: 2rem;
    height: 2rem;
    display: grid;
    place-items: center;
    border: 1px solid var(--border-color);
    border-radius: var(--radius-sm);
    background-color: var(--game-empty);
    color: var(--text-primary);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .mini.correct,
  .mini.present,
  .mini.absent {
    border-color: transparent;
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

  .start {
    display: flex;
    justify-content: center;
    box-sizing: border-box;
    width: 100%;
    font-weight: 600;
    color: var(--link-primary);
  }

  @media (max-width: 600px) {
    .game {
      padding-top: var(--spacing-xxl);
      padding-left: var(--spacing-md);
      padding-right: var(--spacing-md);
    }
    .row {
      grid-template-columns: repeat(5, 3.25rem);
    }
    .key-row {
      gap: 4px;
    }
  }
</style>
