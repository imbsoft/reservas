import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

export async function readJsonFile(filePath, fallbackFactory) {
  try {
    const raw = await readFile(filePath, 'utf8')
    return JSON.parse(raw)
  } catch (error) {
    if (error.code === 'ENOENT') {
      return fallbackFactory()
    }

    if (error instanceof SyntaxError) {
      await rename(filePath, `${filePath}.corrupt-${Date.now()}`).catch(() => {})
      return fallbackFactory()
    }

    throw error
  }
}

export async function writeJsonFile(filePath, value) {
  await mkdir(dirname(filePath), { recursive: true })
  const temporaryFile = `${filePath}.${process.pid}.${Date.now()}.tmp`
  await writeFile(temporaryFile, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
  await rename(temporaryFile, filePath)
}
