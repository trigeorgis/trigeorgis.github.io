(function () {
  // Theme toggle (Gallery Paper <-> Darkroom)
  const root = document.documentElement;
  const toggleBtn = document.getElementById("themeToggle");
  const themeLabel = toggleBtn ? toggleBtn.querySelector(".theme-label") : null;

  function applyTheme(theme) {
    root.setAttribute("data-theme", theme);
    try {
      localStorage.setItem("gt-theme", theme);
    } catch {}
    if (themeLabel) {
      themeLabel.textContent = theme === "dark" ? "Gallery" : "Darkroom";
    }
  }

  let savedTheme = "light";
  try {
    const stored = localStorage.getItem("gt-theme");
    if (stored === "dark" || stored === "light") savedTheme = stored;
  } catch {}
  applyTheme(savedTheme);

  if (toggleBtn) {
    toggleBtn.addEventListener("click", () => {
      const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      applyTheme(next);
    });
  }

  // Publications Index
  const pubs = Array.isArray(window.PUBLICATIONS) ? window.PUBLICATIONS : [];
  const pubList = document.getElementById("pubList");
  const searchInput = document.getElementById("pubSearch");
  const filterBtns = document.querySelectorAll(".filter-btn");

  let activeFilter = "all";
  let query = "";
  const openBib = new Set();

  // Populate counts
  const setText = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = String(val);
  };
  setText("countAll", pubs.length);
  setText("countJournal", pubs.filter((p) => p.kind === "journal").length);
  setText("countConf", pubs.filter((p) => p.kind === "conference").length);
  setText("countCode", pubs.filter((p) => p.links && p.links.code).length);

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function highlightAuthor(authors) {
    return escapeHtml(authors).replace(
      /(G\.\s*Trigeorgis\*?)/g,
      '<span class="me">$1</span>'
    );
  }

  function renderPublications() {
    if (!pubList) return;
    const q = query.trim().toLowerCase();

    const filtered = pubs.filter((p) => {
      if (activeFilter === "journal" && p.kind !== "journal") return false;
      if (activeFilter === "conference" && p.kind !== "conference") return false;
      if (activeFilter === "code" && !(p.links && p.links.code)) return false;
      if (!q) return true;
      const hay = `${p.title} ${p.authors} ${p.venue} ${p.venueShort} ${p.year} ${p.note || ""}`.toLowerCase();
      return hay.includes(q);
    });

    if (filtered.length === 0) {
      pubList.innerHTML = `<li class="pub-empty">No publications match ‘${escapeHtml(query)}’.</li>`;
      return;
    }

    pubList.innerHTML = filtered
      .map((p, idx) => {
        const num = String(idx + 1).padStart(2, "0");
        const isOpen = openBib.has(p.id);
        const links = p.links || {};

        const actionButtons = [
          links.pdf
            ? `<a class="pub-link" href="${escapeHtml(links.pdf)}" target="_blank" rel="noopener">PDF ↗</a>`
            : "",
          links.supp
            ? `<a class="pub-link" href="${escapeHtml(links.supp)}" target="_blank" rel="noopener">Supp ↗</a>`
            : "",
          links.code
            ? `<a class="pub-link" href="${escapeHtml(links.code)}" target="_blank" rel="noopener">Code ↗</a>`
            : "",
          `<button class="pub-link ${isOpen ? "is-open" : ""}" type="button" data-bib="${escapeHtml(p.id)}">BibTeX</button>`,
        ]
          .filter(Boolean)
          .join("");

        const noteHtml = p.note
          ? `<div class="pub-note ${p.award ? "" : "is-plain"}">${p.award ? "★ " : ""}${escapeHtml(p.note)}</div>`
          : "";

        const bibHtml = isOpen
          ? `<div class="pub-bib">
               <button class="copy-bib" type="button" data-copy="${escapeHtml(p.id)}">Copy</button>
               <pre>${escapeHtml(p.bibtex)}</pre>
             </div>`
          : "";

        return `
          <li class="pub-item">
            <span class="pub-idx">${num}</span>
            <div class="pub-venue-col">
              <span class="pub-year">${p.year}</span>
              <span class="pub-badge ${p.kind === "journal" ? "is-journal" : ""}">${escapeHtml(p.venueShort)}</span>
            </div>
            <div class="pub-main">
              <h3 class="pub-title">${escapeHtml(p.title)}</h3>
              <p class="pub-authors">${highlightAuthor(p.authors)}</p>
              <p class="pub-venue-full">${escapeHtml(p.venue)}</p>
              ${noteHtml}
            </div>
            <div class="pub-actions">${actionButtons}</div>
            ${bibHtml}
          </li>
        `;
      })
      .join("");
  }

  filterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      filterBtns.forEach((b) => {
        b.classList.remove("is-active");
        b.setAttribute("aria-selected", "false");
      });
      btn.classList.add("is-active");
      btn.setAttribute("aria-selected", "true");
      activeFilter = btn.dataset.filter || "all";
      renderPublications();
    });
  });

  if (searchInput) {
    searchInput.addEventListener("input", (e) => {
      query = e.target.value;
      renderPublications();
    });
  }

  if (pubList) {
    pubList.addEventListener("click", (e) => {
      const bibBtn = e.target.closest("[data-bib]");
      if (bibBtn) {
        const id = bibBtn.dataset.bib;
        if (openBib.has(id)) openBib.delete(id);
        else openBib.add(id);
        renderPublications();
        return;
      }

      const copyBtn = e.target.closest("[data-copy]");
      if (copyBtn) {
        const id = copyBtn.dataset.copy;
        const pub = pubs.find((p) => p.id === id);
        if (pub && navigator.clipboard) {
          navigator.clipboard.writeText(pub.bibtex).then(() => {
            copyBtn.textContent = "Copied ✓";
            setTimeout(() => {
              copyBtn.textContent = "Copy";
            }, 1400);
          });
        }
      }
    });
  }

  renderPublications();

  // Scroll spy for nav
  const navLinks = Array.from(document.querySelectorAll(".site-nav a"));
  const sections = navLinks
    .map((a) => document.querySelector(a.getAttribute("href")))
    .filter(Boolean);

  if ("IntersectionObserver" in window && sections.length) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const id = "#" + entry.target.id;
          navLinks.forEach((a) => {
            a.classList.toggle("is-current", a.getAttribute("href") === id);
          });
        });
      },
      { rootMargin: "-30% 0px -60% 0px" }
    );
    sections.forEach((s) => observer.observe(s));
  }
})();
