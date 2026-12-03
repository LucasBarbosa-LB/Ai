const test = require('node:test');
const assert = require('node:assert/strict');
const { parseMoodResponse, HardwareBridge } = require('../app/bridge.js');

test('parseMoodResponse extrai humor válido e limpa a tag da fala', () => {
  const result = parseMoodResponse('[mood:happy] Oi! Que bom falar com você.');
  assert.equal(result.mood, 'happy');
  assert.equal(result.speechText, 'Oi! Que bom falar com você.');
});

test('parseMoodResponse aceita maiúsculas e múltiplos espaços', () => {
  const result = parseMoodResponse('  [MOOD:Curious]   O que é isso aí?  ');
  assert.equal(result.mood, 'curious');
  assert.equal(result.speechText, 'O que é isso aí?');
});

test('parseMoodResponse faz fallback seguro para idle em humor desconhecido', () => {
  const result = parseMoodResponse('[mood:explosivo] Olá!');
  assert.equal(result.mood, 'idle');
  assert.equal(result.speechText, 'Olá!');
});

test('parseMoodResponse lida com texto sem tag ou vazio', () => {
  assert.deepEqual(parseMoodResponse('Texto normal'), {
    mood: 'idle',
    speechText: 'Texto normal',
  });
  assert.deepEqual(parseMoodResponse(''), {
    mood: 'idle',
    speechText: '',
  });
});

test('HardwareBridge registra comandos no log quando ESP32 não está conectado', () => {
  const bridge = new HardwareBridge();
  const sent = bridge.sendCommand({ cmd: 'mood', mood: 'happy' });
  assert.equal(sent, false);
  assert.equal(bridge.commandLog.length, 1);
  assert.deepEqual(bridge.commandLog[0].payload, { cmd: 'mood', mood: 'happy' });
});
