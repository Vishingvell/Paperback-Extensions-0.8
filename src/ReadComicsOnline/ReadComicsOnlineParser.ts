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

    const title = $('h1.text-2xl').first().text().trim() || $('h2.listmanga-header').first().text().trim()
    if (!title) throw new Error('ReadComicsOnline details are unavailable or have changed.')
    titles.push(decodeHTMLEntity(title))

    const cover = $('img.w-full.rounded-xl, div.boxed img').first()
    const image = imageUrl(cover.attr('data-src') || cover.attr('src'))

    const author = $('div:has(> span:contains(Author:)) > a').first().text().trim() || $('dd', $('dt:contains(Type)').parent()).text().trim()
    const description = decodeHTMLEntity($('p.mt-5.text-sm').first().text().trim() || $('div.manga.well p').text().trim())

    const arrayTags: Tag[] = []
    for (const tag of $('dd.tag-links a, dl div:contains(Genres:) a').toArray()) {
        const label: string = $(tag).text().trim()
        const id: string = $(tag).attr('href')?.split('/').pop() ?? ''

        if (!id || !label) continue
        arrayTags.push({ id: id, label: label })
    }
    const tagSections: TagSection[] = [App.createTagSection({ id: '0', label: 'genres', tags: arrayTags.map(x => App.createTag(x)) })]

    const rawStatus = $('div.flex.flex-wrap.gap-2 span.rounded-full, span.label').text().trim()
    let status = 'Ongoing'
    if (rawStatus.toUpperCase().includes('COMPLETED')) status = 'Completed'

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

    const candidates = $('.overflow-hidden.border-ink-600 > a[href], ul.chapters li a[href]').toArray()
    const seen = new Set<string>()
    for (const anchor of candidates) {
        const href = ($(anchor).attr('href') ?? '').replace(/^https:\/\/readcomicsonline\.ru(?=\/)/i, '')
        const match = href.match(/^\/?comic\/([^/?#]+)\/([^/?#]+)\/?(?:[?#].*)?$/)
        if (!match || match[1] !== mangaId || !/^[a-z0-9_.-]+$/i.test(match[2]) || seen.has(match[2])) continue
        const chapterId = match[2]
        const title = $('.text-brand-400, h5.chapter-title-rtl', anchor).first().text().trim() ||
            $(anchor).text().trim()
        if (!title) continue

        const parsed = Number(chapterId)
        const chapterNumber = title.match(/(?:chapter|issue|#)\s*([0-9]+(?:\.[0-9]+)?)/i)?.[1]
        const chapNum = Number.isFinite(parsed) ? parsed : Number(chapterNumber ?? '0')
        const dateText = $('.text-slate-500', anchor).first().text().trim() ||
            $(anchor).closest('li').find('div.date-chapter-title-rtl').last().text().trim()
        const date = new Date(dateText)
        seen.add(chapterId)
        chapters.push({
            id: chapterId, name: decodeHTMLEntity(title), langCode: '🇬🇧',
            chapNum, time: Number.isNaN(date.getTime()) ? new Date(0) : date,
            sortingIndex: sortingIndex--, volume: 0, group: ''
        })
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

    for (const images of $('#reader-all img, div#all img').toArray()) {
        const image = imageUrl($(images).attr('data-src') || $(images).attr('src'))
        if (image) pages.push(image)
    }

    if (!pages.length) throw new Error('ReadComicsOnline reader is unavailable or has changed.')
    const chapterDetails = App.createChapterDetails({
        id: chapterId,
        mangaId: mangaId,
        pages: pages
    })
    return chapterDetails
}

// Public selector-change report: https://github.com/keiyoushi/extensions-source/pull/16801
// Only keep catalogue links belonging to the configured comics origin.
const domain = 'https://readcomicsonline.ru'

const imageUrl = (raw?: string): string => {
    const value = raw?.trim() ?? ''
    if (value.startsWith('//')) return 'https:' + value
    if (value.startsWith('/')) return domain + value
    return /^https:\/\//i.test(value) ? value : ''
}

const comicId = (href?: string): string => {
    const path = (href ?? '').replace(/^https:\/\/readcomicsonline\.ru(?=\/)/i, '')
    return path.match(/^\/?comic\/([a-z0-9_-]+)\/?(?:[?#].*)?$/i)?.[1] ?? ''
}

export const parseCatalogue = ($: CheerioAPI): PartialSourceManga[] => {
    const results: PartialSourceManga[] = []
    const seen = new Set<string>()
    for (const card of $('div.comic-list-layout .grid > .group').toArray()) {
        const link = $('a.block.text-sm.font-semibold[href]', card).first()
        const id = comicId(link.attr('href'))
        const title = decodeHTMLEntity(link.text().trim())
        if (!id || !title || seen.has(id)) continue
        const cover = $('img', card).first()
        results.push(App.createPartialSourceManga({
            mangaId: id, title, image: imageUrl(cover.attr('data-src') || cover.attr('src'))
        }))
        seen.add(id)
    }
    return results
}

export const hasNextPage = ($: CheerioAPI): boolean => $('nav a[rel="next"][href]').length > 0

export const parseSearch = (data: string): PartialSourceManga[] => {
    const comics: PartialSourceManga[] = []
    const collectedIds: string[] = []

    let parsedData: any
    try { parsedData = JSON.parse(data) } catch {
        throw new Error('ReadComicsOnline search returned an unexpected response.')
    }
    if (!Array.isArray(parsedData?.suggestions)) throw new Error('ReadComicsOnline search format has changed.')
    for (const item of parsedData.suggestions) {
        const id: string = typeof item?.data === 'string' ? item.data : ''
        if (!/^[a-z0-9_-]+$/i.test(id)) continue
        const image = `https://readcomicsonline.ru/uploads/manga/${id}/cover/cover_250x350.jpg`
        const title: string = typeof item?.value === 'string' ? item.value : ''

        if (!id || !title || collectedIds.includes(id)) continue
        comics.push(App.createPartialSourceManga({
            mangaId: id,
            image: image,
            title: decodeHTMLEntity(title)
        }))

        collectedIds.push(id)
    }

    return comics
}
