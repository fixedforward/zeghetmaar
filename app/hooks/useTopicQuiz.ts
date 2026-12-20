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

const toTopic = (note: Note) => ({ title: noteHeading(note), text: note.text })

// Grammatica (betaald): Claude writes English sentences about a note's grammar, I translate
// each one and Claude grades it. Every sentence comes once, Claude's verdict counts.
export function useTopicQuiz(model = DEFAULT_MODEL) {
  const [note, setNote] = useState<Note | null>(null)
  const [sentences, setSentences] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [index, setIndex] = useState(0)
  const [finished, setFinished] = useState(false)
  const [results, setResults] = useState<boolean[]>([])
  const [answer, setAnswer] = useState('')
  const [evaluation, setEvaluation] = useState('')
  const [evaluating, setEvaluating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Bumped for every new round or card, so a late answer from Claude is ignored.
  const runRef = useRef(0)

  const active = note !== null
  const current = active && !finished ? sentences[index] ?? null : null

  const start = useCallback((picked: Note) => {
    const run = ++runRef.current
    setNote(picked)
    setSentences([])
    setIndex(0)
    setFinished(false)
    setResults([])
    setAnswer('')
    setEvaluation('')
    setError(null)
    setLoading(true)
    askClaudeAsync(picked.text, topicSentencesPrompt(toTopic(picked)), model)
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
    askClaudeAsync(answer, topicTranslationEvaluatePrompt(toTopic(note), current), model)
      .then(text => { if (runRef.current === run) setEvaluation(text.trim()) })
      .catch(err => {
        console.error('[useTopicQuiz] Failed to grade the answer —', err instanceof Error ? err.message : err)
        if (runRef.current === run) setError(EVALUATION_FAILED)
      })
      .finally(() => { if (runRef.current === run) setEvaluating(false) })
  }, [note, current, answer, evaluating, evaluation, model])

  const next = useCallback(() => {
    if (!current || !evaluation) return
    runRef.current++
    setResults(prev => [...prev, parseIslandVerdict(evaluation) === true])
    setAnswer('')
    setEvaluation('')
    setError(null)
    if (index + 1 >= sentences.length) setFinished(true)
    else setIndex(index + 1)
  }, [current, evaluation, index, sentences.length])

  return {
    active, finished, note, loading, current, cardIndex: index, total: sentences.length,
    answer, setAnswer, evaluation, evaluating, error,
    verdict: evaluation ? parseIslandVerdict(evaluation) : null,
    score: results.filter(Boolean).length,
    answered: results.length,
    start, stop, check, next,
  }
}
