import type { Tab } from '../types'

// Every tab except 'vandaag', the start page.
export const ALL_TABS: Tab[] = ['quiz', 'oefensessie', 'cloze', 'fraselijst', 'vertaler', 'links', 'herschrijver', 'artikelen', 'luisteren', 'taaleilanden', 'afbeeldingen', 'notities', 'grammatica']

export const TAB_LABELS: Record<Tab, string> = {
  vandaag: 'Vandaag',
  quiz: 'Quiz',
  oefensessie: 'Oefensessie',
  fraselijst: 'Fraselijst',
  herschrijver: 'Herschrijver',
  vertaler: 'Engels → Nederlands',
  links: 'Handige links',
  cloze: 'Cloze',
  artikelen: 'Artikelen',
  luisteren: 'Luisteren',
  taaleilanden: 'Taaleilanden',
  afbeeldingen: 'Afbeeldingen',
  notities: 'Notities',
  grammatica: 'Grammatica',
}

export interface TabGroup {
  id: 'oefenen' | 'lezen' | 'lijsten' | 'hulpmiddelen'
  label: string
  tabs: Tab[]
}

// The menu's groups. Every tab in ALL_TABS is in exactly one of them.
export const TAB_GROUPS: TabGroup[] = [
  { id: 'oefenen', label: 'Oefenen', tabs: ['quiz', 'cloze', 'oefensessie', 'taaleilanden', 'afbeeldingen', 'grammatica'] },
  { id: 'lezen', label: 'Lezen & luisteren', tabs: ['artikelen', 'luisteren'] },
  { id: 'lijsten', label: 'Mijn lijsten', tabs: ['fraselijst', 'notities'] },
  { id: 'hulpmiddelen', label: 'Hulpmiddelen', tabs: ['herschrijver', 'vertaler', 'links'] },
]

export function isTab(value: string): value is Tab {
  return value === 'vandaag' || (ALL_TABS as string[]).includes(value)
}
