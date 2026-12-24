import {
    Chapter,
    ChapterDetails,
    Tag,
    SourceManga,
    PartialSourceManga,
    TagSection
} from '@paperback/types'

import { decode as decodeHTMLEntity } from 'html-entities'
import { CheerioAPI } from 'cheerio'

export const parseMangaDetails = ($: CheerioAPI, mangaId: string): SourceManga => {
    const titles: string[] = []

    titles.push(decodeHTMLEntity($('img', 'div.fixed-img').attr('alt')?.trim() ?? ''))
    const altTitles = $('h2.alternative-title.text1row', 'div.main-head').text().trim().split(',')
    for (const title of altTitles) {
        titles.push(decodeHTMLEntity(title))
    }

    const image = $('img', 'div.fixed-img').attr('data-src') ?? ''
    const author = $('span', 'div.author').next().text().trim()
    const description = decodeHTMLEntity($('p.description').text().split('The Summary is\n\n')[1]?.trim() ?? '')

    const arrayTags: Tag[] = []
    for (const tag of $('li', 'div.categories').toArray()) {
        const label = $(tag).text().trim()
        const id = encodeURI($(tag).text().trim())

        if (!id || !label) continue
        arrayTags.push({ id: id, label: label })
    }
    const tagSections: TagSection[] = [App.createTagSection({ id: '0', label: 'genres', tags: arrayTags.map(x => App.createTag(x)) })]

    const rawStatus = $('small:contains(Status)', 'div.header-stats').prev().text().trim()
    let status = 'ONGOING'
    switch (rawStatus.toUpperCase()) {
        case 'ONGOING':
            status = 'Ongoing'
            break
        case 'COMPLETED':
            status = 'Completed'
            break
        default:
            status = 'Ongoing'
            break
    }

    return App.createSourceManga({
        id: mangaId,
        mangaInfo: App.createMangaInfo({
            titles: titles,
            image: image,
            status: status,
            author: author,
            artist: author,
            tags: tagSections,
            desc: description
        })
    })
}

export const parseChapters = ($: CheerioAPI, mangaId: string): Chapter[] => {
    const chapters: Chapter[] = []
    let sortingIndex = 0

    for (const chapter of $('li', 'ul.chapter-list').toArray()) {
        const title = decodeHTMLEntity($('strong.chapter-title', chapter).text().trim())
        const chapterId: string = $('a', chapter).attr('href')?.replace(/\/$/, '')?.split('/').pop() ?? ''
        if (!chapterId) continue

        const datePieces = $('time.chapter-update', chapter).attr('datetime')?.split(',') ?? []
        const date = new Date(String(`${datePieces[0]}, ${datePieces[1]}`))
        const chapNumRegex = title.match(/(\d+)(?:[-.]\d+)?/)

        let chapNum = 0
        if (chapNumRegex && chapNumRegex[1]) {
            let chapRegex = chapNumRegex[1]
            if (chapRegex.includes('-')) chapRegex = chapRegex.replace('-', '.')
            chapNum = Number(chapRegex)
        }

        chapters.push({
            id: chapterId,
            name: `Chapter ${chapNum}`,
            langCode: '🇬🇧',
            chapNum: chapNum,
            time: date,
            sortingIndex,
            volume: 0,
            group: ''
        })
        sortingIndex--
    }

    if (chapters.length == 0) {
        throw new Error(`Couldn't find any chapters for mangaId: ${mangaId}!`)
    }

    return chapters.map(chapter => {
        chapter.sortingIndex += chapters.length
        return App.createChapter(chapter)
    })
}

export const parseChapterDetails = ($: CheerioAPI, mangaId: string, chapterId: string): ChapterDetails => {
    const pages: string[] = []
    for (const img of $('.page-in img[onerror]').toArray()) {
        let image = $(img).attr('src') ?? ''
        if (!image) image = $(img).attr('data-src') ?? ''
        if (!image) continue
        pages.push(image)
    }

    const chapterDetails = App.createChapterDetails({
        id: chapterId,
        mangaId: mangaId,
        pages: pages
    })
    return chapterDetails
}

// Catalogue markup returned by the current browse-comics/data endpoint.
const coverUrl = (image: string, domain: string): string =>
    image.startsWith('//') ? 'https:' + image : image.startsWith('/') ? domain + image : image

export const parseCatalogueCards = ($: CheerioAPI, domain: string, sort = ''): PartialSourceManga[] => {
    const results: PartialSourceManga[] = []
    const seen = new Set<string>()
    for (const card of $('article.comic-card').toArray()) {
        const link = $("a[href*='/manga/']", card).first().attr('href') ?? ''
        const id = /\/manga\/([^/?#]+)/.exec(link)?.[1]
        const img = $('img', card).first()
        const title = $('.comic-card__title', card).text().trim() || (img.attr('alt') ?? '').trim()
        if (!id || !title || seen.has(id)) continue
        seen.add(id)
        const image = coverUrl(img.attr('data-src') || img.attr('src') || '', domain)
        const rating = $('.comic-card__stat--rating', card).text().replace(/[⭐★]/g, '').trim()
        const views = $('.stat-alltime', card).text().trim()
        const subtitle = sort === 'popular_all_time' && views ? views + ' views' : rating ? '★ ' + rating : ''
        results.push(App.createPartialSourceManga({ mangaId: id, title: decodeHTMLEntity(title), image, subtitle }))
    }
    return results
}

export const parseTags = ($: CheerioAPI): TagSection[] => {
    const tags: Tag[] = []
    for (const chip of $("button.chip[data-group='include_genres']").toArray()) {
        const value = $(chip).attr('data-value')
        if (value) tags.push(App.createTag({ id: value, label: value }))
    }
    if (!tags.length) {
        for (const tag of $('.genre-select-i > label').toArray()) {
            const value = $(tag).attr('for')
            if (value) tags.push(App.createTag({ id: value, label: value }))
        }
    }
    return [App.createTagSection({ id: '0', label: 'genres', tags })]
}

export const parseSearch = ($: CheerioAPI, domain: string): PartialSourceManga[] => {
    const results: PartialSourceManga[] = []
    const seen = new Set<string>()
    for (const item of $('ul.novel-list li.novel-item').toArray()) {
        const link = $("a[href*='/manga/']", item).first().attr('href') ?? ''
        const id = /\/manga\/([^/?#]+)/.exec(link)?.[1]
        const img = $('img', item).first()
        const title = (img.attr('alt') || $('h4.novel-title', item).text()).trim()
        if (!id || !title || seen.has(id)) continue
        seen.add(id)
        results.push(App.createPartialSourceManga({
            mangaId: id,
            title: decodeHTMLEntity(title),
            image: coverUrl(img.attr('data-src') || img.attr('src') || '', domain),
            subtitle: $('div.novel-stats > strong', item).text().trim()
        }))
    }
    return results
}
