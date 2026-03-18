const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');

// Archivo de datos de tweets (simples, tomado de tweets_data.txt si existe)
const TWEETS_FILE = path.join(__dirname, 'tweets_data.txt');

// Carpeta para imágenes subidas vía UI
const UPLOADS_DIR = path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

let intervalHandle = null;
let intervalMs = 20 * 60 * 1000; // 20 minutos por defecto
let postingHandle = null;
let nextPostAt = null;
let didPost = false;
let sentCount = 0;
const USED_FILE = path.join(__dirname, 'used_tweets.json');
const mediaCache = {}; // hash -> mediaId

// Cargar tweets del archivo en formato simple
function loadTweets() {
  if (!fs.existsSync(TWEETS_FILE)) return [];
  const raw = fs.readFileSync(TWEETS_FILE, 'utf8');
  const blocks = raw.split('\n---\n');
  return blocks.map(b => {
    const lines = b.split('\n');
    const tweet = {};
    lines.forEach(l => {
      if (l.startsWith('TEXTO:')) tweet.text = l.replace('TEXTO:', '').trim();
      if (l.startsWith('IMAGEN:')) tweet.image = l.replace('IMAGEN:', '').trim();
    });
    return tweet;
  }).filter(t => t.text);
}

function saveTweets(tweetsArray) {
  const blocks = tweetsArray.map(t => `TEXTO: ${t.text || ''}\nIMAGEN: ${t.image || ''}`).join('\n---\n')
  fs.writeFileSync(TWEETS_FILE, blocks, 'utf8')
}

// Parse tweets into queue items with timestamps
function loadQueue() {
  const tweets = loadTweets();
  // Each tweet can optionally include a 'timeMs' property in the text like [time:60000]
  return tweets.map(t => {
    const m = (t.text || '').match(/\[time:(\d+)\]/);
    const timeMs = m ? parseInt(m[1], 10) : null;
    return { text: (t.text || '').replace(/\[time:\d+\]/, '').trim(), image: t.image || null, timeMs };
  });
}

// Twitter client lazily
let twitterClient = null;
function getTwitterClient() {
  if (twitterClient) return twitterClient;
  try {
    const { TwitterApi } = require('twitter-api-v2');
    twitterClient = new TwitterApi({
      appKey: process.env.API_KEY,
      appSecret: process.env.API_SECRET,
      accessToken: process.env.ACCESS_TOKEN,
      accessSecret: process.env.ACCESS_TOKEN_SECRET,
    });
    return twitterClient;
  } catch (e) {
    appendLog('twitter', 'Twitter client init error: ' + e.message);
    return null;
  }
}
// Helpers for used tweets bookkeeping
function loadUsedTweets() {
  try {
    if (!fs.existsSync(USED_FILE)) return []
    const raw = fs.readFileSync(USED_FILE, 'utf8')
    return JSON.parse(raw || '[]')
  } catch (e) {
    appendLog('twitter', 'Error loading used tweets: ' + e.message)
    return []
  }
}

function saveUsedTweet(tweet) {
  try {
    const list = loadUsedTweets()
    const tweetId = `${(tweet.text||'').slice(0,50)}_${tweet.image||''}`
    list.push({ id: tweetId, texto: tweet.text, imagen: tweet.image || '', timestamp: new Date().toISOString() })
    fs.writeFileSync(USED_FILE, JSON.stringify(list, null, 2), 'utf8')
  } catch (e) {
    appendLog('twitter', 'Error saving used tweet: ' + e.message)
  }
}

function isTweetUsed(tweet) {
  const list = loadUsedTweets()
  const tweetId = `${(tweet.text||'').slice(0,50)}_${tweet.image||''}`
  return list.some(u => u.id === tweetId)
}

function getImageHash(imagePath) {
  try {
    const data = fs.readFileSync(imagePath)
    const crypto = require('crypto')
    return crypto.createHash('md5').update(data).digest('hex')
  } catch (e) {
    return imagePath
  }
}

function mimeTypeFromName(name) {
  const ext = (path.extname(name) || '').toLowerCase()
  if (ext === '.png') return 'image/png'
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg'
  if (ext === '.gif') return 'image/gif'
  return 'application/octet-stream'
}

function resolveImagePath(relPath) {
  if (!relPath) return null
  // if already absolute
  if (path.isAbsolute(relPath) && fs.existsSync(relPath)) return relPath

  const candidates = []
  // as given relative to __dirname
  candidates.push(path.join(__dirname, relPath))
  // basename in uploads
  candidates.push(path.join(__dirname, 'uploads', path.basename(relPath)))
  // basename in images under current dir
  candidates.push(path.join(__dirname, 'images', path.basename(relPath)))
  // try parent folder 'bott' (original python project)
  candidates.push(path.join(__dirname, '..', 'bott', relPath))
  candidates.push(path.join(__dirname, '..', 'bott', 'images', path.basename(relPath)))

  for (const p of candidates) {
    try {
      if (p && fs.existsSync(p)) {
        appendLog('twitter', `Resolved image path: ${relPath} -> ${p}`)
        console.log('resolveImagePath: resolved', relPath, '->', p)
        return p
      }
    } catch (e) {}
  }
  appendLog('twitter', `Could not resolve image path for: ${relPath}. Tried candidates: ${candidates.join(';')}`)
  console.warn('resolveImagePath: not found for', relPath)
  return null
}

async function uploadMediaCached(client, imagePath) {
  try {
    appendLog('twitter', `uploadMediaCached called for: ${imagePath}`)
    console.log('uploadMediaCached -> imagePath=', imagePath)
    const resolved = resolveImagePath(imagePath)
    if (!resolved) {
      appendLog('twitter', 'Imagen no encontrada (resolved): ' + imagePath)
      console.error('uploadMediaCached: file not found (resolved)', imagePath)
      return null
    }
    const hash = getImageHash(resolved)
    if (mediaCache[hash]) {
      appendLog('twitter', 'Usando mediaId cacheado para ' + resolved)
      console.log('uploadMediaCached: using cached mediaId for', resolved)
      return mediaCache[hash]
    }
    const buffer = fs.readFileSync(resolved)
    appendLog('twitter', `Leyendo archivo ${imagePath}, bytes=${buffer.length}`)
    console.log('uploadMediaCached: buffer length=', buffer.length)
    let mediaId = null
    try {
      const mimeType = mimeTypeFromName(resolved)
      appendLog('twitter', `Uploading media with mimeType=${mimeType}`)
      console.log('uploadMediaCached: attempting upload with options', { mimeType, type: mimeType })
      try {
        mediaId = await client.v1.uploadMedia(buffer, { mimeType, type: mimeType })
      } catch (uerr) {
        appendLog('twitter', 'Buffer upload failed, trying stream fallback: ' + (uerr && (uerr.message || uerr)))
        console.warn('uploadMediaCached: buffer upload failed, trying stream fallback', uerr)
        try {
          const stream = fs.createReadStream(resolved)
          mediaId = await client.v1.uploadMedia(stream)
        } catch (streamErr) {
          appendLog('twitter', 'Stream upload also failed: ' + (streamErr && (streamErr.message || streamErr)))
          console.error('uploadMediaCached: stream upload failed', streamErr)
          throw streamErr
        }
      }
  appendLog('twitter', 'Imagen subida y cacheada: ' + resolved + ' mediaId=' + mediaId)
  console.log('uploadMediaCached: uploaded mediaId=', mediaId, 'cacheKey=', hash)
  mediaCache[hash] = mediaId
  return mediaId
    } catch (uerr) {
      appendLog('twitter', 'Error during uploadMedia: ' + (uerr && (uerr.message || uerr)))
      console.error('uploadMediaCached: upload error', uerr)
      return null
    }
  } catch (e) {
    appendLog('twitter', 'Error subiendo media: ' + (e.message || e))
    return null
  }
}

async function postTweet(item) {
  const client = getTwitterClient()
  if (!client) throw new Error('Twitter client not configured')

  // optimized posting with retries
  const maxRetries = 3
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      let mediaIds = []
      if (item.image) {
        const mediaPath = item.image
        const mediaId = await uploadMediaCached(client, mediaPath)
        if (mediaId) {
          mediaIds = [mediaId]
        } else {
          // If an image was specified but upload failed, DO NOT post text-only to avoid duplicate-text errors
          appendLog('twitter', 'Fallo al subir imagen para item que especificó imagen; NO se publicará solo texto para evitar duplicados: ' + mediaPath)
          console.warn('upload failed and item specified an image; skipping post to avoid duplicate text. resolved path tried above, attempted mime logged')
          return false
        }
      }

      if (mediaIds.length) {
        appendLog('twitter', `Publishing tweet with media ids: ${mediaIds}`)
        console.log('Posting tweet with mediaIds=', mediaIds)
        await client.v2.tweet({ text: item.text, media: { media_ids: mediaIds } })
      } else {
        appendLog('twitter', 'Publishing tweet without media')
        console.log('Posting tweet without media')
        await client.v2.tweet({ text: item.text })
      }

      appendLog('twitter', `Tweet publicado: ${item.text.substring(0,80)}`)
      console.log('Tweet publicado:', item.text)
      sentCount += 1
      didPost = true

      // mark used and remove from file if present
      try {
        saveUsedTweet({ text: item.text, image: item.image })
        const all = loadTweets()
        const idx = all.findIndex(t => (t.text||'') === (item.text||'') && (t.image||'') === (item.image||''))
        if (idx !== -1) { all.splice(idx,1); saveTweets(all) }
      } catch (e) {
        appendLog('twitter', 'Error marcando tweet usado: ' + e.message)
      }

      return true
    } catch (e) {
      // inspect error for rate limit or auth issues
      appendLog('twitter', `Error publicando tweet (intento ${attempt+1}): ${e.message || e}`)
      console.error('Error publicando tweet:', e)
      if (attempt < maxRetries - 1) {
        const waitSec = (attempt + 1) * 10
        appendLog('twitter', `Reintentando en ${waitSec}s`)
        await new Promise(r => setTimeout(r, waitSec * 1000))
        continue
      }
      return false
    }
  }
  return false
}

// Función para emitir un tweet (usa el método exportado por bot.js)
function emitTweetAlert() {
  try {
    const { sendTweetAlert } = require('./bot');
    sendTweetAlert();
    appendLog('twitter', 'Alerta de tweet enviada manual/automática');
  } catch (err) {
    appendLog('twitter', 'Error enviando alerta: ' + err.message);
  }
}

function appendLog(prefix, message) {
  const logsDir = path.join(__dirname, 'logs');
  if (!fs.existsSync(logsDir)) fs.mkdirSync(logsDir, { recursive: true });
  const file = path.join(logsDir, `${prefix}.log`);
  const line = `${new Date().toISOString()} - ${message}\n`;
  fs.appendFileSync(file, line);
}

router.get('/tweets', (req, res) => {
  res.json({ tweets: loadTweets(), queue: loadQueue() });
});

router.post('/send', (req, res) => {
  // send immediate: if body has { index } post that tweet, otherwise trigger sendTweetAlert()
  (async ()=>{
    try {
      console.log('POST /twitter/send called, body=', req.body)
      if (typeof req.body.index !== 'undefined') {
        const q = loadQueue();
        const idx = parseInt(req.body.index,10);
        if (idx<0||idx>=q.length) return res.status(400).json({ error:'index out of range' });
        const item = q[idx]
        await postTweet(item);
        // remove item from file and report
        const all = loadTweets()
        const fidx = all.findIndex(t => (t.text||'') === (item.text||'') && (t.image||'') === (item.image||''))
        if (fidx !== -1) { all.splice(fidx,1); saveTweets(all) }
        return res.json({ success:true });
      } else {
        emitTweetAlert();
        return res.json({ success: true });
      }
    } catch (e) { return res.status(500).json({ error: e.message }); }
  })();
});

// Endpoint para subir tweets desde la UI (JSON array de { texto, imagen })
router.post('/upload', (req, res) => {
  try {
    console.log('POST /twitter/upload called, tweets count=', Array.isArray(req.body.tweets) ? req.body.tweets.length : 0)
    const tweets = req.body.tweets;
    if (!Array.isArray(tweets)) return res.status(400).json({ error: 'tweets must be an array' });

    const blocks = tweets.map(t => `TEXTO: ${t.text || ''}\nIMAGEN: ${t.image || ''}`).join('\n---\n');
    fs.writeFileSync(TWEETS_FILE, blocks, 'utf8');
    appendLog('twitter', `Uploaded ${tweets.length} tweets via UI`);
    res.json({ success: true, count: tweets.length });
  } catch (err) {
    appendLog('twitter', 'Error uploading tweets: ' + err.message);
    res.status(500).json({ error: err.message });
  }
});

// Endpoint para subir imagen (multipart/form-data)
const multer = require('multer');
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname.replace(/\s+/g,'_'))
});
const upload = multer({ storage });

router.post('/upload-image', upload.single('image'), (req, res) => {
  try {
    console.log('POST /twitter/upload-image called, file=', req.file && req.file.filename, 'text=', req.body && req.body.text)
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    const text = req.body.text || '';
    const relPath = path.relative(__dirname, req.file.path).replace(/\\/g, '/');
    // Guardar entrada en tweets_data.txt
    const block = `TEXTO: ${text}\nIMAGEN: ${relPath}\n---\n`;
    fs.appendFileSync(TWEETS_FILE, block, 'utf8');
    appendLog('twitter', `Imagen subida: ${req.file.filename}`);
    res.json({ success: true, file: req.file.filename });
  } catch (err) {
    appendLog('twitter', 'Error uploading image: ' + err.message);
    res.status(500).json({ error: err.message });
  }
});

router.post('/start', (req, res) => {
  const ms = parseInt(req.body.intervalMs || intervalMs, 10);
  console.log('POST /twitter/start called, intervalMs=', ms)
  intervalMs = ms;

  if (intervalHandle) clearInterval(intervalHandle);
  // We'll start a posting loop that posts items sequentially using each item's timeMs or the global interval
  if (postingHandle) clearTimeout(postingHandle);

  const queue = loadQueue();
  let i = 0;
  async function next() {
    if (i>=queue.length) { appendLog('twitter','Queue finished'); return; }
    const item = queue[i++];
    try { await postTweet(item); } catch(e) {}
    const wait = item.timeMs || intervalMs;
    // schedule next
    nextPostAt = Date.now() + wait;
    postingHandle = setTimeout(next, wait);
  }
  next();

  appendLog('twitter', `Posting queue started (default intervalMs=${intervalMs})`);
  res.json({ success: true, intervalMs, nextPostAt });
});

router.post('/stop', (req, res) => {
  console.log('POST /twitter/stop called')
  if (intervalHandle) {
    clearInterval(intervalHandle);
    intervalHandle = null;
    appendLog('twitter', 'Monitoreo detenido');
  }
  if (postingHandle) {
    clearTimeout(postingHandle);
    postingHandle = null;
    appendLog('twitter', 'Posting queue detenido');
    nextPostAt = null;
  }
  res.json({ success: true });
});

// Endpoint to return next scheduled post time and whether a post just happened
router.get('/next', (req, res) => {
  try {
    res.json({ nextPostAt, didPost, sentCount });
    // reset didPost after reporting so frontend can acknowledge it once
    didPost = false;
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

router.get('/logs', (req, res) => {
  const file = path.join(__dirname, 'logs', 'twitter.log');
  if (!fs.existsSync(file)) return res.json({ lines: [] });
  const data = fs.readFileSync(file, 'utf8');
  const lines = data.split(/\r?\n/).filter(Boolean);
  res.json({ lines: lines.slice(-500) });
});

module.exports = router;
