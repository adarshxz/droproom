import { createHighlighterCore } from 'shiki/core'
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript'
import type { Language } from '../../shared/model'
const langs = {
  c: () => import('@shikijs/langs/c'),
  cpp: () => import('@shikijs/langs/cpp'),
  java: () => import('@shikijs/langs/java'),
  python: () => import('@shikijs/langs/python'),
  javascript: () => import('@shikijs/langs/javascript'),
  typescript: () => import('@shikijs/langs/typescript'),
  html: () => import('@shikijs/langs/html'),
  css: () => import('@shikijs/langs/css'),
  sql: () => import('@shikijs/langs/sql'),
  json: () => import('@shikijs/langs/json'),
  bash: () => import('@shikijs/langs/bash'),
}
const core = createHighlighterCore({
  engine: createJavaScriptRegexEngine({ forgiving: true }),
  themes: [import('@shikijs/themes/github-dark')],
})
export async function highlight(code: string, language: Exclude<Language, 'text'>) {
  const shiki = await core
  await shiki.loadLanguage(langs[language]())
  return shiki.codeToTokens(code, { lang: language, theme: 'github-dark' }).tokens
}
