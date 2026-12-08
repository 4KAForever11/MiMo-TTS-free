const { createHash, randomUUID } = require('node:crypto')
const { createReadStream } = require('node:fs')
const { rename, rm, writeFile } = require('node:fs/promises')
const path = require('node:path')
const { version } = require('../package.json')

const releaseDirectory = path.join(__dirname, '..', 'release-public')

async function describeAsset(filename) {
  const hash = createHash('sha256')
  let size = 0
  for await (const chunk of createReadStream(path.join(releaseDirectory, filename))) {
    hash.update(chunk)
    size += chunk.length
  }
  if (size === 0) throw new Error(`发行文件为空：${filename}`)
  return { sha256: hash.digest('hex'), size }
}

async function writeManifest() {
  const [installer, portable] = await Promise.all([
    describeAsset(`MiMo-TTS-Studio-Setup-${version}-x64.exe`),
    describeAsset(`MiMo-TTS-Studio-Portable-${version}-x64.zip`),
  ])
  const manifest = { version, installer, portable }
  const destination = path.join(releaseDirectory, 'update.json')
  const temporaryFile = `${destination}.${randomUUID()}.tmp`
  try {
    await writeFile(temporaryFile, JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx' })
    await rename(temporaryFile, destination)
  } finally {
    await rm(temporaryFile, { force: true })
  }
  console.log(`已生成 ${destination}（v${version}）`)
}

writeManifest().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
