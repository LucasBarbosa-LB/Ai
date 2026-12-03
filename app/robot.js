(function startRobot() {
  const { parseMoodResponse, HardwareBridge } = window.RobotBridge;

  const canvas = document.getElementById('face-canvas');
  const subtitleEl = document.getElementById('subtitle');
  const statusTextEl = document.getElementById('status-text');
  const llamaDotEl = document.getElementById('llama-dot');

  const btnMic = document.getElementById('btn-mic');
  const textForm = document.getElementById('text-form');
  const textInput = document.getElementById('text-input');
  const btnFullscreen = document.getElementById('btn-fullscreen');
  const btnSettings = document.getElementById('btn-settings');
  const btnCloseSettings = document.getElementById('btn-close-settings');
  const settingsDrawer = document.getElementById('settings-drawer');

  const cfgName = document.getElementById('cfg-name');
  const cfgTts = document.getElementById('cfg-tts');
  const cfgVoice = document.getElementById('cfg-voice');
  const cfgSubtitle = document.getElementById('cfg-subtitle');
  const cfgEsp32 = document.getElementById('cfg-esp32');

  const STORAGE_KEY = 'looi_local_settings_v1';
  const settings = loadSettings();
  applySettingsToInputs();

  const bridge = new HardwareBridge();
  if (settings.esp32Url) {
    bridge.connect(settings.esp32Url);
  }

  const face = new window.LooiFace(canvas, () => {
    bridge.sendCommand({ cmd: 'mood', mood: 'happy' });
  });

  const history = [];
  let isBusy = false;
  let recognition = null;
  let isListening = false;

  let currentAudio = null;
  let currentAudioUrl = null;

  function loadSettings() {
    const defaults = {
      name: 'Looi',
      tts: true,
      voice: 'pt-BR-FranciscaNeural',
      subtitle: true,
      esp32Url: '',
    };
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      return { ...defaults, ...saved };
    } catch {
      return defaults;
    }
  }

  function saveSettings() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  }

  function applySettingsToInputs() {
    cfgName.value = settings.name;
    cfgTts.checked = settings.tts;
    cfgVoice.value = settings.voice || 'pt-BR-FranciscaNeural';
    cfgSubtitle.checked = settings.subtitle;
    cfgEsp32.value = settings.esp32Url;
  }

  function buildSystemPrompt() {
    return [
      `Você é ${settings.name}, um robô companheiro de mesa simpático, curioso e bem-humorado.`,
      'Responda sempre em português do Brasil, de forma curta e natural para ser falada em voz alta (máximo 2 ou 3 frases).',
      'Comece TODA resposta com exatamente uma tag de humor entre colchetes dentre: [mood:idle], [mood:happy], [mood:curious], [mood:surprised], [mood:thinking], [mood:sleepy].',
      'Exemplo: [mood:happy] Oi! Que bom falar com você hoje.',
    ].join(' ');
  }

  function setStatus(text) {
    statusTextEl.textContent = text;
  }

  function showSubtitle(text) {
    if (!settings.subtitle || !text) {
      subtitleEl.classList.add('hidden');
      return;
    }
    subtitleEl.textContent = text;
    subtitleEl.classList.remove('hidden');
  }

  function stopCurrentSpeech() {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (currentAudio) {
      currentAudio.pause();
      currentAudio = null;
    }
    if (currentAudioUrl) {
      URL.revokeObjectURL(currentAudioUrl);
      currentAudioUrl = null;
    }
  }

  function speakWithAndroid(text, moodAfter) {
    if (!('speechSynthesis' in window) || !text) {
      face.setMood(moodAfter, 3500);
      setStatus('Pronto');
      return;
    }

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'pt-BR';
    utterance.rate = 1.02;
    utterance.pitch = 1.05;

    utterance.onstart = () => {
      face.setMood('speaking');
      setStatus('Falando');
    };

    const finish = () => {
      face.setMood(moodAfter, 3000);
      setStatus('Pronto');
    };
    utterance.onend = finish;
    utterance.onerror = finish;

    window.speechSynthesis.speak(utterance);
  }

  async function speakText(text, moodAfter) {
    if (!settings.tts || !text) {
      face.setMood(moodAfter, 3500);
      setStatus('Pronto');
      return;
    }

    stopCurrentSpeech();

    if (settings.voice === 'android') {
      speakWithAndroid(text, moodAfter);
      return;
    }

    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, voice: settings.voice }),
      });

      if (!res.ok) {
        throw new Error(`TTS HTTP ${res.status}`);
      }

      const blob = await res.blob();
      currentAudioUrl = URL.createObjectURL(blob);
      const audio = new Audio(currentAudioUrl);
      currentAudio = audio;

      const finish = () => {
        if (currentAudioUrl) {
          URL.revokeObjectURL(currentAudioUrl);
          currentAudioUrl = null;
        }
        currentAudio = null;
        face.setMood(moodAfter, 3000);
        setStatus('Pronto');
      };

      audio.onplay = () => {
        face.setMood('speaking');
        setStatus('Falando');
      };
      audio.onended = finish;
      audio.onerror = () => {
        finish();
        speakWithAndroid(text, moodAfter);
      };

      await audio.play();
    } catch (err) {
      console.warn('Fallback para voz Android:', err.message);
      speakWithAndroid(text, moodAfter);
    }
  }

  async function sendUserMessage(userText) {
    const clean = userText.trim();
    if (!clean || isBusy) return;

    isBusy = true;
    face.setMood('thinking');
    setStatus('Pensando...');
    showSubtitle(`Você: ${clean}`);

    history.push({ role: 'user', content: clean });
    if (history.length > 16) {
      history.splice(0, history.length - 16);
    }

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [{ role: 'system', content: buildSystemPrompt() }, ...history],
          temperature: 0.7,
          max_tokens: 180,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || `Erro HTTP ${response.status}`);
      }

      const rawReply = data?.choices?.[0]?.message?.content || '';
      const { mood, speechText } = parseMoodResponse(rawReply);

      history.push({ role: 'assistant', content: rawReply });
      bridge.sendCommand({ cmd: 'mood', mood });
      showSubtitle(speechText || rawReply);
      speakText(speechText || 'Hmm, não entendi direito.', mood);
    } catch (err) {
      console.error(err);
      face.setMood('surprised', 2500);
      setStatus('Erro no llama.cpp');
      showSubtitle(`Sem conexão com a IA (${err.message})`);
    } finally {
      isBusy = false;
    }
  }

  async function checkHealth() {
    try {
      const res = await fetch('/api/health');
      const data = await res.json();
      if (data.llamaReachable) {
        llamaDotEl.className = 'dot dot-on';
      } else {
        llamaDotEl.className = 'dot dot-off';
      }
    } catch {
      llamaDotEl.className = 'dot dot-off';
    }
  }

  function setupSpeechRecognition() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      btnMic.title = 'Reconhecimento de voz indisponível neste navegador';
      return;
    }

    recognition = new SpeechRec();
    recognition.lang = 'pt-BR';
    recognition.interimResults = false;
    recognition.continuous = false;

    recognition.onstart = () => {
      isListening = true;
      btnMic.classList.add('active');
      face.setMood('listening');
      setStatus('Ouvindo...');
    };

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        sendUserMessage(transcript);
      }
    };

    recognition.onerror = (event) => {
      console.warn('SpeechRecognition error:', event.error);
      isListening = false;
      btnMic.classList.remove('active');
      if (event.error === 'not-allowed') {
        showSubtitle('Microfone bloqueado: libere a flag do Chrome ou use o campo de texto.');
      }
      face.setMood('idle');
      setStatus('Pronto');
    };

    recognition.onend = () => {
      isListening = false;
      btnMic.classList.remove('active');
      if (!isBusy) {
        setStatus('Pronto');
      }
    };
  }

  btnMic.addEventListener('click', () => {
    if (!recognition) {
      showSubtitle('Voz indisponível aqui. Use o campo de texto abaixo.');
      return;
    }
    if (isListening) {
      recognition.stop();
      return;
    }
    stopCurrentSpeech();
    recognition.start();
  });

  textForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = textInput.value;
    textInput.value = '';
    sendUserMessage(val);
  });

  btnFullscreen.addEventListener('click', () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  });

  btnSettings.addEventListener('click', () => settingsDrawer.classList.remove('hidden'));
  btnCloseSettings.addEventListener('click', () => settingsDrawer.classList.add('hidden'));

  cfgName.addEventListener('input', () => {
    settings.name = cfgName.value.trim() || 'Looi';
    saveSettings();
  });
  cfgTts.addEventListener('change', () => {
    settings.tts = cfgTts.checked;
    saveSettings();
  });
  cfgVoice.addEventListener('change', () => {
    settings.voice = cfgVoice.value;
    saveSettings();
  });
  cfgSubtitle.addEventListener('change', () => {
    settings.subtitle = cfgSubtitle.checked;
    saveSettings();
    if (!settings.subtitle) subtitleEl.classList.add('hidden');
  });
  cfgEsp32.addEventListener('change', () => {
    settings.esp32Url = cfgEsp32.value.trim();
    saveSettings();
    if (settings.esp32Url) {
      bridge.connect(settings.esp32Url);
    } else {
      bridge.disconnect();
    }
  });

  document.querySelectorAll('[data-mood]').forEach((btn) => {
    btn.addEventListener('click', () => {
      face.setMood(btn.dataset.mood, 3000);
    });
  });

  setupSpeechRecognition();
  checkHealth();
  setInterval(checkHealth, 8000);
})();
