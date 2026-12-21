<script lang="ts">
  import type { Author } from '#lib/types.js';
  import ImageCardWrapper from './ImageCardWrapper.svelte';

  interface Props {
    author: Author;
  }

  let { author }: Props = $props();
  let progressState = $derived(author.progressState || 'missing');

  // Life years for the caption, only when both ends are known: a lone birth
  // year would read as "still living".
  let years = $derived.by(() => {
    const person = author.author as { birthDate?: unknown; deathDate?: unknown } | undefined;
    const birth = String(person?.birthDate ?? '').slice(0, 4);
    const death = String(person?.deathDate ?? '').slice(0, 4);
    return birth && death ? `${birth}–${death}` : '';
  });
</script>

<ImageCardWrapper href="/{author.folder}/" {progressState}>
  <figure class="card" class:unavailable={progressState === 'missing'}>
    <div class="img-wrapper">
      <img
        src={author.thumbnail}
        alt="{author.name} foto profili"
        loading="lazy"
      />
    </div>
    <figcaption class="content">
      <span class="name">{author.name}</span>
      {#if years}<span class="years">{years}</span>{/if}
    </figcaption>
  </figure>
</ImageCardWrapper>

<style>
  /* The portrait with its caption beneath it, instead of the name over a
     dark scrim. Fills its grid cell, so the homepage grid sets the size at
     every width. */
  .card {
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: var(--spacing-md);
    cursor: pointer;
  }

  /* 4:5 is the old 200x240 card's proportion, rounded to a print ratio.
     Fixed by the frame rather than the photo, since a couple of portraits
     are landscape. */
  .img-wrapper {
    position: relative;
    aspect-ratio: 4 / 5;
    overflow: hidden;
    border-radius: var(--radius-xl);
    background-color: var(--bg-secondary);
  }

  /* Out of flow, so the photo's own size can't stretch the frame past 4:5
     (it did, unevenly, card by card). */
  .img-wrapper img {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
    transition: transform 0.3s ease;
  }

  .card:hover img {
    transform: scale(1.06);
  }

  .content {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .name {
    font-family: var(--sans-heading);
    font-weight: 600;
    font-size: var(--text-md);
    letter-spacing: 0;
    line-height: 1.3;
    color: var(--text-primary);
    transition: color 0.15s ease;
    text-wrap: balance;
  }

  .card:hover .name {
    color: var(--link-primary);
  }

  .years {
    font-family: var(--sans-serif);
    font-size: var(--text-sm);
    color: var(--text-secondary);
    font-variant-numeric: tabular-nums;
    letter-spacing: 0.02em;
  }

  .unavailable {
    opacity: 0.35;
    cursor: default;
  }

  .unavailable:hover img {
    transform: none;
  }

  .unavailable:hover .name {
    color: var(--text-primary);
  }

  /* The homepage grid goes three across here; a smaller frame radius and
     name-only captions keep the narrow cards from reading as text. */
  @media (max-width: 600px) {
    .img-wrapper {
      border-radius: var(--radius-lg);
    }
    .name {
      font-size: var(--text-sm);
      line-height: 1.25;
    }
    .years {
      display: none;
    }
  }
</style>
