import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

test('repeated terms keep distinct positions and bad TeX leaves the working deck intact', t => {
  const deck = mkdtempSync(join(tmpdir(), 'stage-tex-'))
  t.after(() => rmSync(deck, { recursive: true }))
  writeFileSync(join(deck, 'package.blood'), 'Package { name: "example" }')
  const build = source => {
    writeFileSync(join(deck, 'equations.tex'), source)
    return spawnSync(process.execPath, [fileURLToPath(new URL('./build.mjs', import.meta.url)), deck], { encoding: 'utf8' })
  }
  const output = () => readFileSync(join(deck, 'equations.blood'), 'utf8')
  const valid = String.raw`ratio = \frac{\term{factor}{h}(2t+h)}{\term{factor}{h}}`
  const ok = build(valid)
  assert.equal(ok.status, 0, ok.stderr)
  const code = output()
  const factors = code.split('\n').filter(line => line.includes('name: "factor"'))
  assert.equal(factors.length, 2)
  const top = line => Number(line.match(/stage\.rect\([^,]+, ([^,]+)/)[1])
  assert.ok(top(factors[0]) < top(factors[1]))
  const paths = [...code.matchAll(/path: "([^"]+)"/g)]
  assert.equal(paths.length, 3)
  for (const [, path] of paths) assert.ok(existsSync(join(deck, path)))
  const bad = build(valid + '\nbroken = \\typo{h}')
  assert.notEqual(bad.status, 0)
  assert.match(bad.stderr, /equations.tex:2 broken/)
  assert.equal(output(), code)
})
