# Constellation Sitemap ✨

An interactive, force-directed visual XML sitemap explorer inspired by Obsidian’s graph view—built with **zero external dependencies** using pure Vanilla JavaScript and HTML5 `<canvas>`.

Instead of scanning raw `<loc>` tags or firing up heavy desktop SEO crawlers, **Constellation Sitemap** maps a website's URL structure (`Home` → `Section` → `Page`) into an interactive starlight node graph where you can zoom, pan, drag nodes, and inspect hierarchy depth visually.

## Live Demo
👉 **[View Live Concept on GitHub Pages](https://chiedev.github.io/constellation-sitemap)**

---

## Features
- **Dual Input Modes (`Fetch by URL` & `Paste Raw XML`):** Enter any public domain (`example.com`, `https://example.com`) or direct sitemap link (`https://example.com`), or switch tabs to paste raw XML directly with a 1-click **Load Sample XML** template.
- **Smart Sitemap Discovery:** Automatically checks `robots.txt` for `Sitemap:` directives and tests common paths (`/sitemap.xml`, `/sitemap_index.xml`, `/wp-sitemap.xml`).
- **Edge CORS Proxy & Performance Guardrails:** Uses a locked-down Cloudflare Worker proxy with a `180 KB` stream cap and `200`-node limit so large sitemap indexes never freeze the main thread.
- **Zero Dependencies:** Custom spring-and-repulsion force simulation written in lightweight vanilla JS with an `alpha` cooling factor so nodes settle calmly into place.
- **Accessible Theme Switcher:** Supports `Auto` (matches OS preference), `Light`, and `Dark` modes with WCAG-friendly contrast and keyboard navigation.
- **Desktop & Mobile Controls:** Scroll or pinch to zoom, drag individual nodes, pan across the canvas, hover/tap to highlight connected paths, or click any node to open the page in a new tab.

---

## Project Structure
```text
constellation-sitemap/
├── README.md               # Project documentation
├── LICENSE                 # Open-source license
└── docs/                   # GitHub Pages publishing root
    ├── index.html          # Semantic HTML5, OpenGraph/Twitter meta tags, JSON-LD & CSP
    ├── robots.txt          # Search engine crawling rules
    ├── sitemap.xml         # XML sitemap for the web app
    └── assets/
        ├── css/
        │   └── style.css   # Responsive Obsidian & Nebula design system (Light / Dark / Auto)
        └── js/
            └── app.js      # URL sanitizer, mode switcher, proxy fetcher & Canvas physics
