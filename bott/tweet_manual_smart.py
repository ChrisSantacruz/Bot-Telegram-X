#!/usr/bin/env python3
"""
Script inteligente para enviar tweet manual con reintentos automáticos
"""

import tweepy
import os
import time
from datetime import datetime
from config import Config

def enviar_tweet_smart():
    """Envía un tweet manual con reintentos inteligentes"""
    
    # Configurar autenticación
    config = Config()
    
    try:
        # Crear cliente de Twitter
        client = tweepy.Client(
            bearer_token=config.BEARER_TOKEN,
            consumer_key=config.API_KEY,
            consumer_secret=config.API_SECRET,
            access_token=config.ACCESS_TOKEN,
            access_token_secret=config.ACCESS_TOKEN_SECRET,
            wait_on_rate_limit=False
        )
        
        # API para subir imágenes
        auth = tweepy.OAuthHandler(config.API_KEY, config.API_SECRET)
        auth.set_access_token(config.ACCESS_TOKEN, config.ACCESS_TOKEN_SECRET)
        api = tweepy.API(auth, wait_on_rate_limit=False)
        
        # Contenido del tweet
        texto = "🐌 Can you smell that? 🔥 That's the launch cooking… and it smells bullish 🐌 📸 Airdrop snapshot soon 🎭 Memes loaded 😴 Dev team: asleep (but building) 📱 Join Telegram: https://t.me/+tWLfJh4T0hk0ODVh #SlugsOnTheMove #CryptoHustle #LaunchSoon #SolanaEcosystem $SLUG"
        
        imagen_path = "images/ChatGPT Image 15 jun 2025, 10_39_39.png"
        
        print("🚀 SLUG TWEET INTELIGENTE 🚀")
        print("=" * 50)
        print(f"📝 Texto: {texto[:80]}...")
        print(f"📸 Imagen: {imagen_path}")
        print(f"⏰ Hora: {datetime.now().strftime('%H:%M:%S')}")
        print()
        
        # Subir imagen primero
        media_id = None
        max_intentos_imagen = 3
        
        for intento in range(max_intentos_imagen):
            try:
                if os.path.exists(imagen_path):
                    print(f"📤 Subiendo imagen (intento {intento + 1}/{max_intentos_imagen})...")
                    media = api.media_upload(imagen_path)
                    media_id = media.media_id
                    print("✅ Imagen subida exitosamente")
                    break
                else:
                    print("⚠️ Imagen no encontrada")
                    break
                    
            except tweepy.TooManyRequests:
                wait_time = (intento + 1) * 60  # 60, 120, 180 segundos
                print(f"⏳ Rate limit en imagen. Esperando {wait_time} segundos...")
                time.sleep(wait_time)
                continue
            except Exception as e:
                print(f"❌ Error subiendo imagen: {e}")
                if intento < max_intentos_imagen - 1:
                    time.sleep(30)
                    continue
                break
        
        # Intentar enviar tweet
        max_intentos_tweet = 5
        
        for intento in range(max_intentos_tweet):
            try:
                print(f"📤 Enviando tweet (intento {intento + 1}/{max_intentos_tweet})...")
                
                if media_id:
                    response = client.create_tweet(text=texto, media_ids=[media_id])
                else:
                    response = client.create_tweet(text=texto)
                
                if response.data:
                    tweet_id = response.data['id']
                    print()
                    print("🎉 ¡TWEET ENVIADO EXITOSAMENTE!")
                    print("=" * 50)
                    print(f"🔗 URL: https://twitter.com/SlugDudes/status/{tweet_id}")
                    print(f"📊 ID: {tweet_id}")
                    print(f"⏰ Publicado: {datetime.now().strftime('%H:%M:%S')}")
                    print("🐌 $SLUG está en el aire! 🚀")
                    return True
                else:
                    print("❌ Respuesta vacía del servidor")
                    
            except tweepy.TooManyRequests:
                wait_time = (intento + 1) * 120  # 2, 4, 6, 8, 10 minutos
                print(f"⏳ Rate limit en tweet. Esperando {wait_time} segundos ({wait_time//60} minutos)...")
                
                # Mostrar cuenta regresiva
                for i in range(wait_time, 0, -10):
                    print(f"⏰ Quedan {i} segundos ({i//60}:{i%60:02d})", end='\r')
                    time.sleep(10)
                print()
                continue
                
            except tweepy.Forbidden as e:
                print(f"❌ Error de permisos: {e}")
                return False
            except tweepy.Unauthorized as e:
                print(f"❌ Error de autenticación: {e}")
                return False
            except Exception as e:
                print(f"❌ Error inesperado: {e}")
                if intento < max_intentos_tweet - 1:
                    print("🔄 Reintentando en 30 segundos...")
                    time.sleep(30)
                    continue
                break
        
        print("💥 No se pudo enviar el tweet después de todos los intentos")
        return False
        
    except Exception as e:
        print(f"❌ Error crítico: {e}")
        return False

if __name__ == "__main__":
    print("🐌 SLUG TWEET INTELIGENTE 🐌")
    print("Este script reintentará automáticamente hasta publicar")
    print("Presiona Ctrl+C para cancelar")
    print()
    
    try:
        exito = enviar_tweet_smart()
        
        if exito:
            print("\n🎯 ¡MISIÓN CUMPLIDA! 🎯")
            print("El tweet de $SLUG ha sido publicado exitosamente")
        else:
            print("\n💥 MISIÓN FALLIDA 💥")
            print("No se pudo publicar el tweet")
            
    except KeyboardInterrupt:
        print("\n🛑 Operación cancelada por el usuario")
    
    print("\nPresiona Enter para salir...")
    input() 