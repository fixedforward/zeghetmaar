import { useEffect, type ReactNode } from 'react'
import type { useTopicQuiz } from '../hooks/useTopicQuiz'
import { isModalOpen, isTypingTarget } from '../lib/keyboard'
import { noteHeading } from '../lib/notes'
import { FocusScreen } from './FocusScreen'
import { SpeechInputButton } from './SpeechInputButton'

type Props = {
  quiz: ReturnType<typeof useTopicQuiz>
}

export function TopicQuiz({ quiz }: Props) {
  const { current, evaluation, next, note } = quiz
  const graded = evaluation !== ''

  // Enter or Space goes on once Claude has graded the translation.
  useEffect(() => {
    if (!current || !graded) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target) || isModalOpen() || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
      if (e.key !== 'Enter' && e.key !== ' ') return
      e.preventDefault()
      next()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [current, graded, next])

  if (!note) return null

  const focusScreen = (children: ReactNode) => (
    <FocusScreen
      title={quiz.focus ?? noteHeading(note)}
      progress={{ current: quiz.finished ? quiz.total : Math.min(quiz.cardIndex + 1, quiz.total), total: quiz.total }}
      status={`${quiz.score} goed`}
      shortcuts={[{ keys: 'Enter', label: graded ? 'volgende' : 'controleren' }]}
      onStop={quiz.stop}
    >
      {children}
    </FocusScreen>
  )

  if (quiz.finished) {
    return focusScreen(
      <div className="border rounded-3xl p-6 bg-white space-y-3 text-center">
        <p className="text-lg font-medium">{quiz.score} van {quiz.answered} goed</p>
        {quiz.skipped > 0 && <p className="text-sm text-gray-500">{quiz.skipped} overgeslagen</p>}
        <div className="flex justify-center gap-2">
          <button onClick={() => quiz.start(note, quiz.focus)} className="px-4 py-2 text-sm rounded bg-blue-500 text-white hover:bg-blue-600">Nog een ronde</button>
          <button onClick={quiz.stop} className="px-4 py-2 text-sm rounded border hover:bg-gray-50">Terug naar de lijst</button>
        </div>
      </div>
    )
  }

  return focusScreen(
    <div className="border rounded-3xl p-6 sm:p-8 bg-white space-y-5">
      {quiz.loading && <p className="text-center text-gray-400">Claude bedenkt zinnen…</p>}
      {quiz.error && (
        <p role="alert" className="text-sm text-red-600 text-center">
          {quiz.error}{' '}
          {!current && <button onClick={() => quiz.start(note, quiz.focus)} className="underline">Opnieuw</button>}
        </p>
      )}
      {current && (
        <>
          <p className="text-xs text-gray-400 text-center">Vertaal naar het Nederlands</p>
          <p className="text-2xl font-semibold text-gray-900 text-center">{current}</p>
          <div className="flex gap-2 items-start">
            <textarea
              value={quiz.answer}
              onChange={e => quiz.setAnswer(e.target.value)}
              onKeyDown={e => {
                if (e.key !== 'Enter' || e.shiftKey) return
                e.preventDefault()
                e.currentTarget.blur()
                quiz.check()
              }}
              readOnly={graded || quiz.evaluating}
              rows={3}
              placeholder="Spreek in of typ je vertaling — Enter om te controleren"
              className={`flex-1 p-2 border rounded ${graded ? 'bg-gray-50 text-gray-600' : ''}`}
            />
            <SpeechInputButton onChange={quiz.setAnswer} disabled={graded || quiz.evaluating} />
          </div>
          {!graded && (
            <div className="flex justify-center gap-2">
              <button
                onClick={quiz.skip}
                disabled={quiz.evaluating}
                className="min-h-11 px-5 text-sm rounded-xl border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                Overslaan
              </button>
              <button
                onClick={quiz.check}
                disabled={!quiz.answer.trim() || quiz.evaluating}
                className="min-h-11 px-5 text-sm font-semibold rounded-xl bg-blue-500 text-white hover:bg-blue-600 disabled:opacity-50"
              >
                {quiz.evaluating ? 'Claude kijkt na…' : 'Controleren (Enter)'}
              </button>
            </div>
          )}
          {graded && (
            <>
              {quiz.verdict !== null && (
                <p className={`text-center text-lg font-semibold ${quiz.verdict ? 'text-green-700' : 'text-red-600'}`}>
                  {quiz.verdict ? '✓ Goed' : '✗ Fout'}
                </p>
              )}
              <p className="whitespace-pre-wrap text-gray-800">{evaluation}</p>
              <div className="flex justify-center">
                <button onClick={next} className="min-h-11 px-5 text-sm font-semibold rounded-xl bg-blue-500 text-white hover:bg-blue-600">
                  {quiz.cardIndex + 1 >= quiz.total ? 'Klaar (Enter)' : 'Volgende (Enter)'}
                </button>
              </div>
            </>
          )}
        </>
      )}
    </div>
  )
}
