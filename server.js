// server.js — с поддержкой чатов и сообщений
const http = require('http');
const fs = require('fs');
const WebSocket = require('ws');

// Файл для хранения чатов и сообщений
const DATA_FILE = './data.json';

// Структура: { chats: { id: { name, type }, ... }, messages: { chatId: [msg, ...] } }
let data = {
  chats: {
    'chat-1': { name: 'Алиса', type: 'personal' },
    'chat-2': { name: 'Разработка', type: 'group' },
    'chat-3': { name: 'Новости РФ', type: 'channel' }
  },
  messages: {}
};

// Загружаем из файла
try {
  const rawData = fs.readFileSync(DATA_FILE, 'utf8');
  data = JSON.parse(rawData);
} catch (err) {
  console.log('📁 Нет файла data.json, создаём новый');
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf8');
}

// Храним OTP-коды
const otpCodes = new Map();

// HTTP-сервер
const server = http.createServer((req, res) => {
  // API: Отправка кода
  if (req.url === '/api/send-otp' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { phone } = JSON.parse(body);
        const code = Math.floor(1000 + Math.random() * 9000).toString();
        otpCodes.set(phone, code);
        console.log(`🔐 Код для ${phone}: ${code}`);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true }));
      } catch (e) {
        res.writeHead(400).end('Bad request');
      }
    });
    return;
  }

  // API: Проверка кода
  if (req.url === '/api/verify-otp' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { phone, code } = JSON.parse(body);
        if (otpCodes.get(phone) === code) {
          otpCodes.delete(phone);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true }));
        } else {
          res.writeHead(401).end('Invalid code');
        }
      } catch (e) {
        res.writeHead(400).end('Bad request');
      }
    });
    return;
  }

  // API: Получить чаты
  if (req.url === '/api/chats' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(data.chats));
    return;
  }

  // API: Получить сообщения чата
  if (req.url.startsWith('/api/messages/') && req.method === 'GET') {
    const chatId = req.url.split('/')[3];
    const messages = data.messages[chatId] || [];
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(messages));
    return;
  }

  // Отдаём index.html
  fs.readFile('./index.html', (err, data) => {
    if (err) {
      res.writeHead(500).end('File not found');
    } else {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(data);
    }
  });
});

// WebSocket
const wss = new WebSocket.Server({ server });

wss.on('connection', (ws) => {
  ws.on('message', (message) => {
    try {
      const msg = JSON.parse(message);
      const { chatId, sender, text, type } = msg;

      // Создаём массив сообщений для чата
      if (!data.messages[chatId]) {
        data.messages[chatId] = [];
      }

      const newMsg = {
        sender,
        text,
        type: type || 'text',
        time: new Date().toISOString()
      };

      data.messages[chatId].push(newMsg);

      // Сохраняем в файл
      fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf8');

      // Рассылаем всем
      wss.clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN) {
          client.send(JSON.stringify({
            type: 'new-message',
            chatId,
            message: newMsg
          }));
        }
      });
    } catch (e) {
      console.error('Ошибка:', e);
    }
  });
});

// Запуск
const PORT = 3000;
server.listen(PORT, () => {
  console.log(`\n🚀 Сервер запущен на http://localhost:${PORT}`);
  console.log(`📌 Открой в браузере: http://localhost:3000`);
});