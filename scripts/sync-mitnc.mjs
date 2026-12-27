import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const UPSTREAM_REPO = "the-shop/mitnc";
const MAX_LICENSE_BYTES = 64 * 1024;
const LICENSE_VERSION_PATTERN = /MITNC-\d+\.\d+/g;
const SPDX_PATTERN =
  /^SPDX-License-Identifier:\s*LicenseRef-(MITNC-\d+\.\d+)\s*$/m;
const COPYRIGHT_PATTERN = /^Copyright \(c\) .+$/m;
const SAFE_REF_PATTERN = /^[A-Za-z0-9._-]+$/;

const VERSION_REFERENCE_FILES = [
  ".github/assets/badge-license-mitnc.svg",
  "README.md",
  "SKILL.md",
  "apogee-extension/assets/fonts/LICENSE.md",
  "docs/STORE-LISTING.md",
  "scripts/build-changelog-page.mjs",
  "site/404.html",
  "site/changelog.html",
  "site/docs/index.html",
  "site/index.html",
];

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--source" && argv[i + 1]) {
      args.source = argv[++i];
    } else if (argv[i] === "--root" && argv[i + 1]) {
      args.root = argv[++i];
    } else {
      throw new Error(`Unknown argument: ${argv[i]}`);
    }
  }
  return args;
}

function normalizeNewlines(text) {
  return text.replace(/\r\n?/g, "\n").trimEnd() + "\n";
}

function extractLicenseMeta(text, sourceLabel) {
  if (Buffer.byteLength(text, "utf8") > MAX_LICENSE_BYTES) {
    throw new Error(`${sourceLabel} exceeds ${MAX_LICENSE_BYTES} bytes.`);
  }
  // eslint-disable-next-line no-control-regex
  if (/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text)) {
    throw new Error(`${sourceLabel} contains unexpected control characters.`);
  }
  const spdxMatch = text.match(SPDX_PATTERN);
  if (!spdxMatch) {
    throw new Error(
      `${sourceLabel} is missing a valid LicenseRef-MITNC-X.Y SPDX identifier.`,
    );
  }
  const copyrightMatch = text.match(COPYRIGHT_PATTERN);
  if (!copyrightMatch) {
    throw new Error(`${sourceLabel} is missing a Copyright line.`);
  }
  const title = text.split("\n")[0].trim();
  if (!title.includes(spdxMatch[1])) {
    throw new Error(`${sourceLabel} title line does not match ${spdxMatch[1]}.`);
  }
  return {
    version: spdxMatch[1],
    spdx: `LicenseRef-${spdxMatch[1]}`,
    title,
    copyright: copyrightMatch[0],
  };
}

async function fetchJson(url, token) {
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "apogee-mitnc-sync",
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new Error(`GitHub API ${res.status} for ${url}`);
  }
  return res.json();
}

async function fetchUpstreamLicense(ref) {
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || "";
  const repo = await fetchJson(
    `https://api.github.com/repos/${UPSTREAM_REPO}`,
    token,
  );
  let targetRef = ref || repo.default_branch;
  if (!SAFE_REF_PATTERN.test(targetRef)) {
    throw new Error(`Invalid upstream ref: ${targetRef}`);
  }

  let releaseTag = "";
  if (!ref) {
    try {
      const release = await fetchJson(
        `https://api.github.com/repos/${UPSTREAM_REPO}/releases/latest`,
        token,
      );
      if (release?.tag_name && SAFE_REF_PATTERN.test(release.tag_name)) {
        releaseTag = release.tag_name;
        targetRef = release.tag_name;
      }
    } catch {
      // Fall back to the default branch when no release is published.
    }
  }

  const file = await fetchJson(
    `https://api.github.com/repos/${UPSTREAM_REPO}/contents/LICENSE?ref=${encodeURIComponent(targetRef)}`,
    token,
  );
  if (!file?.content || file.encoding !== "base64") {
    throw new Error(`Unexpected LICENSE payload from ${UPSTREAM_REPO}@${targetRef}.`);
  }
  const text = Buffer.from(file.content, "base64").toString("utf8");
  return {
    text: normalizeNewlines(text),
    ref: releaseTag || targetRef,
    sha: file.sha || "",
  };
}

function preserveCopyright(upstreamText, localCopyright) {
  return upstreamText.replace(COPYRIGHT_PATTERN, localCopyright);
}

function buildPrBody({ oldMeta, newMeta, ref, sha, sha256, titleChanged }) {
  const lines = [
    `Syncs \`LICENSE\` and MITNC references from [\`${UPSTREAM_REPO}\`](https://github.com/${UPSTREAM_REPO}) (${ref}).`,
    "",
    `- Previous license: ${oldMeta.title} (\`${oldMeta.spdx}\`)`,
    `- Updated license: ${newMeta.title} (\`${newMeta.spdx}\`)`,
    ...(sha ? [`- Upstream blob SHA: \`${sha}\``] : []),
    `- Upstream LICENSE SHA-256: \`${sha256}\``,
    "- Local copyright line preserved.",
  ];
  if (titleChanged) {
    lines.push(
      "",
      "> Note: The upstream license title changed. Review the license summary wording in `README.md` before or after merge.",
    );
  }
  return `${lines.join("\n")}\n`;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const root = resolve(args.root || process.cwd());
  const licensePath = resolve(root, "LICENSE");

  const currentLicense = normalizeNewlines(readFileSync(licensePath, "utf8"));
  const oldMeta = extractLicenseMeta(currentLicense, "local LICENSE");

  const upstream = args.source
    ? {
        text: normalizeNewlines(readFileSync(args.source, "utf8")),
        ref: args.source,
        sha: "",
      }
    : await fetchUpstreamLicense(process.env.MITNC_REF || "");

  const newMeta = extractLicenseMeta(upstream.text, "upstream LICENSE");
  const nextLicense = preserveCopyright(upstream.text, oldMeta.copyright);
  const sha256 = createHash("sha256").update(upstream.text, "utf8").digest("hex");

  const changed = [];
  if (nextLicense !== currentLicense) {
    writeFileSync(licensePath, nextLicense, "utf8");
    changed.push("LICENSE");
  }

  for (const relPath of VERSION_REFERENCE_FILES) {
    const fullPath = resolve(root, relPath);
    if (!existsSync(fullPath)) continue;
    const before = readFileSync(fullPath, "utf8");
    const after = before.replace(LICENSE_VERSION_PATTERN, newMeta.version);
    if (after !== before) {
      writeFileSync(fullPath, after, "utf8");
      changed.push(relPath);
    }
  }

  const titleChanged =
    oldMeta.title.replace(LICENSE_VERSION_PATTERN, "") !==
    newMeta.title.replace(LICENSE_VERSION_PATTERN, "");

  if (process.env.PR_BODY_FILE) {
    writeFileSync(
      process.env.PR_BODY_FILE,
      buildPrBody({
        oldMeta,
        newMeta,
        ref: upstream.ref,
        sha: upstream.sha,
        sha256,
        titleChanged,
      }),
      "utf8",
    );
  }

  if (changed.length === 0) {
    console.log(`MITNC license already matches ${UPSTREAM_REPO}@${upstream.ref} (${newMeta.version}).`);
  } else {
    console.log(
      `Synced ${oldMeta.version} -> ${newMeta.version} from ${UPSTREAM_REPO}@${upstream.ref}: ${changed.join(", ")}`,
    );
  }
}

main().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});
