'use client'

import { useState, useEffect } from 'react'
import { useSession, signIn, signOut } from 'next-auth/react'
import type { Tab } from './types'
import { DEFAULT_MODEL } from './config/models'
import { useWords } from './hooks/useWords'
import { useMe } from './hooks/useMe'
import { useAiChat } from './hooks/useAiChat'
import { usePhrasePractice } from './hooks/usePhrasePractice'
import { useListeningTree } from './hooks/useListeningTree'
import { useLanguageIslands } from './hooks/useLanguageIslands'
import { useUsefulLinks } from './hooks/useUsefulLinks'
import { useNotes } from './hooks/useNotes'
import { useGrammarTopics } from './hooks/useGrammarTopics'
import { usePracticeTracker } from './hooks/usePracticeTracker'
import { useSettingsModal } from './hooks/useSettingsModal'
import { useTabSettings } from './hooks/useTabSettings'
import { useTheme } from './hooks/useTheme'
import { TAB_LABELS, isTab } from './config/tabs'
import { chatGptGoalsFor, currentStreak, dailyGoalsFor, goalPracticedDays } from './lib/dailyGoals'
import { todayLocalIso } from './lib/date'
import { newestWords } from './lib/wordFilters'
import { SideNav, BottomNav } from './components/AppNav'
import { VandaagTab } from './components/VandaagTab'
import { FraselijstTab } from './components/FraselijstTab'
import { HerschrijverTab } from './components/HerschrijverTab'
import { VertalerTab } from './components/VertalerTab'
import { HandigeLinksTab } from './components/HandigeLinksTab'
import { NotitiesTab } from './components/NotitiesTab'
import { GrammaticaTab } from './components/GrammaticaTab'
import { LuisterenTab } from './components/LuisterenTab'
import { TaaleilandenTab } from './components/TaaleilandenTab'
import { AfbeeldingenTab } from './components/AfbeeldingenTab'
import { useVocabularyPictures } from './hooks/useVocabularyPictures'
import { SelectionPopup } from './components/SelectionPopup'
import { PracticeModal } from './components/PracticeModal'
import { SettingsModal } from './components/SettingsModal'
import { ErrorBoundary } from './components/ErrorBoundary'
import { LoginScreen } from './components/LoginScreen'

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  AccessDenied: 'Dit Google-account heeft geen toegang tot deze app.',
}
const DRIVE_MESSAGES: Record<string, string> = {
  gekoppeld: 'Drive is gekoppeld.',
  geweigerd: 'Drive koppelen is geannuleerd.',
}
const DEFAULT_AUTH_ERROR_MESSAGE = 'Inloggen is niet gelukt. Probeer het opnieuw.'

export default function HomeClient() {
  const [mounted, setMounted] = useState(false)
  const [activeTab, setActiveTab] = useState<Tab>('vandaag')
  const [activeModel, setActiveModel] = useState(DEFAULT_MODEL)
  const [authError, setAuthError] = useState<string | null>(null)
  const [driveNotice, setDriveNotice] = useState<string | null>(null)
  const { data: session, status } = useSession()
  const { isAdmin, hasPassword, reloadAsync: reloadMeAsync } = useMe(!!session)
  const taaleilandenTracker = usePracticeTracker('taaleilanden', !!session)
  const afbeeldingenTracker = usePracticeTracker('afbeeldingen', !!session)
  const luisterenTracker = usePracticeTracker('luisteren', !!session)
  const chatGptTrackers = {
    schrijven: usePracticeTracker('schrijven', !!session),
    actiebeschrijving: usePracticeTracker('actiebeschrijving', !!session),
  }

  const words = useWords(activeModel)
  const chat = useAiChat(activeModel)
  const practice = usePhrasePractice(activeModel, words.words)
  const listeningTree = useListeningTree()
  const languageIslands = useLanguageIslands()
  const usefulLinks = useUsefulLinks()
  const notes = useNotes()
  const grammarTopics = useGrammarTopics()
  const vocabularyPictures = useVocabularyPictures(isAdmin)
  const settingsModal = useSettingsModal()
  const tabSettings = useTabSettings()
  const { theme, setTheme } = useTheme()

  const selectTab = (tab: Tab) => {
    setActiveTab(tab)
    window.scrollTo(0, 0)
    if (session && (tab === 'fraselijst' || tab === 'vandaag')) words.loadWords()
  }

  useEffect(() => {
    setMounted(true)

    const params = new URLSearchParams(window.location.search)
    const error = params.get('error')
    if (error) setAuthError(AUTH_ERROR_MESSAGES[error] ?? DEFAULT_AUTH_ERROR_MESSAGE)
    const drive = params.get('drive')
    if (drive && DRIVE_MESSAGES[drive]) setDriveNotice(DRIVE_MESSAGES[drive])
    // e.g. /?tab=luisteren from the "← Luisteren" link on the player page.
    const tab = params.get('tab')
    if (tab && isTab(tab)) selectTab(tab)
    if (error || tab || drive) {
      params.delete('error')
      params.delete('drive')
      params.delete('tab')
      const query = params.toString()
      window.history.replaceState({}, '', query ? `?${query}` : window.location.pathname)
    }
  }, [])

  useEffect(() => {
    if (session) words.loadWords()
  }, [session, words.loadWords])

  useEffect(() => {
    if (session) {
      taaleilandenTracker.loadPracticeLog()
      afbeeldingenTracker.loadPracticeLog()
      luisterenTracker.loadPracticeLog()
      chatGptTrackers.schrijven.loadPracticeLog()
      chatGptTrackers.actiebeschrijving.loadPracticeLog()
    }
  }, [
    session,
    taaleilandenTracker.loadPracticeLog, afbeeldingenTracker.loadPracticeLog, luisterenTracker.loadPracticeLog,
    chatGptTrackers.schrijven.loadPracticeLog,
    chatGptTrackers.actiebeschrijving.loadPracticeLog,
  ])

  if (!mounted || status === 'loading') return null
  if (!session) {
    return <LoginScreen authError={authError} onDismissError={() => setAuthError(null)} onSignIn={() => signIn('google')} />
  }

  const today = todayLocalIso()
  const practicedDates = {
    taaleilanden: taaleilandenTracker.practicedDates,
    afbeeldingen: afbeeldingenTracker.practicedDates,
    luisteren: luisterenTracker.practicedDates,
    schrijven: chatGptTrackers.schrijven.practicedDates,
    actiebeschrijving: chatGptTrackers.actiebeschrijving.practicedDates,
  }
  const goals = dailyGoalsFor(practicedDates, today)
  const practicedDays = goalPracticedDays(practicedDates)
  const navProps = {
    activeTab,
    groups: tabSettings.visibleGroups,
    doneToday: new Set<Tab>(goals.filter(g => g.done).map(g => g.tab)),
    onSelect: selectTab,
    onOpenSettings: settingsModal.open,
  }

  return (
    <div className="min-h-screen md:flex">
      <SideNav {...navProps} />
      <div className="flex-1 min-w-0">
        <main className="p-4 pb-28 md:px-8 md:py-8 max-w-3xl mx-auto">
          {driveNotice && (
            <div className="flex items-start justify-between gap-3 mb-4 p-3 rounded border border-blue-200 bg-blue-50 text-sm text-blue-800">
              <span>{driveNotice}</span>
              <button
                onClick={() => setDriveNotice(null)}
                className="text-blue-400 hover:text-blue-600 leading-none shrink-0"
                title="Sluiten"
              >
                ✕
              </button>
            </div>
          )}
          <h1 className="md:hidden text-lg font-bold mb-3">Zeg Het Maar</h1>
          {activeTab !== 'vandaag' && <h2 className="text-2xl font-bold tracking-tight mb-4">{TAB_LABELS[activeTab]}</h2>}

          {activeTab === 'vandaag' && (
            <ErrorBoundary>
              <VandaagTab
                isLoggedIn={!!session}
                today={today}
                goals={goals}
                streak={currentStreak(practicedDays, today)}
                practicedDays={practicedDays}
                recentWords={newestWords(words.words, 4)}
                onSelect={selectTab}
                chatGptGoals={chatGptGoalsFor(practicedDates, today)}
                onCheckInChatGpt={type => chatGptTrackers[type].markPracticedToday()}
                onCancelChatGpt={type => chatGptTrackers[type].cancelPracticedToday()}
                onSignIn={() => signIn('google')}
              />
            </ErrorBoundary>
          )}
          {activeTab === 'fraselijst' && <ErrorBoundary><FraselijstTab {...words} isLoggedIn={!!session} onPractice={practice.open} /></ErrorBoundary>}
          {activeTab === 'herschrijver' && <ErrorBoundary><HerschrijverTab {...chat} /></ErrorBoundary>}
          {activeTab === 'vertaler' && <ErrorBoundary><VertalerTab {...chat} /></ErrorBoundary>}
          {activeTab === 'links' && <ErrorBoundary><HandigeLinksTab {...usefulLinks} isLoggedIn={!!session} /></ErrorBoundary>}
          {activeTab === 'notities' && <ErrorBoundary><NotitiesTab {...notes} isLoggedIn={!!session} /></ErrorBoundary>}
          {activeTab === 'grammatica' && <ErrorBoundary><GrammaticaTab {...grammarTopics} isLoggedIn={!!session} /></ErrorBoundary>}
          {activeTab === 'luisteren' && (
            <ErrorBoundary>
              <LuisterenTab
                isLoggedIn={!!session}
                listeningTree={listeningTree}
                tracker={{
                  practicedDates: luisterenTracker.practicedDates,
                  onCheckIn: luisterenTracker.markPracticedToday,
                  onCancelCheckIn: luisterenTracker.cancelPracticedToday,
                }}
              />
            </ErrorBoundary>
          )}
          {activeTab === 'taaleilanden' && (
            <ErrorBoundary>
              <TaaleilandenTab
                {...languageIslands}
                isLoggedIn={!!session}
                tracker={{
                  practicedDates: taaleilandenTracker.practicedDates,
                  onCheckIn: taaleilandenTracker.markPracticedToday,
                  onCancelCheckIn: taaleilandenTracker.cancelPracticedToday,
                }}
              />
            </ErrorBoundary>
          )}
          {activeTab === 'afbeeldingen' && (
            <ErrorBoundary>
              <AfbeeldingenTab
                {...vocabularyPictures}
                isLoggedIn={!!session}
                isAdmin={isAdmin}
                tracker={{
                  practicedDates: afbeeldingenTracker.practicedDates,
                  onCheckIn: afbeeldingenTracker.markPracticedToday,
                  onCancelCheckIn: afbeeldingenTracker.cancelPracticedToday,
                }}
              />
            </ErrorBoundary>
          )}
        </main>
      </div>
      <BottomNav {...navProps} />

      {chat.selectionPopup && (
        <SelectionPopup popup={chat.selectionPopup} onClose={() => chat.setSelectionPopup(null)} />
      )}
      <PracticeModal {...practice} />
      <SettingsModal
        {...settingsModal}
        activeModel={activeModel}
        setActiveModel={setActiveModel}
        theme={theme}
        setTheme={setTheme}
        session={session}
        isAdmin={isAdmin}
        hasPassword={hasPassword}
        onPasswordSaved={reloadMeAsync}
        onSignIn={() => signIn('google')}
        onSignOut={() => signOut()}
        tabSettings={tabSettings}
      />
    </div>
  )
}
