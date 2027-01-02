/**
 * The blog. Each post is a file in this folder (listed in all.mjs); this turns them into plain HTML
 * pages in web/site/blog/, which Vite then builds like the home page. That folder is made fresh each
 * time, so change the posts, not the pages.
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Marked } from 'marked';
import { posts, TOPICS } from './all.mjs';

const SITE = 'https://sevawell.com';
const root = fileURLToPath(new URL('..', import.meta.url));
const marked = new Marked({ gfm: true });
const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const md = (text) => marked.parse(text.trim());
const line = (text) => marked.parseInline(text);
const plain = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, '’').replace(/\s+/g, ' ').trim();
const slugOf = (text) => text.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const day = (iso, month = 'long') => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month, day: 'numeric', timeZone: 'UTC' });
const json = (data) => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
const list = (items, cls) => `<ul class="${cls}">${items.map((item) => `<li>${line(item)}</li>`).join('')}</ul>`;
const where = (post) => `/blog/${post.slug}/`;

const ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

/** A picture in a browser window, so it is clear whose screen it is. */
const shot = ({ src, width, height, alt, url, caption }) => `<figure class="shot">
  <div class="bar" aria-hidden="true"><i></i><i></i><i></i><span>${esc(url)}</span></div>
  <img src="${src}" width="${width}" height="${height}" alt="${esc(alt)}" loading="lazy">
  <figcaption>${line(caption)}</figcaption>
</figure>`;

/** The parts a post is made of. A string is Markdown; anything else names one of these. */
const parts = {
  /** The answer first: each tool in one line, with a link down to it. */
  quick: ({ tools }) => `<ol class="quick">${tools.map((tool) => `<li><a href="#${tool.id}">${mark(tool)}<span><b>${esc(tool.name)}</b><small>${line(tool.short)}</small></span></a></li>`).join('')}</ol>`,
  tool: (tool) => `<section class="tool" id="${tool.id}">
<h3><span class="n">${tool.n}</span>${mark(tool)}${esc(tool.name)}</h3>
<dl class="facts"><div><dt>Best for</dt><dd>${line(tool.best)}</dd></div><div><dt>Price</dt><dd>${line(tool.price)}</dd></div><div><dt>What we like</dt><dd>${line(tool.like)}</dd></div></dl>
${tool.shot ? shot(tool.shot) : ''}
${md(tool.body)}
${(tool.more ?? []).map(render).join('\n')}
<div class="both"><div><h4>Where ${esc(tool.name)} shines</h4>${list(tool.good, 'pros')}</div><div><h4>What could be better</h4>${list(tool.less, 'cons')}</div></div>
<h4>${esc(tool.name)} pricing</h4>
${list(tool.prices, 'prices')}
${tool.verdict ? md(tool.verdict) : ''}
</section>`,
  /** A problem a clinician has, and exactly what the product does about it. */
  pains: ({ items }) => `<div class="pains">${items.map(({ pain, text, image }) => `<section><h4>${line(pain)}</h4>${md(text)}${image ? `<img src="${image.src}" width="${image.width}" height="${image.height}" alt="${esc(image.alt)}" loading="lazy">` : ''}</section>`).join('')}</div>`,
  shot: ({ kind, ...picture }) => shot(picture),
  table: ({ head, rows, label }) => `<div class="compare" role="region" aria-label="${esc(label)}" tabindex="0"><table><thead><tr>${head.map((cell) => `<th scope="col">${line(cell)}</th>`).join('')}</tr></thead><tbody>${rows.map(([first, ...rest]) => `<tr><th scope="row">${line(first)}</th>${rest.map((cell) => `<td>${line(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`,
  note: ({ title, text }) => `<aside class="aside"><b>${line(title)}</b>${md(text)}</aside>`,
  faq: ({ items }) => `<div class="asked">${items.map(([question, answer], at) => `<details${at ? '' : ' open'}><summary>${esc(question)}</summary>${md(answer)}</details>`).join('')}</div>`,
};
const mark = (tool) => (tool.logo ? `<img class="logo" src="/blog-pics/logos/${tool.logo}" width="32" height="32" alt="">` : '');
const render = (part) => (typeof part === 'string' ? md(part) : parts[part.kind](part));

const header = (at) => `<p class="demo">Sevawell is new, and it isn’t ready for patient visits yet. <a href="/#privacy">See what’s left to do</a></p>
<header class="top"><div class="wrap">
  <a class="brand" href="/"><img src="/icon.svg" alt="">Sevawell</a>
  <nav aria-label="Main"><a href="/#fields">Who it’s for</a><a href="/#how">How it works</a><a href="/#formats">Templates</a><a href="/#privacy">Privacy</a><a href="/blog/"${at === 'index' ? ' aria-current="page"' : ''}>Blog</a></nav>
  <a class="btn warm" href="/demo/">Open the demo</a>
</div></header>`;

const footer = `<footer><div class="wrap">
  <nav aria-label="Footer"><a href="/#fields">Who it’s for</a><a href="/#how">How it works</a><a href="/#formats">Templates</a><a href="/privacy/">Privacy</a><a href="/terms/">Terms</a><a href="/#questions">Questions</a><a href="/blog/">Blog</a><a href="/demo/">Demo</a><a href="/app/">Sign in</a></nav>
  <p class="word" aria-hidden="true">Sevawell</p>
  <p>Sevawell drafts clinical documentation for review by a qualified clinician. It does not diagnose or give medical advice. Product names and logos belong to their owners. Patients in our examples are made up. <a class="link" href="/licences.txt">Licences</a></p>
</div></footer>`;

const page = ({ title, description, path, image, type, head = '', body, at }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${SITE}${path}">
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="Sevawell">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${SITE}${path}">
<meta property="og:image" content="${SITE}${image}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#fcfaf7">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/src/blog.css">
<script type="module" src="/src/blog.ts"></script>
${head}
</head>
<body class="blog">
${header(at)}
${body}
${footer}
</body>
</html>
`;

const cover = (post, eager) => `<img src="/blog-pics/covers/${post.slug}.webp" width="2400" height="1260" alt="${esc(post.cover.alt)}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'}>`;
const tags = (post) => `<span class="chip">${esc(post.tag)}</span>`;
const card = (post) => `<li data-topic="${post.topic}" data-words="${esc(`${post.title} ${post.description}`.toLowerCase())}"><a href="${where(post)}">${cover(post)}<small>${day(post.date, 'short')} · ${post.minutes} min read</small><h3>${esc(post.title)}</h3><p>${esc(post.description)}</p>${tags(post)}</a></li>`;

const offer = `<section class="offer" aria-labelledby="offer"><div><h2 id="offer">See a finished note in about a minute.</h2><p>The demo has a small sample clinic inside. Open Maya’s speech session or Daniel’s blood pressure review, and check the note against what was said. There’s no account to make, and your microphone stays off.</p><a class="btn" href="/demo/">Open the demo${ARROW}</a></div><div class="figure" data-figure="clipboard" aria-hidden="true"></div></section>`;

function article(post) {
  const tools = post.body.filter((part) => part.kind === 'tool');
  tools.forEach((tool, at) => { tool.n = at + 1; });
  const contents = [];
  const html = post.body.map((part) => {
    if (part.kind === 'tool') contents.push([part.id, `${part.n}. ${part.name}`, true]);
    return render(part).replace(/<h2>(.*?)<\/h2>/g, (_, text) => {
      const id = slugOf(plain(text));
      contents.push([id, plain(text), false]);
      return `<h2 id="${id}">${text}</h2>`;
    });
  }).join('\n');
  post.minutes = Math.max(1, Math.round(plain(html).split(' ').length / 230));
  return () => {
    const others = posts.filter((other) => other !== post).slice(0, 3);
    const asked = post.body.find((part) => part.kind === 'faq');
    const data = [
      { '@context': 'https://schema.org', '@type': 'BlogPosting', headline: post.title, description: post.description, datePublished: post.date, dateModified: post.updated ?? post.date,
        image: `${SITE}/blog-pics/covers/${post.slug}.webp`, mainEntityOfPage: `${SITE}${where(post)}`,
        author: { '@type': 'Organization', name: 'Sevawell', url: SITE }, publisher: { '@type': 'Organization', name: 'Sevawell', url: SITE } },
      { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [['Blog', '/blog/'], [post.title, where(post)]].map(([name, path], at) => ({ '@type': 'ListItem', position: at + 1, name, item: SITE + path })) },
      asked && { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: asked.items.map(([name, text]) => ({ '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text: plain(md(text)) } })) },
    ].filter(Boolean);
    return page({
      title: `${post.title} | Sevawell`, description: post.description, path: where(post), image: `/blog-pics/covers/${post.slug}.webp`, type: 'article', at: 'post', head: data.map(json).join('\n'),
      body: `<main class="frame">
<section class="opening">
  <div><nav class="crumb" aria-label="Breadcrumb"><a href="/blog/">Blog</a> / <span>${esc(TOPICS[post.topic])}</span></nav>
  <h1>${esc(post.title)}</h1><p class="dek">${line(post.dek)}</p></div>
  <dl><div><dt>Published</dt><dd><time datetime="${post.date}">${day(post.date)}</time></dd></div><div><dt>By</dt><dd>The Sevawell team</dd></div><div><dt>Reading time</dt><dd>${post.minutes} minutes</dd></div></dl>
</section>
<div class="cover">${cover(post, true)}</div>
<div class="columns">
  <aside class="jump"><details open><summary>Jump to</summary><nav aria-label="Jump to"><ol>${contents.map(([id, text, sub]) => `<li${sub ? ' class="sub"' : ''}><a href="#${id}">${esc(text)}</a></li>`).join('')}</ol></nav></details></aside>
  <article>
${html}
  </article>
</div>
${offer}
<section class="related"><h2>Keep reading</h2><ul class="cards">${others.map(card).join('')}</ul></section>
</main>`,
    });
  };
}

function index() {
  const [latest, ...rest] = posts;
  const topics = Object.entries(TOPICS).filter(([topic]) => posts.some((post) => post.topic === topic));
  return page({
    title: 'The Sevawell blog: notes and scheduling for clinicians', at: 'index', type: 'website', path: '/blog/', image: `/blog-pics/covers/${latest.slug}.webp`,
    description: 'Honest guides to AI note takers, clinical notes and patient scheduling, with prices checked on each company’s own site.',
    body: `<main class="frame">
<section class="opening index">
  <div><span class="chip">Blog</span><h1>Less paperwork. <br>More patient.</h1></div>
  <div><div class="figure" data-figure="folder" aria-hidden="true"></div><p>Honest guides to clinical notes and scheduling, written for the person who still has six charts open at seven.</p></div>
</section>
<section class="browse" aria-label="Guides">
  <div class="tools"><p role="status" data-count>${posts.length} guides</p><label><span class="sr-only">Search guides</span><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg><input type="search" placeholder="Search guides"></label></div>
  <div class="filters" role="group" aria-label="Topics"><button type="button" aria-pressed="true" data-topic="">All</button>${topics.map(([topic, name]) => `<button type="button" aria-pressed="false" data-topic="${topic}">${esc(name)}</button>`).join('')}</div>
  <a class="latest" href="${where(latest)}" data-topic="${latest.topic}" data-words="${esc(`${latest.title} ${latest.description}`.toLowerCase())}">${cover(latest, true)}<span><small><span class="chip new">Latest</span>${day(latest.date, 'short')} · ${latest.minutes} min read</small><strong>${esc(latest.title)}</strong><em>${esc(latest.description)}</em>${tags(latest)}</span></a>
  <ul class="cards">${rest.map(card).join('')}</ul>
  <p class="none" hidden>Nothing matches that yet. Try a shorter word, such as “notes”.</p>
</section>
${offer}
</main>`,
  });
}

/** Writes every page, and returns where they are. */
export function writeBlog() {
  const out = `${root}blog/`;
  rmSync(out, { recursive: true, force: true });
  const ready = posts.map((post) => [post, article(post)]); // Counts the minutes first: every page shows them.
  const pages = [['blog/index.html', index()], ...ready.map(([post, make]) => [`blog/${post.slug}/index.html`, make()])];
  for (const [path, html] of pages) {
    mkdirSync(root + path.replace('index.html', ''), { recursive: true });
    writeFileSync(root + path, html);
  }
  return pages.map(([path]) => path);
}

export const sitemap = () => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${SITE}/</loc></url>
  <url><loc>${SITE}/privacy/</loc></url>
  <url><loc>${SITE}/terms/</loc></url>
  <url><loc>${SITE}/blog/</loc></url>
${posts.map((post) => `  <url><loc>${SITE}${where(post)}</loc><lastmod>${post.updated ?? post.date}</lastmod></url>`).join('\n')}
</urlset>
`;
