import {
    SourceManga, Chapter, ChapterDetails, HomeSection, SearchRequest, PagedResults,
    SourceInfo, ContentRating, SourceIntents, Request, SearchResultsProviding,
    MangaProviding, ChapterProviding, HomePageSectionsProviding
} from '@paperback/types'

// The former domain now serves unrelated content. Keep the source ID and
// upstream author intact, but never request or open that domain.
const STATUS_URL = 'https://github.com/Vishingvell/Paperback-Extensions-0.8#source-status'
const UNAVAILABLE = 'ReadAllComics is unavailable: the former website now displays unrelated content. Do not download anything from that page.'

export const ReadAllComicsInfo: SourceInfo = {
    version: '1.0.2',
    name: 'ReadAllComics',
    icon: 'icon.png',
    author: 'Netsky',
    authorWebsite: 'https://github.com/TheNetsky',
    description: 'Unavailable — original website displays unrelated content. Network access disabled for safety.',
    contentRating: ContentRating.EVERYONE,
    websiteBaseURL: STATUS_URL,
    intents: SourceIntents.MANGA_CHAPTERS | SourceIntents.HOMEPAGE_SECTIONS
}

export class ReadAllComics implements SearchResultsProviding, MangaProviding, ChapterProviding, HomePageSectionsProviding {
    getMangaShareUrl(_mangaId: string): string { return STATUS_URL }
    async getMangaDetails(_mangaId: string): Promise<SourceManga> { throw new Error(UNAVAILABLE) }
    async getChapters(_mangaId: string): Promise<Chapter[]> { throw new Error(UNAVAILABLE) }
    async getChapterDetails(_mangaId: string, _chapterId: string): Promise<ChapterDetails> { throw new Error(UNAVAILABLE) }
    async getHomePageSections(_sectionCallback: (section: HomeSection) => void): Promise<void> { throw new Error(UNAVAILABLE) }
    async getViewMoreItems(_sectionId: string, _metadata: any): Promise<PagedResults> { throw new Error(UNAVAILABLE) }
    async getSearchResults(_query: SearchRequest): Promise<PagedResults> { throw new Error(UNAVAILABLE) }
    async getCloudflareBypassRequestAsync(): Promise<Request> { throw new Error(UNAVAILABLE) }
}
