import { describe, it, expect } from 'vitest'
import { practiceScenarioPrompt, evaluateAnswerPrompt, explainPhrasePrompt, comprehensionCheckPrompt, listeningComprehensionPrompt, checkAnswerPrompt, translateWordPrompt, generateExamplePrompt, languageIslandPrompt, languageIslandsQuizPrompt, islandQuizQuestionPrompt, islandQuizEvaluatePrompt, parseIslandVerdict, extractIslandQuestion, topicSentencesPrompt, extractTopicSentences, topicTranslationEvaluatePrompt, topicTranslationChatGptPrompt } from '../lib/prompts'
import type { WordEntry } from '../types'

const basePhrase: WordEntry = {
  id: '1',
  word: 'hoewel',
  meanings: [{ translation: 'although', examples: [] }],
  updatedAt: '2024-01-01T00:00:00.000Z',
}

const makeExtra = (id: string, word: string, translation: string): WordEntry => ({
  id, word, meanings: [{ translation, examples: [] }], updatedAt: '2024-01-01T00:00:00.000Z',
})

describe('practiceScenarioPrompt', () => {
  it('includes the phrase and its translation', () => {
    const prompt = practiceScenarioPrompt(basePhrase)
    expect(prompt).toContain('"hoewel"')
    expect(prompt).toContain('although')
  })

  it('includes example sentences when present', () => {
    const prompt = practiceScenarioPrompt({ ...basePhrase, meanings: [{ translation: 'although', examples: ['Hoewel het regende, gingen we wandelen.'] }] })
    expect(prompt).toContain('Hoewel het regende, gingen we wandelen.')
  })

  it('omits the example-sentences block when there are none', () => {
    const prompt = practiceScenarioPrompt(basePhrase)
    expect(prompt).not.toContain('Voorbeeldzinnen')
  })

  it('tells the AI to exclude the target phrase from the generated text', () => {
    const prompt = practiceScenarioPrompt(basePhrase)
    expect(prompt).toContain('De vraag of opmerking mag de frase zelf NIET bevatten.')
  })

  it('tells the AI to exclude the two extra phrases too, not weave them in', () => {
    const extraWords: WordEntry[] = [
      makeExtra('2', 'gezellig', 'cozy'),
      makeExtra('3', 'onverwijld', 'immediately'),
    ]
    const prompt = practiceScenarioPrompt(basePhrase, extraWords)
    expect(prompt).toContain('GEEN van deze frasen zelf bevatten')
    expect(prompt).toContain('"hoewel"')
    expect(prompt).toContain('"gezellig"')
    expect(prompt).toContain('"onverwijld"')
    // The extras' translations are an answer-only requirement now — they
    // shouldn't be described as context for the generated situation.
    expect(prompt).not.toContain('cozy')
    expect(prompt).not.toContain('immediately')
  })

  it('caps the generated question at 100 characters', () => {
    const prompt = practiceScenarioPrompt(basePhrase)
    expect(prompt).toContain('100 tekens')
  })
})

describe('evaluateAnswerPrompt', () => {
  it('includes the scenario and the target word', () => {
    const prompt = evaluateAnswerPrompt('Je bestelt koffie.', 'graag')
    expect(prompt).toContain('Je bestelt koffie.')
    expect(prompt).toContain('"graag"')
  })

  it('requires all three phrases and asks to flag any missing one', () => {
    const extraWords: WordEntry[] = [
      makeExtra('2', 'gezellig', 'cozy'),
      makeExtra('3', 'onverwijld', 'immediately'),
    ]
    const prompt = evaluateAnswerPrompt('Je bestelt koffie.', 'graag', extraWords)
    expect(prompt).toContain('"graag"')
    expect(prompt).toContain('"gezellig"')
    expect(prompt).toContain('"onverwijld"')
    expect(prompt).toContain('ELKE frase')
  })
})

describe('explainPhrasePrompt', () => {
  it('includes the phrase', () => {
    expect(explainPhrasePrompt('tot ziens')).toContain('tot ziens')
  })

  it('leaves out the context section when no context is given', () => {
    expect(explainPhrasePrompt('tot ziens')).not.toContain('context')
  })

  it('includes the context text when given', () => {
    const prompt = explainPhrasePrompt('tot ziens', 'Hij zei tot ziens en vertrok.')
    expect(prompt).toContain('tot ziens')
    expect(prompt).toContain('Hij zei tot ziens en vertrok.')
  })
})

describe('comprehensionCheckPrompt', () => {
  it('asks for 7 questions and includes the whole article text', () => {
    const prompt = comprehensionCheckPrompt('Eerste alinea.\n\nTweede alinea.')
    expect(prompt).toContain('7 vragen')
    expect(prompt).toContain('Eerste alinea.\n\nTweede alinea.')
  })

  it('asks for the rough paragraph that holds each answer', () => {
    expect(comprehensionCheckPrompt('Tekst.')).toContain('in welke alinea het antwoord staat')
  })

  it('asks for new or difficult words from the text that I must use in my answer', () => {
    const prompt = comprehensionCheckPrompt('Tekst.')
    expect(prompt).toContain('nieuwe of moeilijke woorden of uitdrukkingen uit de tekst die ik in mijn antwoord moet gebruiken')
    expect(prompt).toContain('Controleer in je feedback of ik ze gebruikt heb')
  })
})

describe('listeningComprehensionPrompt', () => {
  it('asks for 7 questions one at a time about the transcript behind the link', () => {
    const prompt = listeningComprehensionPrompt('Les 14', 'https://drive.google.com/file/d/s1/view?usp=sharing')

    expect(prompt).toContain('"Les 14"')
    expect(prompt).toContain('https://drive.google.com/file/d/s1/view?usp=sharing')
    expect(prompt).toContain('7 vragen')
    expect(prompt).toContain('één voor één')
    expect(prompt).toContain('Kun je de link niet openen?')
    expect(prompt).toContain('op welk tijdstip in het transcript het antwoord zit')
    expect(prompt).toContain('nieuwe of moeilijke woorden of uitdrukkingen uit het transcript die ik in mijn antwoord moet gebruiken')
  })
})

describe('checkAnswerPrompt', () => {
  it('includes the phrase, situation, and answer', () => {
    const prompt = checkAnswerPrompt('graag', 'Je bestelt koffie.', 'Ik wil graag een koffie.')
    expect(prompt).toContain('graag')
    expect(prompt).toContain('Je bestelt koffie.')
    expect(prompt).toContain('Ik wil graag een koffie.')
  })

  it('includes the other (not directly practiced) words and asks to check all of them', () => {
    const prompt = checkAnswerPrompt('graag', 'Je bestelt koffie.', 'Ik wil graag een koffie.', ['gezellig', 'onverwijld'])
    expect(prompt).toContain('"graag"')
    expect(prompt).toContain('"gezellig"')
    expect(prompt).toContain('"onverwijld"')
    expect(prompt).toContain('alle bovenstaande frasen/woorden')
  })
})

describe('translateWordPrompt', () => {
  it('includes the word', () => {
    expect(translateWordPrompt('hoewel')).toContain('hoewel')
  })
})

describe('generateExamplePrompt', () => {
  it('includes the word', () => {
    expect(generateExamplePrompt('hoewel')).toContain('hoewel')
  })
})

describe('languageIslandPrompt', () => {
  it('asks for Dutch ways to say the English phrase', () => {
    const prompt = languageIslandPrompt('See you later', [])

    expect(prompt).toContain('"See you later"')
    expect(prompt).not.toContain('Deze opties heb ik al')
  })

  it('lists the options I already have and asks for other ones', () => {
    const prompt = languageIslandPrompt('See you later', ['Tot straks.', 'Tot zo.'])

    expect(prompt).toContain('Deze opties heb ik al:\n- Tot straks.\n- Tot zo.')
    expect(prompt).toContain('andere opties dan deze')
  })
})

describe('languageIslandsQuizPrompt', () => {
  it('lists each island with its options and asks a question per phrase with the English as hint', () => {
    const prompt = languageIslandsQuizPrompt([
      { english: 'See you later', options: ['Tot straks.', 'Tot zo.'] },
      { english: 'No worries', options: ['Geen zorgen.'] },
    ])

    expect(prompt).toContain('1. See you later\n   - Tot straks.\n   - Tot zo.\n2. No worries\n   - Geen zorgen.')
    expect(prompt).toContain('voor elke frase, één voor één')
    expect(prompt).toContain('hint de Engelse frase')
    expect(prompt).not.toContain('drive.google.com')
  })
})

describe('islandQuizQuestionPrompt', () => {
  it('gives the English phrase and my options, and asks for only the question', () => {
    const prompt = islandQuizQuestionPrompt({ english: 'See you later', options: ['Tot straks.', 'Doei!'] })

    expect(prompt).toContain('"See you later"')
    expect(prompt).toContain('- Tot straks.\n- Doei!')
    expect(prompt).toContain('tussen <vraag> en </vraag>')
  })
})

describe('islandQuizEvaluatePrompt', () => {
  it('gives the question and my options and asks for the Oordeel format', () => {
    const prompt = islandQuizEvaluatePrompt('Ga je al weg?', { english: 'See you later', options: ['Tot straks.'] })

    expect(prompt).toContain('De vraag was: "Ga je al weg?"')
    expect(prompt).toContain('- Tot straks.')
    expect(prompt).toContain('Oordeel: goed of fout')
  })
})

describe('parseIslandVerdict', () => {
  it('reads goed or fout from the Oordeel line, and null without one', () => {
    expect(parseIslandVerdict('Oordeel: Goed\nFeedback: top')).toBe(true)
    expect(parseIslandVerdict('  oordeel: fout')).toBe(false)
    expect(parseIslandVerdict('Feedback: geen oordeel')).toBeNull()
  })
})

describe('extractIslandQuestion', () => {
  it('keeps only the final tagged question and drops the reasoning around it', () => {
    const response = 'Je loopt te snel voor je collega\'s. <vraag>Wat zeg je?</vraag> Hmm, dat bevat "volgen". Hier is een betere:\n<vraag>"Je docent praat heel snel. Wat zeg je tegen hem?"</vraag>'

    expect(extractIslandQuestion(response)).toBe('Je docent praat heel snel. Wat zeg je tegen hem?')
  })

  it('falls back to the whole text when there is no tag', () => {
    expect(extractIslandQuestion('  Ga je al naar huis?\n')).toBe('Ga je al naar huis?')
  })
})

describe('grammar topic prompts', () => {
  const topic = { title: 'Wensen', text: 'I wish I could go -> Ik wou dat ik kon gaan' }

  it('asks for English sentences about the topic in <zin> tags', () => {
    const prompt = topicSentencesPrompt(topic)
    expect(prompt).toContain('Onderwerp: Wensen')
    expect(prompt).toContain('Ik wou dat ik kon gaan')
    expect(prompt).toContain('10 korte')
    expect(prompt).toContain('<zin>')
  })

  it('takes the sentences out of the tags, or else the numbered lines', () => {
    expect(extractTopicSentences('Hier: <zin>"I wish I knew."</zin> <zin> If only. </zin>')).toEqual(['I wish I knew.', 'If only.'])
    expect(extractTopicSentences('1. I wish I knew.\n\n2) If only.')).toEqual(['I wish I knew.', 'If only.'])
  })

  it('grades a translation in the Oordeel format', () => {
    const prompt = topicTranslationEvaluatePrompt(topic, 'I wish I knew.')
    expect(prompt).toContain('De Engelse zin was: "I wish I knew."')
    expect(prompt).toContain('Oordeel: goed of fout')
  })

  it('asks ChatGPT for the sentences one by one', () => {
    const prompt = topicTranslationChatGptPrompt(topic)
    expect(prompt).toContain('Onderwerp: Wensen')
    expect(prompt).toContain('één voor één')
  })
})

