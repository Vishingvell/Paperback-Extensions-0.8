# Paperback Extensions 0.8

**Unofficial community compatibility update. Not verified or endorsed by Paperback or the upstream maintainer.**

A GitHub fork of the original [Netsky's Extensions 0.8](https://github.com/TheNetsky/netskys-extensions/tree/0.8). Original source authorship, author links, source IDs, upstream LICENSE and package license notices are retained. Thanks to a community extension developer for advising us to fix and compile the TypeScript source instead of editing generated JavaScript. No ownership of the original collection is claimed.

## Install

**[Add to Paperback](https://vishingvell.github.io/Paperback-Extensions-0.8/0.8/)**

Open the page on an iPhone or iPad with Paperback 0.8, then tap **Add to Paperback**. Alternatively, add this base URL in External Sources:

`https://vishingvell.github.io/Paperback-Extensions-0.8/0.8`

[Repository manifest](https://vishingvell.github.io/Paperback-Extensions-0.8/0.8/versioning.json)

Existing installations using the [previous distribution repository](https://github.com/Vishingvell/Paperback-SourceFixes) retain their old installation URL as a legacy snapshot. Except for urgent safety isolation of ReadAllComics, new builds are published only by this fork; switch to its Pages URL to receive future updates.

## Available sources

- MangaDemon
- MangaFox
- MangaHasu
- MangaHere
- MangaKatana
- Mangahub
- McReader
- ReadAllComics — unavailable (disabled; source ID retained)
- ReadComicsOnline — selector update; live access unverified

Only these nine sources are built and published. Sources rated ADULT upstream are excluded. Original upstream Git history is preserved by the fork. Unmaintained branch refs were removed from this fork; the original branches remain available in the upstream repository.

## Source status

- **ReadAllComics 1.0.2:** the former domain now displays an unrelated Ukrainian mobile-alert app. The extension no longer contacts or opens it, including through the Cloudflare button. Its original source ID is retained so existing library entries are not deleted. See the [independent site scan](https://scanner.pcrisk.com/scan-results/readallcomics.com). Do not install the unrelated app.
- **ReadComicsOnline 2.0.6:** Discover and pagination use the updated catalogue paths and markup documented in [this community selector fix](https://github.com/keiyoushi/extensions-source/pull/16801), independently adapted for Paperback. The old Hot Comics row is omitted because no distinct, verified replacement endpoint is known. Details and chapter markup have also been updated. Synthetic fixtures pass; direct HTTP checks returned 403 from Cloudflare on 24 December 2026, so live functionality and iOS behavior remain unverified.

## Updates

- Pin compatible Cheerio and its HTML parser dependencies to resolve missing Base64 globals in Paperback 0.8.
- McReader 2.0.14 updates catalogue, Discover sections, pagination, search and genre parsing.
- Rebuild the nine-source collection using the Paperback 0.8.7 toolchain without editing generated JavaScript.
- Test all compiled bundles for initialization and the Discover method without Node Buffer or browser atob; test McReader and ReadComicsOnline with synthetic fixtures, and verify ReadAllComics performs no network requests.

The other six sources receive a shared build compatibility update only. Live site availability, chapters, and behavior on an actual iPhone are not confirmed. The legacy npm audit previously identified vulnerabilities in the full build dependency tree, including one critical finding; applicability to generated bundles has not been assessed. This is not a security-reviewed release.

## Development and deployment

The source branch is `compat-0.8`, based on [upstream revision 25d5ae95](https://github.com/TheNetsky/netskys-extensions/commit/25d5ae95f7da714223e593afd4d46a29a38c1bf7). The `gh-pages` branch contains the generated publication only. GitHub Actions installs the locked dependencies, bundles and tests the source, updates `gh-pages` without retaining unrelated inherited deployments, and publishes the same validated snapshot to GitHub Pages. Pages uses the GitHub Actions publishing source so the built-in token can deploy without a separate personal access token.

```sh
git clone --branch compat-0.8 https://github.com/Vishingvell/Paperback-Extensions-0.8.git
cd Paperback-Extensions-0.8
npm ci --ignore-scripts
mkdir -p bundles
npm run bundle -- --folder=0.8
node compat/test.mjs bundles/0.8
```

Edit TypeScript files under `src/`, bump the version of any changed extension, and push to `compat-0.8`. Never edit generated JavaScript directly. If a build is not automatically queued, open Actions and choose Run workflow on the compatibility branch. [Build and deployment workflow](https://github.com/Vishingvell/Paperback-Extensions-0.8/actions/workflows/main.yml).
