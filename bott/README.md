# 🤖 Bot de Twitter Automático

Bot de Twitter que publica tweets automáticos con texto e imágenes a intervalos programados.

## 🚀 Características

- ✅ Publicación automática de tweets con texto e imágenes
- ⏰ Programación configurable (cada X minutos)
- 🛡️ Límite diario de tweets para evitar spam
- 📸 Soporte para múltiples formatos de imagen (PNG, JPG, JPEG, GIF)
- 📝 Sistema de logging completo
- 🔄 Selección aleatoria de tweets e imágenes
- 🛑 Cierre graceful con Ctrl+C

## 📋 Requisitos

- Python 3.7+
- Cuenta de desarrollador de Twitter
- Credenciales de la API de Twitter v2

## 🔧 Instalación

1. **Clona o descarga el proyecto**

2. **Instala las dependencias:**
   ```bash
   pip install -r requirements.txt
   ```

3. **Configura las variables de entorno:**
   - Renombra `env_template.txt` a `.env`
   - Edita el archivo `.env` con tus credenciales de Twitter

4. **Obtén las credenciales de Twitter:**
   - Ve a [Twitter Developer Portal](https://developer.twitter.com/)
   - Crea una nueva app
   - Genera las siguientes credenciales:
     - API Key
     - API Secret Key
     - Access Token
     - Access Token Secret
     - Bearer Token

## 📁 Estructura del Proyecto

```
Bot Twitter/
│
├── main.py                 # Archivo principal
├── twitter_bot.py          # Clase del bot de Twitter
├── config.py              # Configuración y variables de entorno
├── requirements.txt       # Dependencias de Python
├── env_template.txt       # Template para variables de entorno
├── tweets_data.txt        # Archivo con los tweets a publicar
├── README.md             # Este archivo
│
├── images/               # Carpeta para las imágenes (se crea automáticamente)
└── logs/                # Carpeta para los logs (se crea automáticamente)
```

## 📝 Configuración de Tweets

Edita el archivo `tweets_data.txt` para agregar tus tweets. El formato es:

```
TEXTO: Tu mensaje de tweet aquí 🚀 #hashtag
IMAGEN: images/tu_imagen.jpg
---
TEXTO: Otro tweet sin imagen
---
TEXTO: Tweet con imagen aleatoria
IMAGEN: images/otra_imagen.png
---
```

### Formato del archivo de tweets:
- `TEXTO:` seguido del contenido del tweet
- `IMAGEN:` (opcional) ruta a la imagen específica
- `---` separador entre tweets
- Si no especificas imagen, se usará una aleatoria de la carpeta `images/`

## 🖼️ Configuración de Imágenes

1. Crea la carpeta `images/` si no existe
2. Agrega tus imágenes en formatos: PNG, JPG, JPEG, GIF
3. Las imágenes se seleccionarán aleatoriamente si no especificas una en particular

## ⚙️ Configuración Avanzada

Puedes modificar estas variables en tu archivo `.env`:

```env
# Intervalo entre tweets (en minutos)
TWEET_INTERVAL_MINUTES=60

# Máximo de tweets por día
MAX_TWEETS_PER_DAY=24
```

## 🚀 Ejecución

Para iniciar el bot:

```bash
python main.py
```

El bot mostrará información de estado y comenzará a publicar tweets según la programación configurada.

### Salida del bot:
```
🚀 Iniciando Bot de Twitter Automático
==================================================
🤖 Inicializando bot de Twitter...
✅ Bot inicializado correctamente
⏰ Programación configurada:
   - Tweets cada 60 minutos
   - Máximo 24 tweets por día
   - Reseteo diario a las 00:00

📊 Estado del Bot:
   - Archivo de tweets: tweets_data.txt
   - Carpeta de imágenes: images
   - Carpeta de logs: logs
   ✅ Archivo de tweets encontrado
   📸 Imágenes disponibles: 5

🎯 Bot ejecutándose... (Ctrl+C para detener)
```

## 📊 Logs

Los logs se guardan en la carpeta `logs/` con el formato:
- `bot_YYYYMMDD.log` - Log diario del bot

## 🛑 Detener el Bot

Para detener el bot de forma segura, presiona `Ctrl+C`. El bot se cerrará de manera ordenada.

## ⚠️ Notas Importantes

1. **Límites de la API**: Respeta los límites de la API de Twitter
2. **Contenido**: Asegúrate de que tu contenido cumpla con las políticas de Twitter
3. **Pruebas**: Prueba primero con intervalos largos y pocos tweets
4. **Credenciales**: Nunca compartas tus credenciales de API

## 🔧 Solución de Problemas

### Error de autenticación:
- Verifica que todas las credenciales en `.env` sean correctas
- Asegúrate de que tu app de Twitter tenga permisos de escritura

### No se publican tweets:
- Verifica que el archivo `tweets_data.txt` existe y tiene el formato correcto
- Revisa los logs en la carpeta `logs/`

### Error de imágenes:
- Verifica que las imágenes existan en la carpeta `images/`
- Formatos soportados: PNG, JPG, JPEG, GIF

## 📄 Licencia

Este proyecto es de código abierto. Úsalo responsablemente y respeta las políticas de Twitter.

## 🤝 Contribuciones

¡Las contribuciones son bienvenidas! Siéntete libre de abrir issues o pull requests.

---

**⚠️ Disclaimer**: Usa este bot responsablemente y cumple con los términos de servicio de Twitter/X. 