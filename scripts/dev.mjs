// Sobe backend e frontend juntos (`npm run dev` na raiz), com a saída de cada um prefixada.
// Ctrl+C encerra os dois. Sem dependências: só Node.
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')
const apps = [
  { name: 'backend ', dir: 'backend', color: 36 },
  { name: 'frontend', dir: 'frontend', color: 35 },
]

for (const app of apps)
  if (!existsSync(join(root, app.dir, 'node_modules'))) {
    console.error(`Dependências de ${app.dir}/ não instaladas. Rode antes: npm run setup`)
    process.exit(1)
  }

const children = apps.map((app) => {
  // shell: true para achar o npm também no Windows (npm.cmd); o comando vai inteiro, sem argumentos soltos.
  const child = spawn('npm run dev', { cwd: join(root, app.dir), shell: true, env: { ...process.env, FORCE_COLOR: '1' } })
  const tag = `\x1b[${app.color}m[${app.name}]\x1b[0m `
  const pipe = (stream, out) => {
    let rest = ''
    stream.on('data', (chunk) => {
      const lines = (rest + chunk).split(/\r?\n/)
      rest = lines.pop() ?? ''
      for (const line of lines) out.write(tag + line + '\n')
    })
  }
  pipe(child.stdout, process.stdout)
  pipe(child.stderr, process.stderr)
  child.on('exit', (code) => {
    console.log(`${tag}encerrado (código ${code ?? 0})`)
    stop()
  })
  return child
})

/** Encerra o processo e todos os filhos dele (no Windows, kill() mataria só o shell intermediário). */
function killTree(child) {
  if (child.exitCode !== null || !child.pid) return
  if (process.platform === 'win32') spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
  else child.kill('SIGTERM')
}

let stopping = false
function stop() {
  if (stopping) return
  stopping = true
  for (const c of children) killTree(c)
  setTimeout(() => process.exit(0), 800)
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
