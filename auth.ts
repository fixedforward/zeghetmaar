import NextAuth from 'next-auth'
import Credentials from 'next-auth/providers/credentials'
import Google from 'next-auth/providers/google'
import { config } from '@/app/lib/config'
import { isAllowedSignInAsync } from '@/app/lib/currentUser'
import { checkPasswordLoginAsync } from '@/app/lib/passwordLogin'

export const { handlers, auth, signIn, signOut } = NextAuth({
  secret: config.auth.nextAuthSecret,
  pages: {
    error: '/',
  },
  providers: [
    Google({
      clientId: config.auth.oauth2Providers.google.clientId,
      clientSecret: config.auth.oauth2Providers.google.clientSecret,
    }),
    Credentials({
      id: 'credentials',
      credentials: { email: {}, password: {} },
      async authorize(credentials) {
        const user = await checkPasswordLoginAsync(credentials?.email, credentials?.password)
        return user ? { id: user.id, email: user.email, name: user.email } : null
      },
    }),
  ],
  callbacks: {
    signIn({ account, profile }) {
      if (account?.provider === 'credentials') return true
      return isAllowedSignInAsync(profile?.email)
    },
  },
})
