export function createPastSummariesController({
  readIndex,
  readTexts,
  search,
  renderRecent,
  renderResults,
  clearSearchCache,
  onError,
  getFilters = () => ({}),
  recentCount = 8,
  debounceMs = 150,
  schedule = setTimeout,
  cancel = clearTimeout,
}) {
  let activeRun = null;
  let timeout = null;
  let snapshot = null;

  function applyFilters(entries, sortOverride) {
    const {
      from = "",
      to = "",
      type = "all",
      sort = "newest",
    } = getFilters() || {};
    const effectiveSort = sortOverride ?? sort;
    let filtered = entries.filter((entry) => {
      // Filter by date
      if (from || to) {
        if (!entry.at) return false;

        const date = Number(entry.at);
        if (Number.isNaN(date)) return false;

        if (from) {
          const start = new Date(`${from}T00:00:00`).getTime();
          if (date < start) return false;
        }

        if (to) {
          const end = new Date(`${to}T00:00:00`);
          end.setDate(end.getDate() + 1);

          if (date >= end.getTime()) return false;
        }
      }

      // Filter by source type
      const supportedTypes = [
        "article",
        "wikipedia",
        "multi-tab",
        "youtube",
        "bilibili",
        "reddit",
        "github",
        "gmail",
        "stackoverflow",
        "selection",
        "generic",
      ];

      const sourceType = supportedTypes.includes(entry.type)
        ? entry.type
        : "generic";

      if (type !== "all" && sourceType !== type) {
        return false;
      }
      return true;
    });

    // Sort summaries
    if (effectiveSort === "newest") {
      filtered.sort((a, b) => (b.at || 0) - (a.at || 0));
    } else if (effectiveSort === "oldest") {
      filtered.sort((a, b) => (a.at || 0) - (b.at || 0));
    } else if (effectiveSort === "title") {
      filtered.sort((a, b) =>
        (a.t || "").localeCompare(b.t || "", undefined, {
          sensitivity: "base",
        }),
      );
    }

    return filtered;
  }

  function invalidate({ clearCache = false } = {}) {
    cancel(timeout);
    timeout = null;
    activeRun?.abort();
    activeRun = null;
    if (clearCache) {
      snapshot = null;
      clearSearchCache();
    }
  }

  // The index and its texts change only when storage changes, not on every
  // keystroke. Keep one snapshot per storage generation so a settled query
  // never rereads the whole cache.
  async function loadSearchSnapshot(signal) {
    if (snapshot) return snapshot;
    const cacheOrder = await readIndex();
    if (signal?.aborted) return null;
    const stored = await readTexts(cacheOrder);
    if (signal?.aborted) return null;
    snapshot = { cacheOrder, stored };
    return snapshot;
  }

  function begin() {
    invalidate();
    activeRun = new AbortController();
    return activeRun.signal;
  }

  async function loadRecent() {
    const signal = begin();
    const cacheOrder = await readIndex();
    if (signal.aborted) return;

    const filters = getFilters() || {};
    const browseSort = filters.sort === "relevance" ? "newest" : filters.sort;

    const hasActiveFilters =
      Boolean(filters.from || filters.to) ||
      (filters.type && filters.type !== "all") ||
      (browseSort && browseSort !== "newest");

    const entries = hasActiveFilters
      ? cacheOrder
      : cacheOrder.slice(-recentCount).reverse();

    const filtered = applyFilters(entries, browseSort);
    const stored = await readTexts(filtered);

    if (signal.aborted) return;

    renderRecent(filtered, stored);
  }
  async function runSearch(query, signal) {
    if (signal.aborted) return;
    const loaded = await loadSearchSnapshot(signal);
    if (!loaded || signal.aborted) return;
    const { cacheOrder, stored } = loaded;
    const options = {
      query,
      cacheOrder,
      storedSummaries: stored,
      signal,
    };
    const keywords = await search({ ...options, embedTextsFn: null });
    if (signal.aborted) return;

    const filteredKeywords = applyFilters(keywords);
    renderResults(filteredKeywords, stored);
    if (signal.aborted) return;
    // Only the keyword result needs semantic re-ranking, so embeddings are
    // built for that set instead of every saved summary.
    const semantic = await search({
      ...options,
      embedKeys: filteredKeywords.map((entry) => entry?.s).filter(Boolean),
    });
    if (signal.aborted) return;

    const filteredSemantic = applyFilters(semantic);
    renderResults(filteredSemantic, stored);
  }

  async function searchNow(query) {
    const q = (query || "").trim();
    if (!q) return loadRecent();
    return runSearch(q, begin());
  }

  function input(query) {
    const q = (query || "").trim();
    if (!q) {
      loadRecent().catch(onError);
      return;
    }
    // Abort before the debounce window so an older semantic result cannot flash.
    const signal = begin();
    timeout = schedule(() => {
      timeout = null;
      runSearch(q, signal).catch(onError);
    }, debounceMs);
  }

  return { invalidate, loadRecent, searchNow, input };
}
