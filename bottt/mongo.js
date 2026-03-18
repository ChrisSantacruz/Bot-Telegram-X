const { MongoClient } = require('mongodb');
const uri = process.env.MONGODB_URI || null;
let client = null;
let db = null;

async function connect() {
  if (!uri) {
    console.log('⚠️ MONGODB_URI not set — MongoDB features disabled');
    return null;
  }
  if (client && db) return db;
  client = new MongoClient(uri, { useNewUrlParser: true, useUnifiedTopology: true });
  await client.connect();
  db = client.db(process.env.MONGODB_DBNAME || 'botdb');
  console.log('✅ Connected to MongoDB');
  return db;
}

async function getCollection(name) {
  const database = await connect();
  if (!database) return null;
  return database.collection(name);
}

// Increment command count (per chatId + command)
async function incrementCommandCount(chatId, command) {
  try {
    const col = await getCollection('command_counts');
    if (!col) return null;
    const now = new Date();
    await col.updateOne(
      { chatId: String(chatId), command },
      { $inc: { count: 1 }, $set: { lastRun: now } },
      { upsert: true }
    );
    return true;
  } catch (e) {
    console.error('Mongo incrementCommandCount error:', e.message);
    return null;
  }
}

// Get command info
async function getCommandInfo(chatId, command) {
  try {
    const col = await getCollection('command_counts');
    if (!col) return null;
    return await col.findOne({ chatId: String(chatId), command });
  } catch (e) {
    console.error('Mongo getCommandInfo error:', e.message);
    return null;
  }
}

// Set selected chat id
async function setSelectedChat(chatId) {
  try {
    const col = await getCollection('settings');
    if (!col) return null;
    await col.updateOne({ key: 'selectedChat' }, { $set: { value: String(chatId) } }, { upsert: true });
    return true;
  } catch (e) {
    console.error('Mongo setSelectedChat error:', e.message);
    return null;
  }
}

async function getSelectedChat() {
  try {
    const col = await getCollection('settings');
    if (!col) return null;
    const doc = await col.findOne({ key: 'selectedChat' });
    return doc ? doc.value : null;
  } catch (e) {
    console.error('Mongo getSelectedChat error:', e.message);
    return null;
  }
}

module.exports = {
  connect,
  incrementCommandCount,
  getCommandInfo,
  setSelectedChat,
  getSelectedChat,
  // Purchases
  insertPurchase,
  getPurchases,
};

async function insertPurchase(purchase) {
  try {
    const col = await getCollection('purchases');
    if (!col) return null;
    purchase.createdAt = new Date();
    await col.insertOne(purchase);
    return true;
  } catch (e) {
    console.error('Mongo insertPurchase error:', e.message);
    return null;
  }
}

async function getPurchases(filter = {}, limit = 50) {
  try {
    const col = await getCollection('purchases');
    if (!col) return [];
    return await col.find(filter).sort({ createdAt: -1 }).limit(limit).toArray();
  } catch (e) {
    console.error('Mongo getPurchases error:', e.message);
    return [];
  }
}
