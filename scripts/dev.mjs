import { spawn } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { delimiter, dirname, join } from 'node:path'

function supportsVite(version) {
  const [major, minor] = version.replace(/^v/, '').split('.').map(Number)
  return (major === 20 && minor >= 19) || (major === 22 && minor >= 12) || major > 22
}

function findNode() {
  if (supportsVite(process.version)) return process.execPath

  const root =
    process.platform === 'win32'
      ? process.env.NVM_HOME
      : process.env.NVM_DIR && join(process.env.NVM_DIR, 'versions', 'node')
  if (!root || !existsSync(root)) return undefined

  const executable = process.platform === 'win32' ? 'node.exe' : join('bin', 'node')
  const versions = readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && /^v\d+\.\d+\.\d+$/.test(entry.name))
    .map((entry) => entry.name)
    .filter((version) => supportsVite(version) && existsSync(join(root, version, executable)))
    .sort((left, right) => right.localeCompare(left, 'en', { numeric: true }))
  const version = versions.find((candidate) => candidate.startsWith('v22.')) ?? versions[0]
  return version && join(root, version, executable)
}

function electronArguments(value) {
  let args
  try {
    args = JSON.parse(value || '[]')
  } catch {
    throw new Error('ELECTRON_CLI_ARGS must be a JSON array of strings.')
  }
  if (!Array.isArray(args) || args.some((arg) => typeof arg !== 'string')) {
    throw new Error('ELECTRON_CLI_ARGS must be a JSON array of strings.')
  }
  return args
}

const node = findNode()
if (!node) {
  console.error(
    `Node.js ${process.version} is unsupported. Use Node.js 20.19+ or 22.12+ (recommended: 22).`
  )
  process.exit(1)
}

const args = process.argv.slice(2)
const separator = args.indexOf('--')
const viteArgs = separator === -1 ? args : args.slice(0, separator)
const electronArgs =
  separator === -1 ? electronArguments(process.env.ELECTRON_CLI_ARGS) : args.slice(separator + 1)

// electron-vite treats a parsed port of 0 as unset. Pass it directly to Electron.
const portOption = /^--(?:remoteDebuggingPort|remote-debugging-port)$/
const autoPort = viteArgs.findIndex((arg, index) =>
  arg.endsWith('=0')
    ? portOption.test(arg.slice(0, -2))
    : portOption.test(arg) && viteArgs[index + 1] === '0'
)
if (autoPort !== -1) {
  viteArgs.splice(autoPort, viteArgs[autoPort].includes('=') ? 1 : 2)
  electronArgs.push('--remote-debugging-port=0')
}

const require = createRequire(import.meta.url)
const manifest = require.resolve('electron-vite/package.json')
const cli = join(dirname(manifest), require(manifest).bin['electron-vite'])
const pathKey = Object.keys(process.env).find((key) => key.toLowerCase() === 'path') ?? 'PATH'
const env = {
  ...process.env,
  [pathKey]: [dirname(node), process.env[pathKey]].filter(Boolean).join(delimiter)
}

if (node !== process.execPath) {
  console.log(`Using Node.js from ${dirname(node)} for this dev command.`)
}

const child = spawn(node, [cli, 'dev', ...viteArgs, '--', ...electronArgs], {
  env,
  stdio: 'inherit'
})
child.on('error', (error) => {
  console.error(`Failed to start electron-vite: ${error.message}`)
  process.exitCode = 1
})
child.on('exit', (code) => {
  process.exitCode = code ?? 1
})
