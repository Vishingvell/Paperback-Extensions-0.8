import assert from 'node:assert/strict'
import { readFileSync, existsSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import vm from 'node:vm'
const root = process.argv[2]
assert(root, 'Pass bundle output directory')
const manifest = JSON.parse(readFileSync(join(root, 'versioning.json'), 'utf8'))
const retainedIds = [
    'MangaDemon', 'MangaFox', 'MangaHasu', 'MangaHere', 'MangaKatana',
    'Mangahub', 'McReader', 'ReadAllComics', 'ReadComicsOnline'
]
assert.deepEqual(manifest.sources.map(source => source.id).sort(), [...retainedIds].sort())
const compiledIds = readdirSync(root, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => entry.name).sort()
assert.deepEqual(compiledIds, [...retainedIds].sort())
const html = '<article class="comic-card"><a href="/manga/example/"><img data-src="/cover.png" alt="Example &amp; Test"></a><h3 class="comic-card__title">Example &amp; Test</h3><span class="stat-alltime">42</span></article>'
const requests = []
let responder = () => ({ status: 200, data: JSON.stringify({ results_html: html + html, page: 1, num_pages: 2, total_results: 2 }) })
const App = new Proxy({}, { get: (_, key) => key === 'createRequestManager'
    ? () => ({ schedule: async (request) => { requests.push(request); return responder(request) }, getDefaultUserAgent: async () => 'Test' })
    : key === 'createSourceStateManager' ? () => ({ retrieve: async () => undefined, store: async () => undefined })
    : value => value })
for (const id of retainedIds) {
    const info = manifest.sources.find(x => x.id === id)
    assert(info, 'Missing ' + id)
    assert(['EVERYONE', 'MATURE'].includes(info.contentRating), 'Unexpected content rating: ' + id)
    const source = readFileSync(new URL('../src/' + id + '/' + id + '.ts', import.meta.url), 'utf8')
    const version = source.match(/version:\s*['"]([^'"]+)['"]/)
    assert(version, 'Missing TypeScript source version: ' + id)
    assert.equal(info.version, version[1])
    const path = join(root, id, 'source.js')
    assert(existsSync(path), 'Missing ' + path)
    const context = vm.createContext({ App, console, atob: undefined, Buffer: undefined })
    vm.runInContext(readFileSync(path, 'utf8'), context, { filename: path, timeout: 10000 })
    assert.equal(typeof context.Sources?.[id], 'function', id + ' did not initialize')
    assert.equal(typeof context.Sources[id].prototype.getHomePageSections, 'function', id + ' lacks Discover implementation')
    console.log('PASS: ' + id + ' initialization (no Buffer or atob)')
    if (id === 'ReadAllComics') {
        const disabled = new context.Sources[id]()
        const before = requests.length
        assert.equal(info.version, '1.0.2')
        assert.equal(info.websiteBaseURL, 'https://github.com/Vishingvell/Paperback-Extensions-0.8#source-status')
        assert.equal(info.intents & 16, 0, 'Cloudflare browser intent must be disabled')
        assert(!readFileSync(path, 'utf8').toLowerCase().includes('readallcomics.com'))
        assert.match(disabled.getMangaShareUrl('example'), /^https:\/\/github\.com\/Vishingvell\/Paperback-Extensions-0\.8#source-status$/)
        for (const call of [
            () => disabled.getHomePageSections(() => assert.fail('Unexpected section')),
            () => disabled.getMangaDetails('example'),
            () => disabled.getChapters('example'),
            () => disabled.getChapterDetails('example', '1'),
            () => disabled.getSearchResults({ title: 'example' }),
            () => disabled.getViewMoreItems('example', {}),
            () => disabled.getCloudflareBypassRequestAsync()
        ]) await assert.rejects(call, /ReadAllComics is unavailable/)
        assert.equal(requests.length, before)
        console.log('PASS: ReadAllComics fully isolated; no network requests or former domain links')
    }
    if (id === 'ReadComicsOnline') {
        const comics = new context.Sources[id]()
        const card = '<div class="group"><a class="block text-sm font-semibold" href="/comic/example">Example &amp; Test</a><img src="/cover.jpg"></div>'
        const listing = '<div class="comic-list-layout"><div class="grid">' + card + card +
            '<div class="group"><a class="block text-sm font-semibold" href="https://unrelated.test/comic/other">External</a></div></div></div>'
        const nextLink = '<nav><a rel="next" href="?page=2">Next</a></nav>'
        responder = () => ({ status: 200, data: listing + nextLink })
        const sections = []
        await comics.getHomePageSections(section => sections.push(section))
        assert.deepEqual(sections.map(x => x.id), ['latest_comic', 'popular_comic'])
        assert(sections.every(x => x.items.length === 1 && x.items[0].mangaId === 'example' && x.containsMoreItems))
        assert.equal(sections[0].items[0].image, 'https://readcomicsonline.ru/cover.jpg')
        assert.equal(sections[0].items[0].title, 'Example & Test')
        assert.deepEqual(requests.slice(-2).map(r => r.url), [
            'https://readcomicsonline.ru/comic-list?sort=latest&page=1',
            'https://readcomicsonline.ru/comic-list?sort=views&page=1'
        ])
        assert.equal((await comics.getViewMoreItems('popular_comic', { page: 2 })).metadata.page, 3)
        assert(requests.at(-1).url.endsWith('sort=views&page=2'))
        responder = () => ({ status: 200, data: listing })
        assert.equal((await comics.getViewMoreItems('latest_comic', {})).metadata, undefined)
        responder = () => ({ status: 200, data: '<h1 class="text-2xl">Example &amp; Test</h1><img class="w-full rounded-xl" src="/cover.jpg"><p class="mt-5 text-sm">Description</p><div class="overflow-hidden border-ink-600"><a href="/comic/example/issue-2"><span class="text-brand-400">Issue 2</span><span class="text-slate-500">24 Dec 2026</span></a></div>' })
        const details = await comics.getMangaDetails('example')
        assert.equal(details.mangaInfo.titles[0], 'Example & Test')
        assert.equal(details.mangaInfo.image, 'https://readcomicsonline.ru/cover.jpg')
        const chapters = await comics.getChapters('example')
        assert.equal(chapters.length, 1)
        assert.equal(chapters[0].id, 'issue-2')
        assert.equal(chapters[0].chapNum, 2)
        responder = () => ({ status: 200, data: '<div id="reader-all"><img data-src="/fixture-page.jpg"><img src="//cdn.example.test/fixture.jpg"></div>' })
        const chapter = await comics.getChapterDetails('example', 'issue-2')
        assert.deepEqual(Array.from(chapter.pages), ['https://readcomicsonline.ru/fixture-page.jpg', 'https://cdn.example.test/fixture.jpg'])
        responder = () => ({ status: 200, data: JSON.stringify({ suggestions: [{ data: 'example', value: 'Example &amp; Test' }] }) })
        assert.equal((await comics.getSearchResults({ title: 'A & B' })).results[0].mangaId, 'example')
        assert(requests.at(-1).url.endsWith('query=A%20%26%20B'))
        responder = () => ({ status: 200, data: '<html>Unrelated content</html>' })
        await assert.rejects(() => comics.getViewMoreItems('latest_comic', {}), /catalogue is unavailable/)
        await assert.rejects(() => comics.getSearchResults({ title: 'example' }), /unexpected response/)
        responder = () => ({ status: 403, data: '' })
        await assert.rejects(() => comics.getViewMoreItems('popular_comic', {}), /HTTP 403/)
        console.log('PASS: ReadComicsOnline catalogue, pagination, metadata, search and failure handling (synthetic fixtures)')
    }
    if (id !== 'McReader') continue
    const reader = new context.Sources[id]()
    const sections = []
    await reader.getHomePageSections(x => sections.push(x))
    assert.deepEqual(sections.map(x => x.id), ['most_viewed', 'new', 'updated'])
    assert(sections.every(x => x.items.length === 1 && x.items[0].mangaId === 'example'))
    assert.equal(sections[0].items[0].image, 'https://www.mgeko.cc/cover.png')
    assert.equal(sections[0].items[0].title, 'Example & Test')
    assert(requests.slice(0, 3).every((r, i) => r.url.includes('sort=' + ['popular_all_time', 'recently_added', 'latest'][i])))
    const next = await reader.getViewMoreItems('new', { page: 2 })
    assert.equal(next.results.length, 1)
    assert(requests.at(-1).url.includes('page=2'))
    responder = () => ({ status: 200, data: '<ul class="novel-list"><li class="novel-item"><a href="/manga/example/"><img src="//example.test/cover.png" alt="Example"></a></li></ul>' })
    assert.equal((await reader.getSearchResults({ title: 'A & B' })).results[0].mangaId, 'example')
    assert(requests.at(-1).url.includes('term=A%20%26%20B'))
    responder = () => ({ status: 200, data: '<button class="chip" data-group="include_genres" data-value="Action">Action</button>' })
    assert.equal((await reader.getSearchTags())[0].tags[0].id, 'Action')
    responder = () => ({ status: 200, data: JSON.stringify({ results_html: html, page: 1, num_pages: 1, total_results: 1 }) })
    const filtered = await reader.getSearchResults({ includedTags: [{ id: 'Action' }] })
    assert(requests.at(-1).url.includes('include_genres=Action'))
    assert.equal(filtered.metadata, undefined)
    responder = () => ({ status: 200, data: '<html>Failed</html>' })
    await assert.rejects(() => reader.getViewMoreItems('new', {}), /invalid catalogue/)
    responder = () => ({ status: 403, data: '' })
    await assert.rejects(() => reader.getViewMoreItems('new', {}), /CLOUDFLARE/)
    console.log('PASS: McReader Discover, pagination, search, tags, URL normalization and response failures')
}
for (const info of manifest.sources) {
    if (!info.desc?.includes('Unofficial')) info.desc = 'Unofficial, unverified compatibility update. ' + (info.desc ?? '')
}
writeFileSync(join(root, 'versioning.json'), JSON.stringify(manifest, null, 2) + '\n')
