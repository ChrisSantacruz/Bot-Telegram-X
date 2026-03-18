#!/usr/bin/env python3
"""
Script para enviar un tweet manual inmediatamente
"""

import tweepy
import os
from config import Config

def enviar_tweet_manual():
    """Envía un tweet manual con el contenido de $SLUG"""
    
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
        
        print("🚀 Enviando tweet manual de $SLUG...")
        print(f"📝 Texto: {texto[:50]}...")
        print(f"📸 Imagen: {imagen_path}")
        
        # Subir imagen si existe
        media_ids = []
        if os.path.exists(imagen_path):
            print("📤 Subiendo imagen...")
            media = api.media_upload(imagen_path)
            media_ids = [media.media_id]
            print("✅ Imagen subida exitosamente")
        else:
            print("⚠️ Imagen no encontrada, enviando solo texto")
        
        # Enviar tweet
        print("📤 Enviando tweet...")
        if media_ids:
            response = client.create_tweet(text=texto, media_ids=media_ids)
        else:
            response = client.create_tweet(text=texto)
        
        if response.data:
            tweet_id = response.data['id']
            print(f"🎉 ¡Tweet enviado exitosamente!")
            print(f"🔗 URL: https://twitter.com/SlugDudes/status/{tweet_id}")
            print(f"📊 ID del tweet: {tweet_id}")
            return True
        else:
            print("❌ Error: No se pudo enviar el tweet")
            return False
            
    except tweepy.TooManyRequests:
        print("⚠️ Rate limit alcanzado. Intenta de nuevo en unos minutos.")
        return False
    except tweepy.Forbidden as e:
        print(f"❌ Error de permisos: {e}")
        return False
    except tweepy.Unauthorized as e:
        print(f"❌ Error de autenticación: {e}")
        return False
    except Exception as e:
        print(f"❌ Error inesperado: {e}")
        return False

if __name__ == "__main__":
    print("🐌 SLUG TWEET MANUAL 🐌")
    print("=" * 40)
    
    exito = enviar_tweet_manual()
    
    if exito:
        print("\n🎯 ¡Misión cumplida! Tweet de $SLUG publicado.")
    else:
        print("\n💥 No se pudo publicar el tweet. Revisa los logs.")
    
    input("\nPresiona Enter para salir...") 