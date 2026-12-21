<script lang="ts">
  import Header from '#lib/components/Header.svelte';
  interface Props {
    children?: import('svelte').Snippet;
  }

  let { children }: Props = $props();
</script>

<!-- A real box (not display: contents) so touch-action reaches every tap: it
     stops iOS from zooming the page on a quick double tap. -->
<div class="lojra">
  <Header />

  {@render children?.()}
</div>

<style>
  .lojra {
    flex: 1 0 auto;
    display: flex;
    flex-direction: column;
    touch-action: manipulation;
    -webkit-tap-highlight-color: transparent;
  }
</style>
