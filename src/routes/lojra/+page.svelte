<script lang="ts">
  import '#lib/css/app.css';
  import '#lib/css/lojra.css';
  import CONFIG from '#lib/config.js';
  import { IconArrowRight } from '@tabler/icons-svelte';

  const description =
    'Lojëra të vogla me fjalë shqipe, të ndërtuara nga fjalori i veprave në Fletoret.';

  // Spelled out by hand: Intl's Albanian data is missing in some runtimes and
  // falls back to English month names.
  const MONTHS = [
    'janar', 'shkurt', 'mars', 'prill', 'maj', 'qershor',
    'korrik', 'gusht', 'shtator', 'tetor', 'nëntor', 'dhjetor',
  ];
  const now = new Date();
  const today = `${now.getDate()} ${MONTHS[now.getMonth()]}`;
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
    <h1 class="eyebrow">Lojra me fjalë</h1>
    <p class="lede">
      Fjalët e këtyre lojërave vijnë nga i njëjti fjalor ku jetojnë librat e
      Fletoreve&nbsp;— nga Naimi te Migjeni.
    </p>
  </section>

  <section class="games">
    <a class="feature" href="/lojra/fjale">
      <div class="preview" aria-hidden="true">
        <div class="squares">
          {#each { length: 12 } as _, i (i)}
            <span class:filled={i < 7} class:rare={i === 4}></span>
          {/each}
        </div>
        <div class="letters">
          <span>R</span><span>Ë</span><span>N</span><span>J</span>
        </div>
      </div>

      <div class="body">
        <p class="meta">Loja e ditës · {today}</p>
        <h2>23 fjalë</h2>
        <p class="desc">
          Njëzet e tri raunde shkronjash të përziera. Rendit secilin në një fjalë sa
          më shpejt&nbsp;— çdo fjalë e vërtetë vlen, dhe të rrallat shkëlqejnë.
        </p>
        <span class="cta">Luaj <IconArrowRight size={16} stroke={1.75} /></span>
      </div>
    </a>

    <a class="feature" href="/lojra/fjala">
      <div class="preview" aria-hidden="true">
        <div class="wgrid">
          {#each ['aapaa', 'cpaaa', 'ccccc'] as row, r (r)}
            {#each row as m, i (i)}
              <span class:c={m === 'c'} class:p={m === 'p'} class:a={m === 'a'}></span>
            {/each}
          {/each}
        </div>
      </div>

      <div class="body">
        <p class="meta">Loja e ditës · {today}</p>
        <h2>Fjala</h2>
        <p class="desc">
          Një fjalë me pesë shkronja, gjashtë prova. Çdo provë të tregon cilat shkronja
          janë në vend, cilat jo, e cilat mungojnë fare.
        </p>
        <span class="cta">Luaj <IconArrowRight size={16} stroke={1.75} /></span>
      </div>
    </a>

    <p class="soon">Lojëra të tjera po vijnë së shpejti.</p>
  </section>
</main>

<style>
  main {
    --gutter: calc(2 * var(--spacing-xxl));
    max-width: calc(820px + 2 * var(--gutter));
    margin: 0 auto;
    padding: 0 var(--gutter);
    width: 100%;
  }

  .hero {
    padding: var(--spacing-3xxl) 0 var(--spacing-2xxl);
    text-align: center;
  }

  .eyebrow {
    font-family: var(--sans-serif);
    text-transform: uppercase;
    letter-spacing: 0.16em;
    font-size: var(--text-sm);
    font-weight: 600;
    color: var(--link-primary);
    margin: 0 0 var(--spacing-lg);
  }


  .lede {
    font-family: var(--serif);
    font-size: var(--text-lg);
    font-weight: 420;
    line-height: 1.55;
    color: var(--text-secondary);
    max-width: 32rem;
    margin: 0 auto;
    text-wrap: balance;
  }

  .games {
    display: flex;
    flex-direction: column;
    gap: var(--spacing-xxl);
    padding-bottom: var(--spacing-3xxl);
  }

  .wgrid {
    display: grid;
    grid-template-columns: repeat(5, 1.6rem);
    gap: 4px;
  }

  .wgrid span {
    aspect-ratio: 1;
    border-radius: var(--radius-sm);
    border: 1px solid var(--border-color);
    background-color: var(--bg-primary);
    transition: transform 0.6s ease;
  }

  .wgrid span.c,
  .wgrid span.p,
  .wgrid span.a {
    border-color: transparent;
  }

  .wgrid span.c {
    background-color: var(--olive);
  }

  .wgrid span.p {
    background-color: var(--link-primary);
  }

  .wgrid span.a {
    background-color: color-mix(in srgb, var(--text-secondary) 35%, var(--bg-primary));
  }

  .feature:hover .wgrid span.c {
    transform: rotateX(360deg);
  }

  .feature {
    display: grid;
    grid-template-columns: 1fr 1.25fr;
    border: 1px solid var(--border-color);
    border-radius: var(--radius-xl);
    overflow: hidden;
    color: var(--text-primary);
  }

  .preview {
    background-color: var(--bg-secondary);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--spacing-xxl);
    padding: var(--spacing-2xxl) var(--spacing-xxl);
    border-right: 1px solid var(--border-color);
  }

  .squares {
    display: grid;
    grid-template-columns: repeat(6, 1.1rem);
    gap: 5px;
  }

  .squares span {
    aspect-ratio: 1;
    border-radius: var(--radius-sm);
    border: 1px solid var(--border-color);
    background-color: var(--bg-primary);
  }

  .squares span.filled {
    border-color: transparent;
    background-color: var(--olive-soft);
  }

  .squares span.rare {
    background-color: var(--olive-rare);
  }

  .letters {
    display: grid;
    grid-template-columns: repeat(2, 2.75rem);
    gap: var(--spacing-sm);
  }

  .letters span {
    aspect-ratio: 1;
    display: grid;
    place-items: center;
    border-radius: 50%;
    border: 1px solid var(--border-color);
    background-color: var(--bg-primary);
    font-family: var(--sans-serif);
    font-weight: 600;
    transition: transform 0.3s ease;
  }

  .feature:hover .letters span:nth-child(1) {
    transform: translate(calc(100% + var(--spacing-sm)), 0);
  }
  .feature:hover .letters span:nth-child(2) {
    transform: translate(calc(-100% - var(--spacing-sm)), 0);
  }

  .body {
    padding: var(--spacing-2xxl);
    display: flex;
    flex-direction: column;
    justify-content: center;
  }

  .meta {
    font-family: var(--sans-serif);
    font-size: var(--text-sm);
    color: var(--text-secondary);
    margin: 0 0 var(--spacing-md);
  }

  h2 {
    /* Game names are UI, not prose: sans, at Inter's heaviest loaded weight. */
    font-family: var(--sans-serif);
    font-size: var(--text-xl);
    font-weight: 600;
    line-height: 1.1;
    letter-spacing: -0.025em;
    margin: 0 0 var(--spacing-lg);
  }

  .desc {
    font-family: var(--serif);
    line-height: 1.55;
    color: var(--text-secondary);
    margin: 0 0 var(--spacing-xxl);
    text-wrap: pretty;
  }

  .cta {
    align-self: flex-start;
    display: inline-flex;
    align-items: center;
    gap: var(--spacing-sm);
    font-family: var(--sans-serif);
    font-weight: 600;
    color: var(--link-primary);
  }

  .cta :global(svg) {
    transition: transform 0.15s ease;
  }

  .feature:hover .cta :global(svg) {
    transform: translateX(3px);
  }

  .soon {
    font-family: var(--sans-serif);
    font-size: var(--text-sm);
    color: var(--text-secondary);
    text-align: center;
    margin: var(--spacing-xxl) 0 0;
  }

  @media (max-width: 600px) {
    main {
      --gutter: var(--spacing-xxl);
    }
    .hero {
      padding: var(--spacing-2xxl) 0 var(--spacing-xxl);
    }
    .feature {
      grid-template-columns: 1fr;
    }
    .preview {
      border-right: 0;
      border-bottom: 1px solid var(--border-color);
      padding: var(--spacing-xxl);
    }
    .body {
      padding: var(--spacing-xxl);
    }
  }
</style>
