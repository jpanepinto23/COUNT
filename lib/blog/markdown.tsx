import Link from 'next/link'
import type { ReactNode } from 'react'

// A deliberately small markdown renderer for blog posts, so the blog needs no
// new dependencies. Supports: ## / ### headings, paragraphs, "- " bullet lists,
// "1. " numbered lists, **bold**, [text](url) links, and a [[cta]] line.

const COPPER = '#B5593C'
const INK = '#F5F0EA'
const MUTED = '#B0A89E'

function inline(text: string, keyBase: string): ReactNode[] {
  const out: ReactNode[] = []
  const re = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g
  let last = 0
  let m: RegExpExecArray | null
  let i = 0
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) out.push(text.slice(last, m.index))
    const key = `${keyBase}-${i++}`
    if (m[1] !== undefined) {
      out.push(<strong key={key} style={{ color: INK, fontWeight: 700 }}>{m[1]}</strong>)
    } else {
      const href = m[3]
      const style = { color: '#D47858', textDecoration: 'underline', textUnderlineOffset: 3 }
      out.push(
        href.startsWith('/')
          ? <Link key={key} href={href} style={style}>{m[2]}</Link>
          : <a key={key} href={href} target="_blank" rel="noopener" style={style}>{m[2]}</a>,
      )
    }
    last = re.lastIndex
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

export function SignupBox() {
  return (
    <div style={{ margin: '32px 0', padding: '20px', background: '#171716', border: '1px solid #222220', borderRadius: 14 }}>
      <p style={{ fontFamily: 'Archivo, sans-serif', fontSize: 18, fontWeight: 900, color: INK, marginBottom: 6 }}>Get paid back for workouts you already do</p>
      <p style={{ color: MUTED, fontSize: 15, lineHeight: 1.55, marginBottom: 14 }}>
        COUNT is free. Sync Garmin or Strava and your workout each day earns 500 coins. One verified workout unlocks 50% off your first Trifecta order.
      </p>
      <Link href="/auth/signup" style={{ display: 'inline-block', padding: '12px 22px', background: COPPER, color: INK, textDecoration: 'none', borderRadius: 10, fontSize: 15, fontWeight: 800, fontFamily: 'Archivo, sans-serif' }}>
        Sign up free &rarr;
      </Link>
    </div>
  )
}

export function Markdown({ source }: { source: string }) {
  const blocks = source.trim().split(/\n\s*\n/)
  return (
    <>
      {blocks.map((raw, b) => {
        const block = raw.trim()
        const key = `b${b}`
        if (block === '[[cta]]') return <SignupBox key={key} />
        if (block.startsWith('### ')) {
          return <h3 key={key} style={{ fontFamily: 'Archivo, sans-serif', fontSize: 18, fontWeight: 800, color: INK, margin: '28px 0 10px' }}>{inline(block.slice(4), key)}</h3>
        }
        if (block.startsWith('## ')) {
          return <h2 key={key} style={{ fontFamily: 'Archivo, sans-serif', fontSize: 23, fontWeight: 900, color: INK, margin: '40px 0 12px', lineHeight: 1.2 }}>{inline(block.slice(3), key)}</h2>
        }
        const lines = block.split('\n').map(l => l.trim())
        if (lines.every(l => l.startsWith('- '))) {
          return (
            <ul key={key} style={{ paddingLeft: 22, margin: '0 0 18px' }}>
              {lines.map((l, i) => <li key={i} style={{ color: MUTED, fontSize: 17, lineHeight: 1.65, marginBottom: 8 }}>{inline(l.slice(2), `${key}-${i}`)}</li>)}
            </ul>
          )
        }
        if (lines.every(l => /^\d+\.\s/.test(l))) {
          return (
            <ol key={key} style={{ paddingLeft: 24, margin: '0 0 18px' }}>
              {lines.map((l, i) => <li key={i} style={{ color: MUTED, fontSize: 17, lineHeight: 1.65, marginBottom: 8 }}>{inline(l.replace(/^\d+\.\s/, ''), `${key}-${i}`)}</li>)}
            </ol>
          )
        }
        return <p key={key} style={{ color: MUTED, fontSize: 17, lineHeight: 1.7, margin: '0 0 18px' }}>{inline(lines.join(' '), key)}</p>
      })}
    </>
  )
}
