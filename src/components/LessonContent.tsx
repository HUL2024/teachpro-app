// A tiny, intentional markup -- not full markdown. Supports exactly four
// things admins need:
//   - a line starting with "# " or "## " becomes a heading, regardless of
//     whether there are blank lines around it
//   - a blank line starts a new paragraph
//   - **term** highlights a key word/phrase in gold
//   - a line on its own like ![optional caption](image link) shows a picture
//     at that spot. Google Drive share links work (file shared as "Anyone
//     with the link"). The caption can be left empty: ![](link)
// Everything else collapses into flowing paragraph text.

import { useEffect, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { toDriveImageUrl } from '../lib/driveLink'

// A whole line that is only an image marker.
const IMAGE_LINE = /^!\[([^\]]*)\]\(\s*([^)\s]+)\s*\)$/

function parseInline(text: string, keyPrefix: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g)
  return parts.map((part, i) => {
    const match = part.match(/^\*\*([^*]+)\*\*$/)
    if (match) {
      return (
        <mark key={`${keyPrefix}-${i}`} className="bg-gold/25 text-navy font-semibold px-0.5 rounded">
          {match[1]}
        </mark>
      )
    }
    return <span key={`${keyPrefix}-${i}`}>{part}</span>
  })
}

type Block = { type: 'h1' | 'h2' | 'p' | 'img'; text: string; url?: string }

function parseBlocks(text: string): Block[] {
  const lines = text.split('\n')
  const blocks: Block[] = []
  let buffer: string[] = []

  function flush() {
    const joined = buffer.join(' ').trim()
    if (joined) blocks.push({ type: 'p', text: joined })
    buffer = []
  }

  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (line === '') {
      flush()
      continue
    }
    const img = line.match(IMAGE_LINE)
    if (img) {
      flush()
      blocks.push({ type: 'img', text: img[1].trim(), url: img[2] })
      continue
    }
    if (line.startsWith('## ')) {
      flush()
      blocks.push({ type: 'h2', text: line.slice(3).trim() })
      continue
    }
    if (line.startsWith('# ')) {
      flush()
      blocks.push({ type: 'h1', text: line.slice(2).trim() })
      continue
    }
    buffer.push(line)
  }
  flush()

  return blocks
}

// For short card/teaser previews where full heading/paragraph rendering
// doesn't make sense -- strips the markup symbols so they never show up
// literally, without doing full block rendering.
export function stripLessonMarkup(text: string): string {
  return (text || '')
    .split('\n')
    .filter((line) => !IMAGE_LINE.test(line.trim()))
    .map((line) => line.trim().replace(/^#{1,2}\s+/, ''))
    .join(' ')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

function LessonImage({ alt, url }: { alt: string; url?: string }) {
  const src = url ? toDriveImageUrl(url) : null
  const [failed, setFailed] = useState(false)
  const [zoom, setZoom] = useState(false)
  // Tap-to-zoom is for the browser only; the installed app shows it plain.
  const canZoom = !Capacitor.isNativePlatform()

  useEffect(() => {
    if (!zoom) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setZoom(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [zoom])

  // If the picture can't load (private Drive file, bad link, Drive busy),
  // the lesson still reads fine: show the caption, or nothing without one.
  if (!src || failed) {
    return alt ? (
      <p className="text-xs italic text-gray-500 bg-gray-50 border border-gray-100 rounded-lg px-3 py-2 mt-3">
        {alt}
      </p>
    ) : null
  }

  return (
    <figure className="mt-3">
      <img
        src={src}
        alt={alt}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        onClick={canZoom ? () => setZoom(true) : undefined}
        className={`w-full rounded-xl border border-gray-100 bg-white ${canZoom ? 'cursor-zoom-in' : ''}`}
      />
      {alt && <figcaption className="text-xs text-gray-500 mt-1.5 text-center">{alt}</figcaption>}
      {zoom && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4 cursor-zoom-out"
          onClick={() => setZoom(false)}
        >
          <img src={src} alt={alt} referrerPolicy="no-referrer" className="max-w-full max-h-full object-contain" />
        </div>
      )}
    </figure>
  )
}

export default function LessonContent({ text, className }: { text: string; className?: string }) {
  const blocks = parseBlocks(text || '')

  return (
    <div className={className}>
      {blocks.map((block, i) => {
        if (block.type === 'h1') {
          return (
            <h3 key={i} className="text-base font-bold text-navy mt-4 mb-2 first:mt-0">
              {parseInline(block.text, `h1-${i}`)}
            </h3>
          )
        }
        if (block.type === 'h2') {
          return (
            <h4 key={i} className="text-sm font-bold text-navy mt-4 mb-1.5 first:mt-0">
              {parseInline(block.text, `h2-${i}`)}
            </h4>
          )
        }
        if (block.type === 'img') {
          return <LessonImage key={i} alt={block.text} url={block.url} />
        }
        return (
          <p key={i} className="text-sm text-gray-700 leading-relaxed mt-3 first:mt-0">
            {parseInline(block.text, `p-${i}`)}
          </p>
        )
      })}
    </div>
  )
}
