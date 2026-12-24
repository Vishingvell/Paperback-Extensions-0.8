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
    version: '2.0.6',
    name: 'ReadComicsOnline',
    icon: 'icon.png',
    author: 'Netsky',
    authorWebsite: 'https://github.com/TheNetsky',
    description: 'Updated catalogue routes and selectors; live access remains unverified.',
    contentRating: ContentRating.MATURE,
    websiteBaseURL: RCO_DOMAIN,
    sourceTags: [],
    intents: SourceIntents.MANGA_CHAPTERS | SourceIntents.HOMEPAGE_SECTIONS | SourceIntents.CLOUDFLARE_BYPASS_REQUIRED
}

export class ReadComicsOnline implements SearchResultsProviding, MangaProviding, ChapterProviding, HomePageSectionsProviding {

    requestManager = App.createRequestManager({
        requestsPerSecond: 4,
        requestTimeout: 15000,
        interceptor: {
            interceptRequest: async (request: Request): Promise<Request> => {

                request.headers = {
                    ...(request.headers ?? {}),
                    ...{
                        'referer': `${RCO_DOMAIN}/`,
                        'user-agent': await this.requestManager.getDefaultUserAgent()
                    }
                }
                return request
            },
            interceptResponse: async (response: Response): Promise<Response> => {
                return response
            }
        }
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
        if (response.status === 403 || response.status === 503) {
            throw new Error(`ReadComicsOnline is blocked or unavailable (HTTP ${response.status}). The source has not been live-verified.`)
        }
        if (response.status < 200 || response.status >= 300 || typeof response.data !== 'string') {
            throw new Error('ReadComicsOnline returned an unexpected response (HTTP ' + response.status + ').')
        }
        return response.data
    }

    async getCloudflareBypassRequestAsync(): Promise<Request> {
        return App.createRequest({
            url: RCO_DOMAIN,
            method: 'GET',
            headers: {
                'referer': `${RCO_DOMAIN}/`,
                'user-agent': await this.requestManager.getDefaultUserAgent()
            }
        })
    }
}
