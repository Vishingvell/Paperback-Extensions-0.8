# Paperback 0.8 Compatibility (Unofficial)

**Unverified community update. Not an official Paperback or upstream release.** This is an official GitHub fork (not an official update) of the original [Netsky's Extensions 0.8](https://github.com/TheNetsky/netskys-extensions/tree/0.8). Original source authorship, author links, source IDs and license notices remain unchanged. Thanks to a community extension developer for pointing out that fixes should be made in TypeScript and compiled rather than editing generated JavaScript. That contributor is intentionally not named.

The pinned upstream revision is [25d5ae95f7da714223e593afd4d46a29a38c1bf7](https://github.com/TheNetsky/netskys-extensions/commit/25d5ae95f7da714223e593afd4d46a29a38c1bf7). The upstream LICENSE is retained; the original package metadata also declares GPL-3.0-or-later. No ownership or official endorsement is claimed.

## Quick install (Paperback 0.8)

**[Add to Paperback](https://vishingvell.github.io/Paperback-SourceFixes/)**

Open the installation page on your iPhone or iPad, then tap **Add to Paperback** to open the app. If the GitHub Pages site is not available yet, use the manual repository URL in the Install section below.

## Changes
- Pin compatible Cheerio 1.0.0 and its HTML parser dependencies instead of resolving newer parsers that depend on missing Base64 globals in Paperback 0.8.
- McReader 2.0.14 implements the current catalogue API, section pagination, search and genre parsing in TypeScript.
- Rebuild the entire nine-source collection with the Paperback 0.8.7 toolchain. The retained source IDs and content ratings are unchanged. Sources rated ADULT upstream are excluded.
- Regression tests initialize each compiled bundle without Node Buffer or browser atob, and exercise McReader with synthetic fixtures.

The legacy npm dependency audit reported 25 vulnerabilities in the full build dependency tree (including one critical); this is not a security-reviewed release, and their applicability to generated bundles has not been assessed.

The other sources receive a shared build compatibility update only. Their live sites, chapters and iOS behavior are **not** confirmed. This is an experimental community build, not verified by Paperback or the upstream maintainer.

## Source development and build

This branch contains the actual TypeScript source changes, with the original upstream commit as its parent. Only the nine retained extensions are present in this branch's source collection. Other inherited upstream branches and history are preserved by GitHub's fork mechanism; they are not part of our maintained release.

```sh
git clone --branch compat-0.8 https://github.com/Vishingvell/Paperback-SourceFixes-Fork.git
cd Paperback-SourceFixes-Fork
npm install
npm run bundle
# Pass the generated directory containing versioning.json:
node compat/test.mjs path/to/bundle
```

Never hand-edit generated source.js files. The existing independent [release repository](https://github.com/Vishingvell/Paperback-SourceFixes) remains the distribution endpoint.

## Install (Paperback 0.8 only)

Add this repository URL in Paperback's external sources settings:

`https://raw.githubusercontent.com/Vishingvell/Paperback-SourceFixes/main`

The separate distribution repository preserves the existing installation URL. The source-level changes are maintained here. The published files are generated from TypeScript and passed the synthetic initialization and McReader fixture checks. This still is not verified on an actual iPhone or approved by the upstream developers.

The repository base URL is entered inside Paperback; opening the bare raw URL in a web browser may display a 404 because it is a directory, not a webpage. The [manifest](https://raw.githubusercontent.com/Vishingvell/Paperback-SourceFixes/main/versioning.json) is the actual repository index.
