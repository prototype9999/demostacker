import { ContentType } from './types'

const IMAGE_EXTS = /\.(png|jpe?g|gif|svg|webp|avif|bmp)(\?|#|$)/i
const PDF_EXTS = /\.pdf(\?|#|$)/i
const SLIDES_EXTS = /\.pptx?(\?|#|$)/i

export function detectContentType(url: string, explicit?: ContentType): ContentType {
  if (explicit) return explicit
  if (!url) return 'video'
  if (IMAGE_EXTS.test(url)) return 'image'
  if (PDF_EXTS.test(url)) return 'pdf'
  if (SLIDES_EXTS.test(url)) return 'slides'
  return 'video'
}
