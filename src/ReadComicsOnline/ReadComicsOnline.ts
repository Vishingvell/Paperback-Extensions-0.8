import {
    SourceManga,
    Chapter,
    ChapterDetails,
    HomeSection,
    SearchRequest,
    PagedResults,
    SourceInfo,
    ContentRating,
    Request,
    Response,
    SourceIntents,
    ChapterProviding,
    MangaProviding,
    SearchResultsProviding,
    HomePageSectionsProviding,
    CloudflareBypassRequestProviding,
    HomeSectionType
} from '@paperback/types'

import * as cheerio from 'cheerio'

import {
    parseChapterDetails,
    parseChapters,
    parseMangaDetails,
    parseCatalogue,
    hasNextPage,
    parseSearch
} from './ReadComicsOnlineParser'

const RCO_DOMAIN = 'https://readcomicsonline.ru'

export const ReadComicsOnlineInfo: SourceInfo = {
    version: '2.0.7',
    name: 'ReadComicsOnline',
    icon: 'icon.png',
    author: 'Netsky',
    authorWebsite: 'https://github.com/TheNetsky',
    description: 'Experimental: updated catalogue and explicit challenge handling; Paperback 0.8 session access remains unverified.',
    contentRating: ContentRating.MATURE,
    websiteBaseURL: RCO_DOMAIN,
    sourceTags: [],
    intents: SourceIntents.MANGA_CHAPTERS | SourceIntents.HOMEPAGE_SECTIONS | SourceIntents.CLOUDFLARE_BYPASS_REQUIRED
}

export class ReadComicsOnline implements SearchResultsProviding, MangaProviding, ChapterProviding, HomePageSectionsProviding, CloudflareBypassRequestProviding {

    // Leave HTTP headers and the normal browser session to Paperback's native
    // request manager. Do not import challenge cookies or override its user agent.
    requestManager = App.createRequestManager({
        requestsPerSecond: 2,
        requestTimeout: 15000
    })

    getMangaShareUrl(mangaId: string): string { return `${RCO_DOMAIN}/comic/${mangaId}` }

    async getMangaDetails(mangaId: string): Promise<SourceManga> {
        const request = App.createRequest({
            url: `${RCO_DOMAIN}/comic/${mangaId}`,
            method: 'GET'
        })

        const response = await this.requestManager.schedule(request, 1)
        const $ = cheerio.load(this.validateResponse(response))
        return parseMangaDetails($, mangaId)
    }

    async getChapters(mangaId: string): Promise<Chapter[]> {
        const request = App.createRequest({
            url: `${RCO_DOMAIN}/comic/${mangaId}`,
            method: 'GET'
        })

        const response = await this.requestManager.schedule(request, 1)
        const $ = cheerio.load(this.validateResponse(response))
        return parseChapters($, mangaId)
    }

    async getChapterDetails(mangaId: string, chapterId: string): Promise<ChapterDetails> {
        const request = App.createRequest({
            url: `${RCO_DOMAIN}/comic/${mangaId}/${chapterId}`,
            method: 'GET'
        })

        const response = await this.requestManager.schedule(request, 1)
        const $ = cheerio.load(this.validateResponse(response))
        return parseChapterDetails($, mangaId, chapterId)
    }

    private async getCatalogue(sort: 'latest' | 'views', page: number): Promise<PagedResults> {
        const url = RCO_DOMAIN + '/comic-list?sort=' + sort + '&page=' + page
        const response = await this.requestManager.schedule(App.createRequest({ url, method: 'GET' }), 1)
        const $ = cheerio.load(this.validateResponse(response))
        const results = parseCatalogue($)
        if (!$('div.comic-list-layout').length || !results.length) {
            throw new Error('ReadComicsOnline catalogue is unavailable or has changed; no comic entries could be parsed.')
        }
        return App.createPagedResults({ results, metadata: hasNextPage($) ? { page: page + 1 } : undefined })
    }

    async getHomePageSections(sectionCallback: (section: HomeSection) => void): Promise<void> {
        const sections = [
            { id: 'latest_comic', title: 'Latest Comics', sort: 'latest' as const },
            { id: 'popular_comic', title: 'Most Popular Comics', sort: 'views' as const }
        ]
        for (const section of sections) {
            const page = await this.getCatalogue(section.sort, 1)
            const home = App.createHomeSection({
                id: section.id, title: section.title, containsMoreItems: !!page.metadata,
                type: HomeSectionType.singleRowNormal
            })
            home.items = page.results
            sectionCallback(home)
        }
    }

    async getViewMoreItems(homepageSectionId: string, metadata: any): Promise<PagedResults> {
        const page = Math.max(1, Number(metadata?.page) || 1)
        if (homepageSectionId === 'latest_comic') return this.getCatalogue('latest', page)
        if (homepageSectionId === 'popular_comic') return this.getCatalogue('views', page)
        throw new Error('ReadComicsOnline: unsupported catalogue section.')
    }

    async getSearchResults(query: SearchRequest): Promise<PagedResults> {
        const request = App.createRequest({
            url: `${RCO_DOMAIN}/search?query=${encodeURIComponent(query.title ?? '')}`,
            method: 'GET'
        })

        const response = await this.requestManager.schedule(request, 1)
        const manga = parseSearch(this.validateResponse(response))

        return App.createPagedResults({
            results: manga
        })

    }

    private validateResponse(response: Response): string {
        const data = typeof response.data === 'string' ? response.data : ''
        const mitigation = Object.entries(response.headers ?? {})
            .find(([key]) => key.toLowerCase() === 'cf-mitigated')?.[1]
        const challengePage = /<title[^>]*>\s*Just a moment\s*(?:\.\.\.|…)\s*<\/title>/i.test(data) ||
            /(?:id=["']challenge-form["']|window\._cf_chl_opt\s*=)/i.test(data)
        if (String(mitigation ?? '').toLowerCase() === 'challenge' ||
            challengePage || response.status === 403 || response.status === 503) {
            throw new Error('ReadComicsOnline access denied (HTTP ' + response.status +
                '). Complete the normal Paperback cloud-icon verification. If it repeats, ' +
                'the site is not accepting the app session; its catalogue cannot be loaded.')
        }
        if (response.status < 200 || response.status >= 300 || !data.trim()) {
            throw new Error('ReadComicsOnline returned an unexpected response (HTTP ' + response.status + ').')
        }
        return data
    }

    // Use the documented Paperback 0.8 native session entry point as-is.
    async getCloudflareBypassRequestAsync(): Promise<Request> {
        return App.createRequest({
            url: RCO_DOMAIN,
            method: 'GET'
        })
    }
}
