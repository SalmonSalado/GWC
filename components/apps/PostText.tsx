import { Fragment } from 'react'

// Turns a post's text into React elements. It knows five things:
// **bold**, "## " headings, paragraphs, line breaks and web links.
// Anything else, HTML tags included, shows as plain text.

type Block =
  | { type: 'heading'; text: string }
  | { type: 'paragraph'; lines: string[] }

/** Split the text into headings and paragraphs. A blank line ends a paragraph. */
function splitBlocks(text: string): Block[] {
  const blocks: Block[] = []
  let paragraph: string[] = []

  function endParagraph() {
    if (paragraph.length > 0) blocks.push({ type: 'paragraph', lines: paragraph })
    paragraph = []
  }

  for (const line of text.split(/\r?\n/)) {
    const isHeading = line.startsWith('## ') && line.slice(3).trim() !== ''
    if (isHeading) {
      endParagraph()
      blocks.push({ type: 'heading', text: line.slice(3).trim() })
    } else if (line.trim() === '') {
      endParagraph()
    } else {
      paragraph.push(line)
    }
  }
  endParagraph()
  return blocks
}

/** Remove punctuation that belongs to the sentence, not to the link. */
function trimLink(link: string): string {
  let url = link
  while (url) {
    const opening = url.split('(').length
    const closing = url.split(')').length
    const extraBracket = url.endsWith(')') && closing > opening
    // the star is for unfinished bold, like "**https://example.com*"
    const punctuation = /[.,!?;:*]$/.test(url)
    if (!extraBracket && !punctuation) break
    url = url.slice(0, -1)
  }
  return url
}

function TextWithLinks({ text }: { text: string }) {
  // The parentheses make split() keep the links, so every second part is a link
  const parts = text.split(/(https?:\/\/[^\s<>"]+)/i)
  return parts.map((part, index) => {
    const isLink = index % 2 === 1
    if (!isLink) return <Fragment key={index}>{part}</Fragment>

    const url = trimLink(part)
    const hasAddress = /^https?:\/\/./i.test(url)
    if (!hasAddress) return <Fragment key={index}>{part}</Fragment>
    return (
      <Fragment key={index}>
        <a href={url} target="_blank" rel="noopener noreferrer">{url}</a>
        {part.slice(url.length)}
      </Fragment>
    )
  })
}

function Line({ text }: { text: string }) {
  // Same idea as above: every second part is bold, with its stars still on
  const parts = text.split(/(\*\*.+?\*\*)/)
  return parts.map((part, index) => {
    const isBold = index % 2 === 1
    if (isBold) return <strong key={index}><TextWithLinks text={part.slice(2, -2)} /></strong>
    return <TextWithLinks key={index} text={part} />
  })
}

export default function PostText({ text }: { text: string }) {
  return splitBlocks(text).map((block, index) => {
    if (block.type === 'heading') return <h4 key={index}><Line text={block.text} /></h4>
    return (
      <p key={index}>
        {block.lines.map((line, lineIndex) => (
          <Fragment key={lineIndex}>
            {lineIndex > 0 && <br />}
            <Line text={line} />
          </Fragment>
        ))}
      </p>
    )
  })
}
