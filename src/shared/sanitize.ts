const RICH_TAGS = new Set([
  'B',
  'STRONG',
  'I',
  'EM',
  'U',
  'S',
  'BR',
  'UL',
  'OL',
  'LI',
  'P',
  'DIV',
  'A',
])

export function safeHref(href: string | null): string {
  const value = (href ?? '').trim()
  if (/^(https?:|mailto:)/i.test(value)) return value
  if (/^[\w.-]+\.[a-z]{2,}([/?#].*)?$/i.test(value)) return `https://${value}`
  return ''
}

const EMPTY_RICH = /^(\s|<br>|<div><\/div>|<div><br><\/div>|<p><\/p>|<p><br><\/p>)*$/i

/** True when rich markup carries no text, so an emptied field stores '' rather than stray tags. */
export function isEmptyRich(html: string): boolean {
  return EMPTY_RICH.test(html)
}

export function escapeHtml(s: string): string {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

export function looksLikeHtml(s: string): boolean {
  return /<[a-z][\s\S]*>/i.test(s || '')
}

function clean(parent: Node): void {
  Array.from(parent.childNodes).forEach(node => {
    if (node.nodeType === Node.TEXT_NODE) return
    if (node.nodeType !== Node.ELEMENT_NODE) {
      parent.removeChild(node)
      return
    }
    const element = node as Element
    clean(element)

    function unwrap(): void {
      while (element.firstChild) parent.insertBefore(element.firstChild, element)
      parent.removeChild(element)
    }

    function stripAttributes(): void {
      while (element.attributes.length) {
        const attr = element.attributes[0]
        if (!attr) break
        element.removeAttribute(attr.name)
      }
    }

    if (element.tagName === 'A') {
      const href = safeHref(element.getAttribute('href'))
      stripAttributes()
      if (href) element.setAttribute('href', href)
      else unwrap()
    } else if (RICH_TAGS.has(element.tagName)) {
      stripAttributes()
    } else {
      unwrap()
    }
  })
}

export function sanitizeHtml(html: string): string {
  const tpl = document.createElement('template')
  tpl.innerHTML = html
  clean(tpl.content)
  const wrap = document.createElement('div')
  wrap.appendChild(tpl.content)
  return wrap.innerHTML
}

export function toRichHtml(s: string | undefined): string {
  if (!s) return ''
  return looksLikeHtml(s) ? sanitizeHtml(s) : escapeHtml(s).replace(/\n/g, '<br>')
}
