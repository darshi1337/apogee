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

const expand = (...lines) =>
  latexToText(lines.join("\n"), { maxChars: 100000 }).text;

test("a file's own simple commands are expanded (#916)", () => {
  for (const [source, expected] of [
    [
      "\\newcommand{\\app}{Apogee}\\app{} and \\app\\ run",
      "Apogee and Apogee run",
    ],
    ["\\newcommand*\\app{Apogee}\nThe \\app app", "The Apogee app"],
    ["\\newcommand{\\pair}[2]{#2 then #1}\\pair{one} {two}", "two then one"],
    ["\\def\\pair#1#2{#2#1}\\pair ab, \\pair{cd}\\LaTeX", "ba, LaTeXcd"],
    [
      "\\newcommand{\\hi}[2][Dear]{#1 #2}\\hi{Ann}. \\hi[Hi]{Bo}",
      "Dear Ann. Hi Bo",
    ],
    ["\\def\\p{P\\q}\\def\\q{Q}\\p", "PQ"],
    ["\\newcommand{\\R}{\\mathbb{R}}$x \\in \\R$", "$x \\in \\mathbb{R}$"],
    ["\\newcommand{\\x}{1}\\x\\renewcommand{\\x}{2} \\x", "1 2"],
    ["\\newcommand{\\x}{1}\\providecommand{\\x}{2}\\x", "1"],
    ["\\def\\g{\\alpha}\\def\\t#1{#1x}$\\t\\g$", "$\\alpha x$"],
    ["\\def\\n{Name}\\textbf\\n", "Name"],
    ["\\def\\w #1{<#1>}\\def\\z {zed}\\w\\z", "<zed>"],
    [
      "\\newcommand{\\v}[1]{x}\\newcommand{\\hi}[1][you]{hi #1}\\hi there",
      "hi you there",
    ],
    ["\\def\\no{issue \\#1}\\no", "issue #1"],
    [
      "\\begin{document}\\newcommand{\\x}{in the body}\\x\\end{document}",
      "in the body",
    ],
    [
      "\\newcommand{\\p}{Zed}\\title{\\p{} report}\\begin{document}b\\end{document}",
      "# Zed report\n\nb",
    ],
  ]) {
    assert.equal(expand(source), expected, source);
  }
});

test("commands it cannot follow are left as before (#916)", () => {
  for (const [source, expected] of [
    ["\\def\\x#1.{hidden}\\x{kept}.", "kept."],
    ["\\newcommand{\\x}[1]{\\ifx a#1\\fi}\\x{kept}", "kept"],
    ["\\def\\x{old}\\edef\\x{new}\\x{} end", "end"],
    ["\\newcommand{\\x}[2]{#1#2}{\\x{only}}", "only"],
    ["\\newcommand{\\section}[1]{gone}\\section{Kept}", "# Kept"],
    ["\\newcommand{\\x}{unclosed \\x", "unclosed"],
    ["\\newcommand{\\w}[1]{<#1>}\\w{\\verb|a_b|}", "a_b"],
    ["\\def\\x{\\verb|v|}\\x", ""],
  ]) {
    assert.equal(expand(source), expected, source);
  }
});

test("expansion is bounded on hostile definitions (#916)", () => {
  const laughs = ["\\def\\la{ha}"];
  let previous = "la";
  for (const name of "bcdefghijk") {
    laughs.push(`\\def\\l${name}{${`\\${previous}`.repeat(10)}}`);
    previous = `l${name}`;
  }
  laughs.push(`\\${previous}`);
  for (const source of [
    laughs.join(""),
    "\\def\\x{\\x}\\x",
    "\\def\\x{\\y}\\def\\y{\\x\\x}\\x",
    `\\def\\x{${"\\x".repeat(1000)}}\\x`,
    `\\def\\z#1{#1#1}${"\\z{".repeat(5000)}a${"}".repeat(5000)}`,
    `\\def\\x#1{#1}${"\\x{".repeat(50000)}a${"}".repeat(50000)}`,
    `\\def\\x#1{${"#1".repeat(50000)}}${"\\x{}".repeat(50000)}`,
    `\\def\\x{y}${"\\x ".repeat(100000)}`,
    "\\def\\x".repeat(100000),
    `${"\\newcommand{\\x}[".repeat(20000)}${"]".repeat(20000)}`,
    `\\def\\x#1{#1#1#1#1}\\begin{verbatim}${"v".repeat(100000)}\\end{verbatim}${"\\x{a}".repeat(1000)}`,
  ]) {
    const start = performance.now();
    const { text } = latexToText(source, { maxChars: 100000 });
    assert.ok(performance.now() - start < 10000, source.slice(0, 40));
    assert.ok(text.length <= 200100, source.slice(0, 40));
  }
});

test("a verbatim passage is never copied by a command (#916)", () => {
  const text = expand(
    "\\def\\x#1{#1#1}\\x{\\verb|secret|} \\x{\\begin{verbatim}\nblock\n\\end{verbatim}}",
  );
  assert.equal(text.match(/secret/g).length, 1);
  assert.equal(text.match(/block/g).length, 1);
});
