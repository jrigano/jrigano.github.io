/* Front-page cards, roll-off, and article search. Catalog: articles/catalog.json */
(function () {
  "use strict";

  /* Remaining (non-featured) cards on the front page. Change this number to raise or lower the cap. */
  var FRONT_PAGE_CARD_LIMIT = 6;

  var catalog = null;
  var bodyCache = {};
  var bodyLoad = null;

  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function normalize(text) {
    return String(text || "")
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim();
  }

  function tokens(query) {
    return normalize(query).split(" ").filter(Boolean);
  }

  function dateValue(item) {
    return item.date || "";
  }

  function newestFirst(a, b) {
    var da = dateValue(a);
    var db = dateValue(b);
    if (da && db && da !== db) return da < db ? 1 : -1;
    if (da && !db) return -1;
    if (!da && db) return 1;
    return (a._order || 0) - (b._order || 0);
  }

  function featuredItem(items) {
    for (var i = 0; i < items.length; i++) {
      if (items[i].featured) return items[i];
    }
    return null;
  }

  function remainingCards(items) {
    return items.filter(function (item) { return !item.featured; }).slice().sort(newestFirst);
  }

  function cardLimit() {
    var fromCatalog = catalog && Number(catalog.frontPageCardLimit);
    if (fromCatalog > 0) return fromCatalog;
    return FRONT_PAGE_CARD_LIMIT;
  }

  function renderLinks(links) {
    if (!links || !links.length) return "";
    return links.map(function (link, index) {
      var bit = '<a href="' + escapeHtml(link.href) + '">' + escapeHtml(link.text) + "</a>";
      return index ? " &middot; " + bit : bit;
    }).join("");
  }

  function renderCard(item) {
    var titleHtml = item.titleLinked && item.url
      ? '<a href="' + escapeHtml(item.url) + '">' + escapeHtml(item.title) + "</a>"
      : '<span class="plain">' + escapeHtml(item.title) + "</span>";
    var html = '<section class="col">';
    if (item.label) html += '<div class="label">' + escapeHtml(item.label) + "</div>";
    html += "<h2>" + titleHtml + "</h2>";
    if (item.byline) html += '<div class="byline">' + escapeHtml(item.byline) + "</div>";
    if (item.summary) html += "<p>" + escapeHtml(item.summary) + "</p>";
    if (item.links && item.links.length) html += '<div class="mini">' + renderLinks(item.links) + "</div>";
    if (item.sublinks && item.sublinks.length) {
      html += '<ul class="sub">';
      item.sublinks.forEach(function (link) {
        html += '<li><a href="' + escapeHtml(link.href) + '">' + escapeHtml(link.text) + "</a></li>";
      });
      html += "</ul>";
    }
    html += "</section>";
    return html;
  }

  function renderFrontPage() {
    var cols = document.querySelector(".cols");
    if (!cols || !catalog) return;
    var cards = remainingCards(catalog.items).slice(0, cardLimit());
    cols.innerHTML = cards.map(renderCard).join("");
    cols.setAttribute("data-card-limit", String(cardLimit()));
    cols.setAttribute("data-card-count", String(cards.length));
  }

  function extractArticleText(html) {
    var doc = new DOMParser().parseFromString(html, "text/html");
    var article = doc.querySelector("article") || doc.querySelector("main") || doc.body;
    return article ? article.textContent || "" : "";
  }

  function loadBodies() {
    if (bodyLoad) return bodyLoad;
    var urls = [];
    catalog.items.forEach(function (item) {
      if (item.bodyUrl && urls.indexOf(item.bodyUrl) === -1) urls.push(item.bodyUrl);
    });
    bodyLoad = Promise.all(urls.map(function (url) {
      return fetch(url).then(function (res) {
        if (!res.ok) throw new Error("body fetch failed");
        return res.text();
      }).then(function (html) {
        bodyCache[url] = extractArticleText(html);
      }).catch(function () {
        bodyCache[url] = "";
      });
    }));
    return bodyLoad;
  }

  function haystack(item) {
    var parts = [item.title, item.summary, item.label, item.byline, item.dateDisplay];
    if (item.bodyUrl && bodyCache[item.bodyUrl]) parts.push(bodyCache[item.bodyUrl]);
    return normalize(parts.join(" "));
  }

  function matches(item, queryTokens) {
    if (!queryTokens.length) return true;
    var text = haystack(item);
    for (var i = 0; i < queryTokens.length; i++) {
      if (text.indexOf(queryTokens[i]) === -1) return false;
    }
    return true;
  }

  function resultItems(query, browseAll) {
    var items = catalog.items.slice().sort(newestFirst);
    if (browseAll) return items;
    var queryTokens = tokens(query);
    if (!queryTokens.length) return [];
    return items.filter(function (item) { return matches(item, queryTokens); });
  }

  function renderResults(query, browseAll) {
    var panel = $("search-results");
    var heading = $("search-results-heading");
    var status = $("search-status");
    var list = $("search-result-list");
    if (!panel || !status || !list || !catalog) return;
    if (heading) heading.textContent = browseAll ? "All articles" : "Search results";

    var trimmed = String(query || "").trim();
    if (!browseAll && !trimmed) {
      panel.hidden = true;
      status.textContent = "";
      list.innerHTML = "";
      return;
    }

    var items = resultItems(trimmed, browseAll);
    panel.hidden = false;
    list.innerHTML = "";

    if (browseAll) {
      status.textContent = items.length === 1
        ? "1 published article or story."
        : items.length + " published articles and stories.";
    } else if (!items.length) {
      status.textContent = "No articles match “" + trimmed + "”.";
    } else {
      status.textContent = items.length === 1
        ? "1 article matches “" + trimmed + "”."
        : items.length + " articles match “" + trimmed + "”.";
    }

    items.forEach(function (item) {
      var li = document.createElement("li");
      li.className = "search-hit";
      var title = item.url
        ? '<a href="' + escapeHtml(item.url) + '">' + escapeHtml(item.title) + "</a>"
        : "<span>" + escapeHtml(item.title) + "</span>";
      var date = item.dateDisplay
        ? '<div class="search-hit-date">' + escapeHtml(item.dateDisplay) + "</div>"
        : "";
      var summary = item.summary
        ? '<p class="search-hit-summary">' + escapeHtml(item.summary) + "</p>"
        : "";
      li.innerHTML = "<h3>" + title + "</h3>" + date + summary;
      list.appendChild(li);
    });
  }

  function setQueryInUrl(query, browseAll) {
    var url = new URL(window.location.href);
    if (browseAll) {
      url.searchParams.set("browse", "all");
      url.searchParams.delete("q");
    } else if (query) {
      url.searchParams.set("q", query);
      url.searchParams.delete("browse");
    } else {
      url.searchParams.delete("q");
      url.searchParams.delete("browse");
    }
    window.history.replaceState({}, "", url.pathname + url.search + url.hash);
  }

  function runSearch(query, browseAll, updateUrl) {
    var input = $("article-search");
    if (input && input.value !== query && !browseAll) input.value = query;
    renderResults(query, browseAll);
    if (updateUrl) setQueryInUrl(browseAll ? "" : String(query || "").trim(), browseAll);
  }

  function bindUi() {
    var form = $("article-search-form");
    var input = $("article-search");
    var browse = $("browse-all-articles");
    var clearBtn = $("clear-article-search");
    if (!form || !input) return;

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      loadBodies().then(function () {
        runSearch(input.value, false, true);
      });
    });

    input.addEventListener("input", function () {
      loadBodies().then(function () {
        runSearch(input.value, false, true);
      });
    });

    input.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        input.value = "";
        runSearch("", false, true);
        input.focus();
      }
    });

    if (browse) {
      browse.addEventListener("click", function (event) {
        event.preventDefault();
        input.value = "";
        loadBodies().then(function () {
          runSearch("", true, true);
          $("search-results").focus();
        });
      });
    }

    if (clearBtn) {
      clearBtn.addEventListener("click", function () {
        input.value = "";
        runSearch("", false, true);
        input.focus();
      });
    }
  }

  function applyUrlState() {
    var params = new URLSearchParams(window.location.search);
    var browseAll = params.get("browse") === "all";
    var query = params.get("q") || "";
    var input = $("article-search");
    if (input && query) input.value = query;
    if (browseAll || query) {
      loadBodies().then(function () {
        runSearch(query, browseAll, false);
      });
    }
  }

  function start(data) {
    catalog = data;
    catalog.items.forEach(function (item, index) { item._order = index; });
    if (catalog.frontPageCardLimit > 0) FRONT_PAGE_CARD_LIMIT = catalog.frontPageCardLimit;
    renderFrontPage();
    bindUi();
    applyUrlState();
    loadBodies();
  }

  fetch("articles/catalog.json")
    .then(function (res) {
      if (!res.ok) throw new Error("catalog fetch failed");
      return res.json();
    })
    .then(start)
    .catch(function () {
      var status = $("search-status");
      var panel = $("search-results");
      if (panel && status) {
        panel.hidden = false;
        status.textContent = "Article search is unavailable right now. The front-page stories below are still listed.";
      }
    });
})();
