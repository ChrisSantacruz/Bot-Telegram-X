const path = require('path');
const fs = require('fs');

let useWelcome2 = false;

const chatsFile = path.join(__dirname, 'logs', 'telegram_chats.json');
const selectedFile = path.join(__dirname, 'logs', 'telegram_selected.json');

function loadChats() {
  try {
    if (!fs.existsSync(chatsFile)) return {};
    return JSON.parse(fs.readFileSync(chatsFile, 'utf8')) || {};
  } catch (e) {
    return {};
  }
}

function saveChat(chat) {
  try {
    const chats = loadChats();
    chats[chat.id] = { id: chat.id, title: chat.title || chat.username || chat.first_name || '', type: chat.type };
    fs.writeFileSync(chatsFile, JSON.stringify(chats, null, 2), 'utf8');
  } catch (e) {
    console.error('Error saving chat:', e.message);
  }
}

function listTelegramChats() {
  return loadChats();
}

function setTelegramChatId(id) {
  try {
    fs.writeFileSync(selectedFile, JSON.stringify({ chatId: id }, null, 2));
  } catch (e) {
    console.error('Error saving selected chat id:', e.message);
  }
}

function registerCommands(bot) {
  if (!bot) return;

  // Bienvenida a nuevos miembros (alternando videos)
  bot.on('new_chat_members', (msg) => {
    const chatId = msg.chat.id;
    const userName = msg.new_chat_members[0].first_name;

    const welcomeMessage = `👋 Welcome to Slug Dudes, ${userName}!

You just slid into the most bullish slug pit on the blockchain 🐌💥

Here's what you can do now:
⚡️ Say hi and vibe with the crew
📢 Stay tuned for announcements
🚀 Get ready for alpha, sneak peeks & launch alerts

We move slow… but hit hard.

#SlugDudesGang`;

    const videoFile = useWelcome2 ? 'welcome2.mp4' : 'Welcome.mp4';
    useWelcome2 = !useWelcome2;

    console.log(`🎬 Enviando video de bienvenida: ${videoFile} para ${userName}`);

    bot.sendVideo(chatId, path.join(__dirname, videoFile), { caption: welcomeMessage }).catch(err => {
      console.error(`❌ Error enviando video de bienvenida (${videoFile}):`, err.message);
      if (videoFile === 'welcome2.mp4') {
        console.log('🔄 Intentando con Welcome.mp4 como fallback...');
        bot.sendVideo(chatId, path.join(__dirname, 'Welcome.mp4'), { caption: welcomeMessage }).catch(fallbackErr => {
          console.error('❌ Error enviando video fallback:', fallbackErr.message);
          bot.sendMessage(chatId, welcomeMessage);
        });
      } else {
        bot.sendMessage(chatId, welcomeMessage);
      }
    });
  });

  // Registrar chats cuando recibe mensajes
  bot.on('message', (msg) => {
    if (!msg || !msg.chat) return;
    saveChat(msg.chat);
  });

  // Comandos textuales
  bot.onText(/\/website(@\w+)?/, (msg) => {
    const chatId = msg.chat.id;
    console.log('🌐 Comando /website ejecutado por:', msg.from.username || msg.from.first_name);

    const websiteMessage = `🌐 Welcome to the official SlugDudes website! 🐌

🚀 Visit our website: https://www.slugdudes.com/

Here you'll find:
✨ Everything about our project
📊 Charts and statistics
📱 Links to our social media

#SlugDudes #OfficialWebsite`;

    bot.sendPhoto(chatId, path.join(__dirname, 'image.png'), { caption: websiteMessage }).catch(err => {
      console.error('❌ Error enviando imagen del sitio web:', err.message);
      bot.sendMessage(chatId, websiteMessage).catch(fallbackErr => console.error('❌ Error crítico enviando mensaje de website:', fallbackErr.message));
    });
  });

  bot.onText(/\/x(@\w+)?/, (msg) => {
    const chatId = msg.chat.id;
    console.log('🐦 Comando /x ejecutado por:', msg.from.username || msg.from.first_name);

    const xMessage = `🐦 Stay updated with the latest Slug chaos on X (Twitter)!

🔥 Memes, presale news, and alpha drops — all in real time.

👉 Follow us now: https://x.com/SlugDudes`;

    bot.sendPhoto(chatId, path.join(__dirname, 'botX.png'), { caption: xMessage }).catch(err => {
      console.error('❌ Error enviando imagen de X:', err.message);
      bot.sendMessage(chatId, xMessage).catch(fallbackErr => console.error('❌ Error crítico enviando mensaje de X:', fallbackErr.message));
    });
  });

  bot.onText(/\/youtube(@\w+)?/, (msg) => {
    const chatId = msg.chat.id;
    console.log('🎧 Comando /youtube ejecutado por:', msg.from.username || msg.from.first_name);

    const youtubeMessage = `🎧 SlugBeats Incoming!
You've just unlocked the gateway to the grooviest frequencies in the Slugverse.
Hit play and let the vibes mutate your molecules 🧬💿
Only true SlugDudes know how to ride the rhythm.

👉 Subscribe & vibe with SlugBeats on YouTube!

https://www.youtube.com/@SLUG_BEATS

#SlugBeats #SlugVibes #CryptoGroove #SlugDudes`;

    bot.sendPhoto(chatId, path.join(__dirname, 'youtube.png'), { caption: youtubeMessage }).catch(err => {
      console.error('❌ Error enviando imagen de YouTube:', err.message);
      bot.sendMessage(chatId, youtubeMessage).catch(fallbackErr => console.error('❌ Error crítico enviando mensaje de YouTube:', fallbackErr.message));
    });
  });

  bot.onText(/\/laboratory(@\w+)?/, (msg) => {
    const chatId = msg.chat.id;
    console.log('🧪 Comando /laboratory ejecutado por:', msg.from.username || msg.from.first_name);

    const laboratoryMessage = `🧪 Welcome to the SLUG LABORATORY 🐌⚗️

Here's where legends are born, mutated, and slimed into existence.  
Ready to create your very own Slug?

👨‍🔬 Enter the lab and mint your destiny:  
🌐 https://www.slugdudes.com/dress-up-game 

Custom drip. Alien DNA. Pure degen energy.  
Create it. Rock it. Own it. 💥`;

    bot.sendVideo(chatId, path.join(__dirname, 'laboratory.mp4'), { caption: laboratoryMessage }).catch(err => {
      console.error('❌ Error enviando video del laboratorio:', err.message);
      bot.sendMessage(chatId, laboratoryMessage).catch(fallbackErr => console.error('❌ Error crítico enviando mensaje del laboratorio:', fallbackErr.message));
    });
  });

  bot.onText(/\/telegram(@\w+)?/, (msg) => {
    const chatId = msg.chat.id;
    console.log('💬 Comando /telegram ejecutado por:', msg.from.username || msg.from.first_name);

    const telegramMessage = `🐌 Welcome to Slugs Dudes!
The community is growing fast, and the slime is getting deeper 💚

💬 Join the official Telegram to chat, chill, and stay updated on everything Slug:
👉 https://t.me/+M5bA9GQmHX9jODdh

Know someone who should be part of the slime?
📲 Share this link with your fellow degens and slug friends!

Let's build the Slug empire together 🚀`;

    bot.sendVideo(chatId, path.join(__dirname, 'Telegram.mp4'), { caption: telegramMessage }).catch(err => {
      console.error('❌ Error enviando video de Telegram:', err.message);
      bot.sendMessage(chatId, telegramMessage).catch(fallbackErr => console.error('❌ Error crítico enviando mensaje de Telegram:', fallbackErr.message));
    });
  });

  bot.onText(/\/ca(@\w+)?/, (msg) => {
    const chatId = msg.chat.id;
    console.log('🪙 Comando /ca ejecutado por:', msg.from.username || msg.from.first_name);

    const contractMessage = `🪙 SLUGDUDES CONTRACT ADDRESS 🐌

📋 CA: Dgx93iyJxhfpTcT5mrtmKVFYUysvXC9SijbisneErzP1

💡 Copy and paste this address to buy SLUGDUDES on:
🔥 Jupiter, Raydium, or any Solana DEX

⚠️ Always verify the contract address before trading!
🛡️ Bookmark this for safe trading

#SLUGDUDES #Solana #ContractAddress`;

    bot.sendPhoto(chatId, path.join(__dirname, 'ca.png'), { caption: contractMessage }).catch(err => {
      console.error('❌ Error enviando imagen de contract address:', err.message);
      bot.sendMessage(chatId, contractMessage).catch(fallbackErr => console.error('❌ Error crítico enviando mensaje de CA:', fallbackErr.message));
    });
  });

  bot.onText(/\/vote(@\w+)?/, (msg) => {
    const chatId = msg.chat.id;
    console.log('🗳️ Comando /vote ejecutado por:', msg.from.username || msg.from.first_name);

    const voteMessage = `🗳️ Vote for SlugDudes!
Support the Slugs and help us climb the charts on the top crypto listing sites. Every vote counts and pushes us closer to the moon! 🚀🐌

🔹 CoinSniper – https://coinsniper.net/coin/83167
🔹 CoinMooner – https://coinmooner.com/coins/slugdudes-slugs

Let's show them the power of the Slug community! 💪`;

    bot.sendPhoto(chatId, path.join(__dirname, 'vote.png'), { caption: voteMessage }).catch(err => {
      console.error('❌ Error enviando imagen de vote:', err.message);
      bot.sendMessage(chatId, voteMessage).catch(fallbackErr => console.error('❌ Error crítico enviando mensaje de vote:', fallbackErr.message));
    });
  });

  bot.onText(/\/test(@\w+)?/, (msg) => {
    const chatId = msg.chat.id;
    console.log('🧪 Comando /test ejecutado por:', msg.from.username || msg.from.first_name);

    bot.sendMessage(chatId, '🤖 ¡Bot funcionando correctamente! ✅\n\nComandos disponibles:\n🌐 /website - Ver sitio oficial\n🐦 /x - Seguir en X (Twitter)\n🎧 /youtube - Canal de SlugBeats\n🧪 /laboratory - Acceder al laboratorio\n💬 /telegram - Unirse al grupo oficial\n🪙 /ca - Ver contract address\n🗳️ /vote - Votar por SlugDudes\n🧪 /test - Verificar funcionamiento');
  });
}

module.exports = { registerCommands, listTelegramChats, setTelegramChatId };
