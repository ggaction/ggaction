// Ranking is a pure function of the index and the query, exposed as
// globalThis.ggactionDocsSearch so documentation tests run the same code.
(() => {
  const STOPWORDS = new Set(["how", "do", "i", "the", "a", "an", "can", "my"]);
  // Words a task query carries that name no topic of their own.
  const FILLERS = new Set([
    "make", "chart", "charts", "plot", "graph", "it", "to", "of", "in", "on", "for",
    "please", "want", "this", "is", "be", "with", "into", "from", "me", "its"
  ]);
  // A task word maps to the word the documentation uses for the same request.
  const SYNONYMS = new Map([
    ["bigger", "resize"], ["larger", "resize"], ["smaller", "resize"], ["size", "resize"],
    ["enlarge", "resize"], ["shrink", "resize"], ["rename", "edit"], ["modify", "edit"],
    ["change", "edit"], ["update", "edit"], ["set", "edit"], ["reorder", "order"],
    ["sort", "order"], ["arrange", "order"], ["kind", "type"], ["colour", "color"],
    ["delete", "remove"], ["hide", "remove"], ["drop", "remove"],
    ["record", "row"], ["observation", "row"], ["swap", "switch"], ["convert", "switch"]
  ]);
  // Guides, recipes, and tutorials answer a task; references list exact shapes.
  const KIND_WEIGHT = { Guide: 3, Recipe: 3, Tutorial: 2, API: 2, Concept: 1, Action: 1, Reference: 0 };

  function searchable(value) {
    return String(value)
      .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .replace(/\bcolors\b/g, "color")
      .split(" ")
      .filter(token => token && !STOPWORDS.has(token))
      .join(" ");
  }

  function stem(token) {
    if (token.length > 4 && token.endsWith("ies")) return `${token.slice(0, -3)}y`;
    if (token.length > 5 && token.endsWith("ing")) return token.slice(0, -3);
    if (token.length > 4 && token.endsWith("ed") && !token.endsWith("eed")) return token.slice(0, -2);
    if (token.length > 3 && token.endsWith("s") && !/(ss|us|is)$/.test(token)) return token.slice(0, -1);
    return token;
  }

  function term(token) {
    const stemmed = stem(token);
    return SYNONYMS.get(token) ?? SYNONYMS.get(stemmed) ?? stemmed;
  }

  // The topic words of a text: stemmed, synonyms folded, filler removed.
  function terms(value) {
    return searchable(value).split(" ").filter(token => token && !FILLERS.has(token)).map(term);
  }

  // A documented message template: its literal parts, in order, with each
  // placeholder (<id>, <action>, …) standing for any words.
  function messageParts(message) {
    return message.split(/<[^>]*>|…|\.\.\./).map(searchable).filter(Boolean);
  }

  // How well a pasted message matches one documented template: Infinity when
  // the message contains the template (each placeholder standing for any words,
  // followed by any recovery sentence; a template of two literal words only when
  // the query is a sentence, as a thrown message is), otherwise the longest run of words
  // the two share, or the share of the query's words in the template when
  // only part of a message was pasted.
  function messageFit(parts, query, queryTokens, sentence) {
    const literal = parts.join(" ").split(" ");
    if (literal.length >= 3 || (sentence && literal.length === 2)) {
      const padded = ` ${query} `;
      let from = 0;
      const contained = parts.every(part => {
        const at = padded.indexOf(` ${part} `, from);
        if (at === -1) return false;
        from = at + part.length + 1;
        return true;
      });
      if (contained) return Infinity;
    }
    let longest = 0;
    for (const part of parts) {
      const words = part.split(" ");
      for (let start = 0; start < queryTokens.length; start += 1) {
        for (let at = 0; at < words.length; at += 1) {
          let run = 0;
          while (queryTokens[start + run] !== undefined && queryTokens[start + run] === words[at + run]) run += 1;
          if (run > longest) longest = run;
        }
      }
    }
    const words = new Set(literal);
    const share = queryTokens.length >= 3 &&
      queryTokens.filter(token => words.has(token)).length >= queryTokens.length * 0.75;
    return share ? Math.max(longest, 3) : longest;
  }

  // Text shaped like a thrown message: a sentence of five or more words, or
  // words that quote a name.
  function messageShaped(raw) {
    const text = String(raw).trim();
    const words = text.split(/\s+/).length;
    return (words >= 5 && /[.:!)]$/.test(text)) || (words >= 2 && /"[^"]+"/.test(text));
  }

  // What a query is compared with, computed once per index entry.
  const preparedSections = new WeakMap();
  function prepared(section) {
    let entry = preparedSections.get(section);
    if (entry) return entry;
    const pageTitle = searchable(section.pageTitle);
    const sectionTitle = searchable(section.sectionTitle ?? "");
    const keywordValues = section.keywords.map(searchable);
    const combined = `${sectionTitle} ${pageTitle} ${keywordValues.join(" ")} ${searchable(section.summary)}`;
    entry = {
      pageTitle,
      sectionTitle,
      keywordValues,
      compactKeywordValues: keywordValues.map(value => value.replaceAll(" ", "")),
      combined,
      compact: combined.replaceAll(" ", ""),
      combinedTerms: new Set(terms(combined)),
      titleTerms: new Set(terms(section.sectionTitle ?? section.pageTitle)),
      aliasTexts: (section.taskAliases ?? []).map(searchable),
      aliasKeys: (section.taskAliases ?? []).map(alias => new Set(terms(alias))),
      messageParts: (section.messages ?? []).map(messageParts),
      reasonTexts: (section.reasons ?? []).map(searchable)
    };
    preparedSections.set(section, entry);
    return entry;
  }

  // A task phrase answers a query that states the same request: the same
  // topic words, or two or more of them all within the phrase.
  function aliasCovers(alias, query) {
    if (query.size === 0) return false;
    const within = [...query].every(token => alias.has(token));
    return within && (query.size >= 2 || alias.size === 1);
  }

  function rank(sections, raw, { limit = 8, perPage = 3 } = {}) {
    const query = searchable(raw);
    if (query.length < 2) return [];
    const queryCompact = query.replaceAll(" ", "");
    const queryTokens = query.split(" ");
    const queryTerms = terms(raw);
    const querySet = new Set(queryTerms);
    const pasted = messageShaped(raw);
    const sentence = /[.!]$/.test(String(raw).trim());
    const ranked = sections
      .map(section => {
        const {
          pageTitle, sectionTitle, keywordValues, compactKeywordValues, combined, compact,
          combinedTerms, titleTerms, aliasKeys, aliasTexts, messageParts: templates, reasonTexts
        } = prepared(section);
        const sameTopic = querySet.size >= 2 && titleTerms.size === querySet.size &&
          [...querySet].every(token => titleTerms.has(token));
        const allTokens = queryTokens.every(token => combined.includes(token)) ||
          (queryTerms.length > 0 && queryTerms.every(token => combinedTerms.has(token)));
        const aliasMatch = aliasTexts.includes(query) || aliasKeys.some(alias => aliasCovers(alias, querySet));
        // A pasted message goes to the error table whose template fits it
        // best; any message-shaped text reaches an error table.
        const messageRun = templates.reduce((best, parts) => Math.max(best, messageFit(parts, query, queryTokens, sentence)), 0);
        const messageMatch = messageRun >= 3 || (pasted && templates.length > 0);
        // A heading about exactly the query's topic outranks a task phrase.
        const score = section.actionName?.toLowerCase() === queryCompact
          ? 100
          : sameTopic ? 21
          : aliasMatch ? 20
          : messageMatch || reasonTexts.includes(query) ? 15
          : sectionTitle === query || sectionTitle.replaceAll(" ", "") === queryCompact
          ? 12
          : pageTitle === query || pageTitle.replaceAll(" ", "") === queryCompact
            ? 11
            : keywordValues.includes(query) || compactKeywordValues.includes(queryCompact)
              ? 10
              : sectionTitle.includes(query) || sectionTitle.replaceAll(" ", "").includes(queryCompact)
                ? 9
                : pageTitle.includes(query) || pageTitle.replaceAll(" ", "").includes(queryCompact)
                  ? 8
                  : keywordValues.some(value => value.includes(query)) ||
                      compactKeywordValues.some(value => value.includes(queryCompact))
                    ? 7
                    : allTokens || compact.includes(queryCompact)
                      ? 2
                      : 0;
        // Among equal scores: the share of the task's words in the heading,
        // then a page that answers a task over a reference listing.
        const titleShare = queryTerms.length
          ? queryTerms.filter(token => titleTerms.has(token)).length / queryTerms.length
          : 0;
        const titleMatch = pageTitle.includes(query) || sectionTitle.includes(query);
        return {
          ...section, score, titleShare, titleMatch, messageRun, kindWeight: KIND_WEIGHT[section.kind] ?? 0
        };
      })
      .filter(section => section.score > 0)
      .sort((left, right) =>
        right.score - left.score ||
        right.messageRun - left.messageRun ||
        Number(right.titleMatch) - Number(left.titleMatch) ||
        right.titleShare - left.titleShare ||
        right.kindWeight - left.kindWeight ||
        left.pageTitle.localeCompare(right.pageTitle) ||
        (left.sectionTitle ?? "").localeCompare(right.sectionTitle ?? "")
      );
    const pageCounts = new Map();
    return ranked.filter(section => {
      const pageUrl = section.url.split("#")[0];
      const count = pageCounts.get(pageUrl) ?? 0;
      if (count >= perPage) return false;
      pageCounts.set(pageUrl, count + 1);
      return true;
    }).slice(0, limit);
  }

  globalThis.ggactionDocsSearch = { searchable, terms, rank };
})();

(() => {
  const input = document.querySelector("#docs-search-input");
  const results = document.querySelector("#docs-search-results");
  const config = document.querySelector("#docs-search-config");

  if (!input || !results || !config) return;

  const docsRoot = new URL(config.dataset.rootUrl, document.baseURI);
  let sections;
  let loading;
  let loadFailed = false;
  let activeIndex = -1;
  let requestVersion = 0;
  const status = document.createElement("span");
  status.className = "docs-search-status";
  status.setAttribute("role", "status");
  const retry = document.createElement("button");
  retry.type = "button";
  retry.textContent = "Retry search";
  retry.hidden = true;
  (input.closest(".docs-search__control") ?? input).after(status, retry);

  const { searchable, rank } = globalThis.ggactionDocsSearch;

  function setBusy(busy) {
    input.setAttribute("aria-busy", String(busy));
    results.setAttribute("aria-busy", String(busy));
  }

  async function loadSections(explicitRetry = false) {
    if (sections) return sections;
    if (loading) return loading;
    if (loadFailed && !explicitRetry) return undefined;
    loadFailed = false;
    setBusy(true);
    status.textContent = "Loading search…";
    retry.hidden = true;
    loading = fetch(config.dataset.indexUrl, {
      headers: { Accept: "application/json" }
    }).then(response => {
      if (!response.ok) throw new Error(`Search index request failed: ${response.status}`);
      return response.json();
    }).then(index => {
      if (!Array.isArray(index)) throw new Error("Search index must be an array.");
      sections = index;
      status.textContent = "";
      return sections;
    }).catch(() => {
      loadFailed = true;
      clearResults();
      status.textContent = "Search could not load. Retry or use the page navigation.";
      retry.hidden = false;
      return undefined;
    }).finally(() => {
      loading = undefined;
      setBusy(false);
    });
    return loading;
  }

  function clearResults() {
    requestVersion += 1;
    results.replaceChildren();
    results.hidden = true;
    activeIndex = -1;
    input.removeAttribute("aria-activedescendant");
    input.setAttribute("aria-expanded", "false");
    status.textContent = "";
  }

  function options() {
    return [...results.querySelectorAll("[role='option']")];
  }

  function setActive(index) {
    const available = options();
    if (available.length === 0) return;
    activeIndex = (index + available.length) % available.length;
    for (const [optionIndex, option] of available.entries()) {
      option.setAttribute("aria-selected", String(optionIndex === activeIndex));
    }
    const active = available[activeIndex];
    input.setAttribute("aria-activedescendant", active.id);
    active.scrollIntoView({ block: "nearest" });
  }

  function excerpt(content, query) {
    const normalized = content.replace(/\s+/g, " ").trim();
    const index = normalized.toLowerCase().indexOf(query);
    if (index === -1) return normalized.slice(0, 110);
    const start = Math.max(0, index - 42);
    const end = Math.min(normalized.length, index + query.length + 68);
    return `${start > 0 ? "…" : ""}${normalized.slice(start, end)}${end < normalized.length ? "…" : ""}`;
  }

  input.addEventListener("focus", () => {
    void loadSections();
  }, { once: true });

  async function updateResults(forceLoad = false) {
    const request = ++requestVersion;
    const query = searchable(input.value);
    if (query.length < 2 && !forceLoad) {
      clearResults();
      return;
    }

    const searchableSections = await loadSections(forceLoad);
    if (request !== requestVersion || query !== searchable(input.value)) return;
    if (query.length < 2) { clearResults(); return; }
    if (!searchableSections) return;

    const matches = rank(searchableSections, input.value);

    results.replaceChildren();
    activeIndex = -1;
    input.removeAttribute("aria-activedescendant");
    if (matches.length === 0) {
      const empty = document.createElement("li");
      empty.className = "docs-search-empty";
      empty.textContent = "No matching pages";
      results.append(empty);
    } else {
      for (const [index, match] of matches.entries()) {
        const item = document.createElement("li");
        const link = document.createElement("a");
        link.setAttribute("role", "option");
        link.setAttribute("aria-selected", "false");
        link.id = `docs-search-option-${index}`;
        link.href = new URL(match.url.replace(/^\/+/, ""), docsRoot);
        const kind = document.createElement("span");
        kind.className = "docs-search-kind";
        kind.textContent = match.kind;
        const title = document.createElement("span");
        title.className = "docs-search-title";
        title.textContent = match.sectionTitle
          ? `${match.pageTitle} › ${match.sectionTitle}`
          : match.pageTitle;
        const preview = document.createElement("span");
        preview.className = "docs-search-snippet";
        preview.textContent = excerpt(match.summary, query);
        link.append(kind, title, preview);
        item.append(link);
        results.append(item);
      }
    }
    results.hidden = false;
    input.setAttribute("aria-expanded", "true");
    status.textContent = `${matches.length} ${matches.length === 1 ? "result" : "results"}`;
  }
  input.addEventListener("input", () => { void updateResults(); });
  retry.addEventListener("click", () => {
    input.focus();
    void updateResults(true);
  });

  input.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      input.value = "";
      clearResults();
      return;
    }

    if (["ArrowDown", "ArrowUp"].includes(event.key)) {
      if (options().length === 0) return;
      event.preventDefault();
      setActive(activeIndex === -1
        ? (event.key === "ArrowDown" ? 0 : options().length - 1)
        : activeIndex + (event.key === "ArrowDown" ? 1 : -1));
      return;
    }

    if (event.key === "Enter" && activeIndex >= 0) {
      const active = options()[activeIndex];
      if (!active) return;
      event.preventDefault();
      active.click();
    }
  });

  document.addEventListener("click", event => {
    if (!event.target.closest(".docs-search")) clearResults();
  });

  document.addEventListener("keydown", event => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      document.dispatchEvent(new CustomEvent("docs:open-navigation"));
      input.focus();
      input.select();
    }
  });
})();
