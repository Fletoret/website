<script lang="ts">
  import '#lib/css/app.css';
  import '#lib/css/lojra.css';
  import CONFIG from '#lib/config.js';
  import { onDestroy, onMount, tick as flush } from 'svelte';
  import { cubicOut } from 'svelte/easing';
  import { fade, fly } from 'svelte/transition';
  import { ms, reducedMotion, rise, sheet } from '#lib/lojra/motion.js';
  import {
    IconArrowsShuffle,
    IconBackspace,
    IconBulb,
    IconFlag,
    IconHelp,
    IconPlayerPause,
    IconPlayerPlay,
    IconX,
  } from '@tabler/icons-svelte';
  import {
    isPractice,
    nextPracticeId,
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
  /** The toast can be closed; asking for the next hint brings it back. */
  let hintOpen = $state(false);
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
  const key = $derived(`rrenje:v5:${puzzle?.id}`);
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
      hintOpen = true;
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

  /** Where each letter sits, in letter-widths from the top centre. Letters keep
      their element across a shuffle, so changing these slides them into place. */
  const spots = $derived.by(() => {
    const rows = rowsOf(order);
    const at = new Map<number, { x: number; y: number }>();
    rows.forEach((row, y) => row.forEach((i, c) => at.set(i, { x: c - (row.length - 1) / 2, y })));
    return { at, rows: rows.length };
  });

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
      const saved = JSON.parse(localStorage.getItem(`rrenje:v5:${p.id}`) ?? 'null') as Partial<Saved> | null;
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

  let gameEl = $state<HTMLElement>();
  let swapping = false;

  /**
   * Switching puzzles used to happen in place, so a new game was easy to
   * miss. Now the board sinks away, then comes back dealt afresh: the blocks
   * rise one after another and the 23 squares pop in left to right.
   */
  async function swapTo(id: string) {
    if (swapping) return;
    swapping = true;
    const motion = !!gameEl && !reducedMotion();
    const parts = () => [...(gameEl?.children ?? [])].filter((el) => !el.classList.contains('toolbar'));
    try {
      if (motion) {
        await Promise.all(
          parts().map(
            (el) =>
              el.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(14px) scale(0.98)' }], {
                duration: 180,
                easing: 'ease-in',
                fill: 'forwards',
              }).finished,
          ),
        ).catch(() => {});
      }
      await load(id);
      await flush();
    } finally {
      for (const el of parts()) for (const a of el.getAnimations()) a.cancel();
      swapping = false;
    }
    if (!motion || !gameEl) return;
    const up = (el: Element, delay: number) =>
      el.animate([{ opacity: 0, transform: 'translateY(18px)' }, { opacity: 1, transform: 'none' }], {
        duration: 420,
        delay,
        easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)',
        fill: 'backwards',
      });
    parts().forEach((el, i) => up(el, 60 + i * 80));
    const title = gameEl.querySelector('.toolbar .title');
    title?.animate([{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], {
      duration: 360,
      easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)',
    });
    gameEl.querySelectorAll('.grid .square').forEach((sq, i) =>
      sq.animate([{ opacity: 0, transform: 'scale(0.4)' }, { opacity: 1, transform: 'none' }], {
        duration: 320,
        delay: 120 + i * 18,
        easing: 'cubic-bezier(0.3, 1.4, 0.5, 1)',
        fill: 'backwards',
      }),
    );
  }

  /** The next puzzle from this browser's practice deck; the daily one keeps its progress. */
  async function newRound() {
    const id = nextPracticeId('fjale');
    localStorage.setItem(PRACTICE_KEY, id);
    await swapTo(id);
  }

  async function daily() {
    localStorage.removeItem(PRACTICE_KEY);
    await swapTo(todayId());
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
  <div class="game" bind:this={gameEl}>
    <div class="toolbar">
      <span class="tools">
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
      <span class="title">
        <span class="name time" aria-label="{seconds} sekonda">{seconds}<small>s</small></span>
        <span class="mode">{practice ? 'Stërvitje' : 'Loja e ditës'}</span>
      </span>
      <span class="tools right">
        {#if practice}
          <button class="mode-btn" onclick={daily}>Sot</button>
        {/if}
        <button class="mode-btn primary" onclick={newRound}>Lojë e re</button>
      </span>
    </div>

    <div class="grid" aria-label="{found.length} nga {TARGET_COUNT} fjalë">
      {#each { length: TARGET_COUNT } as _, i (i)}
        <span
          class="square"
          class:filled={i < found.length}
          class:rare={!!found[i]?.rare}
          class:skipped={!!found[i]?.skipped}
          class:just={(!!correct || !!revealed) && i === found.length - 1}
          title={found[i]?.word ?? ''}
        ></span>
      {/each}
    </div>

    {#if done}
      <div class="end" in:rise={{ delay: 250 }}>
        <p class="mode end-mode">{practice ? 'Stërvitje' : 'Loja e ditës'}</p>
        <p class="end-title">{seconds} <em>{seconds === 1 ? 'sekondë' : 'sekonda'}</em></p>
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
      <div class="play">
        <p
          class="typed"
          class:shake
          class:correct={!!correct && !typed}
          class:revealed={!!revealed && !typed}
          aria-live="polite"
        >
          {#if typed}
            {#each [...typed] as ch, i (i)}<span class="ch">{ch}</span>{/each}
          {:else}
            {#key correct + revealed}<span class="solved">{correct || revealed}</span>{/key}
          {/if}
        </p>

        {#if paused}
          <button class="resume" onclick={() => (paused = false)} in:fade={{ duration: ms(180) }}>
            <IconPlayerPlay size={22} stroke={1.5} /> Vazhdo
          </button>
        {:else}
          {#key `${puzzle?.id}:${found.length}`}
            <div class="letters" style="--rows: {spots.rows}" in:fade={{ duration: ms(120) }}>
              {#each round.letters as letter, i (i)}
                {@const at = spots.at.get(i) ?? { x: 0, y: 0 }}
                <button
                  class="letter"
                  class:used={picked.includes(i)}
                  style="--x: {at.x}; --y: {at.y}; --n: {i}"
                  onclick={() => pick(i)}
                >
                  {letter}
                </button>
              {/each}
            </div>
          {/key}
        {/if}
      </div>

      <!-- The hint rises from the bottom as a toast, just above the actions,
           and stays for the round. -->
      <div class="hint-dock" aria-live="polite">
        {#if hint && hintOpen && !paused}
          <div class="hint-toast" in:fly={{ y: 24, duration: ms(280), easing: cubicOut }} out:fade={{ duration: ms(150) }}>
            <p>
              <!-- nbsp keeps a closing "…" from wrapping onto a line of its own. -->
              {hint.hint.replace(/ …$/, '\u00a0…')}{#if hint.first}<span class="first">Fillon me <strong>{hint.first}</strong></span>{/if}
            </p>
            <button class="hint-close" onclick={() => (hintOpen = false)} aria-label="Mbyll ndihmën">
              <IconX size={16} stroke={2} />
            </button>
          </div>
        {/if}
      </div>

      <div class="actions" class:hidden={paused} in:rise>
        <button class="act" onclick={askHint} disabled={checking || hintLevel >= MAX_HINT}>
          <IconBulb size={20} stroke={1.5} />
          {hintLevel === 0 ? 'Ndihmë' : 'Edhe një'}
        </button>
        <button class="act icon-only" onclick={shuffle} aria-label="Përziej shkronjat" data-tip="Përziej · Hapësirë">
          <IconArrowsShuffle size={22} stroke={1.5} />
        </button>
        <button class="act icon-only" onclick={() => (picked = picked.slice(0, -1))} disabled={!picked.length} aria-label="Fshi shkronjën" data-tip="Fshi · ⌫">
          <IconBackspace size={22} stroke={1.5} />
        </button>
        <button class="act" onclick={skip} disabled={checking}>
          <IconFlag size={20} stroke={1.5} />
          Kaloje
        </button>
      </div>
    {:else if loadError}
      <p class="status">Loja nuk u ngarkua. Kontrollo lidhjen dhe provo sërish.</p>
    {/if}
  </div>
</main>

{#if showIntro}
  <div class="intro-backdrop" role="presentation" onclick={closeIntro} transition:fade={{ duration: ms(200) }}></div>
  <div class="intro" role="dialog" aria-modal="true" aria-labelledby="intro-title" transition:sheet>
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
    <p class="credit">
      Frymëzuar nga <a href="https://18words.com/" target="_blank" rel="noopener">18 Words</a>,
      përshtatur për shqipen.
    </p>
  </div>
{/if}

<style>
  .game,
  .intro {
    --good: var(--olive);
    --sq-filled: var(--olive-soft);
    --sq-rare: var(--olive-rare);
  }

  main {
    display: flex;
    flex-direction: column;
    overflow-x: clip;
  }

  /* The game fills the screen below the header: progress on top, letters in
     the middle, the actions where the thumb rests. */
  .game {
    flex: 1 0 auto;
    width: 100%;
    max-width: 440px;
    max-height: 52rem;
    margin: 0 auto;
    /* 16px under the header: the toolbar is its own row, not part of the bar above. */
    padding: var(--spacing-xl) var(--spacing-xl) max(var(--spacing-xl), env(safe-area-inset-bottom));
    display: flex;
    flex-direction: column;
    align-items: stretch;
    font-family: var(--sans-serif);
    -webkit-user-select: none;
    user-select: none;
    -webkit-touch-callout: none;
  }

  /* Pulled out by the buttons' padding so the icons sit on the 16px edge. */
  .toolbar {
    margin: 0 calc(-1 * var(--spacing-md));
  }

  .time {
    font-variant-numeric: tabular-nums;
  }

  .time small {
    margin-left: 1px;
    font-size: 1rem;
    color: var(--text-secondary);
  }

  /* 23 squares as three short rows, like a tally kept in a margin. */
  .grid {
    --sq: 1.75rem;
    --gap: 6px;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--gap);
    max-width: calc(8 * var(--sq) + 7 * var(--gap));
    margin: var(--spacing-lg) auto 0;
  }

  /* The clear border is only there so a skipped square can turn dashed
     without shifting its neighbours. */
  .square {
    width: var(--sq);
    height: var(--sq);
    box-sizing: border-box;
    border: 1.5px solid transparent;
    border-radius: var(--radius-md);
    background-color: var(--game-empty);
    transition:
      background-color 0.25s ease,
      transform 0.2s ease;
  }

  .square.filled {
    background-color: var(--sq-filled);
  }

  .square.rare {
    background-color: var(--sq-rare);
  }

  .square.filled.skipped {
    background-color: transparent;
    border-style: dashed;
    border-color: color-mix(in srgb, var(--text-secondary) 60%, transparent);
  }

  .square.filled.just {
    animation: fill 0.5s cubic-bezier(0.3, 1.5, 0.5, 1);
  }

  .square.filled.just:not(.skipped) {
    background-color: var(--good);
  }

  @keyframes fill {
    0% {
      transform: scale(0.6);
    }
    55% {
      transform: scale(1.18);
    }
    100% {
      transform: scale(1);
    }
  }

  .play {
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--spacing-lg);
    padding: var(--spacing-lg) 0;
  }

  /* The word being built: capitals, tracked out. */
  .typed {
    min-height: 2.75rem;
    margin: 0;
    font-family: var(--sans-heading);
    font-size: 1.9rem;
    font-weight: 600;
    line-height: 2.75rem;
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .ch {
    display: inline-block;
    animation: ch-in 0.18s cubic-bezier(0.3, 1.6, 0.5, 1);
  }

  .solved {
    display: inline-block;
  }

  .typed.correct {
    color: var(--good);
  }

  .typed.correct .solved {
    animation: solved 0.5s cubic-bezier(0.3, 1.4, 0.5, 1);
  }

  .typed.revealed {
    color: var(--text-secondary);
  }

  .typed.revealed .solved {
    animation: ch-in 0.3s ease-out;
  }

  @keyframes ch-in {
    from {
      opacity: 0;
      transform: translateY(6px) scale(0.8);
    }
  }

  @keyframes solved {
    40% {
      transform: scale(1.14);
    }
  }

  .shake {
    animation: shake 0.35s cubic-bezier(0.36, 0.07, 0.19, 0.97);
    color: var(--link-primary);
  }

  @keyframes shake {
    25% { transform: translateX(-6px); }
    75% { transform: translateX(6px); }
  }

  /* Letters are placed absolutely so a shuffle can slide them to new spots. */
  .letters {
    --s: clamp(4rem, 10dvh, 5rem);
    --g: var(--spacing-lg);
    position: relative;
    width: calc(3 * var(--s) + 2 * var(--g));
    height: calc(var(--rows) * var(--s) + (var(--rows) - 1) * var(--g));
  }

  .letter {
    cursor: pointer;
    position: absolute;
    top: 0;
    left: calc(50% - var(--s) / 2);
    width: var(--s);
    height: var(--s);
    translate: calc(var(--x) * (var(--s) + var(--g))) calc(var(--y) * (var(--s) + var(--g)));
    display: grid;
    place-items: center;
    border-radius: 50%;
    background-color: var(--game-empty);
    color: var(--text-primary);
    font-family: var(--sans-heading);
    font-size: 1.6rem;
    font-weight: 600;
    text-transform: uppercase;
    animation: letter-in 0.38s cubic-bezier(0.3, 1.4, 0.5, 1) backwards;
    animation-delay: calc(var(--n) * 45ms);
    transition:
      translate 0.42s cubic-bezier(0.45, 1.25, 0.5, 1),
      scale 0.12s ease,
      background-color 0.15s ease,
      opacity 0.18s ease;
  }

  @keyframes letter-in {
    from {
      opacity: 0;
      scale: 0.5;
    }
  }

  @media (hover: hover) {
    .letter:not(.used):hover {
      background-color: color-mix(in srgb, var(--game-empty) 80%, var(--text-secondary));
    }
  }

  .letter.used {
    opacity: 0.25;
    scale: 0.88;
    cursor: default;
  }

  .letter:active:not(.used) {
    scale: 0.92;
  }

  .resume {
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: var(--spacing-md);
    height: 46px;
    padding: 0 var(--spacing-xxl);
    border-radius: var(--pill);
    background-color: var(--game-empty);
    font-weight: 600;
    color: var(--link-primary);
  }

  /* Zero-height anchor between the letters and the actions; the toast
     hangs above it so it never pushes the board around. */
  .hint-dock {
    position: relative;
    z-index: 2;
    height: 0;
  }

  .hint-toast {
    position: absolute;
    bottom: var(--spacing-md);
    left: 50%;
    translate: -50% 0;
    box-sizing: border-box;
    width: max-content;
    max-width: min(22rem, 100%);
    display: flex;
    align-items: flex-start;
    gap: var(--spacing-sm);
    padding: var(--spacing-md) var(--spacing-sm) var(--spacing-md) var(--spacing-xl);
    border-radius: var(--radius-xl);
    background-color: var(--text-primary);
    color: var(--bg-primary);
    box-shadow: 0 8px 24px -12px rgba(0, 0, 0, 0.45);
    text-align: left;
    font-family: var(--sans-serif);
    font-size: 0.9375rem;
    line-height: 1.45;
    text-wrap: pretty;
    /* Taps on the text fall through to the board; only the X catches them. */
    pointer-events: none;
  }

  .hint-toast p {
    margin: 0;
  }

  /* A small X with a full 44px target; the negative margin keeps the
     target from padding the toast out. */
  .hint-close {
    flex-shrink: 0;
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    margin: -11px -4px -11px 0;
    border-radius: var(--pill);
    color: inherit;
    opacity: 0.55;
    cursor: pointer;
    pointer-events: auto;
    transition: opacity 0.15s ease;
  }

  .hint-close:hover,
  .hint-close:focus-visible {
    opacity: 1;
  }

  .hint-close:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: -8px;
  }

  .hint-toast .first {
    display: block;
    margin-top: var(--spacing-sm);
    font-size: 0.75rem;
    opacity: 0.7;
  }

  .hint-toast .first strong {
    text-transform: uppercase;
  }

  /* On wider screens the board doesn't reach the bottom of the window, so
     above the actions the toast would cover letters: it rises from the
     window's bottom edge instead. */
  @media (min-width: 601px) {
    .hint-toast {
      position: fixed;
      bottom: calc(var(--spacing-2xxl) + env(safe-area-inset-bottom));
    }
  }

  .actions {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto auto minmax(0, 1fr);
    gap: var(--spacing-md);
  }

  .actions.hidden {
    visibility: hidden;
  }

  .actions [data-tip]::after {
    top: auto;
    bottom: calc(100% + var(--spacing-sm));
  }

  .act {
    cursor: pointer;
    height: 46px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--spacing-sm);
    padding: 0 var(--spacing-lg);
    border-radius: var(--pill);
    background-color: var(--game-empty);
    color: var(--text-primary);
    font-size: 0.9375rem;
    font-weight: 500;
    white-space: nowrap;
    transition:
      transform 0.1s ease,
      opacity 0.15s ease;
  }

  .act.icon-only {
    width: 46px;
    padding: 0;
  }

  .act:active:not(:disabled) {
    transform: scale(0.94);
  }

  .act :global(svg) {
    transition: transform 0.35s cubic-bezier(0.3, 1.5, 0.5, 1);
  }

  .act:active:not(:disabled) :global(svg) {
    transform: rotate(-12deg);
  }

  .act:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .end {
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    justify-content: center;
    padding: var(--spacing-xl) 0;
  }

  .end-mode {
    margin: 0 0 var(--spacing-md);
  }

  .end-title {
    margin-bottom: var(--spacing-md);
  }

  .words {
    margin: 0 0 var(--spacing-xxl);
    font-family: var(--serif);
    font-style: italic;
    line-height: 1.6;
    color: var(--text-secondary);
    text-wrap: balance;
  }

  .skipped-word {
    text-decoration: line-through;
    text-decoration-color: color-mix(in srgb, var(--text-secondary) 50%, transparent);
  }

  .status {
    color: var(--text-secondary);
    text-align: center;
  }

  .intro li {
    display: grid;
    grid-template-columns: 5.5rem 1fr;
    gap: var(--spacing-lg);
    align-items: center;
  }

  .demo {
    display: flex;
    gap: 3px;
    color: var(--text-secondary);
  }

  .demo.word {
    font-family: var(--sans-heading);
    font-style: normal;
    font-weight: 600;
    letter-spacing: 0.1em;
    color: var(--good);
  }

  .dot {
    width: 1.35rem;
    height: 1.35rem;
    display: grid;
    place-items: center;
    border-radius: 50%;
    background-color: var(--game-empty);
    color: var(--text-primary);
    font-family: var(--sans-heading);
    font-style: normal;
    font-size: 0.75rem;
    font-weight: 600;
  }

  .sq {
    width: 1.1rem;
    height: 1.1rem;
    border-radius: var(--radius-sm);
    background-color: var(--game-empty);
  }

  .sq.filled {
    background-color: var(--sq-filled);
  }

  .sq.rare {
    background-color: var(--sq-rare);
  }

  @media (max-width: 360px) {
    .actions {
      gap: 6px;
    }
    .act {
      padding: 0 var(--spacing-md);
    }
    .act:not(.icon-only) :global(svg) {
      display: none;
    }
  }

  @media (min-width: 601px) {
    .game {
      flex-grow: 0;
      padding-top: var(--spacing-xxl);
    }
    .play {
      min-height: 22rem;
    }
    .grid {
      --sq: 2rem;
      --gap: var(--spacing-md);
    }
  }
</style>
