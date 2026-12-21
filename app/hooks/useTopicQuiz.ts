import { useCallback, useRef, useState } from 'react'
import type { Note } from '../types'
import { DEFAULT_MODEL } from '../config/models'
import { chatRequest } from '../lib/apiClient'
import { noteHeading } from '../lib/notes'
import { extractTopicSentences, parseIslandVerdict, topicSentencesPrompt, topicTranslationEvaluatePrompt } from '../lib/prompts'

const SENTENCES_FAILED = 'Kon geen zinnen maken.'
const EVALUATION_FAILED = 'Kon je vertaling niet beoordelen.'

async function askClaudeAsync(text: string, prompt: string, model: string): Promise<string> {
  const data = await chatRequest(text, prompt, model)
  if (!data.response) throw new Error(data.error ?? 'Geen antwoord.')
  return data.response
}

export const toTopic = (note: Note, focus?: string) => ({ title: noteHeading(note), text: note.text, focus })

// Grammatica (betaald): Claude writes English sentences about a note's grammar, I translate
// each one and Claude grades it. Every sentence comes once, Claude's verdict counts.
export function useTopicQuiz(model = DEFAULT_MODEL) {
  const [note, setNote] = useState<Note | null>(null)
  const [focus, setFocus] = useState<string | undefined>(undefined)
  const [sentences, setSentences] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [index, setIndex] = useState(0)
  const [finished, setFinished] = useState(false)
  const [results, setResults] = useState<boolean[]>([])
  const [skipped, setSkipped] = useState(0)
  const [answer, setAnswer] = useState('')
  const [evaluation, setEvaluation] = useState('')
  const [evaluating, setEvaluating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Bumped for every new round or card, so a late answer from Claude is ignored.
  const runRef = useRef(0)

  const active = note !== null
  const current = active && !finished ? sentences[index] ?? null : null

  const start = useCallback((picked: Note, part?: string) => {
    const run = ++runRef.current
    setNote(picked)
    setFocus(part)
    setSentences([])
    setIndex(0)
    setFinished(false)
    setResults([])
    setSkipped(0)
    setAnswer('')
    setEvaluation('')
    setError(null)
    setLoading(true)
    askClaudeAsync(picked.text, topicSentencesPrompt(toTopic(picked, part)), model)
      .then(text => {
        if (runRef.current !== run) return
        const found = extractTopicSentences(text)
        if (found.length === 0) setError(SENTENCES_FAILED)
        else setSentences(found)
      })
      .catch(err => {
        console.error('[useTopicQuiz] Failed to get sentences —', err instanceof Error ? err.message : err)
        if (runRef.current === run) setError(SENTENCES_FAILED)
      })
      .finally(() => { if (runRef.current === run) setLoading(false) })
  }, [model])

  const stop = () => {
    runRef.current++
    setNote(null)
    setSentences([])
    setFinished(false)
    setLoading(false)
  }

  const check = useCallback(() => {
    if (!note || !current || !answer.trim() || evaluating || evaluation) return
    const run = runRef.current
    setEvaluating(true)
    setError(null)
    askClaudeAsync(answer, topicTranslationEvaluatePrompt(toTopic(note, focus), current), model)
      .then(text => { if (runRef.current === run) setEvaluation(text.trim()) })
      .catch(err => {
        console.error('[useTopicQuiz] Failed to grade the answer —', err instanceof Error ? err.message : err)
        if (runRef.current === run) setError(EVALUATION_FAILED)
      })
      .finally(() => { if (runRef.current === run) setEvaluating(false) })
  }, [note, focus, current, answer, evaluating, evaluation, model])

  const advance = useCallback(() => {
    runRef.current++
    setAnswer('')
    setEvaluation('')
    setError(null)
    if (index + 1 >= sentences.length) setFinished(true)
    else setIndex(index + 1)
  }, [index, sentences.length])

  const next = useCallback(() => {
    if (!current || !evaluation) return
    setResults(prev => [...prev, parseIslandVerdict(evaluation) === true])
    advance()
  }, [current, evaluation, advance])

  // Goes on without asking Claude to grade, so a skipped sentence costs nothing and isn't counted.
  const skip = useCallback(() => {
    if (!current || evaluation || evaluating) return
    setSkipped(n => n + 1)
    advance()
  }, [current, evaluation, evaluating, advance])

  return {
    active, finished, note, focus, loading, current, cardIndex: index, total: sentences.length,
    answer, setAnswer, evaluation, evaluating, error,
    verdict: evaluation ? parseIslandVerdict(evaluation) : null,
    score: results.filter(Boolean).length,
    answered: results.length,
    skipped,
    start, stop, check, next, skip,
  }
}
