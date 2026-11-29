import { privateKeyToAccount } from 'viem/accounts';
import { exampleEnv, makeBuyer } from './midas-client.js';

const [command = 'discover', directory, ...extra] = process.argv.slice(2);
try {
  if (extra.length || (command === 'discover' && directory) || (command !== 'discover' && !directory)) {
    throw new Error('Usage: buyer.ts [discover | buy PRIVATE_DIRECTORY | recover PRIVATE_DIRECTORY]');
  }
  const client = makeBuyer(exampleEnv('ORIGIN'));
  if (command === 'discover') {
    for (const {
      id,
      method,
      path,
      priceAtomic,
      currency,
      network,
      availability,
    } of await client.discover()) {
      console.log(JSON.stringify({ id, method, path, priceAtomic, currency, network, availability }));
    }
  } else if (command === 'recover' || command === 'buy') {
    const outcome =
      command === 'recover'
        ? await client.recover(directory)
        : await (async () => {
            const key = exampleEnv('TEST_BUYER_KEY');
            delete process.env.BLOCKVELLUM_TEST_BUYER_KEY;
            delete process.env.MIDAS_TEST_BUYER_KEY;
            const approvedPayTo = exampleEnv('TEST_APPROVED_PAY_TO');
            const maxAtomic = exampleEnv('TEST_MAX_ATOMIC');
            if (!key?.startsWith('0x') || !/^0x[0-9a-f]{64}$/i.test(key) || !approvedPayTo || !maxAtomic) {
              throw new Error(
                'Configure the dedicated test buyer key, approved recipient and integer atomic budget',
              );
            }
            return client.buy({
              stateDir: directory,
              approvedPayTo,
              maxAtomic,
              account: privateKeyToAccount(key as `0x${string}`),
            });
          })();
    if (outcome.status === 'delivered') console.log('Delivered and saved to the private delivery.json file.');
    else {
      console.log(
        `Order status ${outcome.status}${outcome.httpStatus ? ` (HTTP ${outcome.httpStatus})` : ''}. Use the existing recovery journal.`,
      );
      process.exitCode = 1;
    }
  } else {
    throw new Error('Unknown command');
  }
} catch {
  // Error bodies, SDK internals, and journal parsing exceptions may contain private values.
  console.error(
    'BlockVellum request stopped. Check BLOCKVELLUM_ORIGIN, the command, and the private state directory. If order.json exists, recover against its original origin.',
  );
  process.exitCode = 1;
}
