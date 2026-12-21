import { store } from '@/app/lib/store'
import { titleTextRoutes } from '@/app/lib/titleTextRoutes'

export const { GET, POST, PUT, DELETE } = titleTextRoutes(() => store.grammarTopics, 'topics', '/api/grammar-topics', {
  empty: 'Schrijf de uitleg van het onderwerp.',
  load: 'Kon onderwerpen niet laden.',
  add: 'Kon onderwerp niet opslaan.',
  update: 'Kon onderwerp niet bijwerken.',
  delete: 'Kon onderwerp niet verwijderen.',
})
