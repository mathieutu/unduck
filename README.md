# Unduck

DuckDuckGo's bang redirects are too slow. Add the following URL as a custom search engine to your browser. Enables all of DuckDuckGo's bangs to work, but much faster.

```
https://unduck.link?q=%s
```

## How is it that much faster?

DuckDuckGo does their redirects server side. Their DNS is...not always great. Result is that it often takes ages.

I solved this by doing all of the work client side. Once you've went to https://unduck.link once, the page is cache'd and will never need to be downloaded again. Your device does the redirects, not me.

The redirect code is inline in the HTML, with the 150 most popular bangs. Searches with one of those bangs, or with no bang, redirect before anything else loads. The other bangs need one cached file (`public/bangs.txt`).

## Bangs

The bang list comes from DuckDuckGo. To update it, run `pnpm sync-bangs` and commit the result.

To add or override a bang, edit `scripts/custom-bangs.json` and run `pnpm sync-bangs`.

## This fork

Searches without a bang go to DuckDuckGo, and `scripts/custom-bangs.json` has extra bangs (ours first, so upstream merges stay clean). The homepage is `src/home.ts`, which replaces `src/main.ts`. It shows the custom bangs that have a name (`s`), and a searchable list of all bangs. A bang also works without a space at the end of a search (`vélo!lbc`), and with the exclamation mark after it (`lbc! vélo`). `public/opensearch.xml` lets browsers add the search engine, and has the address of the site.

The site is https://unduck.mathieutu.dev, on Cloudflare Pages. Two Pages projects use this repository:

- `unduck`: build command `pnpm sync-bangs && pnpm build`, output directory `dist`.
- `unduck-redirect`: no build command, root directory `redirect`. It redirects https://search.mathieutu.dev (301).

The build regenerates `public/bangs.txt`, so do not commit that file here. The repository and the site are public: do not add private URLs.
