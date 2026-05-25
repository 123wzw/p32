const crypto = require('crypto')
const { Readable, Transform, pipeline: streamPipeline } = require('stream')
const { promisify } = require('util')

const pipeline = promisify(streamPipeline)

const ALGORITHM = 'aes-256-cbc'
const IV_LENGTH = 16
const SALT_LENGTH = 32
const KEY_LENGTH = 32
const PBKDF2_ITERATIONS = 100000
const PBKDF2_DIGEST = 'sha256'

function deriveKey(password, salt) {
  return crypto.pbkdf2Sync(
    password,
    salt,
    PBKDF2_ITERATIONS,
    KEY_LENGTH,
    PBKDF2_DIGEST
  )
}

function generateSalt() {
  return crypto.randomBytes(SALT_LENGTH)
}

function generateIV() {
  return crypto.randomBytes(IV_LENGTH)
}

function encryptStream(inputStream, password) {
  const salt = generateSalt()
  const iv = generateIV()
  const key = deriveKey(password, salt)
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv)

  let headerSent = false
  const headerTransform = new Transform({
    transform(chunk, _encoding, callback) {
      if (!headerSent) {
        headerSent = true
        this.push(Buffer.concat([salt, iv]))
      }
      callback(null, chunk)
    }
  })

  return {
    stream: inputStream.pipe(headerTransform).pipe(cipher),
    salt,
    iv
  }
}

async function encryptToBuffer(plaintext, password) {
  const salt = generateSalt()
  const iv = generateIV()
  const key = deriveKey(password, salt)

  const inputStream = Readable.from(Buffer.from(plaintext, 'utf8'))
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv)

  const chunks = []
  const collectTransform = new Transform({
    transform(chunk, _encoding, callback) {
      chunks.push(chunk)
      callback(null, chunk)
    }
  })

  await pipeline(inputStream, cipher, collectTransform)

  const encryptedBuffer = Buffer.concat(chunks)
  const result = Buffer.concat([salt, iv, encryptedBuffer])

  cipher.destroy()
  collectTransform.destroy()
  chunks.length = 0

  return result
}

async function decryptBuffer(encryptedBuffer, password) {
  try {
    const salt = encryptedBuffer.slice(0, SALT_LENGTH)
    const iv = encryptedBuffer.slice(SALT_LENGTH, SALT_LENGTH + IV_LENGTH)
    const encrypted = encryptedBuffer.slice(SALT_LENGTH + IV_LENGTH)

    const key = deriveKey(password, salt)
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv)

    const inputStream = Readable.from(encrypted)
    const chunks = []
    const collectTransform = new Transform({
      transform(chunk, _encoding, callback) {
        chunks.push(chunk)
        callback(null, chunk)
      }
    })

    await pipeline(inputStream, decipher, collectTransform)

    const result = Buffer.concat(chunks).toString('utf8')

    decipher.destroy()
    collectTransform.destroy()
    chunks.length = 0

    return result
  } catch (err) {
    throw new Error('解密失败：密码错误或数据已损坏')
  }
}

function decryptStream(inputStream, password) {
  let buffer = Buffer.alloc(0)
  let headerParsed = false
  let salt, iv, decipher

  const decryptTransform = new Transform({
    transform(chunk, _encoding, callback) {
      if (!headerParsed) {
        buffer = Buffer.concat([buffer, chunk])
        if (buffer.length >= SALT_LENGTH + IV_LENGTH) {
          salt = buffer.slice(0, SALT_LENGTH)
          iv = buffer.slice(SALT_LENGTH, SALT_LENGTH + IV_LENGTH)
          const key = deriveKey(password, salt)
          decipher = crypto.createDecipheriv(ALGORITHM, key, iv)
          const remaining = buffer.slice(SALT_LENGTH + IV_LENGTH)
          headerParsed = true
          buffer = null

          if (remaining.length > 0) {
            try {
              const decrypted = decipher.update(remaining)
              if (decrypted.length > 0) {
                this.push(decrypted)
              }
            } catch (e) {
              return callback(e)
            }
          }
        }
        callback(null)
        return
      }

      try {
        const decrypted = decipher.update(chunk)
        if (decrypted.length > 0) {
          this.push(decrypted)
        }
        callback(null)
      } catch (e) {
        callback(e)
      }
    },
    flush(callback) {
      if (headerParsed && decipher) {
        try {
          const decrypted = decipher.final()
          if (decrypted.length > 0) {
            this.push(decrypted)
          }
          decipher.destroy()
          callback(null)
        } catch (e) {
          callback(e)
        }
      } else {
        callback(new Error('数据格式错误'))
      }
    }
  })

  return inputStream.pipe(decryptTransform)
}

function verifyPassword(password, passwordHash) {
  try {
    const data = Buffer.from(passwordHash, 'base64')
    const salt = data.slice(0, SALT_LENGTH)
    const storedHash = data.slice(SALT_LENGTH)
    const computedHash = deriveKey(password, salt)
    return crypto.timingSafeEqual(storedHash, computedHash)
  } catch (err) {
    return false
  }
}

function createPasswordHash(password) {
  const salt = generateSalt()
  const hash = deriveKey(password, salt)
  return Buffer.concat([salt, hash]).toString('base64')
}

module.exports = {
  encryptStream,
  decryptStream,
  encryptToBuffer,
  decryptBuffer,
  verifyPassword,
  createPasswordHash
}
