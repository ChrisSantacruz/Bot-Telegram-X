# Bot-Telegram-X

Repositorio principal con dos proyectos de automatización:

- `bott/`: Bot en Python para gestión/publicación de contenido en X (Twitter).
- `bottt/`: Bot en Node.js con integración de Telegram, monitoreo y panel web.

## Estructura

```text
.
├── bott/                 # Bot Python
├── bottt/                # Bot Node.js
└── both_bots_n8n.json    # Flujo/export n8n
```

## Requisitos

### Para `bott` (Python)

- Python 3.10+
- pip

### Para `bottt` (Node.js)

- Node.js 18+
- pnpm (recomendado) o npm

## Configuración

1. Clonar el repositorio.
2. Configurar variables de entorno en cada proyecto (`bott/.env` y `bottt/.env`).
3. Instalar dependencias de cada carpeta.

## Uso rápido

### 1) Bot Python (`bott`)

```bash
cd bott
pip install -r requirements.txt
python main.py
```

Scripts auxiliares:

- `tweet_manual.py`
- `tweet_manual_smart.py`

### 2) Bot Node.js (`bottt`)

Con pnpm:

```bash
cd bottt
pnpm install
pnpm start
```

Con npm:

```bash
cd bottt
npm install
npm start
```

## Archivos relevantes

- `bottt/server.js`: Punto de entrada del servidor.
- `bottt/telegramCommands.js`: Comandos para Telegram.
- `bottt/twitterManager.js`: Lógica de publicación en X.
- `bott/main.py`: Punto de entrada del bot Python.
- `bott/twitter_bot.py`: Funcionalidad principal de integración con X.

## Despliegue

- Revisa `bottt/DEPLOYMENT.md` para despliegue del proyecto Node.js.
- En `bottt/render.yaml` hay configuración para Render.

## Seguridad

- No publiques secretos ni credenciales reales en `.env`.
- Si este repo será público, rota credenciales expuestas y agrega reglas en `.gitignore` para evitar futuros riesgos.

## Estado

Proyecto en evolución con dos stacks (Python + Node.js) para automatización y monitoreo de bots.
