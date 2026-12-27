// Client-side Lunr.js search logic
// Loads the generated PagesIndex.json and performs searches as the user types.

(function () {
  const searchInput = document.getElementById("search");
  const resultsEl = document.getElementById("results");
  const clearBtn = document.getElementById("clear-search");
  if (!searchInput) return; // Not on the search page

  searchInput.value = new URLSearchParams(location.search).get("q") || "";
  if (searchInput.value) resultsEl.textContent = "جارٍ البحث…";
  let lunrIndex;
  let pagesIndex;
  // Debounce timer id for the input handler
  let searchDebounce;
  const DEBOUNCE_DELAY = 300; // Restored standard debounce delay

  // Fetch the index and initialise lunr
  fetch("/js/lunr/PagesIndex.json")
    .then((response) => response.json())
    .then((index) => {
      pagesIndex = index;
      lunrIndex = lunr(function () {
        // Disable default stemmer & stop word filter to better support Arabic
        this.pipeline.reset();
        this.searchPipeline.reset();

        this.field("title", { boost: 10 });
        this.field("tags", { boost: 5 });
        this.field("content");
        this.ref("href");

        pagesIndex.forEach(function (doc) {
          // Strip diacritics from title/tags/content before adding
          const processed = {
            ...doc,
            title: stripDiacritics(doc.title),
            tags: Array.isArray(doc.tags) ? doc.tags.map(stripDiacritics) : [],
            content: stripDiacritics(doc.content),
          };
          this.add(processed);
        }, this);

        // Custom tokenizer separator to split on Arabic punctuation as well
        lunr.tokenizer.separator = /[\s،؛\-\.]+/;
      });
      searchInput.dispatchEvent(new Event("input"));
    })
    .catch((err) => {
      resultsEl.textContent = "تعذّر تحميل البحث. أعد المحاولة لاحقًا.";
      console.error("Unable to load Lunr index:", err);
    });

  // Utility to strip Arabic diacritics
  function stripDiacritics(str) {
    return str.replace(/[\u0610-\u061A\u064B-\u065F\u06D6-\u06ED]/g, "");
  }

  function performSearch(term) {
    // Strip diacritics from user query
    const raw = stripDiacritics(term);
    const tokens = raw.split(/[\s،؛]+/).filter(Boolean);
    // Require each token to appear (+) and allow prefix match (*)
    if (!tokens.length) return [];
    const results = lunrIndex.query(query => {
      tokens.forEach(token => query.term(token.toLowerCase(), {
        presence: lunr.Query.presence.REQUIRED,
        wildcard: lunr.Query.wildcard.TRAILING
      }));
    });
    let pages = results.map((res) => pagesIndex.find((page) => page.href === res.ref));

    // If the query contains multiple words, further narrow results to those containing the exact phrase
    if (tokens.length > 1) {
      const phrase = raw.toLowerCase();
      pages = pages.filter((page) => {
        const haystack = stripDiacritics(
          `${page.title} ${Array.isArray(page.tags) ? page.tags.join(" ") : ""} ${page.content}`
        ).toLowerCase();
        return haystack.includes(phrase);
      });
    }

    return pages;
  }

  function displayResults(results) {
    resultsEl.innerHTML = "";

    if (clearBtn) {
      clearBtn.style.display = "block";
    }

    if (!results.length) {
      const msg = document.createElement("p");
      msg.textContent = "لا توجد نتائج";
      resultsEl.appendChild(msg);
      return;
    }

    const summary = document.createElement("h2");
    summary.className = "chapter";
    summary.textContent = "نتائج البحث (" + results.length.toLocaleString("ar-EG") + ")";
    resultsEl.appendChild(summary);

    // Determine search tokens once (based on current input value)
    const rawInputStripped = stripDiacritics(searchInput.value.trim());
    const tokens = rawInputStripped.split(/[\s،؛]+/).filter(Boolean);

    // For highlighting: if the query is multi-word, highlight only the full phrase
    const highlightPatterns = tokens.length > 1 ? [searchInput.value.trim()] : tokens;

    // Helper: build snippet around first occurrence of any token
    function buildSnippet(text, tokens, maxLen = 120, context = 40) {
      if (!text) return "";

      const stripped = stripDiacritics(text).toLowerCase();

      // 1) Try to locate the full query phrase when it contains multiple words
      const fullPhrase = tokens.length > 1 ? tokens.join(" ") : null;
      let idx = fullPhrase ? stripped.indexOf(fullPhrase.toLowerCase()) : -1;

      // 2) If phrase not found, fall back to first individual token match
      if (idx === -1) {
        for (const t of tokens) {
          const i = stripped.indexOf(t.toLowerCase());
          if (i !== -1 && (idx === -1 || i < idx)) {
            idx = i;
          }
        }
      }

      // If still no match, fallback to start of text
      if (idx === -1) {
        return text.slice(0, maxLen) + (text.length > maxLen ? "…" : "");
      }

      const start = Math.max(0, idx - context);
      const end = Math.min(text.length, start + maxLen);
      let snippet = text.slice(start, end);

      if (start > 0) snippet = "…" + snippet;
      if (end < text.length) snippet = snippet + "…";

      return snippet;
    }

    // Helper: highlight tokens within HTML string using <mark>
    function highlight(text, patterns) {
      patterns.forEach((t) => {
        if (!t) return;
        const escaped = t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const regex = new RegExp(`(${escaped})`, "gi");
        text = text.replace(regex, '<mark>$1</mark>');
      });
      return text;
    }

    results.forEach((page) => {
      const card = document.createElement("a");
      card.href = page.href;
      card.className = "result-card";

      const audio = page.href.startsWith("/الصوتيات/");
      const section = document.createElement("div");
      section.className = "entry-info";
      if (audio) {
        section.textContent = page.href.split("/").filter(Boolean).slice(0, -1).join(" · ").replaceAll("-", " ");
      } else if (page.href.startsWith("/fatawa/")) {
        section.textContent = page.tags?.at(-1) || "الفتاوى";
      }
      if (section.textContent) card.appendChild(section);

      const heading = document.createElement("h3");
      heading.innerHTML = highlight(page.title, highlightPatterns);
      card.appendChild(heading);
      if (!audio && page.content && page.content !== page.title) {
        const excerpt = document.createElement("p");
        const text = page.content.startsWith(page.title + " ") ? page.content.slice(page.title.length + 1) : page.content;
        excerpt.innerHTML = highlight(buildSnippet(text, tokens), highlightPatterns);
        card.appendChild(excerpt);
      }
      resultsEl.appendChild(card);
    });
  }

  // Debounced input handler – performs the search only after the user has stopped
  // typing for `DEBOUNCE_DELAY` ms. This avoids expensive Lunr queries on every
  // single keystroke while still providing an instant-search experience.

  searchInput.addEventListener("input", (e) => {
    const term = e.target.value.trim();

    // Immediately toggle the clear-button visibility so UI feels responsive
    if (clearBtn) {
      clearBtn.style.display = term.length ? "block" : "none";
    }

    // Clear any pending search triggered by earlier keystrokes
    clearTimeout(searchDebounce);

    // If the query is too short or index is not ready, just clear results.
    if (!lunrIndex || term.length < 2) {
      resultsEl.innerHTML = "";
      return;
    }

    // Schedule the actual search after the debounce delay
    searchDebounce = setTimeout(() => {
      const results = performSearch(term);
      displayResults(results);
    }, DEBOUNCE_DELAY);
  });

  // Clear helper
  function clearSearch() {
    searchInput.value = "";
    resultsEl.innerHTML = "";
    if (clearBtn) clearBtn.style.display = "none";
    clearTimeout(searchDebounce);
    searchInput.focus();
  }

  // Clear button click
  if (clearBtn) {
    clearBtn.addEventListener("click", clearSearch);
  }

  // ESC key handling
  searchInput.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      clearSearch();
      clearTimeout(searchDebounce);
    }
  });
})();