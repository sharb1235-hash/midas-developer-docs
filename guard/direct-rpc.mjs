import { addressPattern, check, digest, hashPattern, readJson } from './io.mjs';
import { keccak256 } from './keccak.mjs';

const slots = {
  implementationAddress: [
    'implementationSlot',
    '0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc',
  ],
  adminAddress: ['adminSlot', '0xb53127684a568b3173ae13b9f8a6016e243e63b6e8ee1178d6a717850b5d6103'],
};
function quantity(value) {
  check(typeof value === 'string' && /^0x(?:0|[1-9a-f][0-9a-f]{0,12})$/i.test(value), 'Invalid RPC quantity');
  const n = Number(BigInt(value));
  check(Number.isSafeInteger(n), 'Unsupported RPC quantity');
  return n;
}
function wordAddress(value) {
  check(typeof value === 'string' && /^0x0{24}[0-9a-fA-F]{40}$/.test(value), 'Invalid ABI address word');
  return '0x' + value.slice(-40).toLowerCase();
}
export function directReader(signal) {
  let endpoint;
  try {
    endpoint = new URL(process.env.BLOCKVELLUM_RPC_URL ?? '');
  } catch {}
  check(
    endpoint?.protocol === 'https:' && !endpoint.username && !endpoint.password && !endpoint.hash,
    'Set BLOCKVELLUM_RPC_URL to an authorized HTTPS provider',
  );
  let count = 0;
  async function call(method, params) {
    check(++count <= 96 && !signal.aborted, 'Direct RPC quota or deadline reached');
    const id = count;
    try {
      const response = await fetch(endpoint.href, {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.any([signal, AbortSignal.timeout(7000)]),
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
      });
      check(response.ok && response.body, 'RPC HTTP error');
      const body = await readJson(response.body);
      check(
        body?.jsonrpc === '2.0' &&
          body.id === id &&
          Object.hasOwn(body, 'result') &&
          !Object.hasOwn(body, 'error'),
        'RPC returned no result',
      );
      return body.result;
    } catch {
      throw Error('Direct RPC read unavailable');
    }
  }
  return async (address, block, fields) => {
    check(addressPattern.test(address), 'Expected a Base address');
    const createdAt = new Date().toISOString();
    check(quantity(await call('eth_chainId', [])) === 8453, 'RPC chain identity differs');
    const ref = block === undefined ? 'finalized' : '0x' + block.toString(16);
    const header = await call('eth_getBlockByNumber', [ref, false]);
    const n = quantity(header?.number);
    check(
      (block === undefined || n === block) &&
        typeof header.hash === 'string' &&
        hashPattern.test(header.hash),
      'RPC returned another block',
    );
    const anchor = {
      number: n,
      hash: header.hash.toLowerCase(),
      timestamp: new Date(quantity(header.timestamp) * 1000).toISOString(),
      finality: block === undefined ? 'finalized' : 'canonical-at-read',
    };
    const pin = { blockHash: anchor.hash, requireCanonical: true };
    const evidence = [];
    function add(method, subject, value) {
      const fact = {
        sourceId: 'developer-base-rpc',
        chainId: 8453,
        method,
        blockNumber: n,
        blockHash: anchor.hash,
        finality: anchor.finality,
        address: subject,
        txHash: null,
        value,
      };
      evidence.push({ ...fact, id: digest(fact), retrievedAt: new Date().toISOString() });
    }
    async function codeAt(subject) {
      const bytes = await call('eth_getCode', [subject, pin]);
      const value =
        bytes === '0x'
          ? { codeExists: false, codeHash: null }
          : { codeExists: true, codeHash: keccak256(bytes) };
      add('eth_getCode', subject, value);
      return value;
    }
    const result = {
      address,
      block: anchor,
      ...(await codeAt(address)),
      fields: {},
      unavailableFields: [],
      heuristics: [],
    };
    if (result.codeExists) {
      for (const [key, [name, slot]] of Object.entries(slots)) {
        if (
          !fields.includes(key) &&
          !(key === 'implementationAddress' && fields.includes('implementationCodeHash'))
        )
          continue;
        try {
          const word = wordAddress(await call('eth_getStorageAt', [address, slot, pin]));
          const observed = word === '0x' + '0'.repeat(40) ? null : word;
          result.fields[name] = observed;
          add('eth_getStorageAt', address, { field: name, observed });
        } catch {
          result.unavailableFields.push(name);
        }
      }
      if (fields.includes('implementationCodeHash') && result.fields.implementationSlot) {
        try {
          result.fields.implementationCodeHash = (await codeAt(result.fields.implementationSlot)).codeHash;
        } catch {
          result.unavailableFields.push('implementationCodeHash');
        }
      }
      if (fields.includes('ownerAddress')) {
        try {
          const observed = wordAddress(
            await call('eth_call', [{ to: address, data: '0x8da5cb5b', gas: '0x186a0' }, pin]),
          );
          result.fields.owner = observed;
          add('eth_call', address, { field: 'owner', observed });
        } catch {
          result.unavailableFields.push('owner');
        }
      }
    }
    const confirm = await call('eth_getBlockByNumber', ['0x' + n.toString(16), false]);
    check(
      quantity(confirm?.number) === n && confirm.hash?.toLowerCase() === anchor.hash,
      'RPC canonical header changed',
    );
    const payload = {
      serviceId: 'contract',
      serviceVersion: '1.0.0',
      status: result.unavailableFields.length ? 'partial' : 'ok',
      createdAt,
      observedAt: new Date().toISOString(),
      methodology: 'guard-direct-rpc/1.0.0',
      normalizedInput: { chainId: 8453, address, block: block ?? 'finalized', depth: 'standard' },
      result,
      evidence,
      limitations: [
        'Single-provider Base RPC observation. The endpoint and runtime credentials are excluded.',
      ],
    };
    return { ...payload, resultDigest: digest(payload) };
  };
}
