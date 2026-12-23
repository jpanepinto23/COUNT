import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { POSTS, getPost, formatDate } from '@/lib/blog/posts'
import { Markdown, SignupBox } from '@/lib/blog/markdown'

export const dynamicParams = false

const SANS = 'Archivo, sans-serif'
const MONO = 'JetBrains Mono, monospace'
const COPPER = '#B5593C'
const INK = '#F5F0EA'
const MUTED = '#9A9087'
const LINE = '#222220'

export function generateStaticParams() {
  return POSTS.map(p => ({ slug: p.slug }))
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const post = getPost(slug)
  if (!post) return {}
  return {
    title: post.title,
    description: post.description,
    alternates: { canonical: `/blog/${post.slug}` },
    openGraph: {
      title: post.title,
      description: post.description,
      url: `/blog/${post.slug}`,
      siteName: 'COUNT',
      type: 'article',
      publishedTime: post.date,
      images: [{ url: '/og.png', width: 1200, height: 630 }],
    },
    twitter: { card: 'summary_large_image', title: post.title, description: post.description, images: ['/og.png'] },
  }
}

export default async function BlogPost({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const post = getPost(slug)
  if (!post) notFound()

  const related = POSTS.filter(p => p.slug !== post.slug).slice(0, 3)
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.description,
    datePublished: post.date,
    author: { '@type': 'Organization', name: 'COUNT', url: 'https://www.countfitness.app' },
    publisher: { '@type': 'Organization', name: 'COUNT', url: 'https://www.countfitness.app' },
    mainEntityOfPage: `https://www.countfitness.app/blog/${post.slug}`,
  }

  return (
    <div style={{ minHeight: '100dvh', background: '#111110', color: INK }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <div style={{ maxWidth: 680, margin: '0 auto', padding: '20px 20px 64px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 36 }}>
          <Link href="/" style={{ color: INK, textDecoration: 'none', fontFamily: SANS, fontWeight: 900, letterSpacing: '0.18em', fontSize: 15 }}>COUNT</Link>
          <Link href="/auth/signup" style={{ color: INK, fontSize: 13, fontWeight: 800, textDecoration: 'none', fontFamily: SANS, background: COPPER, padding: '8px 14px', borderRadius: 8 }}>Sign up free</Link>
        </div>
        <Link href="/blog" style={{ fontFamily: MONO, fontSize: 11, letterSpacing: '0.2em', textTransform: 'uppercase', color: COPPER, textDecoration: 'none' }}>Blog</Link>
        <article>
          <h1 style={{ fontFamily: SANS, fontSize: 'clamp(30px, 7vw, 40px)', fontWeight: 900, lineHeight: 1.1, margin: '12px 0 14px' }}>{post.title}</h1>
          <p style={{ fontFamily: MONO, fontSize: 12, color: MUTED, marginBottom: 32 }}>By COUNT &middot; {formatDate(post.date)}</p>
          <Markdown source={post.body} />
        </article>
        <SignupBox />
        <div style={{ borderTop: `1px solid ${LINE}`, paddingTop: 24, marginTop: 16 }}>
          <p style={{ fontFamily: MONO, fontSize: 11, letterSpacing: '0.18em', textTransform: 'uppercase', color: MUTED, marginBottom: 12 }}>Keep reading</p>
          {related.map(p => (
            <Link key={p.slug} href={`/blog/${p.slug}`} style={{ display: 'block', color: INK, textDecoration: 'none', fontFamily: SANS, fontSize: 16, fontWeight: 700, padding: '10px 0' }}>{p.title}</Link>
          ))}
        </div>
      </div>
    </div>
  )
}
