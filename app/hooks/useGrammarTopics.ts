import type { GrammarTopic } from '../types'
import { useDriveList } from './useDriveList'

// The Grammatica topics, kept apart from the Notities.
export function useGrammarTopics() {
  const { items: topics, loading, saving, error, load: loadTopics, saveAsync } =
    useDriveList<GrammarTopic>('/api/grammar-topics', 'topics', '[useGrammarTopics]', 'Kon onderwerpen niet laden.')

  const addTopicAsync = (title: string, text: string) => saveAsync('POST', { title, text }, 'Kon onderwerp niet opslaan.')
  const setTitleAsync = (id: string, title: string) => saveAsync('PUT', { id, title }, 'Kon titel niet opslaan.')
  const setTextAsync = (id: string, text: string) => saveAsync('PUT', { id, text }, 'Kon uitleg niet opslaan.')
  const deleteTopicAsync = (id: string) => saveAsync('DELETE', { id }, 'Kon onderwerp niet verwijderen.')

  return { topics, loading, saving, error, loadTopics, addTopicAsync, setTitleAsync, setTextAsync, deleteTopicAsync }
}
