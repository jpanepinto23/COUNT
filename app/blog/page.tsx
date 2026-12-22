import type { Metadata } from 'next'
import Link from 'next/link'
import { POSTS, formatDate } from '@/lib/blog/posts'

export const metadata: Metadata = {
  title: 'Blog: COUNT',
  description: 'Straight answers on apps that pay you to work out, fitness rewards, and getting more out of the training you already do.',
  alternates: { canonical: '/blog' },
}

const SANS = 'Archivo, sans-serif'
const MONO = 'JetBrains Mono, monospace'
const COPPER = '#B5593C'
const INK = '#F5F0EA'
const MUTED = '#9A9087'
const LINE = '#222220'

export default function BlogIndex() {
  const posts = [...POSTS].sort((a, b) => b.date.localeCompare(a.date))
  return (
    <div style={{ minHeight: '100dvh', background: '#111110', color: INK }}>
      <div style={{ maxWidth: 680, margin: '0 auto', padding: '20px 20px 64px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 36 }}>
          <Link href="/" style={{ color: INK, textDecoration: 'none', fontFamily: SANS, fontWeight: 900, letterSpacing: '0.18em', fontSize: 15 }}>COUNT</Link>
          <Link href="/auth/signup" style={{ color: INK, fontSize: 13, fontWeight: 800, textDecoration: 'none', fontFamily: SANS, background: COPPER, padding: '8px 14px', borderRadius: 8 }}>Sign up free</Link>
        </div>
        <p style={{ fontFamily: MONO, fontSize: 11, letterSpacing: '0.2em', textTransform: 'uppercase', color: COPPER, marginBottom: 12 }}>Blog</p>
        <h1 style={{ fontFamily: SANS, fontSize: 'clamp(30px, 8vw, 42px)', fontWeight: 900, lineHeight: 1.05, marginBottom: 14 }}>Training that pays you back</h1>
        <p style={{ color: MUTED, fontSize: 16, lineHeight: 1.6, marginBottom: 28 }}>Straight answers on fitness rewards, the apps that pay you to work out, and staying consistent.</p>
        <div>
          {posts.map(p => (
            <Link key={p.slug} href={`/blog/${p.slug}`} style={{ display: 'block', textDecoration: 'none', padding: '20px 0', borderTop: `1px solid ${LINE}` }}>
              <p style={{ fontFamily: SANS, fontSize: 19, fontWeight: 800, color: INK, lineHeight: 1.3, marginBottom: 6 }}>{p.title}</p>
              <p style={{ color: MUTED, fontSize: 15, lineHeight: 1.5, marginBottom: 6 }}>{p.description}</p>
              <p style={{ fontFamily: MONO, fontSize: 12, color: MUTED }}>{formatDate(p.date)}</p>
            </Link>
          ))}
        </div>
      </div>
    </div>
  )
}
