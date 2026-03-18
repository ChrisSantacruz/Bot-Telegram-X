const fs = require('fs');
const path = require('path');

const logsDir = path.join(__dirname, 'logs');
if (!fs.existsSync(logsDir)) fs.mkdirSync(logsDir, { recursive: true });
const telegramLog = path.join(logsDir, 'telegram.log');

const originalLog = console.log;
console.log = function(...args) {
  try {
    const line = `[LOG] ${new Date().toISOString()} - ${args.map(a => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ')}\n`;
    fs.appendFileSync(telegramLog, line);
  } catch (e) {
    // ignore logging errors
  }
  originalLog.apply(console, args);
}

const originalErr = console.error;
console.error = function(...args) {
  try {
    const line = `[ERROR] ${new Date().toISOString()} - ${args.map(a => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ')}\n`;
    fs.appendFileSync(telegramLog, line);
  } catch (e) {}
  originalErr.apply(console, args);
}

module.exports = {};
