require('dotenv').config();
const { MongoClient } = require('mongodb');

(async () => {
  const uri = process.env.MONGODB_URI;
  console.log('Using MONGODB_URI:', uri ? uri.replace(/:.+@/, ':<hidden>@') : '(not set)');
  if (!uri) return console.log('No MONGODB_URI set');
  try {
    const client = new MongoClient(uri, { useNewUrlParser: true, useUnifiedTopology: true });
    await client.connect();
    console.log('Connected to Mongo, server info:', client.topology.s.description);
    await client.db(process.env.MONGODB_DBNAME || 'botdb').collection('test_connect').insertOne({ now: new Date() });
    console.log('Wrote test doc');
    await client.close();
  } catch (e) {
    console.error('Mongo connect error:', e && e.message ? e.message : e);
  }
})();
