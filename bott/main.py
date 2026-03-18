#!/usr/bin/env python3
"""
Bot de Twitter Automático
Publica tweets con texto e imágenes a intervalos programados
"""

import schedule
import time
import signal
import sys
import os
import random
from datetime import datetime, timedelta
from twitter_bot import TwitterBot
from config import Config

class TwitterBotScheduler:
    """Programador para el bot de Twitter"""
    
    def __init__(self):
        self.bot = None
        self.running = False
        self.next_tweet_time = None
        self.first_tweet_posted = False
        self.setup_signal_handlers()
    
    def setup_signal_handlers(self):
        """Configura los manejadores de señales para cierre graceful"""
        signal.signal(signal.SIGINT, self.signal_handler)
        signal.signal(signal.SIGTERM, self.signal_handler)
    
    def signal_handler(self, signum, frame):
        """Manejador de señales para cierre graceful"""
        print(f"\n🛑 Recibida señal {signum}. Cerrando bot...")
        self.running = False
    
    def initialize_bot(self):
        """Inicializa el bot de Twitter"""
        try:
            print("🤖 Inicializando bot de Twitter...")
            self.bot = TwitterBot()
            print("✅ Bot inicializado correctamente")
            return True
        except Exception as e:
            print(f"❌ Error al inicializar bot: {e}")
            return False
    
    def get_tweet_interval(self):
        """Retorna el intervalo fijo de 15 minutos"""
        return 15
    
    def schedule_next_tweet(self):
        """Programa el próximo tweet con intervalo de 15 minutos"""
        interval = self.get_tweet_interval()
        self.next_tweet_time = datetime.now() + timedelta(minutes=interval)
        print(f"⏰ Próximo tweet programado en {interval} minutos ({self.next_tweet_time.strftime('%H:%M:%S')})")
    
    def post_first_tweet(self):
        """Publica el primer tweet inmediatamente"""
        print("🚀 Publicando primer tweet inmediatamente...")
        
        # Verificar si hay tweets disponibles
        unused_count = self.bot.get_unused_tweets_count()
        if unused_count == 0:
            print("⚠️ No hay tweets disponibles para publicar")
            return False
        
        success = self.bot.post_random_tweet()
        
        if success:
            print(f"✅ Primer tweet publicado exitosamente! Quedan {unused_count-1} tweets")
            self.first_tweet_posted = True
            # Programar el siguiente tweet en 15 minutos
            self.schedule_next_tweet()
            return True
        else:
            print("❌ Error al publicar primer tweet")
            # Programar reintento en 2 minutos
            self.next_tweet_time = datetime.now() + timedelta(minutes=2)
            print("🔄 Reintentando primer tweet en 2 minutos...")
            return False
    
    def job_post_tweet(self):
        """Trabajo programado para publicar un tweet"""
        try:
            print(f"📝 Ejecutando trabajo programado - {datetime.now()}")
            
            # Verificar si hay tweets disponibles
            unused_count = self.bot.get_unused_tweets_count()
            if unused_count == 0:
                print("🎯 ¡Campaña completada! Todos los tweets han sido publicados.")
                self.running = False
                return
            
            success = self.bot.post_random_tweet()
            
            if success:
                print(f"✅ Tweet publicado exitosamente. Quedan {unused_count-1} tweets")
                # Programar el siguiente tweet en 15 minutos
                if unused_count-1 > 0:  # Si quedan más tweets
                    self.schedule_next_tweet()
                else:
                    print("🎯 ¡Campaña completada! Ese fue el último tweet.")
                    self.running = False
            else:
                print("⚠️ No se pudo publicar el tweet")
                # Reintentar en 5 minutos
                self.next_tweet_time = datetime.now() + timedelta(minutes=5)
                print("🔄 Reintentando en 5 minutos...")
                
        except Exception as e:
            print(f"❌ Error en trabajo programado: {e}")
    
    def job_reset_daily_counter(self):
        """Trabajo programado para resetear contador diario"""
        self.bot.reset_daily_counter()
        print("🔄 Contador diario reseteado")
    
    def setup_schedule(self):
        """Configura la programación de trabajos"""
        # Resetear contador diario a medianoche
        schedule.every().day.at("00:00").do(self.job_reset_daily_counter)
        
        print(f"⏰ Programación configurada:")
        print(f"   - Primer tweet: INMEDIATO")
        print(f"   - Siguientes tweets: cada 15 minutos")
        print(f"   - Máximo {Config.MAX_TWEETS_PER_DAY} tweets por día")
        print(f"   - Reseteo diario a las 00:00")
    
    def run(self):
        """Ejecuta el bot con programación"""
        print("🚀 Iniciando Bot de Twitter Automático")
        print("=" * 50)
        
        # Inicializar bot
        if not self.initialize_bot():
            return
        
        # Configurar programación
        self.setup_schedule()
        
        # Crear directorios necesarios
        self.create_directories()
        
        # Mostrar información de estado
        self.show_status()
        
        print("\n🎯 Bot ejecutándose... (Ctrl+C para detener)")
        
        # Bucle principal
        self.running = True
        
        while self.running:
            try:
                # Ejecutar trabajos programados
                schedule.run_pending()
                
                # Publicar primer tweet si no se ha hecho
                if not self.first_tweet_posted:
                    self.post_first_tweet()
                
                # Verificar si es hora del próximo tweet
                elif self.next_tweet_time and datetime.now() >= self.next_tweet_time:
                    self.next_tweet_time = None
                    self.job_post_tweet()
                
                time.sleep(30)  # Verificar cada 30 segundos
                
            except KeyboardInterrupt:
                break
            except Exception as e:
                print(f"❌ Error en bucle principal: {e}")
                time.sleep(5)
        
        print("\n👋 Bot detenido correctamente")
    
    def create_directories(self):
        """Crea los directorios necesarios"""
        config = Config()
        
        directories = [config.IMAGES_FOLDER, config.LOGS_FOLDER]
        
        for directory in directories:
            if not os.path.exists(directory):
                os.makedirs(directory)
                print(f"📁 Directorio creado: {directory}")
    
    def show_status(self):
        """Muestra el estado actual del bot"""
        config = Config()
        
        print(f"\n📊 Estado del Bot:")
        print(f"   - Archivo de tweets: {config.TWEETS_FILE}")
        print(f"   - Carpeta de imágenes: {config.IMAGES_FOLDER}")
        print(f"   - Carpeta de logs: {config.LOGS_FOLDER}")
        
        # Verificar archivos
        if os.path.exists(config.TWEETS_FILE):
            print(f"   ✅ Archivo de tweets encontrado")
        else:
            print(f"   ⚠️ Archivo de tweets no encontrado - se creará automáticamente")
        
        # Verificar imágenes
        if os.path.exists(config.IMAGES_FOLDER):
            images = [f for f in os.listdir(config.IMAGES_FOLDER) 
                     if f.lower().endswith(('.png', '.jpg', '.jpeg', '.gif'))]
            print(f"   📸 Imágenes disponibles: {len(images)}")
        else:
            print(f"   📸 Imágenes disponibles: 0")
        
        # Mostrar tweets no usados
        try:
            unused_count = self.bot.get_unused_tweets_count()
            print(f"   📝 Tweets pendientes: {unused_count}")
        except:
            print(f"   📝 Tweets pendientes: N/A")

def main():
    """Función principal"""
    scheduler = TwitterBotScheduler()
    scheduler.run()

if __name__ == "__main__":
    main() 