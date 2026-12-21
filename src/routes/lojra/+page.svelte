<script lang="ts">
  import '#lib/css/app.css';
  import '#lib/css/lojra.css';
  import CONFIG from '#lib/config.js';
  import { onMount } from 'svelte';
  import { fade } from 'svelte/transition';
  import { ms } from '#lib/lojra/motion.js';
  import { IconChevronRight } from '@tabler/icons-svelte';
  import { results, type Game } from '#lib/lojra/historia.js';
  import { todayId, MAX_GUESSES, TARGET_COUNT } from '#lib/lojra/shared.js';

  const description =
    'Lojëra të vogla me fjalë shqipe, të ndërtuara nga fjalori i veprave në Fletoret.';

  // Spelled out by hand: Intl's Albanian data is missing in some runtimes and
  // falls back to English month names.
  const MONTHS = [
    'janar', 'shkurt', 'mars', 'prill', 'maj', 'qershor',
    'korrik', 'gusht', 'shtator', 'tetor', 'nëntor', 'dhjetor',
  ];
  // The demo word on the 23 fjalë card, and how many slots each letter sits
  // from home in the scramble it starts from (IRZPG).
  const ZGRIP: [string, number][] = [
    ['Z', 2],
    ['G', 3],
    ['R', -1],
    ['I', -3],
    ['P', -1],
  ];

  const now = new Date();
  const today = `${now.getDate()} ${MONTHS[now.getMonth()]}`;

  /** Today's daily puzzle, as far as this browser knows: done, under way, or untouched. */
  let status = $state<Record<Game, { done: boolean; text: string } | null>>({ fjale: null, fjala: null });

  function progress(key: string, field: 'found' | 'guesses'): number {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
      return Array.isArray(saved?.[field]) ? saved[field].length : 0;
    } catch {
      return 0;
    }
  }

  onMount(async () => {
    const id = todayId();
    const [fjale, fjala] = await Promise.all([results('fjale'), results('fjala')]);
    const doneFjale = fjale.find((r) => r.id === id);
    const doneFjala = fjala.find((r) => r.id === id);
    const found = progress(`rrenje:v5:${id}`, 'found');
    const guesses = progress(`fjala:v3:${id}`, 'guesses');
    status = {
      fjale: doneFjale
        ? { done: true, text: `E kryer · ${doneFjale.score}s` }
        : found
          ? { done: false, text: `${found}/${TARGET_COUNT}` }
          : null,
      fjala: doneFjala
        ? { done: true, text: doneFjala.won ? `E gjetur · ${doneFjala.score}/${MAX_GUESSES}` : 'E kryer' }
        : guesses
          ? { done: false, text: `${guesses}/${MAX_GUESSES} prova` }
          : null,
    };
  });
</script>

<svelte:head>
  <title>Lojra | {CONFIG.info.title}</title>
  <link rel="canonical" href="{CONFIG.info.base_url}/lojra/" />
  <meta name="description" content={description} />
  <meta property="og:type" content="website" />
  <meta property="og:url" content="{CONFIG.info.base_url}/lojra/" />
  <meta property="og:title" content="Lojra | {CONFIG.info.title}" />
  <meta property="og:description" content={description} />
  <meta property="og:site_name" content={CONFIG.info.title} />
  <meta property="og:locale" content="sq_AL" />
</svelte:head>

<main>
  <section class="hero">
    <p class="eyebrow">Sot · {today}</p>
    <h1>Lojra me fjalë</h1>
    <p class="lede">
      Nga i njëjti fjalor ku jetojnë librat e Fletoreve&nbsp;— nga Naimi te Migjeni. Lojë e re
      çdo ditë.
    </p>
  </section>

  <section class="games">
    <a class="feature" href="/lojra/fjale" style="--n: 0">
      <div class="plate" aria-hidden="true">
        <div class="squares">
          {#each { length: 12 } as _, i (i)}
            <span class:filled={i < 7} class:rare={i === 4}></span>
          {/each}
        </div>
        <!-- A real word, ZGRIP, laid out in order; each letter starts from its
             place in the scramble IRZPG (--d slots away) and glides home. -->
        <div class="letters">
          {#each ZGRIP as [letter, d] (letter)}
            <span style="--d: {d}">{letter}</span>
          {/each}
        </div>
      </div>

      <div class="body">
        <p class="meta">
          Nr. 1
          {#if status.fjale}
            <span class="status" class:done={status.fjale.done} in:fade={{ duration: ms(250) }}
              >{status.fjale.text}</span
            >
          {/if}
        </p>
        <h2>23 fjalë</h2>
        <p class="desc">Rendit shkronjat e përziera në një fjalë, njëzet e tri herë, sa më shpejt.</p>
      </div>
      <span class="go"><IconChevronRight size={20} stroke={1.5} /></span>
    </a>

    <a class="feature" href="/lojra/fjala" style="--n: 1">
      <div class="plate" aria-hidden="true">
        <div class="wgrid">
          {#each ['aapaa', 'cpaaa', 'ccccc'] as row, r (r)}
            {#each row as m, i (i)}
              <span class:c={m === 'c'} class:p={m === 'p'} class:a={m === 'a'}></span>
            {/each}
          {/each}
        </div>
      </div>

      <div class="body">
        <p class="meta">
          Nr. 2
          {#if status.fjala}
            <span class="status" class:done={status.fjala.done} in:fade={{ duration: ms(250) }}
              >{status.fjala.text}</span
            >
          {/if}
        </p>
        <h2>Fjala</h2>
        <p class="desc">Gjej fjalën me pesë shkronja në gjashtë prova. Ngjyrat të tregojnë sa afër je.</p>
      </div>
      <span class="go"><IconChevronRight size={20} stroke={1.5} /></span>
    </a>
  </section>

  <p class="soon">Lojëra të tjera po vijnë së shpejti.</p>
</main>

<style>
  main {
    --gutter: calc(2 * var(--spacing-xxl));
    max-width: calc(760px + 2 * var(--gutter));
    margin: 0 auto;
    padding: 0 var(--gutter) var(--spacing-2xxl);
    width: 100%;
  }

  .hero {
    padding: var(--spacing-3xxl) 0 var(--spacing-2xxl);
    text-align: center;
  }

  .hero .eyebrow {
    font-family: var(--sans-serif);
    text-transform: uppercase;
    letter-spacing: 0.16em;
    font-size: var(--text-sm);
    font-weight: 600;
    color: var(--link-primary);
    margin: 0 0 var(--spacing-lg);
  }

  h1 {
    font-family: var(--sans-heading);
    font-size: clamp(2.5rem, 2rem + 2.5vw, 3.5rem);
    font-weight: 600;
    line-height: 1;
    letter-spacing: -0.025em;
    margin: 0 0 var(--spacing-lg);
    text-wrap: balance;
  }

  .lede {
    font-family: var(--sans-serif);
    font-size: var(--text-lg);
    font-weight: 400;
    line-height: 1.5;
    color: var(--text-secondary);
    max-width: 32rem;
    margin: 0 auto;
    text-wrap: balance;
  }

  /* Two cards side by side on wide screens, like books faced out on a shelf;
     rows on phones. */
  .games {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--spacing-xl);
  }

  /* Fill, no outline: the card is one soft surface and the preview sits in it
     as an inset plate. */
  .feature {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: var(--spacing-xl);
    padding: var(--spacing-md) var(--spacing-md) var(--spacing-xxl);
    border-radius: var(--radius-xxl);
    background-color: var(--bg-secondary);
    color: var(--text-primary);
    animation: rise 0.45s cubic-bezier(0.2, 0.8, 0.3, 1) backwards;
    animation-delay: calc(60ms + var(--n) * 70ms);
    transition:
      background-color 0.15s ease,
      transform 0.12s ease;
  }

  .feature:hover {
    background-color: color-mix(in srgb, var(--bg-secondary) 88%, var(--text-secondary));
  }

  .feature:active {
    transform: scale(0.985);
  }

  .feature:focus-visible {
    outline: 2px solid var(--link-primary);
    outline-offset: 4px;
  }

  .hero,
  .soon {
    animation: rise 0.45s cubic-bezier(0.2, 0.8, 0.3, 1) backwards;
  }

  .soon {
    animation-delay: 0.25s;
  }

  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(10px);
    }
  }

  .plate {
    aspect-ratio: 16 / 10;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--spacing-lg);
    border-radius: calc(var(--radius-xxl) - var(--spacing-md));
    background-color: var(--bg-primary);
  }

  .wgrid {
    display: grid;
    grid-template-columns: repeat(5, 1.6rem);
    gap: 5px;
  }

  .wgrid span {
    aspect-ratio: 1;
    border-radius: 6px;
    background-color: var(--bg-secondary);
    transition: transform 0.6s ease;
  }

  .wgrid span.c {
    background-color: var(--olive);
  }

  .wgrid span.p {
    background-color: var(--link-primary);
  }

  .wgrid span.a {
    background-color: color-mix(in srgb, var(--text-secondary) 30%, var(--bg-primary));
  }

  .feature:hover .wgrid span.c {
    transform: rotateX(360deg);
  }

  .squares {
    display: grid;
    grid-template-columns: repeat(6, 1rem);
    gap: 4px;
  }

  .squares span {
    aspect-ratio: 1;
    border-radius: var(--radius-sm);
    background-color: var(--bg-secondary);
  }

  .squares span.filled {
    background-color: var(--olive-soft);
  }

  .squares span.rare {
    background-color: var(--olive-rare);
  }

  .letters {
    --lgap: var(--spacing-sm);
    display: grid;
    grid-template-columns: repeat(5, 2.1rem);
    gap: var(--lgap);
  }

  .letters span {
    aspect-ratio: 1;
    display: grid;
    place-items: center;
    border-radius: 50%;
    background-color: var(--bg-secondary);
    font-family: var(--sans-heading);
    font-size: 0.95rem;
    font-weight: 600;
    /* On a loop rather than on hover, so phones (no hover) see the letters
       come together too: scrambled, then the word, then back. */
    animation: unscramble 6s cubic-bezier(0.45, 0, 0.25, 1) infinite;
  }

  @keyframes unscramble {
    0%,
    20%,
    100% {
      transform: translateX(calc(var(--d) * (100% + var(--lgap))));
    }
    35%,
    85% {
      transform: none;
    }
  }

  /* lojra.css shortens animations instead of removing them, which would
     flicker an infinite loop: here the word just sits still, spelled out. */
  @media (prefers-reduced-motion: reduce) {
    .letters span {
      animation: none;
    }
  }

  .body {
    padding: 0 var(--spacing-lg);
    min-width: 0;
  }

  .meta {
    display: flex;
    align-items: center;
    gap: var(--spacing-md);
    min-height: 1.25rem;
    margin: 0 0 var(--spacing-sm);
    font-family: var(--sans-serif);
    font-size: 0.6875rem;
    font-weight: 600;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--text-secondary);
  }

  .status {
    padding: 3px var(--spacing-md);
    border-radius: var(--radius-2xxl);
    background-color: var(--bg-primary);
    letter-spacing: 0.04em;
    text-transform: none;
    font-variant-numeric: tabular-nums;
    color: var(--link-primary);
  }

  .status.done {
    color: var(--olive);
  }

  h2 {
    font-family: var(--sans-heading);
    font-size: 1.75rem;
    font-weight: 600;
    line-height: 1.05;
    letter-spacing: -0.02em;
    margin: 0 0 var(--spacing-md);
  }

  .desc {
    font-family: var(--sans-serif);
    line-height: 1.45;
    color: var(--text-secondary);
    margin: 0;
    text-wrap: pretty;
  }

  .go {
    position: absolute;
    right: var(--spacing-xl);
    bottom: var(--spacing-xxl);
    display: flex;
    color: var(--text-secondary);
    transition:
      transform 0.15s ease,
      color 0.15s ease;
  }

  .feature:hover .go {
    transform: translateX(3px);
    color: var(--link-primary);
  }

  .soon {
    margin: var(--spacing-2xxl) 0 0;
    text-align: center;
    font-family: var(--sans-serif);
    color: var(--text-secondary);
  }

  @media (max-width: 600px) {
    main {
      --gutter: var(--spacing-xl);
    }

    /* Tighter on phones so both games sit above the fold: the cards are what
       people came to tap. */
    .hero {
      padding: var(--spacing-xxl) var(--spacing-md) var(--spacing-xl);
    }

    h1 {
      font-size: 2.25rem;
    }

    .lede {
      font-size: var(--text-md);
    }

    .games {
      grid-template-columns: 1fr;
      gap: var(--spacing-lg);
    }

    .feature {
      flex-direction: row;
      align-items: center;
      gap: var(--spacing-lg);
      padding: var(--spacing-md);
      padding-right: calc(var(--spacing-xxl) + var(--spacing-lg));
    }

    .plate {
      flex: none;
      width: 6.5rem;
      aspect-ratio: 1;
      gap: var(--spacing-md);
    }

    .wgrid {
      grid-template-columns: repeat(5, 0.95rem);
      gap: 3px;
    }

    .wgrid span {
      border-radius: 3px;
    }

    .squares {
      grid-template-columns: repeat(6, 0.6rem);
      gap: 3px;
    }

    .squares span {
      border-radius: 2px;
    }

    /* One row of five, like the Fjala plate's five squares beside it. */
    .letters {
      --lgap: 3px;
      grid-template-columns: repeat(5, 1.05rem);
    }

    .letters span {
      font-size: 0.7rem;
    }

    .body {
      padding: var(--spacing-sm) 0;
    }

    h2 {
      font-size: 1.75rem;
      margin-bottom: var(--spacing-sm);
    }

    .desc {
      font-size: 0.92rem;
    }

    .go {
      top: 50%;
      bottom: auto;
      right: var(--spacing-lg);
      margin-top: -10px;
    }
  }
</style>
