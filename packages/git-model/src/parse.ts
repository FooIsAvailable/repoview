import type { GitCommit, GitRef, GitRefType, ParsedLog } from "./types.js";

const RECORD_SEPARATOR = "\x1e";
const FIELD_SEPARATOR = "\x1f";

export const GIT_LOG_FORMAT = [
  "%H",
  "%P",
  "%an",
  "%ae",
  "%aI",
  "%cI",
  "%s",
  "%D"
].join(FIELD_SEPARATOR).replace(/^/, RECORD_SEPARATOR);

export function parseGitLog(output: string): ParsedLog {
  const commits: GitCommit[] = [];
  const refsByKey = new Map<string, GitRef>();

  for (const rawRecord of output.split(RECORD_SEPARATOR)) {
    const record = rawRecord.trim().replace(new RegExp(`^${FIELD_SEPARATOR}`), "");
    if (!record) continue;

    const fields = record.split(FIELD_SEPARATOR);
    if (fields.length < 8) continue;

    const [sha, parentField, authorName, authorEmail, authorDate, committerDate, subject, decorateField] = fields;
    const refs = parseDecorations(decorateField ?? "", sha);

    for (const ref of refs) {
      refsByKey.set(`${ref.fullName}:${ref.sha}`, ref);
    }

    commits.push({
      sha,
      shortSha: sha.slice(0, 8),
      parents: parentField ? parentField.split(" ").filter(Boolean) : [],
      authorName,
      authorEmail,
      authorDate,
      committerDate,
      subject,
      refs
    });
  }

  return {
    commits,
    refs: [...refsByKey.values()]
  };
}

function parseDecorations(input: string, sha: string): GitRef[] {
  if (!input.trim()) return [];

  return input
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((fullName) => normalizeDecoration(fullName, sha));
}

function normalizeDecoration(decoration: string, sha: string): GitRef {
  if (decoration === "HEAD") {
    return { name: "HEAD", fullName: "HEAD", type: "head", sha };
  }

  const headMatch = decoration.match(/^HEAD -> (.+)$/);
  if (headMatch) {
    const fullName = headMatch[1];
    return {
      name: shortRefName(fullName),
      fullName,
      type: refType(fullName),
      sha
    };
  }

  return {
    name: shortRefName(decoration),
    fullName: decoration,
    type: refType(decoration),
    sha
  };
}

function shortRefName(fullName: string): string {
  return fullName
    .replace(/^refs\/heads\//, "")
    .replace(/^refs\/remotes\//, "")
    .replace(/^refs\/tags\//, "");
}

function refType(fullName: string): GitRefType {
  if (fullName.startsWith("refs/heads/")) return "branch";
  if (fullName.startsWith("refs/remotes/")) return "remote";
  if (fullName.startsWith("refs/tags/")) return "tag";
  if (fullName === "HEAD") return "head";
  return "other";
}
