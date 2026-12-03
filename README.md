# Looi Local Robot

Robô companheiro de mesa estilo Looi com servidor web Node.js, interface em `app/`, proxy para `llama.cpp` local e síntese de voz neural via `msedge-tts`.

## Estrutura

- `server.js` — Servidor HTTP Node.js (`/api/health`, `/api/chat`, `/api/tts` e arquivos estáticos)
- `app/` — Interface web e lógica de rosto/ponte de hardware
- `tests/` — Testes automatizados com `node --test`
- `Dockerfile` e `compose.yaml` — Infraestrutura para execução em container Docker

## Variáveis de Ambiente

Copie `.env.example` para `.env` e ajuste conforme necessário:

```bash
cp .env.example .env
```

| Variável | Padrão | Descrição |
| --- | --- | --- |
| `PORT` | `3000` | Porta HTTP exposta pela aplicação |
| `HOST` | `0.0.0.0` | Endereço de bind do servidor |
| `LLAMA_URL` | `http://192.168.1.18:8085` | URL do servidor `llama.cpp` (use `http://host.docker.internal:8085` se rodar no mesmo host do Docker) |

## Executando com Docker Compose

```bash
docker compose up -d --build
```

Verifique o status de saúde:

```bash
curl http://localhost:3000/api/health
```

Para parar os containers:

```bash
docker compose down
```

## Executando Localmente (Node.js 24+)

```bash
npm install
npm start
```

Rodar os testes:

```bash
npm test
```
