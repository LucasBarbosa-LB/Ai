<div align="center">

# 🤖 Looi Local Robot

**Robô companheiro de mesa estilo Looi rodando localmente com `llama.cpp`, voz neural `pt-BR` e interface PWA.**

[![CI](https://github.com/LucasBarbosa-LB/Ai/actions/workflows/ci.yml/badge.svg)](https://github.com/LucasBarbosa-LB/Ai/actions/workflows/ci.yml)
![Node.js](https://img.shields.io/badge/Node.js-24%2B-339933?logo=node.js&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Ready-2496ED?logo=docker&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-Mobile%20Ready-5A0FC8?logo=pwa&logoColor=white)

</div>

---

## ✨ Visão Geral

O **Looi Local Robot** transforma um smartphone (como um Realme 10) ou navegador em um robô de mesa expressivo. A interface exibe um rosto animado em `<canvas>`, conversa com um modelo de linguagem local via **`llama.cpp`**, fala as respostas usando síntese neural (**`msedge-tts`**) e oferece uma ponte WebSocket pronta para integração com hardware (**ESP32**).

```mermaid
flowchart LR
    U["📱 Smartphone / Browser (PWA)"] <-->|HTTP / WebSocket| S["🟢 server.js (Node.js :3000)"]
    S -->|POST /v1/chat/completions| L["🧠 llama.cpp (LLAMA_URL)"]
    S -->|WSS / MP3| T["🔊 Microsoft Edge TTS"]
    U -.->|WebSocket opcional| E["🔌 ESP32 (HardwareBridge)"]
```

---

## 🚀 Funcionalidades

- **Rosto Animado em Canvas (`app/face.js`)**: 8 estados emocionais controlados automaticamente por tags `[mood:...]` na resposta do modelo (`idle`, `listening`, `thinking`, `speaking`, `happy`, `surprised`, `curious`, `sleepy`).
- **Chat com LLM Local (`POST /api/chat`)**: Proxy para qualquer servidor compatível com a API OpenAI do `llama.cpp`.
- **Voz Neural em Português (`POST /api/tts`)**:
  - `pt-BR-FranciscaNeural` (padrão)
  - `pt-BR-AntonioNeural`
  - `pt-BR-ThalitaMultilingualNeural`
  - Fallback offline no navegador (`android`)
- **Entrada por Voz e Texto**: Botão de microfone, campo de texto, legendas na tela e modo tela cheia (PWA).
- **Ponte de Hardware (`app/bridge.js`)**: Cliente WebSocket configurável pela interface para enviar comandos de humor/movimento a um ESP32.

---

## 🐳 Executando com Docker (Recomendado)

### 1. Configure o ambiente

```bash
cp .env.example .env
```

Edite o `.env` apontando `LLAMA_URL` para o seu servidor `llama.cpp` (use `http://host.docker.internal:8085` se ele estiver rodando na mesma máquina que o Docker):

```env
PORT=3000
HOST=0.0.0.0
LLAMA_URL=http://192.168.1.18:8085
```

### 2. Suba o container

```bash
docker compose up -d --build
```

### 3. Verifique a saúde da aplicação

```bash
curl http://localhost:3000/api/health
```

Para parar e remover o container:

```bash
docker compose down
```

---

## 💻 Executando Localmente (Node.js 24+)

```bash
# Instalar dependências
npm install

# Iniciar o servidor
npm start
```

Acesse **`http://localhost:3000`** no navegador (ou pelo IP da máquina na rede local para abrir no celular).

---

## ⚙️ Variáveis de Ambiente

| Variável | Padrão | Descrição |
| :--- | :--- | :--- |
| `PORT` | `3000` | Porta HTTP exposta pela aplicação |
| `HOST` | `0.0.0.0` | Endereço de bind do servidor |
| `LLAMA_URL` | `http://192.168.1.18:8085` | URL base do servidor `llama.cpp` |

---

## 🔌 Endpoints da API

| Método | Rota | Descrição |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Retorna status do servidor e conectividade com o `llama.cpp` |
| `POST` | `/api/chat` | Faz proxy de `messages` para `${LLAMA_URL}/v1/chat/completions` |
| `POST` | `/api/tts` | Sintetiza áudio `audio/mpeg` a partir de `text` e `voice` |

---

## 📁 Estrutura do Projeto

```text
.
├── app/                   # Frontend PWA (HTML, CSS, Canvas, Bridge, Robot)
│   ├── bridge.js          # Parser de [mood:...] e ponte WebSocket ESP32
│   ├── face.js            # Renderização e animações faciais em Canvas
│   ├── index.html         # Interface principal e gaveta de configurações
│   ├── manifest.json      # Manifesto PWA
│   ├── robot.js           # Orquestração de fala, microfone e chat
│   └── style.css          # Estilos da interface
├── tests/                 # Testes automatizados (node --test)
├── .github/workflows/     # Pipeline CI (testes + build Docker)
├── server.js              # Servidor HTTP Node.js e proxy llama.cpp / TTS
├── Dockerfile             # Imagem de produção (node:24-slim)
├── compose.yaml           # Orquestração Docker Compose
└── .env.example           # Modelo de variáveis de ambiente
```

---

## 🧪 Testes

Execute a suíte de testes unitários e de integração com:

```bash
npm test
```
