import test from "node:test";
import assert from "node:assert/strict";

import { latexToText } from "../../lib/extract/latexExtract.js";

const read = (source, maxChars = 100000) =>
  latexToText(source, { maxChars }).text;
const lines = (...parts) => parts.join("\n");

test("comments go, escaped percent and verbatim stay (#916)", () => {
  assert.equal(
    read(
      lines(
        "kept 50\\% % dropped",
        "% a whole line",
        "next\\\\% dropped",
        "\\verb|a % {b| end",
        "\\begin{verbatim}",
        "x % y \\section{no}",
        "\\end{verbatim}",
        "\\begin{comment}",
        "hidden",
        "\\end{comment}",
        "\\url{http://x.example/a%20b}",
      ),
    ),
    lines(
      "kept 50%",
      "next",
      "",
      "a % {b end",
      "x % y \\section{no}",
      "",
      "http://x.example/a%20b",
    ),
  );
});

test("only the title block survives from the preamble (#916)", () => {
  assert.equal(
    read(
      lines(
        "\\documentclass[11pt]{article}",
        "\\usepackage{amsmath}",
        "\\newcommand{\\R}[1]{preamble #1}",
        "\\title{On \\textbf{Things}}",
        "\\author{A. One \\and B. Two}",
        "\\date{May 2026}",
        "\\begin{document}",
        "\\maketitle",
        "Body.",
        "\\end{document}",
        "trailing junk",
      ),
    ),
    lines("# On Things", "A. One , B. Two", "May 2026", "", "Body."),
  );
});

test("sections, lists, tables and captions (#916)", () => {
  assert.equal(
    read(
      lines(
        "\\section*[short]{Long Title}",
        "\\subsection{Sub}",
        "\\begin{itemize}",
        "\\item one",
        "\\item[Term] two",
        "\\end{itemize}",
        "\\begin{tabular}{lr}",
        "\\hline",
        "A & 1 \\\\",
        "\\end{tabular}",
        "R\\&D & more",
        "\\begin{figure}[htbp]",
        "\\includegraphics[width=2cm]{plot.png}",
        "\\caption{The plot.}",
        "\\end{figure}",
        "\\begin{theorem}[Named]",
        "True.",
        "\\end{theorem}",
      ),
    )
      .replace(/\n+/g, "\n")
      .replace(/ +/g, " "),
    lines(
      "# Long Title",
      "## Sub",
      "- one",
      "- Term two",
      "A | 1 ",
      "R&D & more",
      "The plot.",
      "[Named]",
      "True.",
    ),
  );
});

test("math stays as written (#916)", () => {
  for (const math of [
    "$a_1 < \\frac{1}{2}$",
    "$$\\sum x$$",
    "\\(y\\)",
    "\\[z & w\\]",
    "\\begin{equation}\nE = mc^2\n\\end{equation}",
    "\\begin{align*}\na &= b \\\\\n\\end{align*}",
  ]) {
    assert.equal(
      read(`see ${math} here`)
        .replace(/\n{2,}/g, "\n")
        .includes(math),
      true,
      math,
    );
  }
  assert.equal(read("costs \\$5 and $ alone"), "costs $5 and $ alone");
});

test("references, links, notes and unknown commands (#916)", () => {
  assert.equal(
    read(
      "As~\\cite[p.~3]{smith} and \\citep{a,b}, Fig.~\\ref{fig:x}\\label{y}. \\href{http://u.example}{our site}\\footnote{see \\emph{this}}. \\textcolor{red}{red} \\noindent plain \\vspace{1em}[kept]",
    ),
    "As [smith] and [a,b], Fig. [fig:x]. our site [note: see this]. red plain [kept]",
  );
});

test("accents, special letters and escapes (#916)", () => {
  assert.equal(
    read(
      "\\'e \\\"{o} \\`a \\^{\\i} \\c{c} \\v s \\~n Stra\\ss{}e \\ae\\ \\o \\# \\_ \\{x\\}",
    ),
    "é ö à î ç š ñ Straße æ ø# _ {x}",
  );
});

test("the cap stops the walk and is reported (#916)", () => {
  const { text, truncated } = latexToText("word \\emph{two} ".repeat(5000), {
    maxChars: 1000,
  });
  assert.equal(truncated, true);
  assert.ok(text.length >= 1000 && text.length < 1100, `${text.length}`);
});

test("broken markup still yields its text (#916)", () => {
  for (const [source, expected] of [
    ["\\section{open", "open"],
    ["a } b { c", "a  b  c"],
    ["\\begin{verbatim}\nrest % kept", "rest % kept"],
    ["\\begin{comment} still here", "still here"],
    ["\\[ x", "x"],
    ["tail \\", "tail"],
    ["tail \\verb", "tail"],
  ]) {
    assert.equal(read(source).trim(), expected, source);
  }
});

test("definitions are dropped with their names, parameters and bodies", () => {
  const { text } = latexToText(
    [
      "\\def\\labelenumi{\\arabic{enumi}.}",
      "\\begin{enumerate}\\item first\\end{enumerate}",
      "{\\def\\LTcaptype{none} % do not increment counter",
      "table}",
      "\\gdef\\x#1#2{#1 hidden #2}",
      "\\edef\\y#1.{hidden}",
      "end",
    ].join("\n"),
    { maxChars: 5000 },
  );
  assert.doesNotMatch(text, /enumi|none|hidden|#|\./);
  assert.match(text, /^- first\s+table\s+end$/);
});

test("blank space alone does not report a complete file as cut", () => {
  assert.deepEqual(latexToText("\\section{ab}", { maxChars: 6 }), {
    text: "# ab",
    truncated: false,
  });
  assert.equal(latexToText("abcdefgh {ij}", { maxChars: 4 }).truncated, true);
});
