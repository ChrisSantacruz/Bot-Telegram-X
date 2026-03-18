import tweepy
import os
import random
import logging
import json
import time
import hashlib
from datetime import datetime
from typing import List, Dict, Optional
from config import Config

class TwitterBot:
    """Bot de Twitter para publicar tweets automáticos con texto e imágenes"""
    
    def __init__(self):
        """Inicializa el bot de Twitter"""
        self.config = Config()
        self.api = None
        self.client = None
        self.tweets_posted_today = 0
        self.used_tweets_file = 'used_tweets.json'
        self.media_cache = {}  # Cache para media_ids
        self.setup_logging()
        self.authenticate()
    
    def setup_logging(self):
        """Configura el sistema de logging"""
        if not os.path.exists(self.config.LOGS_FOLDER):
            os.makedirs(self.config.LOGS_FOLDER)
        
        log_filename = f"{self.config.LOGS_FOLDER}/bot_{datetime.now().strftime('%Y%m%d')}.log"
        
        logging.basicConfig(
            level=logging.INFO,
            format='%(asctime)s - %(levelname)s - %(message)s',
            handlers=[
                logging.FileHandler(log_filename, encoding='utf-8'),
                logging.StreamHandler()
            ]
        )
        self.logger = logging.getLogger(__name__)
    
    def authenticate(self):
        """Autentica con la API de Twitter"""
        try:
            self.config.validate_credentials()
            
            # Configurar autenticación OAuth 1.0a
            auth = tweepy.OAuthHandler(
                self.config.API_KEY,
                self.config.API_SECRET
            )
            auth.set_access_token(
                self.config.ACCESS_TOKEN,
                self.config.ACCESS_TOKEN_SECRET
            )
            
            # Crear instancias de API
            self.api = tweepy.API(auth, wait_on_rate_limit=False)
            self.client = tweepy.Client(
                bearer_token=self.config.BEARER_TOKEN,
                consumer_key=self.config.API_KEY,
                consumer_secret=self.config.API_SECRET,
                access_token=self.config.ACCESS_TOKEN,
                access_token_secret=self.config.ACCESS_TOKEN_SECRET,
                wait_on_rate_limit=False
            )
            
            # Verificar autenticación
            user = self.api.verify_credentials()
            self.logger.info(f"Autenticación exitosa como @{user.screen_name}")
            
        except Exception as e:
            self.logger.error(f"Error de autenticación: {e}")
            raise
    
    def load_used_tweets(self) -> List[Dict]:
        """Carga la lista de tweets ya utilizados"""
        if not os.path.exists(self.used_tweets_file):
            return []
        
        try:
            with open(self.used_tweets_file, 'r', encoding='utf-8') as file:
                return json.load(file)
        except Exception as e:
            self.logger.error(f"Error al cargar tweets usados: {e}")
            return []
    
    def save_used_tweet(self, tweet_data: Dict):
        """Guarda un tweet como usado"""
        used_tweets = self.load_used_tweets()
        
        # Crear identificador único para el tweet
        tweet_id = f"{tweet_data.get('texto', '')[:50]}_{tweet_data.get('imagen', '')}"
        
        used_tweet = {
            'id': tweet_id,
            'texto': tweet_data.get('texto', ''),
            'imagen': tweet_data.get('imagen', ''),
            'timestamp': datetime.now().isoformat()
        }
        
        used_tweets.append(used_tweet)
        
        try:
            with open(self.used_tweets_file, 'w', encoding='utf-8') as file:
                json.dump(used_tweets, file, ensure_ascii=False, indent=2)
        except Exception as e:
            self.logger.error(f"Error al guardar tweet usado: {e}")
    
    def is_tweet_used(self, tweet_data: Dict) -> bool:
        """Verifica si un tweet ya fue usado"""
        used_tweets = self.load_used_tweets()
        tweet_id = f"{tweet_data.get('texto', '')[:50]}_{tweet_data.get('imagen', '')}"
        
        return any(used['id'] == tweet_id for used in used_tweets)
    
    def load_tweets_data(self) -> List[Dict]:
        """Carga los datos de tweets desde el archivo"""
        tweets_data = []
        
        if not os.path.exists(self.config.TWEETS_FILE):
            self.logger.warning(f"Archivo {self.config.TWEETS_FILE} no encontrado")
            return tweets_data
        
        try:
            with open(self.config.TWEETS_FILE, 'r', encoding='utf-8') as file:
                lines = file.readlines()
                
                current_tweet = {}
                for line in lines:
                    line = line.strip()
                    
                    if line.startswith('TEXTO:'):
                        current_tweet['texto'] = line[6:].strip()
                    elif line.startswith('IMAGEN:'):
                        current_tweet['imagen'] = line[7:].strip()
                    elif line == '---' and current_tweet:
                        tweets_data.append(current_tweet.copy())
                        current_tweet = {}
                
                # Agregar el último tweet si no termina con ---
                if current_tweet:
                    tweets_data.append(current_tweet)
                    
        except Exception as e:
            self.logger.error(f"Error al cargar tweets: {e}")
        
        return tweets_data
    
    def get_random_image(self) -> Optional[str]:
        """Obtiene una imagen aleatoria de la carpeta de imágenes"""
        if not os.path.exists(self.config.IMAGES_FOLDER):
            return None
        
        images = [f for f in os.listdir(self.config.IMAGES_FOLDER) 
                 if f.lower().endswith(('.png', '.jpg', '.jpeg', '.gif'))]
        
        if not images:
            return None
        
        return os.path.join(self.config.IMAGES_FOLDER, random.choice(images))
    
    def get_image_hash(self, image_path: str) -> str:
        """Genera un hash único para una imagen"""
        try:
            with open(image_path, 'rb') as f:
                return hashlib.md5(f.read()).hexdigest()
        except:
            return image_path
    
    def upload_media_cached(self, image_path: str) -> Optional[str]:
        """Sube una imagen a Twitter con cache para evitar subidas repetidas"""
        try:
            if not os.path.exists(image_path):
                self.logger.error(f"Imagen no encontrada: {image_path}")
                return None
            
            # Generar hash de la imagen
            image_hash = self.get_image_hash(image_path)
            
            # Verificar si ya está en cache
            if image_hash in self.media_cache:
                self.logger.info(f"Usando imagen desde cache: {image_path}")
                return self.media_cache[image_hash]
            
            # Subir imagen
            media = self.api.media_upload(image_path)
            media_id = media.media_id
            
            # Guardar en cache
            self.media_cache[image_hash] = media_id
            self.logger.info(f"Imagen subida y cacheada exitosamente: {image_path}")
            return media_id
            
        except tweepy.TooManyRequests:
            self.logger.warning("Rate limit en upload de imagen. Esperando...")
            time.sleep(60)  # Esperar 1 minuto
            return None
        except Exception as e:
            self.logger.error(f"Error al subir imagen: {e}")
            return None
    
    def post_tweet_optimized(self, text: str, image_path: Optional[str] = None) -> bool:
        """Publica un tweet optimizado para evitar rate limits"""
        try:
            if self.tweets_posted_today >= self.config.MAX_TWEETS_PER_DAY:
                self.logger.warning("Límite diario de tweets alcanzado")
                return False
            
            media_ids = []
            
            if image_path:
                media_id = self.upload_media_cached(image_path)
                if media_id:
                    media_ids = [media_id]
                else:
                    # Si no se pudo subir la imagen, publicar solo texto
                    self.logger.warning("No se pudo subir imagen, publicando solo texto")
            
            # Intentar publicar tweet con reintentos
            max_retries = 3
            for attempt in range(max_retries):
                try:
                    if media_ids:
                        response = self.client.create_tweet(text=text, media_ids=media_ids)
                    else:
                        response = self.client.create_tweet(text=text)
                    
                    if response.data:
                        self.tweets_posted_today += 1
                        self.logger.info(f"Tweet publicado exitosamente: {text[:50]}...")
                        return True
                        
                except tweepy.TooManyRequests:
                    wait_time = (attempt + 1) * 30  # 30, 60, 90 segundos
                    self.logger.warning(f"Rate limit en tweet. Esperando {wait_time} segundos... (intento {attempt + 1}/{max_retries})")
                    time.sleep(wait_time)
                    continue
                except tweepy.Forbidden as e:
                    self.logger.error(f"Error de permisos: {e}")
                    return False
                except tweepy.Unauthorized as e:
                    self.logger.error(f"Error de autenticación: {e}")
                    return False
                except Exception as e:
                    self.logger.error(f"Error al publicar tweet (intento {attempt + 1}): {e}")
                    if attempt < max_retries - 1:
                        time.sleep(10)  # Esperar 10 segundos antes del siguiente intento
                    
            return False
            
        except Exception as e:
            self.logger.error(f"Error general al publicar tweet: {e}")
            return False
    
    def post_tweet(self, text: str, image_path: Optional[str] = None) -> bool:
        """Wrapper para compatibilidad - usa la versión optimizada"""
        return self.post_tweet_optimized(text, image_path)
    
    def post_random_tweet(self) -> bool:
        """Publica un tweet aleatorio de los datos cargados, evitando repeticiones"""
        tweets_data = self.load_tweets_data()
        
        if not tweets_data:
            self.logger.warning("No hay tweets disponibles para publicar")
            return False
        
        # Filtrar tweets no usados
        unused_tweets = [tweet for tweet in tweets_data if not self.is_tweet_used(tweet)]
        
        if not unused_tweets:
            self.logger.warning("Todos los tweets ya fueron utilizados")
            return False
        
        # Seleccionar tweet aleatorio de los no usados
        tweet_data = random.choice(unused_tweets)
        text = tweet_data.get('texto', '')
        image_path = tweet_data.get('imagen', '')
        
        # Si no hay imagen específica, usar una aleatoria
        if not image_path:
            image_path = self.get_random_image()
        elif not os.path.exists(image_path):
            # Si la imagen especificada no existe, usar una aleatoria
            self.logger.warning(f"Imagen especificada no encontrada: {image_path}")
            image_path = self.get_random_image()
        
        # Intentar publicar el tweet
        success = self.post_tweet(text, image_path)
        
        if success:
            # Marcar como usado si se publicó exitosamente
            self.save_used_tweet(tweet_data)
            self.logger.info(f"Tweet marcado como usado. Quedan {len(unused_tweets)-1} tweets sin usar")
        
        return success
    
    def reset_daily_counter(self):
        """Resetea el contador diario de tweets"""
        self.tweets_posted_today = 0
        self.logger.info("Contador diario de tweets reseteado")
    
    def get_unused_tweets_count(self) -> int:
        """Retorna el número de tweets que aún no han sido usados"""
        tweets_data = self.load_tweets_data()
        unused_tweets = [tweet for tweet in tweets_data if not self.is_tweet_used(tweet)]
        return len(unused_tweets) 