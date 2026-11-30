// Run real photos through Board Bolo's board reader and print what it read.
// Usage: node scripts/try-photos.js <folder> [count=10] [lang=hi] [destination]
// Example: node scripts/try-photos.js datasets/kollam 20 hi ernakulam
// The server must be running (npm start) with GEMINI_API_KEY set.
const fs = require('fs');
const path = require('path');

const [folder, count = '10', lang = 'hi', dest = null] = process.argv.slice(2);
const BASE = process.env.BB_URL || 'http://localhost:3000';
if (!folder) {
  console.log('Usage: node scripts/try-photos.js <folder> [count] [lang] [destination]');
  process.exit(1);
}

async function post(p, body) {
  const res = await fetch(BASE + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || res.status);
  return data;
}

(async () => {
  const files = fs.readdirSync(folder).filter((f) => /\.(jpe?g|png)$/i.test(f)).slice(0, Number(count));
  const tally = {};
  for (const f of files) {
    const image = fs.readFileSync(path.join(folder, f)).toString('base64');
    const t0 = Date.now();
    try {
      const reading = await post('/api/read-board', { image, lang });
      const r = await post('/api/check-bus', { reading, destination_id: dest, lang });
      tally[r.verdict] = (tally[r.verdict] || 0) + 1;
      console.log(`${f}  [${r.verdict} ${r.confidence}% ${Date.now() - t0}ms]`);
      console.log(`   read: ${(reading.board_text || '').replace(/\s+/g, ' ').slice(0, 80)}`);
      console.log(`   says: ${r.say}`);
    } catch (e) {
      tally.ERROR = (tally.ERROR || 0) + 1;
      console.log(`${f}  [ERROR] ${e.message}`);
    }
  }
  console.log('\nSummary:', tally);
})();
