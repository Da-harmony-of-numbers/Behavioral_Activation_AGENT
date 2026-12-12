import { deleteCookie, getCookie, setCookie } from '@tanstack/react-start/server'
import { BackendError, backend } from './backend/client.server'
import { readEnv } from './env'

const COOKIE = 'activator_session'
const cookieOptions = () =>
  ({ httpOnly: true, sameSite: 'lax', secure: readEnv().COOKIE_SECURE, path: '/' }) as const

export const readToken = () => getCookie(COOKIE)
export const clearToken = () => deleteCookie(COOKIE, cookieOptions())

export function requireToken() {
  const token = readToken()
  if (!token) throw new BackendError(401, 'UNAUTHORIZED', '먼저 여정을 시작해 주세요.')
  return token
}

export async function createSession() {
  const { access_token } = await backend.createSession()
  setCookie(COOKIE, access_token, { ...cookieOptions(), maxAge: 60 * 60 * 24 * 180 })
  return access_token
}
