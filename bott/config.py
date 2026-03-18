import os
from dotenv import load_dotenv

# Cargar variables de entorno
load_dotenv()

class Config:
    """Configuración del bot de Twitter"""
    
    # Credenciales de Twitter API
    API_KEY = os.getenv('API_KEY')
    API_SECRET = os.getenv('API_SECRET')
    ACCESS_TOKEN = os.getenv('ACCESS_TOKEN')
    ACCESS_TOKEN_SECRET = os.getenv('ACCESS_TOKEN_SECRET')
    BEARER_TOKEN = os.getenv('BEARER_TOKEN')
    
    # Configuración del bot
    TWEET_INTERVAL_MINUTES = int(os.getenv('TWEET_INTERVAL_MINUTES', 60))
    MAX_TWEETS_PER_DAY = int(os.getenv('MAX_TWEETS_PER_DAY', 24))
    
    # Rutas de archivos
    TWEETS_FILE = 'tweets_data.txt'
    IMAGES_FOLDER = 'images'
    LOGS_FOLDER = 'logs'
    
    @classmethod
    def validate_credentials(cls):
        """Valida que todas las credenciales estén configuradas"""
        required_vars = [
            cls.API_KEY, cls.API_SECRET, 
            cls.ACCESS_TOKEN, cls.ACCESS_TOKEN_SECRET,
            cls.BEARER_TOKEN
        ]
        
        if not all(required_vars):
            missing = []
            if not cls.API_KEY: missing.append('API_KEY')
            if not cls.API_SECRET: missing.append('API_SECRET')
            if not cls.ACCESS_TOKEN: missing.append('ACCESS_TOKEN')
            if not cls.ACCESS_TOKEN_SECRET: missing.append('ACCESS_TOKEN_SECRET')
            if not cls.BEARER_TOKEN: missing.append('BEARER_TOKEN')
            
            raise ValueError(f"Variables de entorno faltantes: {', '.join(missing)}")
        
        return True 