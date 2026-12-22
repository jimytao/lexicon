import { readFile, readdir, rm } from 'node:fs/promises'
import { resolve } from 'node:path'
import { spawnSync } from 'node:child_process'

const pkg = JSON.parse(await readFile(resolve('package.json'), 'utf8'))
const outputPath = resolve('lexicon-extension-' + pkg.version + '.zip')
await rm(outputPath, { force: true })

const distPath = resolve('dist-ext')
// Windows: bsdtar, not Compress-Archive. Windows PowerShell 5.1 writes backslashes into the
// entry names, which macOS / Linux unpack as flat files instead of folders.
const result = process.platform === 'win32'
  ? spawnSync(
      resolve(process.env.SystemRoot ?? 'C:/Windows', 'System32/tar.exe'),
      ['--format', 'zip', '-cf', outputPath, ...(await readdir(distPath))],
      { cwd: distPath, stdio: 'inherit' },
    )
  : spawnSync('zip', ['-q', '-r', outputPath, '.'], {
      cwd: distPath,
      stdio: 'inherit',
    })
if (result.status !== 0) process.exit(result.status ?? 1)
console.log('Created ' + outputPath)