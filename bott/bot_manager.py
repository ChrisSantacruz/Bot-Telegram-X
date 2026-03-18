#!/usr/bin/env python3
"""
Gestor del Bot de Twitter
Script de utilidad para gestionar y probar el bot
"""

import sys
import os
import argparse
from twitter_bot import TwitterBot
from config import Config

def test_connection():
    """Prueba la conexión con la API de Twitter"""
    try:
        print("🔍 Probando conexión con Twitter API...")
        bot = TwitterBot()
        print("✅ Conexión exitosa!")
        print(f"📊 Tweets publicados hoy: {bot.tweets_posted_today}")
        return True
    except Exception as e:
        print(f"❌ Error de conexión: {e}")
        return False

def post_manual_tweet(text, image_path=None):
    """Publica un tweet manual"""
    try:
        print("📝 Publicando tweet manual...")
        bot = TwitterBot()
        
        if image_path and not os.path.exists(image_path):
            print(f"⚠️ Imagen no encontrada: {image_path}")
            image_path = None
        
        success = bot.post_tweet(text, image_path)
        
        if success:
            print("✅ Tweet publicado exitosamente!")
        else:
            print("❌ Error al publicar tweet")
            
        return success
    except Exception as e:
        print(f"❌ Error: {e}")
        return False

def post_random_tweet():
    """Publica un tweet aleatorio de los datos"""
    try:
        print("🎲 Publicando tweet aleatorio...")
        bot = TwitterBot()
        
        success = bot.post_random_tweet()
        
        if success:
            print("✅ Tweet aleatorio publicado!")
        else:
            print("❌ Error al publicar tweet aleatorio")
            
        return success
    except Exception as e:
        print(f"❌ Error: {e}")
        return False

def show_status():
    """Muestra el estado actual del bot"""
    config = Config()
    
    print("📊 Estado del Bot de Twitter")
    print("=" * 40)
    
    # Información de configuración
    print(f"⏰ Intervalo: {config.TWEET_INTERVAL_MINUTES} minutos")
    print(f"📝 Límite diario: {config.MAX_TWEETS_PER_DAY} tweets")
    
    # Archivos y carpetas
    print(f"\n📁 Archivos:")
    print(f"   - Tweets: {config.TWEETS_FILE} {'✅' if os.path.exists(config.TWEETS_FILE) else '❌'}")
    
    # Imágenes
    if os.path.exists(config.IMAGES_FOLDER):
        images = [f for f in os.listdir(config.IMAGES_FOLDER) 
                 if f.lower().endswith(('.png', '.jpg', '.jpeg', '.gif'))]
        print(f"   - Imágenes: {len(images)} disponibles")
        if images:
            print(f"     {', '.join(images[:3])}{'...' if len(images) > 3 else ''}")
    else:
        print(f"   - Imágenes: Carpeta no encontrada")
    
    # Logs
    if os.path.exists(config.LOGS_FOLDER):
        logs = [f for f in os.listdir(config.LOGS_FOLDER) if f.endswith('.log')]
        print(f"   - Logs: {len(logs)} archivos")
    else:
        print(f"   - Logs: Carpeta no encontrada")

def load_tweets_preview():
    """Muestra una vista previa de los tweets cargados"""
    try:
        bot = TwitterBot()
        tweets = bot.load_tweets_data()
        
        print(f"📝 Tweets disponibles: {len(tweets)}")
        print("=" * 40)
        
        for i, tweet in enumerate(tweets[:5], 1):
            text = tweet.get('texto', '')[:60] + '...' if len(tweet.get('texto', '')) > 60 else tweet.get('texto', '')
            image = tweet.get('imagen', 'Sin imagen')
            print(f"{i}. {text}")
            print(f"   🖼️ {image}")
            print()
        
        if len(tweets) > 5:
            print(f"... y {len(tweets) - 5} tweets más")
            
    except Exception as e:
        print(f"❌ Error al cargar tweets: {e}")

def create_directories():
    """Crea los directorios necesarios"""
    config = Config()
    directories = [config.IMAGES_FOLDER, config.LOGS_FOLDER]
    
    for directory in directories:
        if not os.path.exists(directory):
            os.makedirs(directory)
            print(f"📁 Directorio creado: {directory}")
        else:
            print(f"📁 Directorio existe: {directory}")

def main():
    parser = argparse.ArgumentParser(
        description='Gestor del Bot de Twitter',
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Ejemplos de uso:
  python bot_manager.py --test                          # Probar conexión
  python bot_manager.py --status                        # Ver estado
  python bot_manager.py --preview                       # Ver tweets
  python bot_manager.py --random                        # Tweet aleatorio
  python bot_manager.py --post "Hola mundo!"            # Tweet manual
  python bot_manager.py --post "Con imagen" --image images/foto.jpg
  python bot_manager.py --setup                         # Crear directorios
        """
    )
    
    parser.add_argument('--test', action='store_true',
                       help='Probar conexión con Twitter API')
    parser.add_argument('--status', action='store_true',
                       help='Mostrar estado del bot')
    parser.add_argument('--preview', action='store_true',
                       help='Mostrar vista previa de tweets')
    parser.add_argument('--random', action='store_true',
                       help='Publicar un tweet aleatorio')
    parser.add_argument('--post', type=str,
                       help='Publicar un tweet manual')
    parser.add_argument('--image', type=str,
                       help='Imagen para el tweet manual')
    parser.add_argument('--setup', action='store_true',
                       help='Crear directorios necesarios')
    
    args = parser.parse_args()
    
    if not any(vars(args).values()):
        parser.print_help()
        return
    
    print("🤖 Gestor del Bot de Twitter")
    print("=" * 30)
    
    try:
        if args.setup:
            create_directories()
        
        if args.test:
            test_connection()
        
        if args.status:
            show_status()
        
        if args.preview:
            load_tweets_preview()
        
        if args.random:
            post_random_tweet()
        
        if args.post:
            post_manual_tweet(args.post, args.image)
            
    except KeyboardInterrupt:
        print("\n👋 Operación cancelada")
    except Exception as e:
        print(f"❌ Error inesperado: {e}")

if __name__ == "__main__":
    main() 