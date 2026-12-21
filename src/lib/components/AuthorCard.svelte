<script lang="ts">
  import type { Author } from '#lib/types.js';

  interface Props {
    authorInfo: Author;
  }

  let { authorInfo }: Props = $props();
</script>

<div id="book-side-panel">
  <div class="card">
    <img
      src={authorInfo?.thumbnail}
      alt="{authorInfo.name} profile"
      fetchpriority="high"
    />
  </div>

  <div class="book-details">
    <!-- Below the portrait rather than over a scrim: flat, and legible on
         any photo. -->
    <h1 class="name">{authorInfo.name}</h1>
    <div class="intro">
      {authorInfo.description}
    </div>
  </div>
</div>

<style lang="scss">
  #book-side-panel {
    position: sticky;
    top: 5rem;
    display: flex;
    flex-direction: column;
    gap: var(--spacing-xl);

    .card {
      --width: 300px;
      --height: 400px;

      /* Fixed both ways: a couple of portraits are landscape (Faik Konica is
         300x257), and letting the image drive the height made those cards render
         short and out of step with the rest. `cover` crops a photo gracefully. */
      width: var(--width);
      height: var(--height);
      border-radius: var(--radius-xl);
    }
    .card img {
      display: block;
      width: 100%;
      height: 100%;
      border-radius: inherit;
      object-fit: cover;
    }

    .book-details {
      display: flex;
      flex-direction: column;
      gap: var(--spacing-lg);
      width: var(--width, 300px);
    }

    .name {
      margin: 0;
      font-family: var(--sans-heading);
      font-weight: 600;
      font-size: var(--text-xl);
      letter-spacing: -0.015em;
      line-height: 1.1;
      color: var(--text-primary);
    }

    .intro {
      color: var(--text-secondary);
      line-height: 1.5;
      font-size: var(--text-sm);
    }
  }

  @media (max-width: 900px) {
    #book-side-panel {
      max-width: 600px;
      position: relative;
      top: 0;
      align-items: center;
      padding: 0 var(--spacing-lg);

      .card {
        --width: 200px;
        --height: 250px;
      }

      .book-details {
        width: auto;
      }

      /* Only the name centres under the portrait; the paragraph stays
         ragged-right, which reads better at length. */
      .name {
        font-size: var(--text-lg2);
        text-align: center;
      }
    }
  }
</style>
