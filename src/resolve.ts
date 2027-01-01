// Pure redirect logic. Bundled into the inline script in index.html, so keep it small.

/**
 * Finds a bang in a table made by scripts/sync-bangs.mjs: one `trigger\tdomain\turl` line
 * per bang, with a newline before the first line and after the last one.
 */
export function findBang(table: string, trigger: string) {
  const start = table.indexOf(`\n${trigger}\t`);
  if (start === -1) return undefined;
  const [, domain, url] = table.slice(start + 1, table.indexOf("\n", start + 1)).split("\t");
  return { domain, url };
}

/**
 * Finds the bang in `query`, and its position. `bang` is undefined if the table does not have it.
 * A bang is a separate word (`!lbc` or `lbc!`), or the end of the query (`vélo!lbc`).
 *
 * The patterns are in order of priority: if the bang of one is unknown, the next one is used.
 * This needs the full table: a partial one cannot tell that a bang does not exist.
 */
export function matchBang(query: string, table: string, isComplete: boolean) {
  // No lookbehind: Safari before 16.4 cannot parse it, and this runs inline.
  const candidates = [
    /(^|\s)!(\S+)/,
    /()!([^\s!]+)$/,
    /(^|\s)([^\s!]+)!(?=\s|$)/,
    /(^|\s)([^\s!]+)!$/,
  ].flatMap((pattern) => {
    const match = query.match(pattern);
    if (!match) return [];
    const trigger = match[2].toLowerCase();
    const start = match.index! + match[1].length;
    return [{ trigger, start, end: match.index! + match[0].length, bang: findBang(table, trigger) }];
  });
  if (!isComplete) return candidates[0];
  // An unknown `wow!` is only a word, not a bang that does not exist.
  return candidates.find(({ bang }) => bang) ?? candidates.find(({ start }) => query[start] === "!");
}

/**
 * Returns the URL that `query` redirects to.
 *
 * `table` is the full bang table, or only its first lines. With a partial table
 * (`isComplete` false), the result is `undefined` when the table cannot give the answer.
 */
export function resolveRedirect(query: string, defaultTrigger: string, table: string, isComplete: boolean) {
  const match = matchBang(query, table, isComplete);
  const bang = match?.bang;
  if (match && !bang && !isComplete) return undefined;

  // An unknown bang stays in the query: `css !important` is a search for both words.
  const terms = bang ? (query.slice(0, match.start).trimEnd() + query.slice(match.end)).trim() : query;
  const target = bang ?? findBang(table, defaultTrigger) ?? (isComplete ? findBang(table, "g") : undefined);
  if (!target) return undefined;

  // `!gh` alone opens github.com, not an empty search.
  if (!terms) return `https://${target.domain}`;
  // Keep `/` readable for formats like `!ghr t3dotgg/unduck`.
  return target.url.replace("{{{s}}}", encodeURIComponent(terms).replace(/%2F/g, "/"));
}
