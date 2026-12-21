import type { WordEntry } from '../types'

export function practiceScenarioPrompt(phrase: WordEntry, extraWords: WordEntry[] = []): string {
  // Ground the generated situation in the phrase's own meanings/examples, not
  // just the bare Dutch text — some phrases are idiomatic, ambiguous, or have
  // multiple distinct senses, and without this the AI can guess a different
  // meaning than the one the user actually saved. Each meaning keeps its own
  // examples so they don't get mixed up with another sense's context.
  const context = phrase.meanings.map((m, i) => {
    const label = phrase.meanings.length > 1
      ? `Betekenis ${i + 1} (vertaling): "${m.translation}"`
      : `Bedoelde betekenis (vertaling): "${m.translation}"`
    const examplesText = m.examples.length > 0
      ? `Voorbeeldzinnen die deze betekenis/context tonen:\n${m.examples.map(e => `- ${e}`).join('\n')}`
      : null
    return [label, examplesText].filter(Boolean).join('\n')
  }).join('\n\n')

  // The two extra phrases are only a requirement on the student's ANSWER
  // (see evaluateAnswerPrompt + the "Gebruik ook" UI hint) — they must stay
  // out of the generated situation text itself, same as the target phrase.
  const excludedWords = [phrase.word, ...extraWords.map(w => w.word)]
  const exclusionNote = excludedWords.length > 1
    ? `De vraag of opmerking mag GEEN van deze frasen zelf bevatten: ${excludedWords.map(w => `"${w}"`).join(', ')}.`
    : `De vraag of opmerking mag de frase zelf NIET bevatten.`

  return [
    `Je helpt een gebruiker om Nederlandse frasen te leren.`,
    `Genereer één korte, alledaagse vraag of opmerking in het Nederlands,`,
    `waardoor het antwoord heel natuurlijk de volgende frase zou bevatten: "${phrase.word}".`,
    context,
    `Gebruik de vertaling en voorbeelden hierboven om de JUISTE bedoelde betekenis van de frase te bepalen,`,
    `en zorg dat de situatie daar specifiek bij past — niet bij een andere (bijv. letterlijke) betekenis.`,
    exclusionNote,
    `Houd de vraag of opmerking onder de 100 tekens.`,
    `Geef alleen de vraag of opmerking terug, zonder uitleg of aanhalingstekens.`,
  ].filter(Boolean).join('\n')
}

export function evaluateAnswerPrompt(scenario: string, word: string, extraWords: WordEntry[] = []): string {
  const requiredWords = [word, ...extraWords.map(w => w.word)]
  const requirement = requiredWords.length > 1
    ? `De frasen die de student moest gebruiken: ${requiredWords.map(w => `"${w}"`).join(', ')}.\nControleer of ELKE frase daadwerkelijk in het antwoord voorkomt, en benoem het expliciet als er een ontbreekt.`
    : `De frase die de student moest gebruiken: "${word}"`

  return `Je evalueert een Nederlands antwoord van een taalstudent.
Het scenario was: "${scenario}"
${requirement}
Evalueer en corrigeer mijn antwoord met dit exacte formaat:
Evaluatie: ...
Suggestie: ...`
}

export function explainPhrasePrompt(phrase: string, context?: string): string {
  const question = `Leg dit Nederlandse woord of deze zin uit en hoe het wordt gebruikt: "${phrase}"`
  if (!context) return question
  return `${question}\n\nHet komt uit deze tekst, gebruik die als context:\n\n${context}`
}

const ONE_QUESTION_AT_A_TIME = `Stel de vragen één voor één: wacht op mijn antwoord, geef feedback (en verbeter mijn Nederlands), en stel dan pas de volgende vraag.`

// So answering the questions also practices the new vocabulary, not just understanding.
function requiredWordsInstruction(source: string): string {
  return `Noem bij elke vraag 1 tot 3 nieuwe of moeilijke woorden of uitdrukkingen uit ${source} die ik in mijn antwoord moet gebruiken. Controleer in je feedback of ik ze gebruikt heb en of dat goed ging.`
}

export function comprehensionCheckPrompt(articleText: string): string {
  return [
    `Ik leer Nederlands en heb de onderstaande tekst gelezen.`,
    `Controleer mijn begrip van de tekst door mij 7 vragen erover te stellen, in het Nederlands.`,
    `Zet bij elke vraag ongeveer in welke alinea het antwoord staat (bijv. "zie alinea 3"), zodat ik het kan teruglezen.`,
    requiredWordsInstruction('de tekst'),
    ONE_QUESTION_AT_A_TIME,
    ``,
    articleText,
  ].join('\n')
}

// Links to the transcript instead of pasting it: a whole transcript is too long for a URL.
export function listeningComprehensionPrompt(title: string, transcriptUrl: string): string {
  return [
    `Ik leer Nederlands en heb net naar "${title}" geluisterd.`,
    `Het transcript (een .srt-bestand) staat hier: ${transcriptUrl}`,
    `Open het transcript en controleer mijn begrip door mij 7 vragen over de inhoud te stellen, in het Nederlands.`,
    `Zet bij elke vraag ongeveer op welk tijdstip in het transcript het antwoord zit (bijv. "rond 03:20"), zodat ik het kan terugluisteren.`,
    requiredWordsInstruction('het transcript'),
    ONE_QUESTION_AT_A_TIME,
    `Kun je de link niet openen? Zeg dat dan meteen, in plaats van te raden wat erin staat.`,
  ].join('\n')
}

// The folder holds a text file with the steps for adding pictures; ChatGPT follows that instead of steps written here.
export function addVocabularyPicturesPrompt(folderUrl: string): string {
  return [
    `Ik leer Nederlands en oefen woordenschat met afbeeldingen in deze Google Drive-map: ${folderUrl}`,
    `Ik wil nieuwe afbeeldingen aan deze map toevoegen.`,
    `In de map staat een tekstbestand met de instructies (het commando) voor het toevoegen van afbeeldingen. Open de map, lees dat bestand en volg die instructies precies.`,
    `Kun je de map of het bestand niet openen? Zeg dat dan meteen, in plaats van te raden wat erin staat.`,
  ].join('\n')
}

export function checkAnswerPrompt(phrase: string, situation: string, answer: string, extraWords: string[] = []): string {
  const requiredWords = [phrase, ...extraWords]
  const wordsList = requiredWords.map(w => `"${w}"`).join(', ')
  const intro = requiredWords.length > 1
    ? `Ik oefen Nederlands en ben de frasen/woorden ${wordsList} aan het oefenen.`
    : `Ik oefen Nederlands en ben de frase/het woord ${wordsList} aan het oefenen.`
  const checkInstruction = requiredWords.length > 1
    ? `Controleer of ik alle bovenstaande frasen/woorden daadwerkelijk en correct heb gebruikt, en benoem het expliciet als er een ontbreekt.`
    : null

  return [
    `${intro} De situatie was: "${situation}". Mijn antwoord was: "${answer}".`,
    checkInstruction,
    `Geef een korte uitleg waarom mijn antwoord niet klopt (als dat zo is), herhaal mijn poging, voordat je 2-3 concrete suggesties ter verbetering aan mij geven, en ook een engelse zin die de frase gebruikt.`,
  ].filter(Boolean).join(' ')
}

export function translateWordPrompt(word: string): string {
  return `Translate the following Dutch word or phrase into English. Return ONLY the English translation, nothing else: "${word}"`
}

export function generateExamplePrompt(word: string): string {
  return `Generate a natural Dutch example sentence using the phrase "${word}". Provide the Dutch sentence followed by " — " and the English translation. If the phrase has multiple meanings, generate just for one meaning.`
}

export const REWRITE_DUTCH_SENTENCE_PROMPT = `When the user types a Dutch sentence or sentences:
1. Try to guess what it is trying to say in English and respond with: "Seems you are trying to say: [translation]"
2. Explain what was wrong or not optimal (if anything), max 2 short sentences
3. Suggest an alternative Dutch sentence, if applicable`

export const TRANSLATE_TO_DUTCH_PROMPT = 'Give 2 or 3 different natural ways to say the following English sentence in Dutch. Number each option and briefly note any difference in tone or formality if relevant.'

export const EXPLAIN_SELECTION_PROMPT = 'The user is learning Dutch. They highlighted the following word or phrase and want to know what it means. Give a short, clear explanation in English: what it means, and (if it is Dutch) how it is typically used. Keep it to 2-3 sentences max.'

export function languageIslandPrompt(english: string, options: string[]): string {
  return [
    `Ik leer Nederlands. Dit zeg ik vaak in het Engels: "${english}"`,
    `Geef 3 tot 5 natuurlijke manieren om dit in het Nederlands te zeggen, van informeel tot formeel, en zet bij elke optie kort wanneer je hem gebruikt.`,
    options.length > 0
      ? `Deze opties heb ik al:\n${options.map(o => `- ${o}`).join('\n')}\nZeg of ze goed zijn en natuurlijk klinken, en geef andere opties dan deze.`
      : null,
  ].filter(Boolean).join('\n')
}

export function languageIslandsQuizPrompt(islands: { english: string; options: string[] }[]): string {
  return [
    'Ik leer Nederlands. Dit zijn mijn taaleilanden: per frase wat ik wil zeggen in het Engels, met daaronder mijn Nederlandse manieren om het te zeggen.',
    islands.map((island, i) => `${i + 1}. ${island.english}\n${island.options.map(o => `   - ${o}`).join('\n')}`).join('\n'),
    'Overhoor me: stel me voor elke frase, één voor één en in een willekeurige volgorde, een korte vraag of situatie in het Nederlands die ik met die frase moet beantwoorden.',
    'Zet onder elke vraag als hint de Engelse frase, maar niet de Nederlandse opties.',
    'Wacht na elke vraag op mijn antwoord. Geef dan een tabel met 4 kolommen: mijn antwoord, juist of fout, een natuurlijkere herformulering, en je feedback (waarom het goed of fout is). Ga daarna door met de volgende vraag.',
    'Begin meteen met de eerste vraag.',
  ].join('\n')
}

// Overhoren met Claude: one Dutch question per island, answered with one of my options.
export function islandQuizQuestionPrompt(island: { english: string; options: string[] }): string {
  return [
    'Je overhoort een taalstudent Nederlands (B2).',
    `De student wil dit kunnen zeggen: "${island.english}"`,
    `Natuurlijke manieren om dat in het Nederlands te zeggen:\n${island.options.map(o => `- ${o}`).join('\n')}`,
    'Stel één korte, alledaagse vraag of beschrijf een situatie in het Nederlands, waarop de student heel natuurlijk met zo\'n zin antwoordt.',
    'De vraag mag geen van die Nederlandse zinnen bevatten. Houd hem onder de 120 tekens.',
    'Schrijf geen overwegingen, uitleg of verbeterde versies op. Zet alleen je definitieve vraag tussen <vraag> en </vraag>, zonder aanhalingstekens.',
  ].join('\n')
}

// The question inside the last <vraag> tag, so any reasoning Claude writes around it is left out.
export function extractIslandQuestion(response: string): string {
  const tagged = [...response.matchAll(/<vraag>([\s\S]*?)<\/vraag>/gi)].at(-1)
  return (tagged ? tagged[1] : response).trim().replace(/^["'“”„]+|["'“”„]+$/g, '').trim()
}

export function islandQuizEvaluatePrompt(question: string, island: { english: string; options: string[] }): string {
  return [
    'Je beoordeelt het Nederlandse antwoord van een taalstudent (B2).',
    `De vraag was: "${question}"`,
    `De student moest dit zeggen: "${island.english}"`,
    `Goede manieren om dat te zeggen:\n${island.options.map(o => `- ${o}`).join('\n')}`,
    'Het antwoord is goed als het in deze situatie natuurlijk is en hetzelfde zegt, ook als het niet letterlijk een van die zinnen is. Kleine spelfouten mogen.',
    'Antwoord precies in dit formaat, zonder markdown:',
    'Oordeel: goed of fout',
    'Natuurlijker: het antwoord van de student zoals een Nederlander het zou zeggen',
    'Feedback: 1 tot 3 korte zinnen in eenvoudig Nederlands over wat goed of fout is, met daarna tussen haakjes de Engelse vertaling',
  ].join('\n')
}

// Claude's "Oordeel:" line: true for goed, false for fout, null when it's missing.
export function parseIslandVerdict(evaluation: string): boolean | null {
  const match = evaluation.match(/^\s*oordeel:\s*(goed|fout)/im)
  if (!match) return null
  return match[1].toLowerCase() === 'goed'
}

export const TOPIC_SENTENCE_COUNT = 10

type Topic = { title: string; text: string; focus?: string }

function topicBlock(topic: Topic): string {
  return [
    `Onderwerp: ${topic.title}`,
    `Mijn notities:\n${topic.text}`,
    topic.focus ? `Oefen alleen dit deel van het onderwerp: ${topic.focus}. Gebruik de rest van de notities alleen als achtergrond.` : null,
  ].filter(Boolean).join('\n')
}

// Grammatica (betaald): Claude writes the English sentences to translate, each inside <zin> tags.
export function topicSentencesPrompt(topic: Topic, count = TOPIC_SENTENCE_COUNT): string {
  return [
    'Je maakt vertaaloefeningen voor een taalstudent Nederlands (B2).',
    topicBlock(topic),
    `Schrijf ${count} korte, alledaagse Engelse zinnen die de student naar het Nederlands moet vertalen en waarin hij precies deze grammatica moet gebruiken. Wissel de constructies uit de notities af en gebruik verschillende situaties.`,
    'Schrijf geen vertalingen, uitleg of nummers. Zet elke zin apart tussen <zin> en </zin>.',
  ].join('\n')
}

// The sentences inside <zin> tags, or else the non-empty lines without numbering.
export function extractTopicSentences(response: string): string[] {
  const tagged = [...response.matchAll(/<zin>([\s\S]*?)<\/zin>/gi)].map(m => m[1])
  const raw = tagged.length > 0 ? tagged : response.split('\n').map(line => line.replace(/^\s*\d+[.)]\s*/, ''))
  return raw.map(s => s.trim().replace(/^["'“”„]+|["'“”„]+$/g, '').trim()).filter(Boolean)
}

export function topicTranslationEvaluatePrompt(topic: Topic, english: string): string {
  return [
    'Je beoordeelt de Nederlandse vertaling van een taalstudent (B2).',
    topicBlock(topic),
    `De Engelse zin was: "${english}"`,
    'De vertaling is goed als ze natuurlijk Nederlands is, hetzelfde betekent en de grammatica uit de notities goed gebruikt. Kleine spelfouten mogen.',
    'Antwoord precies in dit formaat, zonder markdown:',
    'Oordeel: goed of fout',
    'Natuurlijker: de zin zoals een Nederlander hem zou zeggen',
    'Feedback: 1 tot 3 korte zinnen in eenvoudig Nederlands over wat goed of fout is, vooral over de grammatica, met daarna tussen haakjes de Engelse vertaling',
  ].join('\n')
}

// Grammatica (gratis): the same exercise in ChatGPT.
export function topicTranslationChatGptPrompt(topic: Topic, count = TOPIC_SENTENCE_COUNT): string {
  return [
    'Ik leer Nederlands (B2) en wil deze grammatica oefenen.',
    topicBlock(topic),
    `Geef me ${count} korte, alledaagse Engelse zinnen om naar het Nederlands te vertalen, waarin ik precies deze grammatica moet gebruiken. Wissel de constructies af.`,
    'Geef ze één voor één en wacht na elke zin op mijn vertaling. Geef dan een tabel met 4 kolommen: mijn vertaling, juist of fout, een natuurlijkere versie, en je feedback over de grammatica. Ga daarna door met de volgende zin.',
    'Begin meteen met de eerste zin.',
  ].join('\n')
}
