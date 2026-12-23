document.addEventListener("DOMContentLoaded", function () {
  "use strict";

  const form = document.getElementById("sitemap-form");
  const urlInput = document.getElementById("site-url");
  const generateBtn = document.getElementById("generate-btn");
  const toggleXmlBtn = document.getElementById("toggle-xml-btn");
  const xmlDrawer = document.getElementById("raw-xml-drawer");
  const rawXmlInput = document.getElementById("raw-xml-input");
  const parseXmlBtn = document.getElementById("parse-xml-btn");
  const statusBar = document.getElementById("status-bar");
  const container = document.getElementById("canvas-container");
  const canvas = document.getElementById("constellation-canvas");
  const tooltip = document.getElementById("node-tooltip");
  const themeButtons = document.querySelectorAll(".theme-btn");

  if (!form || !canvas) return;

  const ctx = canvas.getContext("2d");

  // Realistic Astronomical Constellation Palettes (Deep Space Dark & Daylight Sky Light)
   const PALETTES = {
    dark: {
      homeNode: "#f8fafc",      // Crisp Starlight White Core
      homeGlow: "rgba(167, 139, 250, 0.28)", // Soft Nebula Violet Halo
      hubNode: "#a78bfa",       // Luminous Periwinkle-Violet Hub
      pageNode: "#6b7280",      // Subtle Muted Silver-Slate Star
      hoverNode: "#ffffff",     // Bright White Highlight
      lineDefault: "#2a2e3d",   // Deep Space Constellation Line
      lineHighlight: "#a78bfa", // Active Violet Branch
      lineDimmed: "#191c26",    // Dimmed Background Line
      labelDefault: "#d1d5db",  // Soft Off-White Label
      labelHover: "#c4b5fd",    // Active Violet Label
    },
    light: {
      homeNode: "#111827",      // Deep Obsidian Core
      homeGlow: "rgba(109, 40, 217, 0.16)", // Soft Indigo Halo
      hubNode: "#6d28d9",       // Rich Royal Indigo Hub
      pageNode: "#9ca3af",      // Clean Neutral Gray Star
      hoverNode: "#4c1d95",     // Deep Violet Hover
      lineDefault: "#d1d5db",   // Crisp Star-Map Line
      lineHighlight: "#6d28d9", // Active Indigo Branch
      lineDimmed: "#e5e7eb",    // Dimmed Line
      labelDefault: "#374151",  // Dark Slate Label
      labelHover: "#6d28d9",    // Active Indigo Label
    },
  };


  let activeTheme = PALETTES.dark;

  // Accessibility Theme Controller (Auto / Light / Dark)
  function applyTheme(preference) {
    document.documentElement.setAttribute("data-theme", preference);
    localStorage.setItem("cs-theme-pref", preference);

    themeButtons.forEach((btn) => {
      const isSelected = btn.dataset.themeValue === preference;
      btn.setAttribute("aria-checked", isSelected ? "true" : "false");
    });

    const systemPrefersLight = window.matchMedia("(prefers-color-scheme: light)").matches;
    const resolved = preference === "auto" ? (systemPrefersLight ? "light" : "dark") : preference;
    activeTheme = PALETTES[resolved] || PALETTES.dark;
  }

  themeButtons.forEach((btn) => {
    btn.addEventListener("click", () => applyTheme(btn.dataset.themeValue));
  });

  window.matchMedia("(prefers-color-scheme: light)").addEventListener("change", () => {
    const currentPref = document.documentElement.getAttribute("data-theme") || "auto";
    if (currentPref === "auto") applyTheme("auto");
  });

  const savedTheme = localStorage.getItem("cs-theme-pref") || "auto";
  applyTheme(savedTheme);

  const MAX_NODES = 200;
  const MAX_BYTES = 180 * 1024;

  let nodes = [];
  let edges = [];
  let width = 800;
  let height = 660;
  let scale = 1;
  let panX = 400;
  let panY = 330;
  let alpha = 1;
  let draggedNode = null;
  let hoveredNode = null;
  let isPanning = false;
  let panStart = { x: 0, y: 0 };
  let clickStart = { x: 0, y: 0 };
  let initialPinchDist = null;
  let initialScale = 1;
  let activeAbortController = null;

  // 1. Security Helper: Validate HTTP/HTTPS URLs only
  function sanitizeHttpUrl(raw) {
    try {
      const parsed = new URL(raw.trim());
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.href;
      }
    } catch (e) {}
    return null;
  }

  function normalizeUserInputUrl(raw) {
    let trimmed = raw.trim();
    if (!trimmed) return null;
    if (!/^https?:\/\//i.test(trimmed)) {
      trimmed = "https://" + trimmed;
    }
    return sanitizeHttpUrl(trimmed);
  }

  // 2. Bounded Fetch (Streams up to MAX_BYTES and aborts early on huge files)
  async function fetchBoundedText(targetUrl, signal) {
    const encoded = encodeURIComponent(targetUrl);
    const endpoints = [
      targetUrl,
      "https://api.allorigins.win/raw?url=" + encoded,
      "https://corsproxy.io/?url=" + encoded,
      "https://api.codetabs.com/v1/proxy?quest=" + encoded,
    ];

    for (const endpoint of endpoints) {
      if (signal && signal.aborted) return null;

      const reqController = new AbortController();
      const timeoutId = setTimeout(() => reqController.abort(), 6500);
      const onParentAbort = () => reqController.abort();
      if (signal) signal.addEventListener("abort", onParentAbort);

      try {
        const res = await fetch(endpoint, { signal: reqController.signal });
        if (!res.ok || !res.body) {
          clearTimeout(timeoutId);
          continue;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let receivedBytes = 0;
        let text = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          receivedBytes += value.byteLength;
          text += decoder.decode(value, { stream: true });

          if (receivedBytes >= MAX_BYTES) {
            await reader.cancel();
            break;
          }
        }

        clearTimeout(timeoutId);
        if (text && (text.includes("<loc>") || text.toLowerCase().includes("sitemap:"))) {
          return text;
        }
      } catch (e) {
        clearTimeout(timeoutId);
      } finally {
        if (signal) signal.removeEventListener("abort", onParentAbort);
      }
    }
    return null;
  }

  // 3. Extract <loc> URLs safely
  function extractLocsFromText(xmlText) {
    const urls = [];
    const locRegex = /<loc>\s*(?:<!\[CDATA\[)?\s*(https?:\/\/[^<\s\]]+)\s*(?:\]\]>)?\s*<\/loc>/gi;
    let match;
    while ((match = locRegex.exec(xmlText)) !== null) {
      const safe = sanitizeHttpUrl(match[1]);
      if (safe) {
        urls.push(safe);
      }
      if (urls.length >= MAX_NODES) break;
    }
    return Array.from(new Set(urls));
  }

  // 4. Smart Sitemap Discovery
  async function discoverAndExtractUrls(cleanInput, signal) {
    const parsed = new URL(cleanInput);
    const origin = parsed.origin;
    const candidates = [];

    if (/\.xml(\.gz)?$/i.test(cleanInput)) {
      candidates.push(cleanInput);
    } else {
      setStatus("Checking robots.txt for sitemap location...");
      const robotsTxt = await fetchBoundedText(origin + "/robots.txt", signal);
      if (robotsTxt) {
        const sitemapLines = robotsTxt.match(/^Sitemap:\s*(https?:\/\/\S+)/gim);
        if (sitemapLines) {
          sitemapLines.slice(0, 2).forEach((line) => {
            const smUrl = sanitizeHttpUrl(line.replace(/^Sitemap:\s*/i, ""));
            if (smUrl) candidates.push(smUrl);
          });
        }
      }

      candidates.push(
        origin + "/sitemap.xml",
        origin + "/sitemap_index.xml",
        origin + "/wp-sitemap.xml"
      );
    }

    const uniqueCandidates = Array.from(new Set(candidates));

    for (const candidate of uniqueCandidates) {
      if (signal.aborted) return null;
      setStatus("Fetching " + candidate + "...");
      const xmlText = await fetchBoundedText(candidate, signal);
      if (!xmlText) continue;

      const locs = extractLocsFromText(xmlText);
      if (locs.length === 0) continue;

      if (xmlText.includes("<sitemapindex")) {
        setStatus("Found sitemap index — sampling first sub-sitemap...");
        const subXml = await fetchBoundedText(locs[0], signal);
        if (subXml) {
          const subLocs = extractLocsFromText(subXml);
          if (subLocs.length > 0) {
            return { urls: subLocs, source: locs[0] };
          }
        }
      }

      return { urls: locs, source: candidate };
    }

    return null;
  }

  // 5. Build Graph Nodes & Edges
  function buildGraph(homeUrl, homeLabel, urls) {
    const nodesMap = new Map();
    const links = [];

    function addNode(id, label, url, depth) {
      if (!nodesMap.has(id)) {
        nodesMap.set(id, {
          id,
          label,
          url,
          depth,
          x: id === "/" ? 0 : (Math.random() - 0.5) * 240,
          y: id === "/" ? 0 : (Math.random() - 0.5) * 240,
          vx: 0,
          vy: 0,
          childrenCount: 0,
        });
      } else if (url) {
        nodesMap.get(id).url = url;
      }
    }

    addNode("/", homeLabel, homeUrl, 0);

    urls.forEach((fullUrl) => {
      try {
        const path = new URL(fullUrl).pathname.replace(/\/$/, "") || "/";
        if (path === "/") return;

        const parts = path.split("/").filter(Boolean);
        let currentPath = "";
        let parentPath = "/";

        parts.forEach((part, idx) => {
          currentPath += "/" + part;
          const isLast = idx === parts.length - 1;
          const label = decodeURIComponent(part)
            .replace(/-/g, " ")
            .replace(/\b\w/g, (c) => c.toUpperCase());

          addNode(currentPath, label, isLast ? fullUrl : null, idx + 1);

          if (!links.some((l) => l.source === parentPath && l.target === currentPath)) {
            links.push({ source: parentPath, target: currentPath });
            nodesMap.get(parentPath).childrenCount++;
          }
          parentPath = currentPath;
        });
      } catch (e) {}
    });

    nodes = Array.from(nodesMap.values());
    const nodeById = new Map(nodes.map((n) => [n.id, n]));
    edges = links.map((l) => ({
      source: nodeById.get(l.source),
      target: nodeById.get(l.target),
    }));

    alpha = 1;
    scale = width < 600 ? 0.75 : 1;
    panX = width / 2;
    panY = height / 2;
    hoveredNode = null;
    draggedNode = null;
  }

  function setStatus(message, type = "") {
    statusBar.className = "status-bar" + (type ? " " + type : "");
    statusBar.textContent = message;
  }

  // 6. Form & Drawer Event Listeners
  toggleXmlBtn.addEventListener("click", () => {
    const isHidden = xmlDrawer.hasAttribute("hidden");
    if (isHidden) {
      xmlDrawer.removeAttribute("hidden");
      toggleXmlBtn.setAttribute("aria-expanded", "true");
    } else {
      xmlDrawer.setAttribute("hidden", "");
      toggleXmlBtn.setAttribute("aria-expanded", "false");
    }
  });

  parseXmlBtn.addEventListener("click", () => {
    const rawXml = rawXmlInput.value.trim();
    if (!rawXml) {
      setStatus("Please paste valid XML sitemap content first.", "is-error");
      return;
    }

    const urls = extractLocsFromText(rawXml);
    if (urls.length === 0) {
      setStatus("No valid <loc> URLs found in the pasted XML.", "is-error");
      return;
    }

    const firstOrigin = new URL(urls[0]).origin;
    const hostLabel = new URL(urls[0]).hostname;
    buildGraph(firstOrigin + "/", hostLabel, urls);
    setStatus(`Rendered ${urls.length} URLs from pasted XML.`, "is-success");
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    if (activeAbortController) {
      activeAbortController.abort();
      activeAbortController = null;
      generateBtn.textContent = "Generate";
      setStatus("Request cancelled.", "is-error");
      return;
    }

    const cleanInput = normalizeUserInputUrl(urlInput.value);
    if (!cleanInput) {
      setStatus("Please enter a valid http:// or https:// website URL.", "is-error");
      return;
    }

    activeAbortController = new AbortController();
    generateBtn.textContent = "Cancel";

    try {
      const parsed = new URL(cleanInput);
      const result = await discoverAndExtractUrls(cleanInput, activeAbortController.signal);

      if (!activeAbortController || activeAbortController.signal.aborted) return;

      if (!result || result.urls.length === 0) {
        throw new Error(
          "Could not fetch a public sitemap for this domain (CORS or bot protection blocked). Try 'Paste XML' instead."
        );
      }

      buildGraph(parsed.origin + "/", parsed.hostname, result.urls);
      setStatus(`Mapped ${result.urls.length} URLs from ${result.source}`, "is-success");
    } catch (err) {
      if (err.name !== "AbortError") {
        setStatus(err.message, "is-error");
      }
    } finally {
      activeAbortController = null;
      generateBtn.textContent = "Generate";
    }
  });

  // 7. Responsive Canvas Setup & Interactions
  function resize() {
    width = container.clientWidth || 800;
    height = container.clientHeight || 660;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener("resize", resize);
  resize();

  function screenToWorld(sx, sy) {
    return { x: (sx - panX) / scale, y: (sy - panY) / scale };
  }

  function getNodeAt(wx, wy, pad = 6) {
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i];
      const r = n.id === "/" ? 11 : n.childrenCount > 0 ? 7.5 : 5.5;
      if (Math.hypot(wx - n.x, wy - n.y) <= r + pad) return n;
    }
    return null;
  }

  function showTooltip(node, sx, sy) {
    if (!node) {
      tooltip.style.opacity = "0";
      return;
    }
    tooltip.style.opacity = "1";
    tooltip.style.left = Math.min(sx + 14, width - 180) + "px";
    tooltip.style.top = Math.max(sy - 28, 10) + "px";
    tooltip.textContent = node.label + (node.url ? " ↗" : "");
  }

  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    scale = Math.min(Math.max(0.3, scale * (e.deltaY < 0 ? 1.1 : 0.9)), 3);
  }, { passive: false });

  canvas.addEventListener("mousedown", (e) => {
    const rect = canvas.getBoundingClientRect();
    const w = screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
    clickStart = { x: e.clientX, y: e.clientY };
    const hit = getNodeAt(w.x, w.y, 6);
    if (hit) {
      draggedNode = hit;
      alpha = 0.35;
    } else {
      isPanning = true;
      panStart = { x: e.clientX - panX, y: e.clientY - panY };
    }
  });

  window.addEventListener("mousemove", (e) => {
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const w = screenToWorld(sx, sy);

    if (draggedNode) {
      draggedNode.x = w.x;
      draggedNode.y = w.y;
      draggedNode.vx = 0;
      draggedNode.vy = 0;
    } else if (isPanning) {
      panX = e.clientX - panStart.x;
      panY = e.clientY - panStart.y;
    }

    hoveredNode = getNodeAt(w.x, w.y, 6);
    canvas.style.cursor = hoveredNode ? "pointer" : isPanning ? "grabbing" : "grab";
    showTooltip(hoveredNode, sx, sy);
  });

  window.addEventListener("mouseup", (e) => {
    if (draggedNode && draggedNode.url && Math.hypot(e.clientX - clickStart.x, e.clientY - clickStart.y) < 5) {
      const safeTarget = sanitizeHttpUrl(draggedNode.url);
      if (safeTarget) window.open(safeTarget, "_blank", "noopener,noreferrer");
    }
    draggedNode = null;
    isPanning = false;
  });

  canvas.addEventListener("touchstart", (e) => {
    if (e.touches.length === 1) {
      const t = e.touches[0];
      const rect = canvas.getBoundingClientRect();
      const sx = t.clientX - rect.left;
      const sy = t.clientY - rect.top;
      const w = screenToWorld(sx, sy);
      clickStart = { x: t.clientX, y: t.clientY };
      const hit = getNodeAt(w.x, w.y, 14);
      if (hit) {
        draggedNode = hit;
        hoveredNode = hit;
        alpha = 0.35;
        showTooltip(hit, sx, sy);
      } else {
        isPanning = true;
        hoveredNode = null;
        showTooltip(null);
        panStart = { x: t.clientX - panX, y: t.clientY - panY };
      }
    } else if (e.touches.length === 2) {
      draggedNode = null;
      isPanning = false;
      initialPinchDist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      initialScale = scale;
    }
  }, { passive: false });

  canvas.addEventListener("touchmove", (e) => {
    e.preventDefault();
    if (e.touches.length === 1) {
      const t = e.touches[0];
      const rect = canvas.getBoundingClientRect();
      const sx = t.clientX - rect.left;
      const sy = t.clientY - rect.top;
      const w = screenToWorld(sx, sy);
      if (draggedNode) {
        draggedNode.x = w.x;
        draggedNode.y = w.y;
        draggedNode.vx = 0;
        draggedNode.vy = 0;
        showTooltip(draggedNode, sx, sy);
      } else if (isPanning) {
        panX = t.clientX - panStart.x;
        panY = t.clientY - panStart.y;
      }
    } else if (e.touches.length === 2 && initialPinchDist) {
      const currentDist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      scale = Math.min(Math.max(0.3, initialScale * (currentDist / initialPinchDist)), 3);
    }
  }, { passive: false });

  canvas.addEventListener("touchend", (e) => {
    if (draggedNode && e.changedTouches.length === 1) {
      const t = e.changedTouches[0];
      if (draggedNode.url && Math.hypot(t.clientX - clickStart.x, t.clientY - clickStart.y) < 10) {
        const safeTarget = sanitizeHttpUrl(draggedNode.url);
        if (safeTarget) window.open(safeTarget, "_blank", "noopener,noreferrer");
      }
    }
    draggedNode = null;
    isPanning = false;
    initialPinchDist = null;
  });

  // 8. Stabilized Physics & Render Loop
  function animate() {
    if (alpha > 0.005 || draggedNode) {
      if (!draggedNode) {
        alpha *= 0.96;
      }

      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i], b = nodes[j];
          const dx = b.x - a.x, dy = b.y - a.y;
          const dist = Math.max(Math.sqrt(dx * dx + dy * dy), 18);
          const force = (900 / (dist * dist)) * alpha;
          const fx = (dx / dist) * force, fy = (dy / dist) * force;
          a.vx -= fx; a.vy -= fy;
          b.vx += fx; b.vy += fy;
        }
      }

      edges.forEach((e) => {
        const dx = e.target.x - e.source.x;
        const dy = e.target.y - e.source.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const diff = (dist - 85) * 0.05 * alpha;
        const fx = (dx / dist) * diff, fy = (dy / dist) * diff;
        e.source.vx += fx; e.source.vy += fy;
        e.target.vx -= fx; e.target.vy -= fy;
      });

      nodes.forEach((n) => {
        if (n.id === "/" && n !== draggedNode) {
          n.x = 0;
          n.y = 0;
          n.vx = 0;
          n.vy = 0;
          return;
        }
        if (n === draggedNode) return;

        n.vx += -n.x * 0.006 * alpha;
        n.vy += -n.y * 0.006 * alpha;
        n.vx *= 0.72;
        n.vy *= 0.72;
        n.x += n.vx;
        n.y += n.vy;
      });
    }

    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.translate(panX, panY);
    ctx.scale(scale, scale);

    edges.forEach((e) => {
      const isHighlighted = hoveredNode && (e.source === hoveredNode || e.target === hoveredNode);
      ctx.beginPath();
      ctx.moveTo(e.source.x, e.source.y);
      ctx.lineTo(e.target.x, e.target.y);
      ctx.strokeStyle = isHighlighted
        ? activeTheme.lineHighlight
        : hoveredNode
        ? activeTheme.lineDimmed
        : activeTheme.lineDefault;
      ctx.lineWidth = isHighlighted ? 2.2 : 1.2;
      ctx.stroke();
    });

    nodes.forEach((n) => {
      const isHovered = n === hoveredNode;
      const isHub = n.childrenCount > 0;
      const baseR = n.id === "/" ? 10 : isHub ? 7 : 5;
      const r = isHovered ? baseR + 3 : baseR;

      // Subtle starlight halo around the central Home star
      if (n.id === "/") {
        ctx.beginPath();
        ctx.arc(n.x, n.y, r + 6, 0, Math.PI * 2);
        ctx.fillStyle = activeTheme.homeGlow;
        ctx.fill();
      }

      let color = activeTheme.pageNode;
      if (n.id === "/") color = activeTheme.homeNode;
      else if (isHub) color = activeTheme.hubNode;
      if (isHovered) color = activeTheme.hoverNode;

      ctx.beginPath();
      ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();

      if (n.id === "/" || isHub || isHovered) {
        ctx.font = (n.id === "/" ? "bold 12px" : "11px") + " sans-serif";
        ctx.fillStyle = isHovered ? activeTheme.labelHover : activeTheme.labelDefault;
        ctx.fillText(n.label, n.x + r + 6, n.y + 4);
      }
    });

    ctx.restore();
    requestAnimationFrame(animate);
  }

  // 9. Initial Sample Constellation
  const sampleUrls = [
    "https://example.com",
    "https://example.com",
    "https://example.com",
    "https://example.com",
    "https://example.com",
    "https://example.com",
    "https://example.com",
    "https://example.com",
    "https://example.com",
    "https://example.com",
  ];

  buildGraph("https://example.com", "example.com", sampleUrls);
  animate();
});
