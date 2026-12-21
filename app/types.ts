export type Tab = 'vandaag' | 'herschrijver' | 'vertaler' | 'fraselijst' | 'links' | 'quiz' | 'oefensessie' | 'cloze' | 'artikelen' | 'luisteren' | 'taaleilanden' | 'notities' | 'afbeeldingen' | 'grammatica'

export interface QuizFile {
  id: string
  name: string
}

export interface QuizPair {
  dutch: string
  english: string
  // Set only for pairs built from Fraselijst (not a Drive quiz file) — lets
  // the quiz adjust that phrase's beheersing directly.
  phraseId?: string
}

export interface Meaning {
  translation: string
  examples: string[]
}

export interface WordEntry {
  id: string
  word: string
  meanings: Meaning[]
  tags?: string[]
  beheersing?: 1 | 2 | 3
  lastPracticedAt?: string
  isFavorite?: boolean
  createdAt?: string
  updatedAt: string
}

export interface ListeningLink {
  id: string
  title: string
  url: string
  createdAt: string
  positionSeconds?: number
  phrases?: ListeningPhrase[]
}

export interface ListeningPhrase {
  id: string
  text: string
  imported: boolean
  seconds?: number
}

// A subtitle line from a Drive video that I couldn't make out the first time.
export interface HardToHearPhrase {
  id: string
  text: string
  // Where the subtitle line starts and ends; lines saved before endSeconds existed have none.
  seconds: number
  endSeconds?: number
  createdAt: string
}

// A video with saved hard-to-hear lines; folderId/fileId are null when no video in the
// Luisteren folder has that name (anymore).
export interface HardToHearVideo {
  key: string
  name: string
  folderId: string | null
  fileId: string | null
  phrases: HardToHearPhrase[]
}

// One of my most-used phrases (in English) with the Dutch ways I can say it.
export interface LanguageIsland {
  id: string
  english: string
  options: string[]
  createdAt: string
}

export interface Note {
  id: string
  title: string
  text: string
  createdAt: string
  updatedAt: string
  // Left out of the Grammatica tab; the note itself stays in Notities.
  hiddenInGrammar?: boolean
}

export interface UsefulLink {
  id: string
  title: string
  url: string
  createdAt: string
}

export interface SelectionPopup {
  x: number
  y: number
  text: string
  explanation: string | null
  loading: boolean
}

export interface Phrase {
  id: string
  word: string
  normalizedWord: string
  meanings: Meaning[]
  tags?: string[]
  beheersing?: 1 | 2 | 3
  lastPracticedAt?: string
  isFavorite?: boolean
  createdAt: string
  updatedAt: string
}


export interface ArticleItem {
  id: string
  name: string
  kind: 'folder' | 'article'
}

export interface ArticleFolder {
  id: string
  name: string
  items: ArticleItem[]
}

export interface Article {
  id: string
  name: string
  paragraphs: string[]
}

export interface TranscriptCue {
  start: number
  end: number
  text: string
}

export interface ListeningLesson {
  id: string
  name: string
  mediaFileId: string
  isAudio?: boolean
  // The .srt that belongs to the media file: same name, same folder; its id is null when missing.
  subtitleFileName: string
  subtitleFileId: string | null
  cues: TranscriptCue[]
}

export interface ListeningTreeFile {
  id: string
  name: string
  hasSubtitles: boolean
}

export interface ListeningTreeFolder {
  id: string
  name: string
  folders: ListeningTreeFolder[]
  files: ListeningTreeFile[]
}

export interface VocabularyPicture {
  id: string
  name: string
  topic: string
  // The .txt with the same name next to the picture, holding its meaning.
  textFileId: string | null
}

export interface VocabularyTopic {
  name: string
  pictures: VocabularyPicture[]
}
