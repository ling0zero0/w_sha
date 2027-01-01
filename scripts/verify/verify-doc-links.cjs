"use strict";

const fs = require("node:fs");
const path = require("node:path");

const projectRoot = path.resolve(__dirname, "..", "..");
const linkPattern = /\[[^\]]*\]\(([^)\s]+)\)/g;

function markdownFiles(directory) {
  const files = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...markdownFiles(entryPath));
    else if (entry.name.endsWith(".md")) files.push(entryPath);
  }
  return files;
}

const files = [path.join(projectRoot, "README.md"), ...markdownFiles(path.join(projectRoot, "docs"))];
const broken = [];
let linkCount = 0;

for (const file of files) {
  const source = fs.readFileSync(file, "utf8");
  for (const match of source.matchAll(linkPattern)) {
    const rawTarget = match[1];
    if (/^(?:https?:|mailto:|#)/.test(rawTarget)) continue;
    const target = rawTarget.split(/[?#]/, 1)[0];
    if (!target) continue;
    linkCount += 1;
    const resolved = path.resolve(path.dirname(file), target);
    if (!fs.existsSync(resolved)) {
      const line = source.slice(0, match.index).split("\n").length;
      broken.push(`${path.relative(projectRoot, file)}:${line}:${rawTarget}`);
    }
  }
}

if (broken.length > 0) {
  console.error(`ERROR: broken documentation links:\n${broken.join("\n")}`);
  process.exit(1);
}

console.log(`Documentation links verified (${files.length} files, ${linkCount} local links checked).`);
