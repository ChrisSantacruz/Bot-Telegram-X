# 🚀 Deployment en Render - SlugDudes Bot

## 📋 Pasos para subir tu bot a Render

### 1. **Preparar el repositorio**
```bash
git add .
git commit -m "Bot configurado para Render con Pump Fun monitor"
git push origin main
```

### 2. **Crear servicio en Render**
1. Ve a [render.com](https://render.com) y logueate
2. Click en "New +" → "Web Service"
3. Conecta tu repositorio GitHub
4. Selecciona la rama `main`

### 3. **Configuración del servicio**
- **Name**: `slugdudes-bot`
- **Environment**: `Node`
- **Build Command**: `npm install`
- **Start Command**: `npm start`
- **Plan**: `Free` (para empezar)

### 4. **Variables de entorno (IMPORTANTE)**
Agrega estas variables en Render:

```
NODE_ENV=production
USE_TELEGRAM_WEBHOOK=true
AUTO_START_PUMPFUN_MONITOR=true
PORT=3001

# Telegram
TELEGRAM_TOKEN=8046876937:AAEx5snbLoRyYeUdIoDKmREsZoLcdWg2DF4
CHAT_ID=-1001941814903

# Twitter API
API_KEY=PH2IpdHyVHWUS103my4Unduyo
API_SECRET=d2z1NQfrn555HVugay6OEOH2uNrFpW6dn9N9ZJQexa2VKbs8ux
ACCESS_TOKEN=1543681997968752642-ikovfxJRCbbEKSeb9uNcmRZOvu2Irn
ACCESS_TOKEN_SECRET=cGG7zrIp7YUwpz9xozADlMQ6gAVE9LfauH1QbGAirInTo
BEARER_TOKEN=AAAAAAAAAAAAAAAAAAAAAIQz2gEAAAAAnTq1Kmlbz5UUqvOVA5MaFspTUUA%3DXtXdnPYTbpAtKNyJoOQGGYT09A4Izyy1qdzzLbfceImguGjmJx

# MongoDB
MONGODB_URI=mongodb+srv://christiansantacruzlopez_db_user:Pipeman06.@cluster0.l0deyep.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0
MONGODB_DBNAME=botdb

# Pump Fun Monitor
PUMPFUN_COIN_ADDRESS=HusumSkat3cL5bSZWWu1fTMQakarBcT5rFtHzH5Lpump
MIN_PURCHASE_AMOUNT_SOL=0.01
```

### 5. **Después del deployment**

#### ✅ **Configurar Webhook automáticamente**
1. Ve a tu app: `https://tu-app.onrender.com`
2. Ve a la sección "Telegram Manager"
3. Click en "Configurar Webhook"
4. ¡Listo! El bot funcionará correctamente

#### 🔧 **Configurar manualmente (alternativo)**
Si el auto-setup no funciona:
1. Ve a `https://tu-app.onrender.com/telegram/auto-webhook`
2. O usa este endpoint con POST

### 6. **Verificar funcionamiento**

#### ✅ **Monitoreo de Pump Fun**
- Ve a la sección "Pump Fun Monitor"
- Verifica que esté "Activo"
- Prueba con "Simular Compra"

#### ✅ **Telegram**
- Agrega un nuevo miembro al grupo
- Debería recibir el mensaje de bienvenida con video
- Prueba los comandos: `/test`, `/website`, `/ca`, etc.

#### ✅ **Twitter**
- Ve a la sección "Twitter Manager"
- Programa algunos tweets
- Verifica que se envíen automáticamente

### 7. **URLs importantes**

- **Panel de control**: `https://tu-app.onrender.com`
- **Webhook endpoint**: `https://tu-app.onrender.com/telegram-webhook/TOKEN`
- **API status**: `https://tu-app.onrender.com/health`
- **Monitor status**: `https://tu-app.onrender.com/pumpfun/monitor/status`

### 🚨 **Solución de problemas**

#### **Bot no responde en Telegram**
1. Ve al panel de control
2. Sección "Telegram Manager"
3. Click "Configurar Webhook"
4. Verifica que aparezca "Webhook configurado"

#### **Monitor no funciona**
1. Ve a "Pump Fun Monitor"
2. Click "Iniciar Monitor"
3. Verifica estado "Activo"

#### **Videos no se envían**
- Los archivos de video están incluidos en el repo
- Verifica que `BUY.mp4`, `Welcome.mp4`, etc. estén presentes

### 🎯 **Funcionalidades automáticas**

Una vez desplegado en Render, tu bot:

✅ **Detecta compras en tiempo real** de tu moneda en Pump Fun
✅ **Envía alertas automáticas** al Telegram con video BUY.mp4
✅ **Da bienvenida** a nuevos miembros con videos
✅ **Responde a comandos** como /ca, /website, /vote, etc.
✅ **Publica tweets** programados automáticamente
✅ **Funciona 24/7** sin intervención

### 🔄 **Actualizaciones**

Para actualizar el bot:
```bash
git add .
git commit -m "Actualización del bot"
git push origin main
```

Render redesplegará automáticamente.

---

## 📞 **Soporte**

Si tienes problemas:
1. Verifica los logs en Render Dashboard
2. Usa el panel de control web para diagnosticar
3. Verifica que todas las variables de entorno estén configuradas