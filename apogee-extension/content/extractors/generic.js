function getCleanText(element) {
  return (element?.innerText || element?.textContent || "")
    .replace(/\s+/g, " ")
    .trim();
}
function extractStructuredDomSnapshot() {
  const headings = [...document.querySelectorAll("h1, h2, h3")];
  const paragraphs = [...document.querySelectorAll("p")];
  const links = [...document.querySelectorAll("a")];

  return {
    title: document.title,
    url: location.href,

    h1: [...document.querySelectorAll("h1")].map((el) => getCleanText(el)),

    headings: headings.map((el) => ({
      tag: el.tagName,
      text: getCleanText(el),
    })),

    counts: {
      h1: document.querySelectorAll("h1").length,
      h2: document.querySelectorAll("h2").length,
      paragraphs: paragraphs.length,
      images: document.querySelectorAll("img").length,
      buttons: document.querySelectorAll("button").length,
      links: links.length,
    },

    paragraphs: paragraphs.map((el) => getCleanText(el)),

    links: links.map((el) => ({
      text: getCleanText(el),
      url: el.href,
    })),
  };
}

function extractGeneric() {
  const domSnapshot = extractStructuredDomSnapshot();
  const article = new Readability(document.cloneNode(true)).parse();

  const pageContent =
    article?.textContent ||
    document.body?.innerText ||
    document.body?.textContent ||
    "";

  return {
    type: article ? "article" : "generic",
    title: document.title,
    url: location.href,
    content:
      pageContent +
      "\n\nSTRUCTURED DOM SNAPSHOT:\n" +
      JSON.stringify(domSnapshot, null, 2),
    domSnapshot,
  };
}
