import { z } from 'zod'

const envSchema = z.object({
  BACKEND_URL: z.url().default('http://127.0.0.1:8000'),
  COOKIE_SECURE: z.stringbool().default(false),
})

/** 요청을 처리할 때 읽는다. 모듈 최상단에서 읽으면 빌드할 때 값이 고정될 수 있다. */
export const readEnv = () => envSchema.parse(process.env)
