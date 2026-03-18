const express = require("express");
const app = express();
const PORT = process.env.PORT || 3001;

// Middleware para parsear JSON
app.use(express.json());

// Iniciar logger que también persiste en archivo
require("./logger");

// Servir UI estática
app.use(express.static(__dirname + "/public"));
// Servir uploads estáticos para las imágenes subidas
const path = require('path');
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Importar router de Twitter
const twitterRouter = require("./twitterManager");
app.use('/twitter', twitterRouter);

// Importar el bot para iniciarlo
const botModule = require("./bot");

// Importar monitor de Pump Fun
const pumpfunMonitor = require("./pumpfun_monitor");
// Importar monitor de Solana
const solanaMonitor = require('./solana_monitor');

app.get("/", (req, res) => {
  res.redirect('/');
});
// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', uptime: process.uptime() });
});

// Telegram webhook receiver (used when using webhook mode)
app.post('/telegram-webhook/:token', express.json(), async (req, res) => {
  try {
    const { token } = req.params;
    const botModule = require('./bot');
    const result = await botModule.processUpdate(req.body);
    if (!result || !result.success) return res.status(500).json({ success: false, error: result && result.error });
    res.json({ success: true });
  } catch (e) {
    console.error('❌ Error en /telegram-webhook:', e && e.message || e);
    res.status(500).json({ success: false, error: e && e.message || e });
  }
});

// Endpoint to force set Telegram webhook (admin)
app.post('/telegram/set-webhook', express.json(), async (req, res) => {
  try {
    const { url } = req.body || {};
    const botModule = require('./bot');
    const result = await botModule.setWebhook(url);
    if (!result || !result.success) return res.status(500).json({ success: false, error: result && result.error });
    res.json({ success: true, url: result.url });
  } catch (e) {
    res.status(500).json({ success: false, error: e && e.message || e });
  }
});

// Endpoint para auto-configurar webhook (usando el dominio actual)
app.post('/telegram/auto-webhook', async (req, res) => {
  try {
    const host = req.get('host');
    const protocol = req.get('x-forwarded-proto') || (req.secure ? 'https' : 'http');
    const webhookUrl = `${protocol}://${host}`;
    
    console.log('🔗 Auto-configurando webhook para:', webhookUrl);
    
    const botModule = require('./bot');
    const result = await botModule.setWebhook(webhookUrl);
    
    if (!result || !result.success) {
      return res.status(500).json({ success: false, error: result && result.error });
    }
    
    res.json({ 
      success: true, 
      url: result.url,
      detectedHost: host,
      detectedProtocol: protocol
    });
  } catch (e) {
    res.status(500).json({ success: false, error: e && e.message || e });
  }
});

// Listar chats detectados por el bot
app.get('/telegram/chats', (req, res) => {
  try {
    const chats = botModule.listTelegramChats();
    res.json({ chats });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Seleccionar chatId para envíos manuales
app.post('/telegram/select', (req, res) => {
  try {
    const id = req.body.chatId;
    if (!id) return res.status(400).json({ error: 'chatId required' });
    botModule.setTelegramChatId(id);
    res.json({ success: true, chatId: id });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Endpoint para enviar alertas de tweet manualmente
app.post("/manual-tweet", async (req, res) => {
  try {
    console.log("🚨 Enviando alerta de tweet manual...");
    const { sendTweetAlert } = require("./bot");
    const result = await sendTweetAlert();
    if (!result || !result.success) {
      return res.json({ success: false, message: result && result.error ? result.error : 'No se envió la alerta (Telegram no configurado o chat no seleccionado)' });
    }
    res.json({ success: true, message: 'Alerta enviada correctamente', detail: result });
  } catch (error) {
    console.error("❌ Error enviando alerta manual:", error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Endpoint legacy para compatibilidad
app.post("/tweet", (req, res) => {
  const { text, url } = req.body;
  
  if (!text) {
    return res.status(400).json({ error: "Texto del tweet requerido" });
  }
  
  try {
    console.log(`🐦 Tweet manual: ${text.substring(0, 50)}...`);
    const { sendTweetAlert } = require("./bot");
    sendTweetAlert();
    
    res.json({ 
      success: true, 
      message: "Tweet enviado al grupo",
      data: { text, url: url || "https://twitter.com/SlugDudes" }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Endpoint para obtener logs del bot de Telegram
app.get('/telegram/logs', (req, res) => {
  const fs = require('fs');
  const logsPath = __dirname + '/logs/telegram.log';

  if (!fs.existsSync(logsPath)) {
    return res.json({ lines: [] });
  }

  const data = fs.readFileSync(logsPath, 'utf8');
  const lines = data.split(/\r?\n/).filter(Boolean);
  // Devolver las últimas 500 líneas por defecto
  const tail = lines.slice(-500);
  res.json({ lines: tail });
});

// List recent purchases (from Mongo)
app.get('/pumpfun/purchases', async (req, res) => {
  try {
    const mongo = require('./mongo');
    const purchases = await mongo.getPurchases({}, 100);
    res.json({ success: true, count: purchases.length, purchases });
  } catch (e) {
    res.status(500).json({ success: false, error: e && e.message || e });
  }
});

// Endpoint para recibir compras desde pump.fun u otras fuentes
app.post('/pumpfun/purchase', async (req, res) => {
  try {
    const body = req.body || {};
    // Esperamos al menos wallet, amountSOL, amountTokens, tokenSymbol
    const { wallet, amountSOL, amountTokens, tokenSymbol, txHash, positionPercent, marketCap, usd, coinUrl } = body;
    if (!wallet || !amountSOL || !amountTokens) {
      return res.status(400).json({ success: false, error: 'Se requieren wallet, amountSOL y amountTokens' });
    }

    // Guardar en Mongo (si está disponible)
    try {
      const mongo = require('./mongo');
      await mongo.insertPurchase({ wallet, amountSOL, amountTokens, tokenSymbol, txHash, positionPercent, marketCap, usd, coinUrl });
    } catch (e) {
      console.warn('⚠️ No se pudo guardar purchase en Mongo:', e.message || e);
    }

    // Enviar alerta al Telegram
    try {
      const { sendPurchaseAlert } = require('./bot');
      const result = await sendPurchaseAlert({ wallet, amountSOL, amountTokens, tokenSymbol, txHash, positionPercent, marketCap, usd, coinUrl });
      return res.json({ success: true, forwarded: true, detail: result });
    } catch (e) {
      console.error('❌ Error forwarding purchase to Telegram:', e.message || e);
      return res.status(500).json({ success: false, error: e.message || e });
    }
  } catch (error) {
    console.error('❌ Error en /pumpfun/purchase:', error.message || error);
    res.status(500).json({ success: false, error: error.message || error });
  }
});

// === PUMP FUN MONITOR ENDPOINTS ===

// Iniciar monitor de Pump Fun
app.post('/pumpfun/monitor/start', async (req, res) => {
  try {
    await pumpfunMonitor.start();
    res.json({ success: true, message: 'Monitor de Pump Fun iniciado', status: pumpfunMonitor.getStatus() });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Detener monitor de Pump Fun
app.post('/pumpfun/monitor/stop', (req, res) => {
  try {
    pumpfunMonitor.stop();
    res.json({ success: true, message: 'Monitor de Pump Fun detenido' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Estado del monitor de Pump Fun
app.get('/pumpfun/monitor/status', (req, res) => {
  try {
    const status = pumpfunMonitor.getStatus();
    res.json({ success: true, status });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Solana monitor endpoints
app.post('/solana/monitor/start', async (req, res) => {
  try {
    await solanaMonitor.start();
    res.json({ success: true, message: 'Solana monitor iniciado', status: solanaMonitor.getStatus() });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.post('/solana/monitor/stop', (req, res) => {
  try {
    solanaMonitor.stop();
    res.json({ success: true, message: 'Solana monitor detenido' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.get('/solana/monitor/status', (req, res) => {
  try {
    const status = solanaMonitor.getStatus();
    res.json({ success: true, status });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Endpoint para simular una compra (testing)
app.post('/pumpfun/simulate', async (req, res) => {
  try {
    const { sendPurchaseAlert } = require('./bot');
    
    const mockPurchase = {
      wallet: 'B2Kx...9mPz',
      amountSOL: (Math.random() * 5 + 0.5).toFixed(3),
      amountTokens: (Math.random() * 1000000 + 100000).toFixed(0),
      tokenSymbol: 'SLUGS',
      txHash: 'sim_' + Date.now(),
      positionPercent: (Math.random() * 20 + 5).toFixed(1),
      marketCap: '$' + (Math.random() * 300 + 200).toFixed(0) + 'K',
      usd: (parseFloat((Math.random() * 5 + 0.5).toFixed(3)) * 150).toFixed(2),
      coinUrl: 'https://pump.fun/coin/HusumSkat3cL5bSZWWu1fTMQakarBcT5rFtHzH5Lpump'
    };

    const result = await sendPurchaseAlert(mockPurchase);
    res.json({ success: true, message: 'Compra simulada enviada', purchase: mockPurchase, result });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.listen(PORT, () => {
  console.log(`Servidor Express en http://localhost:${PORT}`);
  
  // Auto-configurar webhook en producción (Render)
  if (process.env.NODE_ENV === 'production' && process.env.WEBHOOK_URL) {
    setTimeout(async () => {
      try {
        console.log('🔗 Configurando webhook para producción...');
        const botModule = require('./bot');
        const result = await botModule.setWebhook(process.env.WEBHOOK_URL);
        if (result && result.success) {
          console.log('✅ Webhook configurado exitosamente:', result.url);
        } else {
          console.log('⚠️ Error configurando webhook:', result && result.error);
        }
      } catch (e) {
        console.log('⚠️ Error auto-configurando webhook:', e.message);
      }
    }, 5000); // Esperar 5 segundos después del inicio
  }
});
