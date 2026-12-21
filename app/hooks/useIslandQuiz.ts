import { useCallback, useRef, useState } from 'react'
import type { LanguageIsland } from '../types'
import { DEFAULT_MODEL } from '../config/models'
import { chatRequest } from '../lib/apiClient'
import { pickPracticeIslands } from '../lib/languageIslands'
import { extractIslandQuestion, islandQuizEvaluatePrompt, islandQuizQuestionPrompt, parseIslandVerdict } from '../lib/prompts'

const QUESTION_FAILED = 'Kon geen vraag maken.'
const EVALUATION_FAILED = 'Kon je antwoord niet beoordelen.'

async function askClaudeAsync(text: string, prompt: string, model: string): Promise<string> {
  const data = await chatRequest(text, prompt, model)
  if (!data.response) throw new Error(data.error ?? 'Geen antwoord.')
  return data.response
}

// Overhoren (betaald): per island Claude asks a Dutch question, I answer and Claude grades it.
// Claude's verdict counts, and every island comes once: no second chance.
export function useIslandQuiz(size: number, onPractice?: () => void, model = DEFAULT_MODEL) {
  const [queue, setQueue] = useState<LanguageIsland[]>([])
  const [index, setIndex] = useState(0)
  const [finished, setFinished] = useState(false)
  const [results, setResults] = useState<boolean[]>([])
  const [skipped, setSkipped] = useState(0)
  const [question, setQuestion] = useState('')
  const [questionLoading, setQuestionLoading] = useState(false)
  const [answer, setAnswer] = useState('')
  const [evaluation, setEvaluation] = useState('')
  const [evaluating, setEvaluating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Questions asked or being asked, per card position, so the next one is ready when I get there.
  const questionsRef = useRef(new Map<number, Promise<string>>())
  // Bumped for every card shown, so a late answer from Claude for an earlier card is ignored.
  const cardRef = useRef(0)

  const active = queue.length > 0
  const current = active && !finished ? queue[index] : null

  const questionFor = useCallback((cards: LanguageIsland[], position: number): Promise<string> | null => {
    const island = cards[position]
    if (!island) return null
    const questions = questionsRef.current
    let pending = questions.get(position)
    if (!pending) {
      pending = askClaudeAsync(island.english, islandQuizQuestionPrompt(island), model)
      pending.catch(() => questions.delete(position))
      questions.set(position, pending)
    }
    return pending
  }, [model])

  const showCard = useCallback((cards: LanguageIsland[], position: number) => {
    const card = ++cardRef.current
    setIndex(position)
    setQuestion('')
    setAnswer('')
    setEvaluation('')
    setError(null)
    setQuestionLoading(true)
    questionFor(cards, position)
      ?.then(text => { if (cardRef.current === card) setQuestion(extractIslandQuestion(text)) })
      .catch(err => {
        console.error('[useIslandQuiz] Failed to get a question —', err instanceof Error ? err.message : err)
        if (cardRef.current === card) setError(QUESTION_FAILED)
      })
      .finally(() => { if (cardRef.current === card) setQuestionLoading(false) })
    questionFor(cards, position + 1)?.catch(() => {})
  }, [questionFor])

  const start = (islands: LanguageIsland[]) => {
    const picked = pickPracticeIslands(islands, size)
    if (picked.length === 0) return
    questionsRef.current = new Map()
    setQueue(picked)
    setResults([])
    setSkipped(0)
    setFinished(false)
    showCard(picked, 0)
  }

  const stop = () => {
    cardRef.current++
    setQueue([])
    setFinished(false)
  }

  const retryQuestion = () => {
    if (current) showCard(queue, index)
  }

  const check = useCallback(() => {
    if (!current || !question || !answer.trim() || evaluating || evaluation) return
    const card = cardRef.current
    setEvaluating(true)
    setError(null)
    askClaudeAsync(answer, islandQuizEvaluatePrompt(question, current), model)
      .then(text => { if (cardRef.current === card) setEvaluation(text.trim()) })
      .catch(err => {
        console.error('[useIslandQuiz] Failed to grade the answer —', err instanceof Error ? err.message : err)
        if (cardRef.current === card) setError(EVALUATION_FAILED)
      })
      .finally(() => { if (cardRef.current === card) setEvaluating(false) })
  }, [current, question, answer, evaluating, evaluation, model])

  const advance = useCallback(() => {
    if (index + 1 >= queue.length) {
      cardRef.current++
      setFinished(true)
      return
    }
    showCard(queue, index + 1)
  }, [queue, index, showCard])

  const next = useCallback(() => {
    if (!current || !evaluation) return
    onPractice?.()
    setResults(prev => [...prev, parseIslandVerdict(evaluation) === true])
    advance()
  }, [current, evaluation, onPractice, advance])

  // Goes on without asking Claude to grade, so a skipped card costs nothing and isn't counted.
  const skip = useCallback(() => {
    if (!current || evaluation || evaluating) return
    setSkipped(n => n + 1)
    advance()
  }, [current, evaluation, evaluating, advance])

  return {
    active, finished, current, cardIndex: index, queueLength: queue.length,
    question, questionLoading, answer, setAnswer, evaluation, evaluating, error,
    verdict: evaluation ? parseIslandVerdict(evaluation) : null,
    score: results.filter(Boolean).length,
    total: results.length,
    skipped,
    start, stop, retryQuestion, check, next, skip,
  }
}
