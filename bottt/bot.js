require("dotenv").config();
const TelegramBot = require("node-telegram-bot-api");
const path = require("path");
const { TwitterApi } = require("twitter-api-v2");
const mongo = require('./mongo');

// Token y chatId configurable desde .env
const token = process.env.TELEGRAM_TOKEN || null;
// Support multiple env names: TELEGRAM_CHAT_ID, TELEGRAM_CHAT, CHAT_ID
const chatId = process.env.TELEGRAM_CHAT_ID || process.env.TELEGRAM_CHAT || process.env.CHAT_ID || null;

// Configuración de Twitter API (tolerante: si faltan credenciales no romperá la app)
let twitterClient = null;
try {
  if (process.env.API_KEY && process.env.API_SECRET && process.env.ACCESS_TOKEN && process.env.ACCESS_TOKEN_SECRET) {
    twitterClient = new TwitterApi({
      appKey: process.env.API_KEY,
      appSecret: process.env.API_SECRET,
      accessToken: process.env.ACCESS_TOKEN,
      accessSecret: process.env.ACCESS_TOKEN_SECRET,
    });
  } else {
    console.log('⚠️ Twitter API keys not fully set — Twitter features disabled');
  }
} catch (e) {
  console.error('❌ Error initializing Twitter client:', e && e.message || e);
  twitterClient = null;
}

// Carga el bot: soporta polling (default) o webhook si se define WEBHOOK_URL o USE_TELEGRAM_WEBHOOK
let bot = null;
const useWebhook = (process.env.USE_TELEGRAM_WEBHOOK === 'true') || !!process.env.WEBHOOK_URL;
if (token) {
  if (useWebhook) {
    bot = new TelegramBot(token); // no polling, we'll receive updates via webhook
    const webhookUrl = process.env.WEBHOOK_URL || null;
    if (webhookUrl) {
      const hookPath = `/telegram-webhook/${token}`;
      const fullUrl = webhookUrl.replace(/\/$/, '') + hookPath;
      bot.setWebHook(fullUrl).then(() => {
        console.log('✅ Telegram webhook set to', fullUrl);
      }).catch(err => {
        console.error('❌ Error setting Telegram webhook:', err && err.message || err);
      });
    } else {
      console.log('ℹ️ Webhook mode enabled but WEBHOOK_URL not set — server must call bot.processUpdate(req.body)');
    }
  } else {
    bot = new TelegramBot(token, { polling: true });
  }
} else {
  console.log('⚠️ TELEGRAM_TOKEN no definido en .env — funciones de Telegram deshabilitadas');
}

// Variable para almacenar el ID del último tweet procesado
let lastTweetId = null;

// Variable para alternar videos de bienvenida
let useWelcome2 = false;

// Evento: nuevo miembro entra
if (bot) {
  bot.on("new_chat_members", (msg) => {
    const chatId = msg.chat.id;
  const userName = msg.new_chat_members[0].first_name;
  
  const welcomeMessage = `👋 Welcome to Slug Dudes, ${userName}!
  Don´t Spam And Enjoy The Slime 🐌💚
#SlugDudesGang`;

  // Alternar entre Welcome.mp4 y welcome2.mp4
  const videoFile = useWelcome2 ? "welcome2.mp4" : "Welcome.mp4";
  useWelcome2 = !useWelcome2; // Cambiar para la próxima vez
  
  console.log(`🎬 Enviando video de bienvenida: ${videoFile} para ${userName}`);

  bot.sendVideo(chatId, path.join(__dirname, videoFile), {
    caption: welcomeMessage,
  }).catch(err => {
    console.error(`❌ Error enviando video de bienvenida (${videoFile}):`, err.message);
    
    // Si falla welcome2.mp4, intentar con Welcome.mp4 como fallback
    if (videoFile === "welcome2.mp4") {
      console.log("🔄 Intentando con Welcome.mp4 como fallback...");
      bot.sendVideo(chatId, path.join(__dirname, "Welcome.mp4"), {
        caption: welcomeMessage,
      }).catch(fallbackErr => {
        console.error("❌ Error enviando video fallback:", fallbackErr.message);
        // Último fallback: enviar solo texto
        bot.sendMessage(chatId, welcomeMessage);
      });
    } else {
      // Fallback: enviar solo texto si Welcome.mp4 también falla
      bot.sendMessage(chatId, welcomeMessage);
    }
  });
  });

  // Registrar chats cuando recibe mensajes para poder elegir chatId desde UI
  const fs = require('fs');
  const chatsFile = __dirname + '/logs/telegram_chats.json';

  function loadChats() {
    try {
      if (!fs.existsSync(chatsFile)) return {};
      return JSON.parse(fs.readFileSync(chatsFile, 'utf8')) || {};
    } catch (e) { return {}; }
  }

  function saveChat(chat) {
    try {
      const chats = loadChats();
      chats[chat.id] = { id: chat.id, title: chat.title || chat.username || chat.first_name || '', type: chat.type };
      fs.writeFileSync(chatsFile, JSON.stringify(chats, null, 2), 'utf8');
    } catch (e) { console.error('Error saving chat:', e.message); }
  }

  bot.on('message', (msg) => {
    if (!msg || !msg.chat) return;
    saveChat(msg.chat);
  });
}

// In-memory cooldown cache as fallback
const cooldowns = {}; // { `${chatId}:${command}`: timestamp }

// Generic helper to send (photo/video/message) with throttling to avoid hitting Telegram rate limits
async function sendWithThrottle(chatId, commandKey, sendFn, options = {}) {
  const cooldownMs = options.cooldownMs || 45 * 1000; // default 45s between same commands per chat

  const key = `${chatId}:${commandKey}`;

  // Check MongoDB lastRun if available
  try {
    const info = await mongo.getCommandInfo(chatId, commandKey);
    if (info && info.lastRun) {
      const last = new Date(info.lastRun).getTime();
      if (Date.now() - last < cooldownMs) {
        console.log(`⏱️ Throttled ${commandKey} for chat ${chatId} (mongo)`);
        return { throttled: true };
      }
    }
  } catch (e) {
    // ignore mongo errors and fallback to in-memory
  }

  // In-memory fallback
  if (cooldowns[key] && (Date.now() - cooldowns[key]) < cooldownMs) {
    console.log(`⏱️ Throttled ${commandKey} for chat ${chatId} (memory)`);
    return { throttled: true };
  }

  // Attempt send
  try {
    const res = await sendFn();

    // Update Mongo and in-memory
    try { await mongo.incrementCommandCount(chatId, commandKey); } catch (e) {}
    cooldowns[key] = Date.now();
    return { success: true, res };
  } catch (err) {
    console.error(`❌ Error crítico enviando mensaje de ${commandKey}:`, err.message || err);
    return { success: false, error: err };
  }
}

// Función para enviar alerta de nuevo tweet
const sendTweetAlert = async () => {
  const tweetMessage = `🚨 NEW TWEET JUST DROPPED 🐌💥
The Slugs are moving... and you don't wanna miss this one 👀👇

👉 https://x.com/SlugDudes
💬 Go like, comment & retweet
🪂 Airdrop vibes still on
📢 Let the timeline feel the slime

#SlugDudes #CryptoAlert #SOLgang #LazyButGenius`;

  // Si hay un chat seleccionado por la UI, usarlo
  const fs = require('fs');
  const selectedFile = __dirname + '/logs/telegram_selected.json';
  let selectedChat = chatId;
  try {
    if (fs.existsSync(selectedFile)) {
      const obj = JSON.parse(fs.readFileSync(selectedFile, 'utf8'));
      if (obj && obj.chatId) selectedChat = obj.chatId;
    }
  } catch (e) {}

  // Prefer Mongo selection if available
  try {
    const mongoSel = await mongo.getSelectedChat();
    if (mongoSel) selectedChat = mongoSel;
    if (!selectedChat && global.selectedChatFromMongo) selectedChat = global.selectedChatFromMongo;
  } catch (e) {}

  if (!bot || !selectedChat) {
    const msg = 'ℹ️ sendTweetAlert llamado, pero Telegram no está configurado o no hay chat seleccionado — omitiendo envío';
    console.log(msg);
    return { success: false, error: msg };
  }
  // Use throttled sender
  const result = await sendWithThrottle(selectedChat, 'tweet_alert_photo', () => bot.sendPhoto(selectedChat, path.join(__dirname, "Tweet.jpg"), { caption: tweetMessage }), { cooldownMs: 30 * 1000 });
  if (result && result.throttled) return { success: false, error: 'throttled' };
  if (result && result.success) return { success: true };

  // fallback to text
  try {
    await bot.sendMessage(selectedChat, tweetMessage);
    return { success: true, fallback: true };
  } catch (err2) {
    console.error('❌ Error enviando fallback de texto:', err2.message || err2);
    return { success: false, error: err2.message || err2 };
  }
};

// Función para verificar nuevos tweets
const checkForNewTweets = async () => {
  try {
    console.log("🐦 Verificando nuevos tweets...");
    
    // Primero obtener el ID del usuario SlugDudes
    const user = await twitterClient.v2.userByUsername('SlugDudes');
    
    if (!user.data) {
      console.log("❌ No se pudo encontrar el usuario SlugDudes");
      return;
    }
    
    // Obtener los tweets más recientes del usuario
    const userTweets = await twitterClient.v2.userTimeline(user.data.id, {
      max_results: 5,
      'tweet.fields': ['created_at', 'id', 'text']
    });

    if (userTweets.data && userTweets.data.length > 0) {
      const latestTweet = userTweets.data[0];
      
      // Si es la primera vez que ejecutamos o hay un nuevo tweet
      if (lastTweetId === null) {
        lastTweetId = latestTweet.id;
        console.log(`📝 Inicializado con tweet ID: ${lastTweetId}`);
      } else if (latestTweet.id !== lastTweetId) {
        console.log(`🆕 ¡Nuevo tweet detectado! ID: ${latestTweet.id}`);
        console.log(`📝 Texto: ${latestTweet.text.substring(0, 100)}...`);
        
        // Actualizar el ID del último tweet
        lastTweetId = latestTweet.id;
        
        // Enviar alerta al grupo
        sendTweetAlert();
      } else {
        console.log("✅ No hay tweets nuevos");
      }
    }
  } catch (error) {
    console.error("❌ Error verificando tweets:", error.message);
    
    // Manejo específico de diferentes tipos de errores
    if (error.message.includes('429') || error.message.includes('rate limit')) {
      console.log("⚠️ Rate limit alcanzado. El monitoreo continuará en el próximo ciclo (20 minutos)...");
      console.log("💡 Para tweets urgentes, usa el endpoint manual: POST /manual-tweet");
    } else if (error.message.includes('401') || error.message.includes('authentication')) {
      console.log("🔑 Error de autenticación. Verifica las credenciales de Twitter API en .env");
    } else if (error.message.includes('403')) {
      console.log("🚫 Acceso prohibido. Verifica los permisos de la aplicación Twitter");
    } else {
      console.log("🔄 Error temporal. Reintentando en el próximo ciclo...");
    }
  }
};

// Iniciar monitoreo de tweets cada 20 minutos
const startTwitterMonitoring = () => {
  console.log("🚀 Iniciando monitoreo de tweets para @SlugDudes...");
  console.log("⏰ Verificación automática cada 20 minutos (optimizado para tweets horarios)");
  console.log("💡 Usa POST /manual-tweet para enviar alertas manualmente");
  
  // No verificar inmediatamente para evitar rate limit
  setTimeout(() => {
    checkForNewTweets();
  }, 60000); // Esperar 1 minuto antes de la primera verificación
  
  // Verificar cada 20 minutos (1200000 ms) para capturar tweets horarios
  setInterval(checkForNewTweets, 1200000);
};

// Iniciar el monitoreo de tweets
startTwitterMonitoring();

// Try to load selected chat from MongoDB on startup
(async () => {
  try {
    await mongo.connect();
    const sel = await mongo.getSelectedChat();
    if (sel) {
      // set selected chat for sendTweetAlert path
      if (!chatId) {
        // overwrite only if ENV not set
        global.selectedChatFromMongo = sel;
      }
      console.log('✅ Selected chat loaded from MongoDB:', sel);
    }
  } catch (e) {
    // ignore
  }
})();

if (bot) {
  // Comando: /website (funciona con y sin mención del bot)
  bot.onText(/\/website(@\w+)?/, (msg) => {
    const chatId = msg.chat.id;
    
    console.log("🌐 Comando /website ejecutado por:", msg.from.username || msg.from.first_name);
    
    const websiteMessage = `🌐 Welcome to the official SlugDudes website! 🐌

🚀 Visit our website: https://www.slugdudes.com/

#SlugDudes #OfficialWebsite`;

    sendWithThrottle(chatId, 'website_photo', () => bot.sendPhoto(chatId, path.join(__dirname, "image.png"), { caption: websiteMessage }), { cooldownMs: 45 * 1000 })
    .then(r => {
      if (r && r.throttled) {
        // Optionally notify user about throttling
        // bot.sendMessage(chatId, 'Please wait a moment before using this command again.');
      } else if (r && !r.success) {
        // Fallback to text
        bot.sendMessage(chatId, websiteMessage).catch(() => {});
      }
    });
  });

  // Comando: /x (funciona con y sin mención del bot)
  bot.onText(/\/x(@\w+)?/, (msg) => {
    const chatId = msg.chat.id;

    // Authorization: only allow if sender matches BOT_OWNER_ID or is in ADMIN_USERNAMES (comma-separated)
    const isAllowed = (() => {
      try {
        const ownerId = process.env.BOT_OWNER_ID || '';
        if (ownerId && String(msg.from.id) === String(ownerId)) return true;
        const adminsCsv = (process.env.ADMIN_USERNAMES || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
        if (adminsCsv.length && msg.from.username && adminsCsv.includes(msg.from.username.toLowerCase())) return true;
      } catch (e) {
        // if anything goes wrong, deny by default
      }
      return false;
    })();

    if (!isAllowed) {
      console.log(`🔒 Bloqueado /x para usuario ${msg.from.username || msg.from.id}`);
      return; // ignore if not authorized
    }

    console.log("🐦 Comando /x ejecutado por (autorizado):", msg.from.username || msg.from.first_name);

    const xMessage = `🐦 Stay updated with the latest Slug chaos on X (Twitter)!

🔥 Memes, presale news, and alpha drops — all in real time.

👉 Follow us now: https://x.com/SlugDudes`;

    sendWithThrottle(chatId, 'x_photo', () => bot.sendPhoto(chatId, path.join(__dirname, "botX.png"), { caption: xMessage }), { cooldownMs: 45 * 1000 })
    .then(r => {
      if (r && r.throttled) return;
      if (r && !r.success) bot.sendMessage(chatId, xMessage).catch(() => {});
    });
  });

  // Comando: /youtube (funciona con y sin mención del bot)
  bot.onText(/\/youtube(@\w+)?/, (msg) => {
    const chatId = msg.chat.id;
    
    console.log("🎧 Comando /youtube ejecutado por:", msg.from.username || msg.from.first_name);
    
    const youtubeMessage = `👉 Subscribe & vibe with SlugBeats on YouTube!

https://www.youtube.com/@SLUG_BEATS
`;

    sendWithThrottle(chatId, 'youtube_photo', () => bot.sendPhoto(chatId, path.join(__dirname, "youtube.png"), { caption: youtubeMessage }), { cooldownMs: 45 * 1000 })
    .then(r => {
      if (r && r.throttled) return;
      if (r && !r.success) bot.sendMessage(chatId, youtubeMessage).catch(() => {});
    });
  });

  // Comando: /laboratory (funciona con y sin mención del bot)
  bot.onText(/\/laboratory(@\w+)?/, (msg) => {
    const chatId = msg.chat.id;
    
    console.log("🧪 Comando /laboratory ejecutado por:", msg.from.username || msg.from.first_name);
    
    const laboratoryMessage = `🧪 Enter the lab and mint your slug:  
    https://www.slugdudes.com/dress-up-game 💥`;

    // Send image instead of video
    sendWithThrottle(chatId, 'laboratory_image', () => bot.sendPhoto(chatId, path.join(__dirname, "laboratory.png"), { caption: laboratoryMessage }), { cooldownMs: 60 * 1000 })
    .then(r => {
      if (r && r.throttled) return;
      if (r && !r.success) bot.sendMessage(chatId, laboratoryMessage).catch(() => {});
    });
  });

  // Comando: /telegram (funciona con y sin mención del bot)
  bot.onText(/\/telegram(@\w+)?/, (msg) => {
    const chatId = msg.chat.id;
    
    console.log("💬 Comando /telegram ejecutado por:", msg.from.username || msg.from.first_name);
    
    const telegramMessage = `🐌 Welcome to Slugs Dudes!
The community is growing fast, and the slime is getting deeper 💚

💬 Join the official Telegram to chat, chill, and stay updated on everything Slug:
👉 https://t.me/+M5bA9GQmHX9jODdh

Know someone who should be part of the slime?
📲 Share this link with your fellow degens and slug friends!

Let's build the Slug empire together 🚀`;

    sendWithThrottle(chatId, 'telegram_video', () => bot.sendVideo(chatId, path.join(__dirname, "Telegram.mp4"), { caption: telegramMessage }), { cooldownMs: 60 * 1000 })
    .then(r => {
      if (r && r.throttled) return;
      if (r && !r.success) bot.sendMessage(chatId, telegramMessage).catch(() => {});
    });
  });

  // Comando: /ca (funciona con y sin mención del bot)
  bot.onText(/\/ca(@\w+)?/, (msg) => {
    const chatId = msg.chat.id;
    
    console.log("🪙 Comando /ca ejecutado por:", msg.from.username || msg.from.first_name);
    
  const contractMessage = `🪙 CONTRACT & BUY LINK

📋 CA: HusumSkat3cL5bSZWWu1fTMQakarBcT5rFtHzH5Lpump

👉 Buy here: https://pump.fun/coin/HusumSkat3cL5bSZWWu1fTMQakarBcT5rFtHzH5Lpump

#Buy #PumpFun`;

    sendWithThrottle(chatId, 'ca_photo', () => bot.sendPhoto(chatId, path.join(__dirname, "ca.png"), { caption: contractMessage }), { cooldownMs: 45 * 1000 })
    .then(r => {
      if (r && r.throttled) return;
      if (r && !r.success) bot.sendMessage(chatId, contractMessage).catch(() => {});
    });
  });

  // Comando: /vote (funciona con y sin mención del bot)
  bot.onText(/\/vote(@\w+)?/, (msg) => {
    const chatId = msg.chat.id;
    
    console.log("🗳️ Comando /vote ejecutado por:", msg.from.username || msg.from.first_name);
    
    const voteMessage = `🗳️ Vote for SlugDudes!
Support the Slugs and help us climb the charts on the top crypto listing sites. Every vote counts and pushes us closer to the moon! 🚀🐌

🔹 CoinSniper – https://coinsniper.net/coin/83167 
🔹 CoinMooner – https://coinmooner.com/coins/slugdudes-slugs

Let's show them the power of the Slug community! 💪`;

    sendWithThrottle(chatId, 'vote_photo', () => bot.sendPhoto(chatId, path.join(__dirname, "vote.png"), { caption: voteMessage }), { cooldownMs: 45 * 1000 })
    .then(r => {
      if (r && r.throttled) return;
      if (r && !r.success) bot.sendMessage(chatId, voteMessage).catch(() => {});
    });
  });

  // Comando: /game (funciona con y sin mención del bot)
  bot.onText(/\/game(@\w+)?/, (msg) => {
    const chatId = msg.chat.id;
    
    console.log("🎮 Comando /game ejecutado por:", msg.from.username || msg.from.first_name);
    
    const gameMessage = `🎮 Welcome to SLUGS-POT! 🐌🎰

🎮 Play now: https://slugs-pot.vercel.app
`;

    sendWithThrottle(chatId, 'game_photo', () => bot.sendPhoto(chatId, path.join(__dirname, "game.png"), { caption: gameMessage }), { cooldownMs: 45 * 1000 })
    .then(r => {
      if (r && r.throttled) return;
      if (r && !r.success) bot.sendMessage(chatId, gameMessage).catch(() => {});
    });
  });

  // Comando de prueba: /test
  bot.onText(/\/test(@\w+)?/, (msg) => {
    const chatId = msg.chat.id;
    console.log("🧪 Comando /test ejecutado por:", msg.from.username || msg.from.first_name);
    
    bot.sendMessage(chatId, "🤖 ¡Bot funcionando correctamente! ✅\n\nComandos disponibles:\n🌐 /website - Ver sitio oficial\n🐦 /x - Seguir en X (Twitter)\n🎧 /youtube - Canal de SlugBeats\n🧪 /laboratory - Acceder al laboratorio\n💬 /telegram - Unirse al grupo oficial\n🪙 /ca - Ver contract address\n🗳️ /vote - Votar por SlugDudes\n🎮 /game - Jugar Slugs-Pot\n🧪 /test - Verificar funcionamiento");
  });
}

console.log("🤖 SlugDudes Bot iniciado - Funciones activas:");
console.log("   ✅ Bienvenida a nuevos miembros (alternando Welcome.mp4 y welcome2.mp4)");
console.log("   ✅ Monitoreo de Twitter cada 20 minutos");
console.log("   ✅ Endpoint manual: POST /manual-tweet");
console.log("   ✅ Comando /website (imagen + URL del sitio)");
console.log("   ✅ Comando /x (imagen + enlace a X)");
console.log("   ✅ Comando /youtube (imagen + enlace a SlugBeats)");
console.log("   ✅ Comando /laboratory (video + enlace al dress-up game)");
console.log("   ✅ Comando /telegram (video + enlace al grupo oficial)");
console.log("   ✅ Comando /ca (imagen + contract address)");
console.log("   ✅ Comando /vote (imagen + enlaces de votación)");
console.log("   ✅ Comando /game (imagen + enlace a Slugs-Pot)");
console.log("   ✅ Comando /test (verificar funcionamiento)");

// Exportar funciones para uso en server.js
module.exports = { sendTweetAlert };
// Exponer un handler para procesar actualizaciones desde webhook
module.exports.processUpdate = async function(update) {
  if (!bot) return null;
  try {
    await bot.processUpdate(update);
    return { success: true };
  } catch (e) {
    console.error('Error procesando update webhook:', e && e.message || e);
    return { success: false, error: e && e.message || e };
  }
};

// Allow forcing webhook set from API/administration
module.exports.setWebhook = async function(manualBaseUrl) {
  if (!bot) return { success: false, error: 'Bot not initialized' };
  try {
    const webhookUrl = manualBaseUrl || process.env.WEBHOOK_URL;
    if (!webhookUrl) return { success: false, error: 'WEBHOOK_URL not provided' };
    const hookPath = `/telegram-webhook/${process.env.TELEGRAM_TOKEN}`;
    const fullUrl = webhookUrl.replace(/\/$/, '') + hookPath;
    await bot.setWebHook(fullUrl);
    return { success: true, url: fullUrl };
  } catch (e) {
    console.error('Error setting webhook via setWebhook():', e && e.message || e);
    return { success: false, error: e && e.message || e };
  }
};
// Enviar alerta de compra (pump.fun)
const sendPurchaseAlert = async (purchase) => {
  // purchase expected fields: { wallet, amountSOL, amountTokens, tokenSymbol, txHash, positionPercent, marketCap, coinUrl }
  const fs = require('fs');
  const selectedFile = __dirname + '/logs/telegram_selected.json';
  let selectedChat = chatId;
  
  try {
    if (fs.existsSync(selectedFile)) {
      const obj = JSON.parse(fs.readFileSync(selectedFile, 'utf8'));
      if (obj && obj.chatId) selectedChat = obj.chatId;
    }
  } catch (e) {}

  // Prefer Mongo selection if available
  try {
    const mongoSel = await mongo.getSelectedChat();
    if (mongoSel) selectedChat = mongoSel;
    if (!selectedChat && global.selectedChatFromMongo) selectedChat = global.selectedChatFromMongo;
  } catch (e) {}

  // Log para debug
  console.log(`🔍 Debug sendPurchaseAlert - selectedChat: ${selectedChat}, chatId: ${chatId}`);

  try {
    const mongo = require('./mongo');
    try { await mongo.insertPurchase(purchase); } catch (e) { /* ignore */ }
  } catch (e) {}

  if (!bot || !selectedChat) {
    const msg = 'ℹ️ sendPurchaseAlert llamado, pero Telegram no está configurado o no hay chat seleccionado — omitiendo envío';
    console.log(msg);
    return { success: false, error: msg };
  }

  const tokenSym = purchase.tokenSymbol || 'TOKEN';
  const caption = `SlugDudes Buy!\n🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢\n\n🔀 ${purchase.amountSOL || '0'} SOL ($${purchase.usd || '0'})\n🔀 ${purchase.amountTokens || '0'} ${tokenSym}\n👤 ${purchase.wallet || 'unknown'} | Txn\n⬆️ Position: ${purchase.positionPercent || '0'}% Up!\n💸 Market Cap ${purchase.marketCap || ''}\n\n📈 Chart   🪙 Trending   ➡️ Events\n\n🪙 | SOL TRENDING #2\n\n${purchase.coinUrl || ''}`;

  // Send video BUY.mp4 and message
  try {
    const videoPath = path.join(__dirname, 'BUY.mp4');
    console.log(`🎬 Intentando enviar BUY.mp4 al chat: ${selectedChat}`);
    const result = await sendWithThrottle(selectedChat, 'purchase_buy_video', () => bot.sendVideo(selectedChat, videoPath, { caption }), { cooldownMs: 8 * 1000 });
    if (result && result.throttled) return { success: false, error: 'throttled' };
    if (result && result.success) {
      console.log(`✅ Video BUY.mp4 enviado exitosamente al chat: ${selectedChat}`);
      return { success: true };
    }
  } catch (err) {
    console.error('Error enviando BUY.mp4:', err.message || err);
  }

  // fallback: send photo with caption (use Tweet.jpg)
  try {
    console.log(`📸 Fallback: enviando imagen al chat: ${selectedChat}`);
    await bot.sendPhoto(selectedChat, path.join(__dirname, 'Tweet.jpg'), { caption });
    console.log(`✅ Imagen fallback enviada exitosamente al chat: ${selectedChat}`);
    return { success: true, fallback: true };
  } catch (err2) {
    console.error(`❌ Error fallback enviando foto de compra al chat ${selectedChat}:`, err2.message || err2);
    return { success: false, error: err2.message || err2 };
  }
};

module.exports.sendPurchaseAlert = sendPurchaseAlert;
// Exponer utilidades para server.js
module.exports.listTelegramChats = function() {
  const fs = require('fs');
  const chatsFile = __dirname + '/logs/telegram_chats.json';
  if (!fs.existsSync(chatsFile)) return {};
  try { return JSON.parse(fs.readFileSync(chatsFile, 'utf8')); } catch (e) { return {}; }
}

module.exports.setTelegramChatId = function(id) {
  // Also persist chosen chat id to .env file or a small file
  const fs = require('fs');
  const file = __dirname + '/logs/telegram_selected.json';
  fs.writeFileSync(file, JSON.stringify({ chatId: id }, null, 2));
  // Persist to MongoDB as well (best-effort)
  try {
    mongo.setSelectedChat(id).then(() => console.log('✅ Selected chat saved to MongoDB'))
      .catch(() => {});
  } catch (e) {}
}