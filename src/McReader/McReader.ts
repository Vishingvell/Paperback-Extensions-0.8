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
    TagSection,
    SourceIntents,
    ChapterProviding,
    MangaProviding,
    SearchResultsProviding,
    HomePageSectionsProviding,
    HomeSectionType
} from '@paperback/types'

import * as cheerio from 'cheerio'

import {
    parseChapterDetails,
    parseChapters,
    parseCatalogueCards,
    parseMangaDetails,
    parseSearch,
    parseTags
} from './McReaderParser'

const MCR_DOMAIN = 'https://www.mgeko.cc'

export const McReaderInfo: SourceInfo = {
    version: '2.0.14',
    name: 'McReader',
    icon: 'icon.png',
    author: 'Netsky',
    authorWebsite: 'https://github.com/TheNetsky',
    description: 'Unofficial, unverified compatibility update for McReader (Paperback 0.8)',
    contentRating: ContentRating.MATURE,
    websiteBaseURL: MCR_DOMAIN,
    sourceTags: [],
    intents: SourceIntents.MANGA_CHAPTERS | SourceIntents.HOMEPAGE_SECTIONS | SourceIntents.CLOUDFLARE_BYPASS_REQUIRED
}

export class McReader implements SearchResultsProviding, MangaProviding, ChapterProviding, HomePageSectionsProviding {

    requestManager = App.createRequestManager({
        requestsPerSecond: 4,
        requestTimeout: 15000,
        interceptor: {
            interceptRequest: async (request: Request): Promise<Request> => {
                request.headers = {
                    ...(request.headers ?? {}),
                    ...{
                        'referer': `${MCR_DOMAIN}/`,
                        'user-agent': await this.requestManager.getDefaultUserAgent()
                    }
                }
                return request
            },
            interceptResponse: async (response: Response): Promise<Response> => {
                return response
            }
        }
    });

    getMangaShareUrl(mangaId: string): string { return `${MCR_DOMAIN}/manga/${mangaId}` }

    async getMangaDetails(mangaId: string): Promise<SourceManga> {
        const request = App.createRequest({
            url: `${MCR_DOMAIN}/manga/${mangaId}`,
            method: 'GET'
        })

        const response = await this.requestManager.schedule(request, 1)
        this.CloudFlareError(response.status)
        const $ = cheerio.load(response.data as string)
        return parseMangaDetails($, mangaId)
    }

    async getChapters(mangaId: string): Promise<Chapter[]> {
        const request = App.createRequest({
            url: `${MCR_DOMAIN}/manga/${mangaId}/all-chapters`,
            method: 'GET'
        })

        const response = await this.requestManager.schedule(request, 1)
        this.CloudFlareError(response.status)
        const $ = cheerio.load(response.data as string)
        return parseChapters($, mangaId)
    }

    async getChapterDetails(mangaId: string, chapterId: string): Promise<ChapterDetails> {
        const request = App.createRequest({
            url: `${MCR_DOMAIN}/reader/en/${chapterId}`,
            method: 'GET'
        })

        const response = await this.requestManager.schedule(request, 1)
        this.CloudFlareError(response.status)
        const $ = cheerio.load(response.data as string)
        return parseChapterDetails($, mangaId, chapterId)
    }

    private async requestText(url: string): Promise<string> {
        const response = await this.requestManager.schedule(App.createRequest({ url, method: 'GET' }), 1)
        this.CloudFlareError(response.status)
        if (response.status < 200 || response.status >= 300) {
            throw new Error('McReader catalogue request failed (HTTP ' + response.status + ')')
        }
        return response.data as string
    }

    private async getCatalogue(sort: string, page: number, genres: string[] = []): Promise<PagedResults> {
        const url = MCR_DOMAIN + '/browse-comics/data/?page=' + page +
            '&sort=' + encodeURIComponent(sort) + '&safe_mode=1' +
            (genres.length ? '&include_genres=' + encodeURIComponent(genres.join(',')) : '')
        const data = await this.requestText(url)
        let json: { results_html: string, page: number, num_pages: number, total_results?: number }
        try {
            json = JSON.parse(data)
        } catch {
            throw new Error('McReader returned an invalid catalogue response.')
        }
        if (!json || typeof json.results_html !== 'string' ||
            !Number.isFinite(Number(json.page)) || !Number.isFinite(Number(json.num_pages))) {
            throw new Error('McReader returned an unexpected catalogue format.')
        }
        const results = parseCatalogueCards(cheerio.load(json.results_html), MCR_DOMAIN, sort)
        if (!results.length && Number(json.total_results) > 0) {
            throw new Error('McReader returned catalogue entries that could not be parsed.')
        }
        return App.createPagedResults({
            results,
            metadata: Number(json.page) < Number(json.num_pages) && results.length
                ? { page: Number(json.page) + 1 } : undefined
        })
    }

    async getHomePageSections(sectionCallback: (section: HomeSection) => void): Promise<void> {
        const sections = [
            { id: 'most_viewed', title: 'Most Viewed', sort: 'popular_all_time', type: HomeSectionType.singleRowLarge },
            { id: 'new', title: 'New', sort: 'recently_added', type: HomeSectionType.singleRowNormal },
            { id: 'updated', title: 'Latest Updated', sort: 'latest', type: HomeSectionType.singleRowNormal }
        ]
        for (const item of sections) {
            const page = await this.getCatalogue(item.sort, 1)
            if (!page.results.length) throw new Error('McReader returned no catalogue entries for ' + item.title)
            const section = App.createHomeSection({
                id: item.id, title: item.title, type: item.type, containsMoreItems: Boolean(page.metadata)
            })
            section.items = page.results
            sectionCallback(section)
        }
    }

    async getViewMoreItems(homepageSectionId: string, metadata: any): Promise<PagedResults> {
        if (metadata?.completed) return App.createPagedResults({ results: [], metadata: undefined })
        const sorts: Record<string, string> = { most_viewed: 'popular_all_time', new: 'recently_added', updated: 'latest' }
        const sort = sorts[homepageSectionId]
        if (!sort) throw new Error('Unknown McReader section: ' + homepageSectionId)
        return this.getCatalogue(sort, metadata?.page ?? 1)
    }

    async getSearchTags(): Promise<TagSection[]> {
        const html = await this.requestText(MCR_DOMAIN + '/browse-comics/')
        return parseTags(cheerio.load(html))
    }

    async getSearchResults(query: SearchRequest, metadata: any): Promise<PagedResults> {
        if (metadata?.completed) return App.createPagedResults({ results: [], metadata: undefined })
        const title = (query.title ?? '').trim()
        if (!title) {
            const genres = (query.includedTags ?? []).map(tag => tag.id)
            return this.getCatalogue('rating', metadata?.page ?? 1, genres)
        }
        const html = await this.requestText(MCR_DOMAIN + '/autocomplete/?term=' + encodeURIComponent(title))
        const $ = cheerio.load(html)
        const cards = parseCatalogueCards($, MCR_DOMAIN)
        const results = cards.length ? cards : parseSearch($, MCR_DOMAIN)
        return App.createPagedResults({ results, metadata: undefined })
    }

    CloudFlareError(status: number): void {
        if (status == 503 || status == 403) {
            throw new Error(`CLOUDFLARE BYPASS ERROR:\nPlease go to the homepage of <${McReader.name}> and press the cloud icon.`)
        }
    }

    async getCloudflareBypassRequestAsync(): Promise<Request> {
        return App.createRequest({
            url: MCR_DOMAIN,
            method: 'GET',
            headers: {
                'referer': `${MCR_DOMAIN}/`,
                'user-agent': await this.requestManager.getDefaultUserAgent()
            }
        })
    }
}
