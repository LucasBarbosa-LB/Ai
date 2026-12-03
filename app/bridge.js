(function attachBridge(globalScope) {
  const VALID_MOODS = new Set([
    'idle',
    'listening',
    'thinking',
    'speaking',
    'happy',
    'surprised',
    'curious',
    'sleepy',
  ]);

  function parseMoodResponse(rawText) {
    const text = typeof rawText === 'string' ? rawText.trim() : '';
    if (!text) {
      return { mood: 'idle', speechText: '' };
    }

    let detectedMood = 'idle';
    const match = text.match(/\[mood:([a-zA-Z_-]+)\]/i);
    if (match) {
      const candidate = match[1].toLowerCase();
      if (VALID_MOODS.has(candidate)) {
        detectedMood = candidate;
      }
    }

    const speechText = text
      .replace(/\[mood:[a-zA-Z_-]+\]/gi, '')
      .replace(/\s+/g, ' ')
      .trim();

    return { mood: detectedMood, speechText };
  }

  class HardwareBridge {
    constructor() {
      this.ws = null;
      this.wsUrl = '';
      this.commandLog = [];
    }

    connect(wsUrl) {
      this.disconnect();
      if (!wsUrl) return;
      this.wsUrl = wsUrl;

      if (typeof WebSocket === 'undefined') return;
      try {
        this.ws = new WebSocket(wsUrl);
        this.ws.onopen = () => console.log('[HardwareBridge] Conectado ao ESP32:', wsUrl);
        this.ws.onerror = (err) => console.warn('[HardwareBridge] Erro WebSocket:', err);
        this.ws.onclose = () => console.log('[HardwareBridge] Conexão ESP32 encerrada');
      } catch (err) {
        console.warn('[HardwareBridge] Falha ao abrir WebSocket:', err);
      }
    }

    disconnect() {
      if (this.ws) {
        try {
          this.ws.close();
        } catch {
          // ignore close errors
        }
        this.ws = null;
      }
    }

    sendCommand(payload) {
      const entry = { ts: Date.now(), payload };
      this.commandLog.push(entry);
      if (this.commandLog.length > 50) {
        this.commandLog.shift();
      }

      if (this.ws && typeof WebSocket !== 'undefined' && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify(payload));
        return true;
      }
      return false;
    }
  }

  const exported = {
    VALID_MOODS,
    parseMoodResponse,
    HardwareBridge,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
  if (globalScope) {
    globalScope.RobotBridge = exported;
  }
})(typeof window !== 'undefined' ? window : null);
