// Usage: node tools/latex/build.mjs decks/calculus
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Resvg } from '@resvg/resvg-js'
import MathJax from 'mathjax'

const mj = await MathJax.init({
  loader: { load: ['input/tex', 'output/svg', '[tex]/html'] },
  tex: {
    packages: { '[-]': ['noundefined', 'require', 'autoload'], '[+]': ['html'] },
    macros: { term: ['\\class{stage-#1}{#2}', 2] },
    formatError: (_, error) => { throw error },
  },
  svg: { fontCache: 'none' },
})
const dom = mj.startup.adaptor
const em = 1000 // MathJax SVG units per em
const pixels = 320 // pixels per em in the saved masks
const font = { loadSystemFonts: false }
const units = n => (n / em).toFixed(6)

// Preserve TeX's spacing. Split the finished SVG into ink layers, one for
// each occurrence of a named term and one for everything left over.
function split(svg) {
  const layers = new Map([[svg, '']])
  const ink = []
  function visit(node, layer) {
    const cls = dom.getAttribute(node, 'class') || ''
    if (cls.startsWith('stage-')) {
      if (layer !== svg) throw Error('Nested terms are ambiguous')
      const name = cls.slice(6)
      if (!/^[a-zA-Z][a-zA-Z0-9_-]*$/.test(name)) throw Error('Invalid term name ' + name)
      layers.set(node, name)
      layer = node
    }
    if (['svg', 'g', 'a'].includes(dom.kind(node))) {
      for (const child of dom.childNodes(node)) visit(child, layer)
    } else if (dom.kind(node) === 'text') {
      throw Error('Missing math glyph. Use a supported TeX command for this character')
    } else {
      ink.push({ node, layer })
    }
  }
  visit(svg, svg)
  return { layers, ink }
}

async function formula(tex) {
  const result = await mj.tex2svgPromise(tex, { display: true })
  const svg = dom.tags(result, 'svg')[0]
  const [x, y, w, h] = dom.getAttribute(svg, 'viewBox').split(/\s+/).map(Number)
  const { layers, ink } = split(svg)
  const parts = []
  for (const [layer, name] of layers) {
    for (const item of ink) {
      if (item.layer === layer) dom.removeAttribute(item.node, 'display')
      else dom.setAttribute(item.node, 'display', 'none')
    }
    // Snap the crop to a common pixel grid. Keep a transparent edge for
    // bilinear sampling, including on overhanging italic glyphs.
    const box = new Resvg(dom.serializeXML(svg), { font }).getBBox()
    if (!box || !box.width || !box.height) {
      if (name) throw Error('No visible ink for term ' + name)
      continue
    }
    const k = pixels / em
    const left = Math.floor(box.x * k) - 2
    const top = Math.floor(box.y * k) - 2
    const width = Math.ceil((box.x + box.width) * k) + 2 - left
    const height = Math.ceil((box.y + box.height) * k) + 2 - top
    if (width > 16384 || height > 16384 || width * height > 32000000) throw Error('Equation too large')
    const crop = dom.clone(svg)
    dom.setAttribute(crop, 'viewBox', [left/k, top/k, width/k, height/k].join(' '))
    dom.setAttribute(crop, 'width', width)
    dom.setAttribute(crop, 'height', height)
    const png = new Resvg(dom.serializeXML(crop), { font }).render().asPng()
    // New content gets a new path so an open player's image cache stays valid.
    const path = 'equations/' + createHash('sha256').update(png).digest('hex').slice(0, 20) + '.png'
    const rect = [left/k - x, top/k - y, width/k, height/k].map(units).join(', ')
    parts.push({ path, png, code: '        stage.Ink { name: "' + name + '", path: "' + path + '", box: stage.rect(' + rect + ') }' })
  }
  if (!parts.length) throw Error('Empty equation')
  return { parts, width: units(w), height: units(h) }
}

async function build(deck) {
  if (!deck) throw Error('Usage: node tools/latex/build.mjs decks/<name>')
  const read = file => readFileSync(join(deck, file), 'utf8')
  const pkg = read('package.blood').match(/\bname:\s*"([\w]+)"/)?.[1]
  if (!pkg) throw Error('Cannot read the deck package name')
  const code = ['// Generated from equations.tex by tools/latex/build.mjs.', 'namespace ' + pkg]
  const images = new Map()
  const names = new Set()
  for (const [i, line] of read('equations.tex').split(/\r?\n/).entries()) {
    if (!line.trim() || line.trimStart().startsWith('%')) continue
    const match = line.match(/^\s*([a-z][a-z0-9_]*)\s*=\s*(.+)$/)
    if (!match || names.has(match[1])) throw Error('equations.tex:' + (i+1) + ' expected a unique name = formula')
    const [, name, tex] = match
    names.add(name)
    const eq = await formula(tex).catch(e => { throw Error('equations.tex:' + (i+1) + ' ' + name + ' — ' + e.message) })
    for (const part of eq.parts) images.set(part.path, part.png)
    code.push('', 'fn eq_' + name + '() -> stage.Equation {',
      '    stage.Equation { w: ' + eq.width + ', h: ' + eq.height + ', ink: [',
      ...eq.parts.map(part => part.code), '    ] }', '}')
  }
  if (!names.size) throw Error('No equations found')
  mkdirSync(join(deck, 'equations'), { recursive: true })
  for (const [path, data] of images) writeFileSync(join(deck, path), data)
  writeFileSync(join(deck, 'equations.blood'), code.join('\n') + '\n')
  console.log(deck + ' • ' + names.size + ' equations, ' + images.size + ' masks')
}

build(process.argv[2]).catch(error => { console.error(error.message); process.exitCode = 1 })
