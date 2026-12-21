---
description: 'Zeg Het Maar — Dutch Rewriter project instructions'
applyTo: '**/*'
---

# Zeg Het Maar — Dutch Rewriter

A web app for learning Dutch. Users can submit Dutch text for AI-powered feedback,
translate English sentences into Dutch, manage a personal phrase list, practice phrases
in mini AI-graded conversations, keep a list of handy links and write personal notes.

## Architecture

- **Frontend:** Next.js 15+ (App Router), React 19, Tailwind CSS 4.
- **Backend:** Next.js API route handlers (`app/api/*`) — no separate server process.
- **AI Provider:** Claude Haiku 5.5 on Amazon Bedrock, through the Anthropic Bedrock SDK
  (`app/lib/bedrockChat.ts`). The model values in `MODEL_OPTIONS` are Bedrock model ids; Haiku 5.5
  is called through the EU inference profile `eu.anthropic.claude-haiku-5-5` (it has no in-region
  access, only the `eu.`/`global.` profiles). OpenRouter and its free models were removed.
- **Auth:** Google login via NextAuth (`auth.ts`), restricted to an allowlist of emails.
  Only used to gate writes to the phrase list — reading and the AI tabs work when logged out.
  The login also asks for full Drive access (offline, with consent every time), so the Afbeeldingen
  tab can upload pictures into my Drive as me; the refresh token is saved in MongoDB.
- **Storage:** all data lives behind the `AppStore` interface (`app/lib/store/types.ts`); routes only use
  `store` from `app/lib/store`. The only implementation is `mongoStore` (MongoDB, e.g. Atlas,
  `app/lib/store/mongoStore.ts`): one collection per kind of data, including the Handige links
  (`usefulLinks`) and the Notities (`notes`). Google Drive is only used to read the quiz, article
  and listening folders.

Everything is served from a single Next.js process on a single port.

## Key Files

| Path | Purpose |
|---|---|
| `app/page.tsx` | Server component wrapper; delegates to `HomeClient` |
| `app/HomeClient.tsx` | Thin shell: opens on Vandaag, tab switching via the side menu (desktop) or bottom bar (phone), a heading with the open tab's name, the five practice trackers, wires hooks to tab components |
| `app/components/AppNav.tsx` + `app/components/TabIcon.tsx` | `SideNav` (md and up: brand, Vandaag, every tab under its group heading, ✓ after a goal done today, Instellingen at the bottom) and `BottomNav` (phone: Vandaag, Oefenen, Fraselijst, Luisteren, Meer; Oefenen and Meer open a sheet with the tabs of their groups, Meer also holds Instellingen); one stroke icon per tab |
| `app/config/tabs.ts` | `ALL_TABS` (every tab except `vandaag`), `TAB_LABELS`, `TAB_GROUPS` (Oefenen incl. Afbeeldingen and Grammatica, Lezen & luisteren, Mijn lijsten, Hulpmiddelen; the menu always shows every tab, Instellingen doesn't hide tabs), `orderTabGroups` (each group's tabs in my order) and `isTab` (for `?tab=`) |
| `app/hooks/useTabOrder.ts` | Instellingen → "Volgorde van het menu": per group ↑/↓ moves a tab inside its group (not to another group); the order is saved per device in `localStorage` under `tab-order` (`normalizeTabOrder` drops unknown tabs and adds new ones at their default place) and used by `SideNav` and `BottomNav` (`groups` prop) |
| `app/components/VandaagTab.tsx` + `app/lib/dailyGoals.ts` | Vandaag start page: the date, how many daily goals are done and a "Volgende: …" button to the first open tab goal, the streak (`currentStreak` over `goalPracticedDays`: days in a row with a daily goal done — the other day counters (Quiz, Cloze, …) don't count; today not done yet counts back from yesterday) with this week Monday–Sunday (`weekDates`), and four daily goals: Taaleilanden and Afbeeldingen (`DAILY_GOALS`/`dailyGoalsFor`, a card each with Start/Nog een ronde) and two exercises I do in ChatGPT outside the app (`CHATGPT_GOALS`/`chatGptGoalsFor`: Schrijfoefening and Actiebeschrijvingsoefening, log types `schrijven` and `actiebeschrijving`, always shown; only checked in by hand with "Vandaag gedaan", "Annuleren" undoes it; "Volgende" only points to tabs), then the 4 newest phrases (`newestWords` in `wordFilters.ts`); logged out it asks you to log in instead of showing goals. The `voorzetsels` log type still exists in the API but is no longer a goal |
| `app/components/FocusScreen.tsx` + `app/components/MarkButtons.tsx` | The dark full-screen view every practice session runs in (Cloze, Quiz, Taaleilanden): "✕ Stoppen", title, `n / total` with a progress bar, a status line and the shortcuts below; it stops the page behind it from scrolling. Its content keeps its normal Tailwind classes: `.focus-mode` in `globals.css` redefines Tailwind's color variables to dark ones. `MarkButtons` is the shared "✗ Fout (1)" / "✓ Goed (2)" pair, big and stuck to the bottom on a phone |
| `app/lib/theme.ts` + `app/hooks/useTheme.ts` | Dark mode: Instellingen → Weergave (Systeem/Licht/Donker, default Systeem, saved per device in `localStorage` under `theme`). The choice puts `dark` on `<html>`; `THEME_INIT_SCRIPT` (inline in `<head>` from `app/layout.tsx`) does that before the first paint, on every page, and follows the system setting while the choice is Systeem; `useTheme` switches it right away when you pick another one. The colors come from the same variable swap as the focus screen (see Important Design Decisions) |
| `app/hooks/useRevealMarkShortcuts.ts` | Space/Enter shows the answer, then 1 = Fout and 2 = Goed (not in a text field, with ⌘/Ctrl/Alt or while a modal is open); shared by Cloze kaarten, Quiz, Taaleilanden and Afbeeldingen |
| `app/hooks/useWords.ts` | Fraselijst state + CRUD calls to `/api/words` |
| `app/hooks/useAiChat.ts` | Herschrijver + Vertaler state, selection popup, calls to `/api/chat` |
| `app/hooks/usePracticeEngine.ts` | Shared prompt-generation + answer-evaluation for a single phrase, used by both `usePhrasePractice` and `useOefenSessie`; exposes both a stateful `generatePrompt` and a raw `fetchPromptFor` for prefetch-aware callers |
| `app/hooks/usePhrasePractice.ts` | Practice modal state: generates a prompt, evaluates the user's answer |
| `app/hooks/useOefenSessie.ts` | Oefensessie tab state: preview/session phrases, navigation, and a prompt cache (`Map` keyed by phrase id, in-flight fetches deduped) that prefetches every previewed phrase's prompt in the background as soon as the preview loads |
| `app/hooks/useNotes.ts` + `app/components/NotitiesTab.tsx` + `app/api/notes/route.ts` + `app/lib/notes.ts` | Notities tab (key `notities`, under Mijn lijsten): write a note (title optional, ⌘/Ctrl+Enter or Opslaan saves), each a collapsible `<details>` headed by its title or else its first line (`noteHeading`) and last-changed date, edit title and text (`EditableText`, `multiline` for the text: a text area where ⌘/Ctrl+Enter saves) and delete with `ConfirmDeleteButton`; a search box over title and text (`filterNotes`). Stored in the `notes` collection in MongoDB, newest first (`store.notes`, an update sets `updatedAt`). The route GET/POST `{ title?, text }`/PUT `{ id, title?, text?, hiddenInGrammar? }`/DELETE `{ id }` rejects empty text; login required |
| `app/hooks/useDriveList.ts` | Shared client state for a Drive-backed list behind a route that returns the whole list on every request: `load` (once), `saveAsync(method, body, fallbackError)` → whether it worked, plus `loading`/`saving`/`error`; used by `useUsefulLinks` and `useNotes` |
| `app/hooks/useUsefulLinks.ts` + `app/components/HandigeLinksTab.tsx` + `app/api/useful-links/route.ts` | Handige links tab (key `links`): add (name optional, the URL is used then), edit (name and URL, through the shared `app/components/EditableText.tsx` row, also used by Taaleilanden) and delete (`ConfirmDeleteButton`) links. Stored in the `usefulLinks` collection in MongoDB, in the order added (`store.usefulLinks`). The route GET/POST `{ title?, url }`/PUT `{ id, title?, url? }`/DELETE `{ id }` only accepts http(s) URLs (`parseWebUrl` in `app/lib/url.ts`, also used by `isYouTubeUrl`); login required |
| `app/hooks/useCloze.ts` | Cloze tab state. The tab only starts `gemengd` sessions now; the hook still supports the single modes it mixes: `typen` (type the missing word, Clozemaster-style) and `kaarten` (Anki-style flip cards built by `buildFlashcards`: `reveal()` then `markAndNext(correct)`; below each card an unchecked text field (`app/components/CardScratchField.tsx`) to type your answer, where Enter flips the card; each phrase produces two shuffled cards with a per-card `reversed` flag for both directions); plus `gemengd`, which shuffles both kinds into one session (each item carries its own `mode`, exposed as `questionMode`, and counts toward that mode's daily counter); a wrong answer is requeued 2–5 cards later in all of them |
| `app/hooks/useQuiz.ts` | Quiz tab state: file list, pairs, current question, derived score, `jumpTo` |
| `app/components/*Tab.tsx` | One component per tab (`FraselijstTab`, `HerschrijverTab`, `VertalerTab`, `HandigeLinksTab`, `QuizTab`) |
| `app/components/PracticeModal.tsx` | Modal for the phrase-practice flow |
| `app/components/SelectionPopup.tsx` | Floating explain-this-text popup (Herschrijver) |
| `app/components/SpeechInputButton.tsx` + `app/hooks/useSpeechInput.ts` + `app/lib/speechRecognition.ts` | "🎤 Start" and "■ Stop" next to Verzenden in the Herschrijver: the browser's own speech recognition (Web Speech API, `nl-NL`, `continuous`, free, no AWS) writes what I say into the field as I talk; Start first clears the field, so speaking again makes the sentence anew, and it keeps listening until "■ Stop" (the browser may still end it after a long silence), then I check the text and send it as usual. Sneltoets M starts/stops it (not while typing in a field or with ⌘/Alt/Shift, not while a modal is open), Ctrl+M also works inside a field (`isSpeechShortcut`); the same button is used in the Afbeeldingen practice and Overhoren met een scenario. Hidden in a browser without it (e.g. Firefox); needs HTTPS or localhost and mic permission; Chrome and Safari send the audio to Google/Apple to recognize it |
| `app/components/ErrorBoundary.tsx` | Wraps each tab so one tab crashing doesn't take down the app |
| `app/api/chat/route.ts` | POST handler: sends the prompt (as system) and text to Claude on Bedrock via `bedrockChatAsync`; an unknown model falls back to `DEFAULT_MODEL` (`isKnownModel`), 500 when `aiProviders.bedrock` is missing, 502 when the call fails |
| `app/api/words/route.ts` | GET/POST/PUT/DELETE for the phrase list; writes require an authenticated session. |
| `app/api/tags/route.ts` | PUT/DELETE for bulk tag operations — rename or remove a tag across every phrase that has it; login required |
| `app/api/quiz/files/route.ts` | GET handler: lists quiz files in the configured Drive folder; login required |
| `app/api/quiz/files/[id]/route.ts` | GET handler: reads and parses one quiz file into sentence pairs; login required |
| `app/api/articles/route.ts` | GET handler: lists subfolders + articles (Google Docs / `.txt`) in a Drive folder (`?folderId=`, defaults to the configured root); login required |
| `app/api/articles/[id]/route.ts` | GET handler: reads one article as plain text, split into paragraphs; login required |
| `app/api/practice-log/[type]/route.ts` | GET/POST/DELETE for a daily practice counter (`type` is `oefensessie`, `quiz`, `cloze`, `taaleilanden`, `artikelen`, `luisteren`, `schrijven`, `voorzetsels`, `actiebeschrijving` or `afbeeldingen`, each tracked independently) — DELETE undoes a check-in; login required |
| `app/api/marked-files/[kind]/route.ts` | GET/POST/DELETE for ticked-off Drive files (`kind` is `quiz` → "voorbereid" quiz files, or `articles` → "gelezen" articles); POST marks, DELETE unmarks; login required |
| `app/api/luisteren/route.ts` | GET/POST/DELETE for the Luisteren YouTube links (POST `{ url, title }` rejects non-YouTube URLs, PUT `{ id, positionSeconds?, phrases? }` updates a link — where you left off (`null` clears it) and/or its noted phrases, DELETE `{ id }`); login required |
| `app/api/luisteren/lessons/[folderId]/route.ts` | GET handler (`?file=<mediaFileId>`): one listening lesson = an .mp3/.mp4 in that Drive folder plus the `.srt` with the **same name** next to it; returns the media file id, the expected `.srt` name, the `.srt`'s file id (`subtitleFileId`, null when missing) and the parsed cues (empty when the `.srt` is missing), 404 if the file isn't a playable file in that folder; login required. The folder id is passed in because Drive doesn't return `parents` for link-shared files |
| `app/api/luisteren/hard-to-hear/route.ts` | GET (`?video=<name>`)/POST `{ video, text, seconds, endSeconds }` (the line's start and end)/DELETE `{ video, id }` for the "Moeilijk te verstaan" lines of a Drive video on the player page; login required |
| `app/hooks/useHardToHearPhrases.ts` | Player page's "Moeilijk te verstaan" list for one video (loads by video name, add/delete via `/api/luisteren/hard-to-hear`) |
| `app/hooks/useHardToHearPractice.ts` + `app/components/HardToHearPractice.tsx` | "Oefenen" on a video's saved hard-to-hear lines, shuffled: each line plays right away from 2 s before to 2 s after it and then pauses ("Opnieuw afspelen" plays it again), the subtitle is folded away in "Ondertitel tonen" (folded again on every new line), with the subtitle lines just before and after it in grey (`linesAround` in `useTranscriptPlayer`, finding the line with `findCueIndexByText` in `app/lib/srt.ts`), an amber reminder below it to repeat the line out loud, and "Vorige"/"Volgende" (keys 1/2; not while typing in a field or with ⌘/Ctrl/Alt) go to the previous/next fragment, disabled at the ends. No typing, no score |
| `app/api/luisteren/hard-to-hear/videos/route.ts` | GET handler: every video with saved hard-to-hear lines, matched by name to its file in the `googleListeningFolder` tree (`matchHardToHearVideos` in `driveListeningStore.ts`; `folderId`/`fileId` null when no file has that name anymore), sorted by name; 501 if the folder isn't configured; login required |
| `app/luisteren-oefenen/page.tsx` + `app/components/HardToHearOverview.tsx` + `app/components/HardToHearVideoPractice.tsx` | Practice page for the hard-to-hear lines, opened from the Luisteren tab ("Moeilijk te verstaan oefenen"): without params it lists every video with fragments (`useHardToHearVideos`; count, the lines in a collapsible list, "Openen in speler" and "Oefenen (N)"); with `?folder=&file=` it shows that video and a "Start" button for the practice (`HardToHearPractice`, played with `useTranscriptPlayer`'s `playHardToHear`) |
| `app/lib/requestBody.ts` | `readJsonBody`: a route's JSON body as an object (empty when missing or invalid), shared by the Luisteren routes |
| `app/api/luisteren/tree/route.ts` | GET handler: the whole `googleListeningFolder` tree in one response (recursive, max 5 levels deep), keeping only .mp3/.mp4 files (each with `hasSubtitles`) and the folders that hold one; 501 if the folder isn't configured; login required |
| `app/api/luisteren/media/[id]/route.ts` | GET handler: streams a Drive video/audio file to `<video>`, passing the browser's `Range` header on to Drive (206 Partial Content) so seeking only downloads what's needed; refuses non-media files (415); login required |
| `app/api/language-islands/route.ts` | GET/POST `{ english, options? }` (options trimmed, empty and duplicate ones left out)/PUT `{ id, english?, options? }`/DELETE `{ id }` for the Taaleilanden (`languageIslands` collection in MongoDB, newest first, via `store.languageIslands`); login required |
| `app/hooks/useLanguageIslands.ts` + `app/components/TaaleilandenTab.tsx` + `app/lib/languageIslands.ts` | Taaleilanden tab (key `taaleilanden`): register a phrase I say a lot, in English, through "+ Taaleiland toevoegen" (a form like the Fraselijst one, `app/components/AddIslandForm.tsx`: the English phrase plus optional Dutch options, saved in one POST; both editable afterwards); each one is a collapsible `<details>` with its Dutch options, which I add, edit and remove by hand (both through the shared `app/components/EditableText.tsx` row); a search box (`SearchInput`, matching the English phrase or any option via `filterIslands`) and 10 per page (`Pagination`) (`mergeIslandOptions` keeps existing ones first and skips case-insensitive duplicates). No AI calls: "Vraag ChatGPT" opens ChatGPT asking for natural Dutch ways to say it, listing the options I already have (`languageIslandPrompt`, `buildChatGptLanguageIslandUrl`); "Overhoren met ChatGPT ↗" (gratis, in the Oefenen modal) picks `CHATGPT_QUIZ_ISLAND_COUNT` (10) random islands that have options (`pickPracticeIslands`) and opens ChatGPT with just those in the prompt, so the URL stays short and it works whatever store is used, asking it to quiz me one by one with a Dutch question per phrase and the English phrase as hint (`languageIslandsQuizPrompt`, `buildChatGptLanguageIslandsQuizUrl`); it does nothing when no island has options |
| `app/hooks/useIslandPractice.ts` + `app/components/IslandPractice.tsx` | Taaleilanden "Oefenen": random islands that have options (`pickPracticeIslands`) as flash cards, as many as picked in "Aantal taaleilanden per sessie" (5, 10, 20, 30 or alle; default 10, remembered per device in `localStorage`). The tab has one "Oefenen" button that opens `IslandPracticeModal` (`app/components/IslandPracticeModal.tsx`, "Hoe wil je oefenen?"): that Aantal plus three explained choices: "Klassiek oefenen" (gratis, these cards), "Overhoren met een scenario" (betaald, `useIslandQuiz`) and "Overhoren met ChatGPT ↗" (gratis, always 10); the English phrase with a 10 s countdown (the answer shows itself when time is up), an unchecked `CardScratchField` with `speech` (🎤 Inspreken / M), Space/Enter shows my Dutch options, then Fout/Goed with 1/2; a wrong card comes back 2–5 cards later (`insertLater`); the end shows how many were right the first time and the total time. Marking a card Fout/Goed marks the `taaleilanden` day counter (`PracticeCounter` at the top of the tab) |
| `app/components/GrammaticaTab.tsx` + `app/hooks/useTopicQuiz.ts` + `app/components/TopicQuiz.tsx` | Grammatica tab (key `grammatica`, under Oefenen): every note from Notities is a topic (`noteHeading`, searchable); a title with a comma is split into its parts (`noteSubtopics`: "Hypothetische situaties, wensen en spijt" → one row each, plus the whole note as "Alle delen door elkaar"), and practicing a part adds "Oefen alleen dit deel" to the prompts (`toTopic(note, focus)`); "Verbergen" leaves a note out of Grammatica (the `hiddenInGrammar` flag on the note, PUT `{ id, hiddenInGrammar }`, which doesn't change `updatedAt`; false removes the field), listed under "Verborgen onderwerpen" with "Weer tonen"; "Oefenen" on one opens `PracticeChoiceModal` with "Vertalen in de app" (betaald) and "Vertalen met ChatGPT ↗" (gratis). Betaald: one call writes `TOPIC_SENTENCE_COUNT` (10) English sentences that use that grammatica (`topicSentencesPrompt`, each in `<zin>…</zin>`, `extractTopicSentences`), then per sentence I translate by typing or 🎤 and Claude grades it (`topicTranslationEvaluatePrompt`, the same `Oordeel:` format read by `parseIslandVerdict`); each sentence once ("Overslaan" goes on without grading and isn't counted), no Fout/Goed buttons, the end shows how many were goed. Gratis: opens ChatGPT with the topic and the note's text (`topicTranslationChatGptPrompt`, via `openChatGptWithPromptAsync`, so a long note goes through the clipboard). No day counter; login required |
| `app/components/PracticeChoiceModal.tsx` | Shared "Hoe wil je oefenen?" modal: a title, optional content (e.g. an Aantal select) and choices, each with a label, gratis/betaald and an explanation; picking one closes it, Escape/✕/a click outside closes it too. Used by `IslandPracticeModal` (Taaleilanden) and the Grammatica tab |
| `app/hooks/useIslandQuiz.ts` + `app/components/IslandQuiz.tsx` | Taaleilanden "Overhoren met een scenario" (betaald; picked in the Oefenen modal, as many islands as its Aantal): in the app, on Bedrock through `/api/chat` with `DEFAULT_MODEL`. Per island Claude writes one Dutch question (`islandQuizQuestionPrompt`, final question inside `<vraag>…</vraag>`, `extractIslandQuestion` keeps only the last one so reasoning written around it isn't shown; the English phrase shown as hint; the next card's question is fetched ahead), I answer by typing or 🎤 (`SpeechInputButton`), Enter/"Controleren" lets Claude grade it (`islandQuizEvaluatePrompt`: `Oordeel: goed/fout`, `Natuurlijker:`, `Feedback:` in simple Dutch with English; `parseIslandVerdict` shows ✓/✗), my own options are shown, then "Volgende" (Enter/Space); no Fout/Goed buttons and no second chances: every island comes once ("Overslaan" next to Controleren goes on without grading, costs nothing and isn't counted; the end says how many were skipped), Claude's verdict counts (no readable verdict isn't counted as goed), and the end shows how many Claude called goed. Going on counts for the `taaleilanden` day counter. Two small AI calls per card |
| `app/lib/driveVocabularyStore.ts` + `app/api/vocabulary/route.ts` + `app/api/vocabulary/image/[id]/route.ts` + `app/api/vocabulary/text/[id]/route.ts` + `app/hooks/useVocabularyPictures.ts` + `app/hooks/usePicturePractice.ts` + `app/components/AfbeeldingenTab.tsx` + `app/components/PicturePractice.tsx` | Afbeeldingen tab (key `afbeeldingen`, under Oefenen): `getVocabularyTopicsAsync` lists one topic per subfolder of `googleVocabularyFolder` (plus "Overig" for loose pictures), pairing each image with the `.txt` of the same name (`toVocabularyTopic`, `baseName` in `app/lib/fileName.ts`); the image route streams an image (415 for anything else) and its DELETE moves the picture and its `.txt` to an `Afvalbak` folder in the root (`movePictureToBinAsync`, made when missing; 404 for a file that isn't a picture in the folder; the service account may move my files but not trash them, and the Afvalbak is skipped when listing topics), the text route returns `{ text }` of a `.txt` only (`readVocabularyTextAsync`, 415 otherwise); the image route's PUT `{ text }` saves a picture's meaning in its `.txt` as me (`saveVocabularyTextAsync`: overwrites it, or makes `<name>.txt` next to the picture when it has none; 404 for a file that isn't a picture in the folder, 403 without a usable refresh token; returns `{ text, textFileId }`); `GET /api/vocabulary/folder` returns the folder's Drive link `{ url }` (`driveFolderUrl`); all login required. The practice (`usePicturePractice`) shows N random pictures (default alle) in `FocusScreen` with a 60 s countdown (`useCardCountdown`, shared with Taaleilanden), an unchecked `CardScratchField` with `speech` (🎤 Inspreken fills it with what I say, no send button: only to check my answer against the meaning), then the meaning and Fout/Goed (`MarkButtons`, keys 1/2 via `useRevealMarkShortcuts`); a picture marked Fout comes back after 2 or 3 other pictures (`REQUEUE_GAP`, `insertLater`), and the end shows how many were right the first time; texts are loaded when the round starts (`loadTexts`). After the meaning is shown, "Uitleg bewerken" (or "+ Uitleg schrijven" for a picture without `.txt`) edits it right there (`EditableText` multiline, `saveTextAsync` in `useVocabularyPictures`); a failed save keeps the field open with the error. "Toevoegen via ChatGPT ↗" next to "+ Afbeelding toevoegen" opens ChatGPT with the folder's Drive link and the order to read the instructions file in that folder and follow it (`addVocabularyPicturesPrompt`); the folder has to be shared by link for ChatGPT to open it. "✕ Verwijderen" during the practice asks in a `ConfirmDeleteModal`, then moves the picture to the Afvalbak (`deletePictureAsync` in `useVocabularyPictures`) and drops it from the round without counting it (`removeCurrent`). The meaning lives in Drive, not MongoDB, so deleting or re-uploading a picture leaves nothing behind |
| `app/lib/pictureUpload.ts` + `app/api/vocabulary/describe/route.ts` + `app/hooks/usePictureUpload.ts` + `app/components/PictureUploadForm.tsx` + `app/lib/imageResize.ts` | Afbeeldingen "+ Afbeelding toevoegen" (a green toggle like in Fraselijst, opening a panel): pick a picture (click or drag it onto the 📷 drop area; then the preview sits left of the fields), the browser shrinks it to a .jpg of at most 1600 px (`shrinkImageAsync`) and the name starts as the file's own name; only the "Uitleg maken met AI" button (then "Opnieuw maken met AI") calls Bedrock, never picking a file: `POST /api/vocabulary/describe` (multipart `file`, login required) sends it to Claude on Bedrock (`PICTURE_DESCRIPTION_PROMPT`) and returns a draft `{ name, text }` (`parsePictureDescription`: a `naam:` line, then lines like `de zon – the sun` and 1–2 Dutch sentences); I edit topic (an existing one or a new one, made as a folder), name and meaning, then `POST /api/vocabulary` (multipart `file`, `name`, `topic`, `text`) writes `<name>.jpg` and `<name>.txt` as me (`addVocabularyPictureAsync`, 409 when the name is taken in that topic, 403 without a usable refresh token, the Afvalbak can't be a topic) and the topics reload. A draft for an earlier picture never overwrites a later one |
| `app/components/Pagination.tsx` + `app/components/SearchInput.tsx` | Shared ‹ 1 … 5 › page bar (built with `buildPageList` in `app/lib/pagination.ts`, hidden for a single page) and search box with a ✕ clear button, used by Fraselijst and Taaleilanden |
| `app/components/EditableText.tsx` | Shared text row with "Bewerken" (shown on hover, always on a touch screen): an input, or with `multiline` a text area where ⌘/Ctrl+Enter saves; when `onSave` resolves to `false` the field stays open; optional `placeholder` for an empty text, `editLabel` and `label` (the field's accessible name). Used by Taaleilanden, Handige links, Notities and the Afbeeldingen meaning |
| `app/components/ConfirmDeleteButton.tsx` | "✕ Verwijderen" with a Ja/Nee confirm, used by Taaleilanden, Handige links and Notities |
| `app/components/ConfirmDeleteModal.tsx` | A separate "… verwijderen" confirm modal (`role="alertdialog"`, above other modals) with Annuleren/Verwijderen; Escape or a click outside closes only this modal. Used to confirm deleting a phrase in `PhraseDetailModal` (opened through `useWords`'s `deleteConfirmId`) and a picture in the Afbeeldingen practice (`DeletePictureButton` in `PicturePractice.tsx`; the practice keys are ignored while it's open) |
| `app/lib/requeue.ts` | `randomRequeueGap(min = 2, max = 5)` + `insertLater`: the "wrong answer comes back a few cards later" step shared by Quiz, Cloze, Taaleilanden and Afbeeldingen (2–3 there) |
| `app/api/health/route.ts` | GET handler: liveness check (no external calls) |
| `app/api/health/mongo/route.ts` + `app/hooks/useHealthCheck.ts` | GET handler: pings MongoDB through `getMongoDbAsync` and returns `{ ok, ms }`, 503 with only the error name when the ping fails (never the uri); login required. Instellingen → Database has a "Test MongoDB-verbinding" button for it (logged in only) |
| `app/api/health/bedrock/route.ts` + `app/api/settings/bedrock/route.ts` + `app/lib/bedrockSettings.ts` + `app/lib/bedrockKey.ts` + `app/hooks/useBedrockSettings.ts` + `app/components/BedrockSettings.tsx` | Instellingen → Amazon Bedrock (logged in only): enter a Bedrock API-key and region, saved in MongoDB (`store.settings`, collection `settings`, document `bedrock`) so it works on Render without a redeploy; `getBedrockConfigAsync` gives the saved key, else `aiProviders.bedrock` from `config.json`, and `/api/chat` uses it. The settings route (GET/PUT `{ apiKey, region? }`/DELETE) never returns the key, only `{ source, region, expiresAt }`; `parseBedrockKey` reads the region and expiry out of a short-term key (a presigned AWS URL in base64), so the region may be left empty, a region that doesn't match the key or an expired key is refused, and a long-term key needs a region. "Test Bedrock-verbinding" calls `/api/health/bedrock`, which sends one tiny real request (fractions of a cent) and returns `{ ok, ms }`, or 503 with Bedrock's error. `useHealthCheck(path)` is shared with the MongoDB test |
| `app/api/auth/[...nextauth]/route.ts` | NextAuth route handlers |
| `auth.ts` + `app/lib/googleDriveAuth.ts` | NextAuth config: Google provider (with the `drive` scope, `access_type: 'offline'`, `prompt: 'consent'`), allowed-email check, custom error redirect; the `signIn` event saves Google's refresh token per email (`saveGoogleRefreshTokenAsync` → `store.settings`), errors there only get logged. `isInvalidGrantError` spots an expired or revoked token (then the upload route asks to log in again, `GOOGLE_LOGIN_AGAIN`) |
| `app/lib/store/types.ts` + `app/lib/store/index.ts` | The `AppStore` interface: one group per kind of data (`phrases` incl. tag rename/delete, `practiceLog`, `markedFiles`, `listeningLinks`, `languageIslands`, `usefulLinks`, `notes`, `hardToHear`, `settings`, which also holds my Google refresh token per email), every method `…Async`, the list groups returning the whole list after a change. `index.ts` exports the `store` that routes use: `createMongoStore(getMongoDbAsync)` |
| `app/lib/store/mongoStore.ts` | `AppStore` on MongoDB: one collection per kind of data (`phrases`, `practiceDays`, `markedFiles`, `listeningLinks`, `languageIslands`, `usefulLinks`, `notes`, `hardToHearPhrases`, `settings`), `_id` = the item's own id (a UUID string, no ObjectId). Order comes from a `seq` number per item, taken with `$inc` from the `counters` collection, because many phrases share the same `updatedAt` and they need a stable order (phrases: `updatedAt` desc then `seq` asc; listening links, taaleilanden and notes: newest first; useful links and marked files: order added; hard-to-hear lines: `seconds` then `seq`). A field updated to `undefined` is removed with `$unset`; nothing is stored as `null`. `ensureMongoIndexesAsync` creates the indexes (unique `phrases.normalizedWord`, unique `markedFiles {kind, fileId}`, unique `practiceDays {type, date}`, `hardToHearPhrases {videoKey, seconds}`) and is safe to run twice |
| `app/lib/mongoClient.ts` | `getMongoDbAsync()`: one `MongoClient` kept on `global`, returns the `dbName` database (throws when `database.mongodb.uri` is missing; a failed connect is not cached); `closeMongoAsync()` for scripts |
| `scripts/startup.ts` | What `npm run dev` / `npm start` run: it always first pings Mongo and runs `ensureMongoIndexesAsync`; if that fails it prints the error and exits with 1, so Next.js doesn't start |
| `app/lib/storedData.ts` | Pure helpers shared by routes and stores: `normalizeWord`/`normalizeTags`/`normalizeMeanings`, `toApiEntry`, `isListeningPhrase`, `listeningVideoKey`, `isValidObjectId`, `MarkedFileKind`/`isMarkedFileKind` |
| `app/lib/driveClient.ts` | `getDriveClient()`: the service-account Drive client every Drive-backed module uses; `getUserDriveClient(refreshToken)`: a Drive client that acts as me, for writing new files (the service account has 0 bytes of Drive storage, so it can't own files) |
| `app/lib/wordFilters.ts` + `app/components/DayRangeSelect.tsx` | "Toegevoegd" filter shared by Cloze, Quiz (Fraselijst) and Oefensessie: phrases added vandaag–3, 3–7, 7–14 or 14–21 days ago (`from` inclusive, `to` exclusive), or alle; default vandaag–3 |
| `app/lib/practiceLog.ts` | Pure helpers for the practice counters: log-type namespacing, `isValidIsoDate`/`assertValidIsoDate`, ISO-date ↔ (year, day-of-year), `computeFullStreak` |
| `app/lib/date.ts` | `todayLocalIso()` — today's date as `YYYY-MM-DD` in the browser's local timezone |
| `app/hooks/usePracticeTracker.ts` | Client state for one practice counter (a `PracticeLogType`): loads/marks practiced days, calls `/api/practice-log/[type]` |
| `app/components/PracticeCounter.tsx` | "X dagen geoefend" count plus a check-in button that also lets you cancel today's check-in, used in Oefensessie, Quiz, Cloze, Taaleilanden, Artikelen and Luisteren |
| `app/components/TagsSelect.tsx` | Dropdown for picking existing tags (checkboxes) or creating a new one, used in the add form and `PhraseDetailModal` |
| `app/components/TagsManageModal.tsx` | "Tags beheren" modal: rename or delete a tag across every phrase that has it, via `/api/tags` |
| `app/lib/driveQuizStore.ts` | Lists/reads quiz files from a Drive folder and parses them into sentence pairs; also exports `readDriveTextFileAsync` (Google Doc → plain-text export, other files → raw download) |
| `app/lib/driveArticleStore.ts` | Lists article folders and reads articles for the Artikelen tab; folders come first by name, articles newest first by Drive `createdTime`. Also holds the shared `listDriveFolderFilesAsync` (raw folder listing) and `isDriveId` (route param check) |
| `app/hooks/useArticles.ts` | Artikelen tab state: folder breadcrumb stack, open article, read-article checkboxes; ticking an article off as gelezen marks the `artikelen` day counter (`PracticeCounter` at the top of the tab) |
| `app/hooks/useMarkedFiles.ts` | Shared checkbox state for a `MarkedFileKind`: loads ids and optimistically toggles one via `/api/marked-files/[kind]`; used by `useQuiz` (voorbereid) and `useArticles` (gelezen) |
| `app/hooks/useChatGptSelection.ts` + `app/components/ChatGptSelectionLink.tsx` | Shared "select text → Open in ChatGPT" floating link (context is a fixed text or a function of the current selection), used by Quiz, Artikelen and the Luisteren test page; an optional `onAddPhrase` prop adds a "+ Fraselijst" button (Artikelen and the Luisteren player page). Opens via `openChatGptWithPromptAsync`: a prompt too long for a URL (e.g. a very long article) is copied to the clipboard instead, and the link then shows a "plak met ⌘V" hint |
| `app/hooks/useLuisteren.ts` + `app/components/LuisterenTab.tsx` | Luisteren tab: add a YouTube link (optional title), list them newest first, click to open the video in a separate popup window on the other half of the screen (`app/lib/popup.ts`), a "where I left off" field per link (compact `mmss` like `1723` = 17:23, parsed by `parseCompactTimestamp` in `app/lib/youtube.ts`; the link opens at that point via `t=…s`), a collapsible "Woorden" list per link for words/phrases heard in that video (each with an optional `mmss` time it was said and a play button that opens the video 5 s before it; each can be sent to the Fraselijst via `AddPhraseModal` and is then marked ✓ `imported`), delete with a confirm |
| `app/lib/youtube.ts` | `isYouTubeUrl()` — accepts youtube.com / youtu.be links only, used by both the tab form and the API |
| `app/lib/srt.ts` | `parseSrt` (SRT text → sorted `{ start, end, text }` cues), `findActiveCueIndex` (binary search for the last cue that has started) and `sentencesAroundCues` (ChatGPT context: N real sentences around a range of cues) |
| `app/lib/driveListeningStore.ts` | `getListeningTreeAsync` (the pruned .mp3/.mp4 folder tree), `getListeningLessonAsync` (a media file plus its same-name `.srt`), `subtitleFileName`/`isPlayableFileName`, and `getDriveMediaAsync` (Range-aware Drive download stream) |
| `app/lib/swipe.ts` + `app/hooks/useSwipeGestures.ts` | Double-tap (with `tapZone`: left/middle/right third) vs. left/right swipe detection for pointer events, plus `createWheelSwipeTracker` that turns a two-finger trackpad swipe (a burst of wheel events) into one swipe; the hook adds a non-passive wheel listener so it can stop the browser's back/forward swipe |
| `app/luisteren-test/page.tsx` + `app/components/TranscriptPlayer.tsx` + `app/hooks/useTranscriptPlayer.ts` | Player page (`/luisteren-test?folder=<folderId>&file=<mediaFileId>`, opened from the Luisteren tab's Drive tree, with a "← Luisteren" link back to `/?tab=luisteren`): video/audio from Drive next to its transcript, sized by "Grootte" buttons (Klein/Middel/Groot/Maximaal: video column 1/3, 1/2, 2/3 or full width of a page up to 1600 px, at most 40/55/70/85% of the screen height; default Groot; Maximaal puts the transcript below the video), remembered in `localStorage` (`useVideoSize`, presets in `app/lib/videoSize.ts`); when the same-name `.srt` is missing it still plays and shows "Ondertitels niet gevonden" with the expected file name instead of the transcript; the full transcript ("Volledige ondertiteling tonen", hidden by default) highlights the current line and keeps it at the top of the list, clicking a line jumps there; the current subtitle is shown in a box below the video with "Vraag ChatGPT" and "+ Fraselijst", and touching that box pauses; a see-through layer over the picture (leaving the native control bar free) turns a double-tap/double-click into play/pause in the middle third and 5 s back/forward in the left/right third (a single tap does nothing), and a left/right swipe (finger, mouse drag or two-finger trackpad) into 5 s back/forward; "Vorige"/"Volgende" jump to the previous/next subtitle (`seekToCueBy`); Space plays/pauses and `←`/`a` and `→`/`d` go 5 s back/forward (not while typing in a field, with ⌘/Ctrl/Alt, or while a modal is open; the handler calls preventDefault so a focused button or the native controls don't react too), −5s/+5s skip buttons, a "Spring naar…" dropdown that jumps to every 5 minutes of the video (`intervalStarts` in `app/lib/youtube.ts`, shown once the video's length is known and it's longer than 5 minutes), a round "?" button that shows/hides the usage help (hidden by default), the subtitle box's "+ Fraselijst" pauses the video and opens `AddPhraseModal` with the current subtitle line, an "Uitleg" button beside each transcript line (shown on hover and on the current line) opens ChatGPT about that line's whole sentence(s), and selecting transcript text opens the shared ChatGPT selection link (with "+ Fraselijst", using `useWords` with the default model since this page has no model picker); both ChatGPT routes send 3 sentences before and after as context; a "+ Moeilijk te verstaan" button in the subtitle box saves the current line to a "Moeilijk te verstaan" list below "Comprehension controleren" (stored on Drive per video name, `useHardToHearPhrases`), where clicking its time plays that line from 2 s before to 2 s after it and then pauses (`playSegment` via `playHardToHear`; a line saved before the end time was stored is looked up in the subtitles by its text) and ✕ removes it, and "Oefenen" starts a practice session on those lines (`HardToHearPractice`); "Comprehension controleren" opens ChatGPT asking for 7 questions about the video, each with the rough timestamp of the answer and 1–3 new/difficult words from the transcript to use in my answer, with the `.srt`'s normal Drive share link in the prompt instead of the transcript itself (`listeningComprehensionPrompt`, `driveShareUrl`) (`sentencesAroundCues` in `app/lib/srt.ts` rebuilds real sentences, since cues stop mid-sentence), and the cues are also shown as subtitles on the video (a native `addTextTrack` track, so they stay in fullscreen; "Ondertitels aan/uit" toggles it, styled via `video::cue` in `globals.css`) |
| `app/hooks/useListeningTree.ts` + `app/components/ListeningTree.tsx` | Luisteren tab's Drive tree: loads `/api/luisteren/tree` once, renders collapsible folders (`<details>`) with each .mp3/.mp4 linking to the player page, and marks files without a same-name `.srt` as "geen ondertitels" |
| `app/components/ArtikelenTab.tsx` | Artikelen tab: folder browser + article reader |
| `app/components/AddPhraseForm.tsx` | Add-phrase form (phrase, meanings, tags) driven by `useWords`; used inline in Fraselijst and in `AddPhraseModal` |
| `app/components/AddPhraseModal.tsx` | Modal around `AddPhraseForm` (`role="dialog" aria-modal`), opened from the "+ Fraselijst" selection button in Artikelen and on the Luisteren player page, and from Luisteren's noted phrases; optional `onAdded` fires only when the phrase was actually saved |
| `app/hooks/useAddPhraseModal.ts` | Open/close state for `AddPhraseModal` prefilled with a phrase (`openWith(text)` loads the phrase list and calls `startAddWord`), shared by Artikelen and the player page |
| `app/lib/keyboard.ts` | `isTypingTarget` (key went to a text field) and `isModalOpen` (an `aria-modal` dialog is open), used to keep page shortcuts out of the way (Cloze cards, the Luisteren player) |
| `app/lib/chatgpt.ts` | Builds a ChatGPT explain-this-phrase URL for the "Open in ChatGPT" links; `openChatGptWithPromptAsync` opens a prompt via `?q=` when the URL stays under ~30 KB, otherwise via the clipboard (chatgpt.com loaded a 64 KB URL but not a 125 KB one); `driveShareUrl` gives a Drive file's normal share link (`/file/d/<id>/view?usp=sharing`), which ChatGPT asked for after it couldn't open the `uc?export=download` link |
| `app/lib/popup.ts` | `openPopupWindow` (sized, positioned `window.open` popup, used by ChatGPT links and Luisteren videos) and `oppositeHalfOfScreen` (half the screen, on the side the app window isn't on) |
| `app/lib/shuffle.ts` | Generic Fisher–Yates `shuffleArray` helper |
| `app/lib/bedrockChat.ts` | Claude on Amazon Bedrock for `/api/chat`: the model is sent with `AnthropicBedrock` (Bedrock Runtime, which takes inference profile ids) from `@anthropic-ai/bedrock-sdk`, using the Bedrock API key and region from `aiProviders.bedrock`; the route prompt is the `system` field, the text (or blocks, e.g. an image and a text: `UserContent`) the user message; returns the text blocks, throws on a refusal |
| `app/lib/apiClient.ts` | Shared `chatRequest` helper for calling `/api/chat` |
| `app/lib/config.ts` | Loads and validates `app/config.json` (`validateConfig`): `database.mongodb.uri` and `database.serviceAccount` are required, `dbName` defaults to `zeghetmaar`; a leftover `database.provider` is ignored |
| `app/config/models.ts` | Selectable models (`MODEL_OPTIONS`, Bedrock model ids), default model, `isKnownModel` |
| `app/config.json` | Optional local config for API key, MongoDB uri, service account, and auth secrets (not committed) |
| `app/config.example.json` | Example config file — copy to `app/config.json` to use |
| `next.config.js` | Next.js config with Turbopack root fix |

`public/woordenlijst.json` is no longer used — the phrase list now lives in MongoDB.

## Running the Project

```bash
npm run dev    # Next.js on http://localhost:3000 — frontend + API routes
```

No separate backend process is needed.

## Configuration

`app/lib/config.ts` loads `app/config.json` (checked at `./config.json` then `./app/config.json`)
and throws at startup if required fields are missing. There is no environment-variable
fallback for these — `config.json` is required. It must provide:

- `database.mongodb.uri` — MongoDB connection string (e.g. Atlas); `database.mongodb.dbName` is
  optional (default `zeghetmaar`).
- `database.serviceAccount` — Google service-account credentials, used to read the Drive folders
  below.
- `auth.nextAuthSecret`, `auth.oauth2Providers.google.clientId` / `.clientSecret` /
  `.allowedEmails` — Google OAuth app credentials and the emails allowed to log in.

Optional:

- `aiProviders.bedrock.apiKey` / `.region` — an Amazon Bedrock API key and the AWS region it
  was made in (a short-term key is tied to its region and lasts at most 12 hours; use a
  long-term key on Render). A key saved in Instellingen → Amazon Bedrock (MongoDB) wins over
  this one. Without either, `/api/chat` answers a "not configured" error and the rest of the
  app still works. A leftover
  `aiProviders.openRouterApiKey` is ignored.
- `database.googleQuizFolder.folderId` — Drive folder holding quiz text files, readable
  by the service account (`database.serviceAccount`). Enables the Quiz tab; if unset, the app still
  starts normally and the Quiz tab's file-list endpoint returns a "not configured" error.
- `database.googleArticlesFolder.folderId` — Drive folder (subfolders allowed) holding
  articles as Google Docs or `.txt` files, readable by the service account (`database.serviceAccount`). Enables
  the Artikelen tab; if unset, `/api/articles` returns a "not configured" error.
- `database.googleListeningFolder.folderId` — Drive folder (subfolders allowed) holding
  .mp3/.mp4 files, each with a `.srt` of the same name next to it, readable by the
  service account (`database.serviceAccount`). Enables the Luisteren tab's Drive tree; if unset, `/api/luisteren/tree`
  returns a "not configured" error.

- `database.googleVocabularyFolder.folderId` — Drive folder for the Afbeeldingen tab: one
  subfolder per topic (the folder name is the topic), holding pictures, each with an optional
  `.txt` of the same name with its meaning or explanation (`pan.jpg` + `pan.txt`); pictures
  straight in the root go under "Overig". Readable by the service account; if unset,
  `/api/vocabulary` returns a "not configured" error. The service account moves a deleted
  picture (and its `.txt`) into an `Afvalbak` subfolder, which it makes when missing; it needs
  Editor access for that. Empty the Afvalbak by hand in Drive. Uploads are written as me
  (the service account has no Drive storage): the Google OAuth client's project needs the Drive
  API enabled and the `drive` scope on its consent screen, and in "Testing" mode Google ends the
  refresh token after 7 days, after which the upload asks to log in again.

See `app/config.example.json` for the full shape. The default selectable model is set in
`app/config/models.ts` (`DEFAULT_MODEL`), not via config.

## Important Design Decisions

- **Single origin:** All API calls from the frontend use relative paths (`/api/chat`, etc.),
  so there are no CORS concerns and no port discovery needed.
- **No WebSockets / streaming:** All AI calls are standard HTTP POST requests.
- **Hydration guard:** `HomeClient` renders `null` on the server and on the initial client pass,
  then switches to the real UI in `useEffect`. This prevents SSR mismatches.
- **Health check is local:** `GET /api/health` returns a hardcoded `{ ok: true }` — it does not
  call Bedrock, so it never wastes API tokens.
- **Turbopack root:** `next.config.js` sets `turbopack.root: __dirname` to prevent Turbopack from
  walking up to a parent directory with its own `package.json` and breaking module resolution.
- **Read-only without login:** anyone can browse the phrase list and use the AI tabs; only
  adding/editing/deleting phrases requires a Google login from the allowlist.
- **Custom auth error page:** `auth.ts` sets `pages.error: '/'`, so a rejected sign-in (an
  email outside `allowedEmails`) redirects to `/?error=AccessDenied` instead of NextAuth's
  default `/api/auth/error` page. `HomeClient.tsx` reads that `error` query param on mount (and a `tab` param, e.g. `/?tab=luisteren`, to open that tab),
  shows a dismissible Dutch error banner (`AUTH_ERROR_MESSAGES`), and strips the param from
  the URL so refreshing doesn't re-show it.
- **Only known models are called:** `/api/chat` falls back to `DEFAULT_MODEL` when the request
  names a model that isn't in `MODEL_OPTIONS`, so a client can't run up costs on another model.
- **Focus screen theme through Tailwind's color variables:** Tailwind 4 color classes read
  `var(--color-…)`, so `.focus-mode` (`globals.css`) redefines those variables: white and light
  grays become dark surfaces, dark grays light text, and each color swaps its light and dark
  ends. That makes the practice components dark inside `FocusScreen` without a second set of
  classes. Dark mode reuses the same block for the whole app (`html.dark`), plus a dark body
  background and text color. A new color shade a practice component uses may need a line there too.
- **"Delfts" look through Tailwind's variables too:** `:root` in `globals.css` swaps Tailwind's
  grays for warm paper tones and its blues for Delft blue, makes `rounded`/`rounded-lg`/`rounded-xl`
  rounder and gives `h1`–`h3` (and `.font-display`) a serif. Every bare `border` gets `gray-200`
  in the base layer, in light and dark. Components keep plain Tailwind classes.
- **Routes only use `store`:** API routes call `store` from `app/lib/store` (the `AppStore` interface in
  `app/lib/store/types.ts`), never a storage module directly, so the storage can be swapped
  without touching the routes. `app/__tests__/appStore.contract.test.ts` runs the same behavior
  tests against `mongoStore` (today the only implementation), and Mongo-only details are tested in
  `mongoStore.test.ts`. The route tests for notes, useful links and Taaleilanden run on a real
  in-memory Mongo through `useMemoryMongoStore(store)` (`app/__tests__/helpers/memoryMongo.ts`). The Mongo tests use
  `mongodb-memory-server-core` (dev dependency), which downloads a `mongod` (~100 MB) on the first test run.

## Tabs

| Tab | Description |
|---|---|
| **Vandaag** | The start page: today's daily goals, the streak and this week, and the newest phrases (see `VandaagTab.tsx` above). Always first in the menu |
| **Fraselijst** | Personal phrase list stored in MongoDB; add/edit/delete/favorite (login required), tags per phrase picked from a dropdown of existing tags (or typed to create a new one) with a tag filter bar and a "Tags beheren" modal to rename/delete tags across all phrases, collapsible examples, launches phrase practice, and a "ChatGPT" button per entry that opens a ChatGPT popup window with a prompt to explain that word |
| **Herschrijver** | Paste (or speak, with "🎤 Inspreken") Dutch text, get AI feedback: likely meaning, errors, and a rewrite suggestion |
| **Engels → Nederlands** | Translate an English sentence into 2–3 natural Dutch options |
| **Notities** | My personal notes (title optional, text required), searchable, editable and deletable; stored in MongoDB; login required |
| **Handige links** | My own list of handy links (the first is the "NT2 schrijven" Google Doc); add, edit and delete them; stored in MongoDB, so they sync across devices; login required |
| **Artikelen** | Browse a Drive folder of articles (Google Docs / `.txt`, subfolders navigable via a breadcrumb), read one, click "Comprehension controleren" (below the article) to open ChatGPT with the whole article and a request for 7 comprehension questions, each with the rough paragraph that holds the answer and 1–3 new/difficult words from the text to use in my answer, and select text to open a ChatGPT explanation (the whole article is sent along as context) or add it to the Fraselijst via a modal (`AddPhraseModal`, prefilled through `useWords`'s `startAddWord`); login required |
| **Cloze** | Fill-in-the-blank and flashcards on the Fraselijst, in one mixed session ("Start gemengd"): typen questions (type the missing word in an example sentence, letter hints) and Anki-style cards (phrase on the front, click/Space flips it to its meanings, then self-mark Goed/Fout with 1/2; any phrase with a meaning qualifies; both frase → vertaling and vertaling → frase; an unchecked answer field below the card) shuffled together. One daily counter (`cloze`) |
| **Luisteren** | Has its own day counter (`luisteren`), checked in by hand (it's not a daily goal on Vandaag). A "▶ Verder kijken: <naam>" button opens the last video opened on the player page (`useLastVideo` in `app/hooks/useLastVideo.ts`: `TranscriptPlayer` saves it in `localStorage` once the video has loaded, so per device; hidden until one was opened). A "Moeilijk te verstaan oefenen" link opens `/luisteren-oefenen`, where the saved hard-to-hear lines can be practiced per video. A Drive tree (`googleListeningFolder`) lists the .mp3/.mp4 files; clicking one opens the player page with its same-name `.srt` as a synced transcript. Save YouTube links (stored on Drive, so they sync across devices) and click one to open the video, starting where you left off if you filled that in; note words/phrases per video and import them into the Fraselijst; login required |
| **Grammatica** | Practice a grammar topic from my Notities: pick a note, then translate 10 English sentences that use it, graded by Claude in the app (betaald) or in ChatGPT (gratis); login required |
| **Taaleilanden** | My most-used phrases (typed in English), each a collapsible list of Dutch ways to say it that I add and edit by hand, with a "Vraag ChatGPT" button for ideas, an "Oefenen" round of random ones against the clock (5, 10, 20, 30 or all), and "Overhoren met een scenario" (betaald): Claude on Bedrock asks a Dutch question per island, and grades my typed or spoken answer, each island once; stored in MongoDB; login required |
| **Afbeeldingen** | Daily vocabulary practice on pictures from Drive (`googleVocabularyFolder`): pick a topic (or all) and how many (1, 3, 5, 10 or alle, default alle, remembered per device) and click Start, or click a topic's row to start on just that topic; then describe each picture out loud for 60 s, optionally speaking or typing the answer into a field (🎤); Space shows its meaning from the same-name `.txt`, then Fout (1) or Goed (2); a wrong picture comes back after 2 or 3 others. "✕ Verwijderen" moves a picture you don't want anymore to the `Afvalbak` folder in Drive. "+ Afbeelding toevoegen" uploads a picture: "Uitleg maken met AI" lets Claude draft its name and meaning (only on that click), I edit them, and the picture plus its `.txt` are saved in Drive as me. Marking a picture Fout/Goed marks the `afbeeldingen` day counter, a daily goal on Vandaag; login required |
| **Quiz** | Flashcard self-check on sentences from a `.txt` file in a configured Drive folder; login required |

## Phrase Practice

Clicking "practice" on a phrase in Fraselijst opens `PracticeModal`: the AI generates a short
Dutch scenario meant to prompt that phrase in a natural answer, the user answers, and the AI
evaluates the answer and suggests an improvement. Driven by `usePhrasePractice.ts`.

## Selection Popup

Highlighting any text inside the Herschrijver response area triggers a floating popup that calls
`/api/chat` with an explanation prompt. The popup closes on any click outside it.

## Quiz

The Quiz tab lists `.txt` files from a Drive folder (`database.googleQuizFolder.folderId`).
Each file is expected to hold a numbered list of Dutch sentences followed by a numbered list of
matching English sentences (`app/lib/driveQuizStore.ts`'s `parseQuizFile`). Picking a file
loads its sentence pairs in random order (`shuffleArray`) and shows them as flashcards:
the Dutch sentence is the question, "Toon antwoord" reveals the English translation, then
the user self-marks Goed/Fout. An "Overzicht" list below the card shows every question with
its answered/unanswered status; clicking one jumps straight to it (`useQuiz.ts`'s `jumpTo`).
Score is derived from the per-question answers array rather than tracked separately, so
jumping back and re-marking a question updates the score correctly instead of double-counting.
Highlighting a word or sentence in either the question or the answer shows a floating
"Open in ChatGPT" link (`app/lib/chatgpt.ts`), same mechanism as the Selection Popup above
but linking out instead of calling `/api/chat`. The whole tab requires login, unlike
Herschrijver/Vertaler.

## Practice Tracker

Oefensessie, Quiz, Cloze, Taaleilanden, Artikelen and Luisteren each show a small counter (`PracticeCounter.tsx`) when logged in: "X
dagen geoefend" plus a check-in button that toggles between "Vandaag inchecken" and "✓
Vandaag ingecheckt (annuleren)" — clicking it again undoes today's check-in. The two are
tracked completely independently — Oefensessie only counts submitting an answer in
`useOefenSessie` (`usePracticeEngine`'s optional `onPractice` callback), Quiz only counts
marking a question Goed/Fout in `useQuiz`'s `markAndNext`. The button's manual check-in
(`markPracticedToday()`) is a no-op if today is already marked; canceling
(`cancelPracticedToday()`) is a no-op if it isn't, and un-marking today doesn't block a
later real action (or another manual check-in) from re-marking it. Nothing outside these
two tabs (Fraselijst, Herschrijver, Vertaler, the phrase practice modal) affects either
counter.

`HomeClient.tsx` holds a `usePracticeTracker` instance per log type it uses (`oefensessie`, `quiz`,
`cloze`, `taaleilanden`, `afbeeldingen`, `artikelen`, `luisteren`, `schrijven`, `actiebeschrijving`; Luisteren and the two ChatGPT exercises have no action that counts, so
they're only checked in by hand; `voorzetsels` is still a valid `PRACTICE_LOG_TYPES` value but has no tracker), and the Vandaag page reads the daily-goal ones; each independently loading/marking/canceling via `GET`/`POST`/`DELETE
/api/practice-log/[type]` (login-gated).

Practiced days are stored in MongoDB, one document per type and date (`{ type, date }`) in the
`practiceDays` collection, with a unique index on `{ type, date }` (`store.practiceLog` methods in
`mongoStore.ts`, each taking a `PracticeLogType` first argument; `app/lib/practiceLog.ts` has the
log types and the date helpers).

## Logging

Hooks and components log errors to the browser console with a `[tag]` prefix (e.g.
`[usePhrasePractice]`). The API route handlers log HTTP status and error detail for failed
Bedrock or Google Drive requests.
