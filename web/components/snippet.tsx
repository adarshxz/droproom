import { useState, useEffect } from 'react'
import { Download, WrapText, Maximize2, FileCode2 } from 'lucide-react'
import { CopyButton, Icon, Modal } from './common'
import { Button } from './ui/button'
import { download } from '@/lib/client'
import { extensions } from '@/lib/language'
import { languages, type Message, type Language } from '../../shared/model'
import { tokenize, type Tokens } from '@/lib/tokenize'
function Source({ body, lang, wrap }: { body: string; lang: Language; wrap: boolean }) {
  const [tokens, set] = useState<Tokens>()
  useEffect(() => {
    set(undefined)
    if (lang !== 'text' && body.length < 50001 && !body.split('\n').some((l) => l.length > 3000)) {
      return tokenize(body, lang, set)
    }
  }, [body, lang])
  return (
    <pre className={wrap ? 'wrap' : ''}>
      <code>
        {body.split('\n').map((line, i) => (
          <span key={i} className="sourceLine">
            <span>
              {tokens?.[i]?.map((t, k) => (
                <span style={{ color: t.color }} key={k}>
                  {t.content}
                </span>
              )) ?? line}
              {'\n'}
            </span>
          </span>
        ))}
      </code>
    </pre>
  )
}
export function Snippet({ msg }: { msg: Message }) {
  const [wrap, setWrap] = useState(false)
  const [expand, setExpand] = useState(false)
  const [full, setFull] = useState(false)
  const lang = msg.language!
  const name = msg.filename || 'snippet.' + extensions[lang]
  const safeName = Object.values(extensions).some((ext) => name.toLowerCase().endsWith('.' + ext))
    ? name
    : name + '.txt'
  const lines = msg.body.split('\n')
  const content = (wide: boolean) => (
    <div className="snippet">
      <div className="tools">
        <FileCode2 />
        <strong>{msg.title || msg.filename || languages[lang]}</strong>
        <span>{msg.title || msg.filename ? languages[lang] : ''}</span>
        <Icon label="Word wrap" active={wrap} onClick={() => setWrap(!wrap)}>
          <WrapText />
        </Icon>
        <CopyButton text={msg.body} label="Copy code" />
        <Icon label="Download code" onClick={() => download(safeName, msg.body)}>
          <Download />
        </Icon>
        {!wide && (
          <Icon label="Full screen" onClick={() => setFull(true)}>
            <Maximize2 />
          </Icon>
        )}
      </div>
      <Source body={wide || expand ? msg.body : lines.slice(0, 14).join('\n')} lang={lang} wrap={wrap} />
      {!wide && lines.length > 14 && (
        <Button variant="ghost" className="w-full" onClick={() => setExpand(!expand)}>
          {expand ? 'Collapse' : 'Show all ' + lines.length + ' lines'}
        </Button>
      )}
    </div>
  )
  return (
    <>
      {content(false)}
      {full && (
        <Modal wide title={name} close={() => setFull(false)}>
          {content(true)}
        </Modal>
      )}
    </>
  )
}
