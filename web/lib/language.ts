import type { Language } from '../../shared/model'
export const extensions: Record<Language, string> = {
  c: 'c',
  cpp: 'cpp',
  java: 'java',
  python: 'py',
  javascript: 'js',
  typescript: 'ts',
  html: 'html',
  css: 'css',
  sql: 'sql',
  json: 'json',
  bash: 'sh',
  text: 'txt',
}
export function detect(body: string, filename = ''): Language {
  const extension = filename.split('.').pop()?.toLowerCase()
  const lang = (Object.keys(extensions) as Language[]).find((k) => extensions[k] === extension)
  if (lang && filename.includes('.')) return lang
  const s = body.slice(0, 4096).trim()
  if (/^[{[]/.test(s))
    try {
      JSON.parse(s)
      return 'json'
    } catch {}
  if (/^(<!doctype|<\/?[a-z])/i.test(s)) return 'html'
  if (/#include\s*<iostream>|std::|\bcout\s*<<|using namespace/.test(s)) return 'cpp'
  if (/#include|\bprintf\s*\(|int main\s*\(/.test(s)) return 'c'
  if (/public (class|static)|System\.out\.|import java\./.test(s)) return 'java'
  if (/^(select|with|create table|update|insert into|delete from|alter table)\s/i.test(s)) return 'sql'
  if (/^#!.*\b(sh|bash)|^(echo |export \w+=|sudo |cd )/m.test(s)) return 'bash'
  if (/^\s*(def |from \w+ import|import \w+\s*$|print\s*\(|elif |if .*:|for .+ in .+:|#.*$)/m.test(s))
    return 'python'
  if (/\b(interface |type \w+\s*=|:\s*(string|number|boolean))|:\s*(string|number|boolean)\b/.test(s))
    return 'typescript'
  if (/\b(const |let |var |function |console\.|import |export )|=>/.test(s)) return 'javascript'
  if (/\{[^{}]*:/.test(s)) return 'css'
  return 'text'
}
