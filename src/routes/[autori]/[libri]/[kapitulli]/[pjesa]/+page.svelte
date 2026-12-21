<script lang="ts">
  import BookFooter from '#lib/components/BookFooter.svelte';
  import Breadcrumbs from '#lib/components/Breadcrumbs.svelte';
  import EditorNoteSheet from '#lib/components/EditorNoteSheet.svelte';
  import ReadNext from '#lib/components/ReadNext.svelte';
  import EpubDownload from '#lib/components/EpubDownload.svelte';
  import { epubHref } from '#lib/epub.js';
  import { languageInfo } from '#lib/editions.js';
  import type { ExtendedBookType } from '#lib/types.js';
  import CONFIG from '#lib/config.js';
  import { stripMarkdown } from '#lib/utils.js';
  import '#lib/css/app.css';
  import '#lib/css/blog.css';

  let { data } = $props();
  let post = $derived(data.post);
  let postAfter = $derived(data.postAfter);
  let authorInfo = $derived(data.authorInfo);
  let counterparts = $derived(data.counterparts ?? []);
  // The book this chapter belongs to, for its EPUB link.
  let book = $derived(
    authorInfo?.books?.find((b: ExtendedBookType) => `${b.folder}/` === post.relativeUrlBook),
  );

  let description = $derived(stripMarkdown(post.body, 160));

  let openNoteId: string | null = $state(null);

  function handlePostBodyClick(e: MouseEvent) {
    const target = e.target as HTMLElement;
    const noteRef = target.closest<HTMLElement>('.editor-note-ref');

    if (noteRef?.dataset.noteId) {
      openNoteId = noteRef.dataset.noteId;
    }
  }

  let title = $derived(`${post.title}, ${post.grandparent || post.parent} - ${post.author} | ${CONFIG.info.title}`);

  let BreadcrumbList = $derived({
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Fletoret',
        item: `${CONFIG.info.base_url}/`,
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: authorInfo?.name,
        item: `${CONFIG.info.base_url}/${authorInfo?.folder}`,
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: post.bookName,
        item: post.urlBook,
      },
      {
        '@type': 'ListItem',
        position: 4,
        name: post.title,
        item: post.url,
      },
    ],
  });

  let ArticleSchema = $derived({
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: post.title,
    description,
    inLanguage: post.lang,
    author: authorInfo?.name
      ? { '@type': 'Person', name: authorInfo.name }
      : undefined,
    publisher: {
      '@type': 'Organization',
      name: CONFIG.info.title,
      url: `${CONFIG.info.base_url}/`,
    },
    isPartOf: post.bookName
      ? { '@type': 'Book', name: post.bookName, url: post.urlBook }
      : undefined,
    url: post.url,
    mainEntityOfPage: post.url,
    ...(post.img ? { image: `${CONFIG.info.base_url}/${post.img}` } : {}),
  });
</script>

<svelte:head>
  <title>{title}</title>
  <link rel="canonical" href={post.url} />
  {#if counterparts.length}
    <link rel="alternate" hreflang={post.lang} href={post.url} />
    {#each counterparts as other}
      <link rel="alternate" hreflang={other.lang} href="{CONFIG.info.base_url}/{other.relativeUrl}" />
    {/each}
  {/if}
  {#if book?.epub}
    <link
      rel="alternate"
      type="application/epub+zip"
      href="{CONFIG.info.base_url}{epubHref(book.folder)}"
      title="{book.name} (EPUB)"
    />
  {/if}
  <meta name="description" content={description} />
  <meta name="twitter:description" content={description} />

  <!--twitter important OG data-->
  <meta name="twitter:title" content={title} />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:site" content="@FletoretSQ" />

  <!-- OG params for sharable content -->
  <meta property="og:type" content="article" />
  <meta property="og:url" content={post.url} />
  <meta property="og:title" content={title} />
  {#if authorInfo?.thumbnail}
    <meta
      property="og:image"
      content="{CONFIG.info.base_url}{authorInfo?.thumbnailWebp}"
    />
    <meta property="og:image:alt" content={authorInfo?.name} />
    <meta
      name="twitter:image"
      content="{CONFIG.info.base_url}{authorInfo?.thumbnailWebp}"
    />
  {/if}
  <meta property="og:description" content={description} />
  <meta property="og:site_name" content={CONFIG.info.title} />
  <meta property="og:locale" content={languageInfo(post.lang).locale} />

  {@html `<script type="application/ld+json"> ${JSON.stringify(
    BreadcrumbList,
  )} </script>`}
  {@html `<script type="application/ld+json"> ${JSON.stringify(
    ArticleSchema,
  )} </script>`}
</svelte:head>

<main>
  <div class="post-container">
    <div class="post-header rise">
      <Breadcrumbs author={authorInfo} {post} />

      <!-- <div class="post-meta-tags">
        {#each post.tags as tag}
          <p class="post-tag">{tag}</p>
        {/each}
      </div> -->
      <h1 class="post-title" lang={post.lang}>{post.title}</h1>
      {#if post.subtitle}
        <h2 class="post-subtitle" lang={post.lang}>{post.subtitle}</h2>
      {/if}
      {#each counterparts as other}
        <p class="counterpart">
          Lexoje në {languageInfo(other.lang).name}{other.original ? ' (origjinali)' : ''}:
          <a href="/{other.relativeUrl}" hreflang={other.lang} lang={other.lang}>{other.title}</a>
        </p>
      {/each}
    </div>
  </div>

  {#if post.img}
    <picture class="header-img rise" style="--n: 1">
      {#if post.img.endsWith('.jpg')}
        <source srcset="/{post.img}" type="image/jpeg" />
      {:else if post.img.endsWith('.avif')}
        <source srcset="/{post.img}" type="image/avif" />
      {:else if post.img.endsWith('.webp')}
        <source srcset="/{post.imgWebp}" type="image/webp" />
      {:else}
        <source srcset="/{post.img}" type="image/png" />
      {/if}
      <img
        class="img-fit-contain"
        src="/{post.img}"
        alt={post.title}
        fetchpriority="high"
      />
    </picture>
  {:else}
    <!-- <div class="divider" /> -->
  {/if}

  <!-- https://kit.svelte.dev/docs/link-options -->
  <div class="post-container literary rise" style="--n: 2" data-sveltekit-reload>
    <div class="post-header">
      {#if post.human_date}
        <div class="meta-time">
          <p class="post-meta-time">{post.human_date}</p>
        </div>
      {/if}

      <!-- svelte-ignore a11y_click_events_have_key_events -->
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div class="post-body" lang={post.lang} onclick={handlePostBodyClick}>{@html post.html}</div>

      {#if post.last_update}
        <p class="last-updated">
          Ndryshuar së fundmi më {post.last_update}.
        </p>
      {/if}

      <ReadNext post={postAfter} />

      {#if book?.epub}
        <p class="epub-offline">
          Lexoje gjithë librin offline:
          <EpubDownload bookFolder={book.folder} authorName={authorInfo?.name ?? ''} variant="compact" />
        </p>
      {/if}
    </div>
  </div>
</main>

<BookFooter />

<EditorNoteSheet
  noteId={openNoteId}
  html={openNoteId ? post.editorNotes?.[openNoteId] : undefined}
  onClose={() => (openNoteId = null)}
/>

<style>
  .counterpart {
    margin: var(--spacing-md) 0 0;
    font-family: var(--sans-serif);
    font-size: var(--text-sm);
    color: var(--text-secondary);
  }

  .epub-offline {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--spacing-sm) var(--spacing-md);
    margin-top: var(--spacing-xl);
    font-family: var(--sans-serif);
    font-size: var(--text-sm);
    color: var(--text-secondary);
  }
</style>
