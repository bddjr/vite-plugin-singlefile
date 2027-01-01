import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { build } from 'vite'
import singleFile from '../dist/index.js'

test('dynamic import resolves after the entry chunk is inlined', async t => {
    const root = await mkdtemp(join(tmpdir(), 'singlefile-'))
    t.after(() => rm(root, { recursive: true, force: true }))
    await writeFile(join(root, 'index.html'), '<script type="module" src="./main.js"></script>')
    await writeFile(join(root, 'main.js'), 'globalThis.loadSingleFileTest = () => import("./lazy.js")')
    await writeFile(join(root, 'lazy.js'), 'export const answer = 42')
    const { output } = await build({
        root, configFile: false, logLevel: 'silent', plugins: [singleFile()],
        build: { write: false },
    })
    assert.deepEqual(output.map(file => file.fileName), ['index.html'])
    const [, code] = output[0].source.match(/<script\b[^>]*>([\s\S]*?)<\/script>/)
    assert.doesNotMatch(code, /__VITE_PRELOAD__/)
    t.after(() => { delete globalThis.loadSingleFileTest })
    await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
    assert.equal((await globalThis.loadSingleFileTest()).answer, 42)
})
