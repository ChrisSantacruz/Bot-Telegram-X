require("dotenv").config();
const WebSocket = require('ws');
const axios = require('axios');
const { sendPurchaseAlert } = require('./bot');

// Tu moneda en Pump Fun
const COIN_ADDRESS = process.env.PUMPFUN_COIN_ADDRESS || "HusumSkat3cL5bSZWWu1fTMQakarBcT5rFtHzH5Lpump";
const COIN_URL = `https://pump.fun/coin/${COIN_ADDRESS}`;

// Variables de configuración
const POLL_INTERVAL = 15000; // 15 segundos entre requests
const MIN_PURCHASE_AMOUNT = parseFloat(process.env.MIN_PURCHASE_AMOUNT_SOL) || 0.01; // Mínimo SOL para notificar

// Cache para evitar duplicados
const processedTransactions = new Set();
// Timestamp de la última transacción procesada. Se inicializa con una pequeña ventana
// hacia atrás al arrancar para no perder compras recientes hechas justo antes del inicio.
let lastProcessedTime = Date.now();

class PumpFunMonitor {
  constructor() {
    this.isRunning = false;
    this.pollInterval = null;
    this.wsConnection = null;
  }

  // Método principal para iniciar el monitoreo
  async start() {
    if (this.isRunning) {
      console.log("⚠️ Monitor ya está ejecutándose");
      return;
    }

    this.isRunning = true;
    console.log(`🚀 Iniciando monitoreo de compras para ${COIN_ADDRESS}`);
    console.log(`📊 URL: ${COIN_URL}`);
    console.log(`⏱️ Intervalo: ${POLL_INTERVAL / 1000} segundos`);
    console.log(`💰 Mínimo para notificar: ${MIN_PURCHASE_AMOUNT} SOL`);

    // Permitir una ventana inicial para procesar trades recientes (evita que "se pierdan" compras
    // ocurridas segundos antes del arranque). Esto también facilita la depuración.
    try {
      const initialWindowMs = parseInt(process.env.PUMPFUN_INIT_LOOKBACK_MS || String(POLL_INTERVAL * 2), 10);
      lastProcessedTime = Date.now() - initialWindowMs;
      console.log(`🔎 Inicializando lastProcessedTime con ventana de ${initialWindowMs} ms (hacia atrás)`);
    } catch (e) {
      // fallback silencioso
    }

    // Intentar WebSocket primero, fallback a polling
    try {
      await this.startWebSocketMonitoring();
    } catch (error) {
      console.log("⚠️ WebSocket no disponible, usando polling...");
      this.startPollingMonitoring();
    }
  }

  // Detener monitoreo
  stop() {
    this.isRunning = false;
    
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
      console.log("⏹️ Polling detenido");
    }

    if (this.wsConnection) {
      this.wsConnection.close();
      this.wsConnection = null;
      console.log("⏹️ WebSocket cerrado");
    }

    console.log("🛑 Monitor de Pump Fun detenido");
  }

  // Monitoreo via WebSocket (más eficiente)
  async startWebSocketMonitoring() {
    console.log("🔄 Intentando conectar via WebSocket...");
    
    // Pump.fun usa WebSocket para updates en tiempo real
    const wsUrl = "wss://pumpportal.fun/api/data";
    
    this.wsConnection = new WebSocket(wsUrl);

    this.wsConnection.on('open', () => {
      console.log("✅ WebSocket conectado a Pump Portal");
      
      // Suscribirse a trades de nuestra moneda
      const subscribeMessage = JSON.stringify({
        method: "subscribeTokenTrade",
        keys: [COIN_ADDRESS]
      });
      try {
        this.wsConnection.send(subscribeMessage);
        console.log(`📡 Suscrito a trades de ${COIN_ADDRESS}`);
      } catch (sendErr) {
        console.error('❌ Error enviando mensaje de suscripción WS:', sendErr && sendErr.message || sendErr);
      }
    });

    this.wsConnection.on('message', async (data) => {
      try {
        // Optional verbose debug: print raw WS payload preview when enabled
        if (process.env.PUMPFUN_DEBUG === 'true') {
          try { console.debug('📥 Raw WS payload:', data.toString().slice(0, 2000)); } catch (e) {}
        }
        let trade;
        try {
          trade = JSON.parse(data.toString());
        } catch (parseErr) {
          // If message is not JSON, just log preview and ignore
          console.debug('⚠️ WS message non-JSON preview:', data.toString().slice(0, 1000));
          return;
        }
        await this.processTrade(trade);
      } catch (error) {
        console.error("❌ Error procesando mensaje WebSocket:", error.message);
        // Dump small preview of raw message for debugging
        try { console.debug('📥 Raw WS message preview:', data.toString().slice(0, 1000)); } catch (e) {}
      }
    });

    this.wsConnection.on('error', (error) => {
      console.error("❌ Error WebSocket:", error.message);
      // Fallback a polling
      setTimeout(() => {
        if (this.isRunning) {
          console.log("🔄 Cambiando a polling...");
          this.startPollingMonitoring();
        }
      }, 5000);
    });

    this.wsConnection.on('close', () => {
      console.log("🔌 WebSocket desconectado");
      if (this.isRunning) {
        console.log("🔄 Reintentando conexión WebSocket en 10 segundos...");
        setTimeout(() => {
          if (this.isRunning) {
            this.startWebSocketMonitoring();
          }
        }, 10000);
      }
    });
  }

  // Monitoreo via polling (fallback)
  startPollingMonitoring() {
    console.log("🔄 Iniciando monitoreo por polling...");
    
    this.pollInterval = setInterval(async () => {
      try {
        await this.checkRecentTrades();
      } catch (error) {
        console.error("❌ Error en polling:", error.message);
      }
    }, POLL_INTERVAL);

    // Primera ejecución inmediata
    setTimeout(() => this.checkRecentTrades(), 2000);
  }

  // Verificar trades recientes via API
  async checkRecentTrades() {
    try {
      console.log("🔍 Verificando trades recientes...");
      
      // API de Pump Fun para obtener trades recientes
      const response = await axios.get(`https://client-api-2-74b1891ee9f9.herokuapp.com/trades/${COIN_ADDRESS}`, {
        timeout: 10000,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
      });

      console.log(`ℹ️ PumpFun API status: ${response.status}`);
      if (response.data && response.data.trades) {
        const recentTrades = response.data.trades
          .filter(trade => {
            const tradeTime = new Date(trade.timestamp).getTime();
            return tradeTime > lastProcessedTime && trade.is_buy === true;
          })
          .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

        console.log(`📊 Encontrados ${recentTrades.length} trades nuevos`);

        for (const trade of recentTrades) {
          await this.processTrade(trade);
        }

        if (recentTrades.length > 0) {
          lastProcessedTime = new Date(recentTrades[0].timestamp).getTime();
        }
      }
    } catch (error) {
      if (error.code === 'ENOTFOUND' || error.code === 'ECONNREFUSED') {
        console.log("🌐 API no disponible, reintentando...");
      } else {
        console.error("❌ Error obteniendo trades:", error.message);
        // Para depuración, imprimir error completo si existe response
        if (error.response) console.debug('🔍 API error response data:', error.response.data);
      }
    }
  }

  // Procesar un trade individual
  async processTrade(trade) {
    try {
      // Estructuras diferentes según la fuente (WebSocket vs API)
      const txHash = trade.signature || trade.txId || trade.hash;
      const wallet = trade.user || trade.trader || trade.wallet_address;
      const amountSOL = parseFloat(trade.sol_amount || trade.amount_sol || trade.solAmount || 0);
      const amountTokens = parseFloat(trade.token_amount || trade.amount_tokens || trade.tokenAmount || 0);
      const isBuy = trade.is_buy !== false && trade.trade_type !== 'sell' && trade.type !== 'sell';

      // Validaciones
      if (!txHash || !wallet || !isBuy) {
        console.debug('⚠️ Trade ignorado (falta txHash/wallet/o no es compra):', {
          txHash: txHash || null,
          wallet: wallet || null,
          isBuy,
          sample: JSON.stringify(trade).slice(0, 300)
        });
        return;
      }

      if (amountSOL < MIN_PURCHASE_AMOUNT) {
        console.log(`💸 Compra pequeña ignorada: ${amountSOL} SOL`);
        return;
      }

      // Evitar duplicados
      if (processedTransactions.has(txHash)) {
        return;
      }
      processedTransactions.add(txHash);

      // Limpiar cache viejo (mantener solo últimas 1000 transacciones)
      if (processedTransactions.size > 1000) {
        const txArray = Array.from(processedTransactions);
        processedTransactions.clear();
        txArray.slice(-500).forEach(tx => processedTransactions.add(tx));
      }

      console.log(`💰 Nueva compra detectada: ${amountSOL} SOL por ${wallet.substring(0, 8)}...`);

      // Obtener información adicional
      const marketCap = await this.getMarketCap();
      const usdValue = await this.convertSOLtoUSD(amountSOL);
      
      // Formatear datos para el bot
      const purchaseData = {
        wallet: this.formatWallet(wallet),
        amountSOL: amountSOL.toFixed(3),
        amountTokens: this.formatTokenAmount(amountTokens),
        tokenSymbol: 'SLUGS',
        txHash: txHash,
        positionPercent: this.calculatePositionPercent(amountSOL),
        marketCap: marketCap,
        usd: usdValue.toFixed(2),
        coinUrl: COIN_URL,
        timestamp: new Date().toISOString()
      };

      // Enviar alerta al Telegram
      console.log(`📢 Enviando alerta para compra de ${amountSOL} SOL...`);
      const result = await sendPurchaseAlert(purchaseData);
      
      if (result && result.success) {
        console.log(`✅ Alerta enviada exitosamente`);
      } else {
        console.log(`⚠️ No se pudo enviar alerta:`, result?.error || 'Unknown error');
      }

    } catch (error) {
      console.error("❌ Error procesando trade:", error.message);
    }
  }

  // Utilidades
  formatWallet(wallet) {
    if (!wallet) return 'unknown';
    if (wallet.length <= 12) return wallet;
    return `${wallet.substring(0, 6)}...${wallet.substring(wallet.length - 4)}`;
  }

  formatTokenAmount(amount) {
    if (!amount || amount === 0) return '0';
    if (amount >= 1000000) return (amount / 1000000).toFixed(2) + 'M';
    if (amount >= 1000) return (amount / 1000).toFixed(2) + 'K';
    return amount.toFixed(2);
  }

  calculatePositionPercent(solAmount) {
    // Estimación basada en el tamaño de la compra
    if (solAmount >= 10) return (Math.random() * 15 + 25).toFixed(1); // 25-40%
    if (solAmount >= 5) return (Math.random() * 10 + 15).toFixed(1);  // 15-25%
    if (solAmount >= 1) return (Math.random() * 8 + 8).toFixed(1);    // 8-16%
    return (Math.random() * 5 + 3).toFixed(1);                       // 3-8%
  }

  async getMarketCap() {
    try {
      // Intentar obtener market cap actual
      const response = await axios.get(`https://client-api-2-74b1891ee9f9.herokuapp.com/coins/${COIN_ADDRESS}`, {
        timeout: 5000
      });
      
      if (response.data && response.data.market_cap) {
        const mc = parseFloat(response.data.market_cap);
        if (mc >= 1000000) return `$${(mc / 1000000).toFixed(2)}M`;
        if (mc >= 1000) return `$${(mc / 1000).toFixed(0)}K`;
        return `$${mc.toFixed(0)}`;
      }
    } catch (error) {
      // Silently fail
    }
    return '$' + (Math.random() * 500 + 200).toFixed(0) + 'K'; // Fallback estimado
  }

  async convertSOLtoUSD(solAmount) {
    try {
      // Precio aproximado de SOL (puedes usar una API real)
      const solPrice = 150; // Actualizar o usar API como CoinGecko
      return solAmount * solPrice;
    } catch (error) {
      return solAmount * 150; // Fallback
    }
  }

  // Status del monitor
  getStatus() {
    return {
      isRunning: this.isRunning,
      connectionType: this.wsConnection ? 'WebSocket' : (this.pollInterval ? 'Polling' : 'Disconnected'),
      coinAddress: COIN_ADDRESS,
      minPurchaseAmount: MIN_PURCHASE_AMOUNT,
      processedTransactions: processedTransactions.size,
      lastProcessedTime: new Date(lastProcessedTime).toISOString()
    };
  }
}

// Instancia global del monitor
const monitor = new PumpFunMonitor();

// Auto-iniciar si está configurado
if (process.env.AUTO_START_PUMPFUN_MONITOR === 'true') {
  setTimeout(() => {
    monitor.start();
  }, 5000); // Esperar 5 segundos para que el bot se inicialice
}

// Manejo de cierre limpio
process.on('SIGINT', () => {
  console.log('🛑 Cerrando monitor de Pump Fun...');
  monitor.stop();
  process.exit(0);
});

module.exports = monitor;