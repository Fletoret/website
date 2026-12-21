<script lang="ts">
  import MoonIcon from '#lib/icons/MoonIcon.svelte';
  import SunIcon from '#lib/icons/SunIcon.svelte';
  import { page } from '$app/state';
  import { chooseTheme, getAndLoadTheme } from '#lib/theme.js';
  interface Props {
    borderBottom?: boolean;
    bgSecondary?: boolean;
  }

  let { borderBottom = true, bgSecondary = false }: Props = $props();

  const links = [
    { href: '/lojra', label: 'Lojra' },
    { href: '/blog', label: 'Blog' },
  ];

  function isActive(href: string) {
    return page.url.pathname === href || page.url.pathname.startsWith(`${href}/`);
  }
  let theme: string | undefined = $state(getAndLoadTheme());

  function switchTheme() {
    if (theme === 'dark') {
      theme = 'light';
    } else if (theme === 'light') {
      theme = 'dark';
    } else {
      // system theme: do nothing
    }

    chooseTheme(theme);
  }
</script>

<header
  class:border-bottom={borderBottom}
  class:bg-primary-glassy={!bgSecondary}
  class:bg-secondary={bgSecondary}
>
  <div id="header-content-wrapper">
    <section class="nav-items">
      <a class="link brand" href="/">Fletoret</a>
    </section>

    <section class="nav-items">
      <nav class="links" aria-label="Menyja">
        {#each links as link (link.href)}
          <a class="link" aria-current={isActive(link.href) ? 'page' : undefined} href={link.href}
            >{link.label}</a
          >
        {/each}
      </nav>
      <button id="theme-icon" onclick={switchTheme} aria-label="Ndrysho temën">
        <div class="icon">
          {#if theme === 'dark'}
            <SunIcon />
          {:else}
            <MoonIcon />
          {/if}
        </div>
      </button>
    </section>
  </div>
</header>

<style>
  header {
    position: sticky;
    top: 0;
    backdrop-filter: blur(5px);
    -webkit-backdrop-filter: blur(5px);
    z-index: 2;
  }

  #header-content-wrapper {
    max-width: calc(min(90%, 1000px));
    margin: auto;
    position: relative;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: var(--spacing-xl);
  }
  #header-content-wrapper a {
    font-family: var(--sans-serif-display);
    font-weight: 500;
    font-size: var(--text-lg2);
    letter-spacing: -0.02em;
  }

  #header-content-wrapper a:hover {
    color: var(--link-primary);
  }

  .nav-items {
    display: flex;
    align-items: center;
    gap: var(--spacing-md);
  }

  .nav-items .link {
    color: var(--text-secondary) !important;
    font-size: var(--text-md) !important;
    padding: var(--spacing-md) var(--spacing-lg);
    border-radius: var(--radius-md);
  }

  .nav-items .link:hover {
    color: var(--text-primary) !important;
    background-color: var(--bg-secondary);
  }

  .nav-items .link[aria-current='page'] {
    color: var(--text-primary) !important;
  }

  .icon {
    --size: 36px;
    width: var(--size);
    height: var(--size);
    display: flex;
    padding: var(--spacing-md);
    border-radius: var(--radius-md);
    color: var(--text-secondary);
  }
  .icon:hover {
    cursor: pointer;
    color: var(--text-primary);
    background-color: var(--bg-secondary);
  }

  .links {
    display: flex;
    align-items: center;
    gap: var(--spacing-sm);
  }

  .border-bottom {
    border-bottom: solid 1px var(--border-color);
  }

  @media (max-width: 600px) {
    #header-content-wrapper {
      max-width: 100%;
      padding-left: var(--spacing-xl);
      padding-right: var(--spacing-xl);
    }

    .nav-items {
      gap: 0;
    }

    .links {
      gap: 0;
    }

    .nav-items .link {
      padding: var(--spacing-md);
    }
  }
</style>
