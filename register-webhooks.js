const { isSmsGateConfigured } = require('./src/config');
const { listWebhooks, registerWebhook } = require('./src/clients/smsGateway');

const rawUrl = process.argv[2] || '';
const baseUrl = rawUrl.replace(/\/+$/, '');

if (!baseUrl || !baseUrl.startsWith('https://')) {
  console.error('Usage: node register-webhooks.js https://YOUR-NGROK-URL');
  process.exit(1);
}

if (!isSmsGateConfigured()) {
  console.error('Error: SMSGATE_USER and SMSGATE_PASS must be set in .env');
  process.exit(1);
}

const desiredWebhooks = [
  { event: 'sms:received', url: `${baseUrl}/reply` },
  { event: 'sms:sent', url: `${baseUrl}/status` },
  { event: 'sms:delivered', url: `${baseUrl}/status` },
  { event: 'sms:failed', url: `${baseUrl}/status` },
];

async function main() {
  const existing = await listWebhooks();

  for (const hook of desiredWebhooks) {
    const alreadyExists = existing.some((e) => e.event === hook.event && e.url === hook.url);
    if (alreadyExists) {
      console.log(`[skip] ${hook.event} -> ${hook.url} (already registered)`);
      continue;
    }

    const created = await registerWebhook(hook);
    console.log(`[ok]   ${hook.event} -> ${hook.url} (id: ${created?.id || '-'})`);
  }

  console.log('\nDone! Wait ~1 minute for webhooks to sync to your phone.');
}

main().catch((err) => {
  console.error(`[error] ${err.message}`);
  process.exit(1);
});
