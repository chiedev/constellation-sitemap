# Constellation Sitemap ✨

An interactive, force-directed visual XML sitemap explorer built with **zero external dependencies** using pure Vanilla JavaScript and HTML5 `<canvas>`.

Instead of scanning static, text-heavy lists, **Constellation Sitemap** maps a website's URL structure (`Home` → `Section` → `Page`) into an interactive starlight node graph where users can zoom, pan, drag nodes, and explore connections visually.

## Live Demo
👉 **[View Live Concept on GitHub Pages](https://chiedev.github.io/constellation-sitemap)**

---

## Features
- **Live Domain & Sitemap Mapping:** Enter any public domain (`example.com`, `https://example.com`) or direct XML sitemap URL (`example.com`, `example.com`).
- **Smart Sitemap Discovery:** Automatically checks `robots.txt` and common sitemap paths (`/sitemap.xml`, `/sitemap_index.xml`, `/wp-sitemap.xml`) with bounded streaming so large sitemaps never freeze the browser.
- **Raw XML Fallback:** Includes a **Paste XML** drawer to render sitemaps from local environments or CORS-restricted domains.
- **Zero Dependencies:** Custom spring-and-repulsion force simulation written in lightweight vanilla JS with automatic cooling (`alpha`) so nodes settle smoothly into place.
- **Accessible Theme Switcher:** Supports `Auto` (matches OS preference), `Light`, and `Dark` modes with WCAG-friendly contrast and keyboard navigation.
- **Desktop & Mobile Controls:** Scroll or pinch to zoom, drag individual nodes, pan across the canvas, and click/tap any node to open the page in a new tab.

---

## Project Structure
```text
constellation-sitemap-web/
├── index.html          # Semantic HTML5 markup, OpenGraph/Twitter meta tags, JSON-LD & CSP
├── robots.txt          # Search engine crawling rules
├── sitemap.xml         # XML sitemap for the web app
├── README.md           # Project documentation
└── assets/
    ├── css/
    │   └── style.css   # Responsive Obsidian & Nebula design system (Light / Dark / Auto)
    └── js/
        └── app.js      # URL sanitizer, bounded XML fetcher, and HTML5 Canvas physics engine
