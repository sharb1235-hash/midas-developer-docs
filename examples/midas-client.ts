import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, open, rename, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { x402Client } from '@x402/core/client';
import {
  decodePaymentRequiredHeader,
  decodePaymentResponseHeader,
  encodePaymentSignatureHeader,
} from '@x402/core/http';
import type { SettleResponse } from '@x402/core/types';
import { ExactEvmScheme } from '@x402/evm/exact/client';
import { isAddress, zeroAddress } from 'viem';
import { z } from 'zod';

const network = 'eip155:84532';
const usdc = '0x036cbd53842c5426634e7929541ec2318f3dcf7e';
const contractPath = '/v1/intelligence/contract';
const atomic = z.string().regex(/^[1-9][0-9]{0,6}$/);
const address = z.string().refine((value) => isAddress(value) && value.toLowerCase() !== zeroAddress);
const uuid = z.uuidv4();
const recovery = z.object({ orderId: uuid, recoveryToken: z.string().regex(/^[a-zA-Z0-9_-]{43}$/) });
const journalSchema = recovery.extend({ origin: z.string(), amount: atomic, payer: address });
const testStatus = z.object({
  mode: z.literal('staging'),
  chainId: z.literal(84532),
  payments: z.literal(true),
});
const schemaDocument = z.record(z.string(), z.unknown());
const catalogSchema = z.object({
  services: z
    .array(
      z
        .object({
          id: z.string(),
          path: z.string(),
          method: z.literal('POST'),
          network: z.string(),
          currency: z.string(),
          availability: z.string(),
          priceAtomic: atomic,
          inputSchema: schemaDocument,
          outputSchema: schemaDocument,
        })
        .passthrough(),
    )
    .max(100),
});
const terms = z.strictObject({
  scheme: z.literal('exact'),
  network: z.literal(network),
  asset: address,
  payTo: address,
  amount: atomic,
  maxTimeoutSeconds: z.number().int().min(1).max(120),
  extra: z.strictObject({
    name: z.literal('USDC'),
    version: z.literal('2'),
    assetTransferMethod: z.literal('eip3009'),
    midasOrderId: uuid,
  }),
});

type Account = ConstructorParameters<typeof ExactEvmScheme>[0];
type Journal = z.infer<typeof journalSchema>;
type Outcome =
  | { status: 'delivered'; receipt: SettleResponse; evidence: unknown }
  | { status: 'pending' | 'failed' | 'recovery_required'; httpStatus?: number };

export function exampleEnv(name: string, env: NodeJS.ProcessEnv = process.env) {
  const current = env[`BLOCKVELLUM_${name}`];
  const legacy = env[`MIDAS_${name}`];
  if (current !== undefined && legacy !== undefined && current !== legacy) {
    throw new Error(`Set one value for BLOCKVELLUM_${name} and its MIDAS alias`);
  }
  return current ?? legacy;
}

export function parseExampleOrigin(input: string | undefined) {
  if (!input || input !== input.trim() || !/^https:\/\/[a-z0-9.-]+\/?$/i.test(input)) {
    throw new Error('Set BLOCKVELLUM_ORIGIN to the authorized HTTPS origin without a path or port');
  }
  const url = new URL(input);
  const labels = url.hostname.split('.');
  if (
    labels.length < 2 ||
    !/^[a-z]/.test(labels.at(-1)!) ||
    labels.some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))
  ) {
    throw new Error('Set BLOCKVELLUM_ORIGIN to the authorized HTTPS hostname');
  }
  return url.origin;
}

async function boundedJson(response: Response): Promise<unknown> {
  const reader = response.body?.getReader();
  if (!reader) throw new Error('Expected JSON response');
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return JSON.parse(Buffer.concat(chunks).toString('utf8'));
      size += value.byteLength;
      if (size > 2 * 1024 * 1024) throw new Error('Response exceeded 2 MiB');
      chunks.push(value);
    }
  } finally {
    await reader.cancel();
  }
}

async function privatePath(directory: string, filename: string) {
  const info = await lstat(directory);
  if (!info.isDirectory() || (process.platform !== 'win32' && (info.mode & 0o077) !== 0)) {
    throw new Error('Use a private state directory with owner-only access');
  }
  return join(directory, filename);
}

async function writePrivate(path: string, value: unknown) {
  const file = await open(path, 'wx', 0o600);
  try {
    await file.writeFile(JSON.stringify(value) + '\n');
    await file.sync();
  } finally {
    await file.close();
  }
}

async function syncDirectory(directory: string) {
  if (process.platform === 'win32') return;
  const handle = await open(directory, 'r');
  try {
    await handle.sync();
  } finally {
    await handle.close();
  }
}

async function loadJournal(path: string) {
  const info = await lstat(path);
  if (!info.isFile() || info.size > 4096 || (process.platform !== 'win32' && (info.mode & 0o077) !== 0)) {
    throw new Error('Invalid private recovery journal');
  }
  const file = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const bytes = Buffer.alloc(4097);
    const { bytesRead } = await file.read(bytes, 0, bytes.length, 0);
    if (bytesRead === bytes.length) throw new Error('Recovery journal exceeded 4 KiB');
    return journalSchema.parse(JSON.parse(bytes.subarray(0, bytesRead).toString('utf8')));
  } finally {
    await file.close();
  }
}

async function storeDelivery(directory: string, journal: Journal, response: Response): Promise<Outcome> {
  const header = response.headers.get('PAYMENT-RESPONSE');
  if (!header) throw new Error('Expected a settlement receipt');
  const receipt = decodePaymentResponseHeader(header);
  if (
    receipt.success !== true ||
    receipt.network !== network ||
    receipt.amount !== journal.amount ||
    receipt.payer?.toLowerCase() !== journal.payer.toLowerCase() ||
    !/^0x[0-9a-f]{64}$/i.test(receipt.transaction)
  ) {
    throw new Error('Settlement receipt disagrees with the original quote');
  }
  const evidence = await boundedJson(response);
  const path = await privatePath(directory, 'delivery.json');
  const temporary = `${path}.${randomUUID()}.tmp`;
  try {
    await writePrivate(temporary, { receipt, evidence });
    await rename(temporary, path);
    await syncDirectory(directory);
  } catch (error) {
    await unlink(temporary).catch(() => {});
    throw error;
  }
  return { status: 'delivered', receipt, evidence };
}

export function makeBuyer(inputOrigin: string | undefined, fetcher: typeof fetch = fetch) {
  const origin = parseExampleOrigin(inputOrigin);
  const contractUrl = origin + contractPath;
  const request = (path: string, options?: RequestInit) =>
    fetcher(origin + path, {
      ...options,
      redirect: 'error',
      signal: AbortSignal.timeout(30_000),
      cache: 'no-store',
    });
  async function discover() {
    const result = await request('/v1/catalog');
    if (!result.ok) {
      await result.body?.cancel();
      throw new Error(`Catalog HTTP ${result.status}`);
    }
    return catalogSchema.parse(await boundedJson(result)).services;
  }
  async function buy(options: {
    stateDir: string;
    approvedPayTo: string;
    maxAtomic: string;
    account: Account;
  }): Promise<Outcome> {
    const budget = BigInt(atomic.parse(options.maxAtomic));
    if (budget > 1_000_000n) throw new Error('Example budget is capped at 1 Base Sepolia test USDC');
    const recipient = address.parse(options.approvedPayTo).toLowerCase();
    const payer = address.parse(options.account.address);
    const journalPath = await privatePath(options.stateDir, 'order.json');
    const exists = await lstat(journalPath).then(
      () => true,
      (error) => {
        if (error.code !== 'ENOENT') throw error;
        return false;
      },
    );
    if (exists) throw new Error('An order is already recorded. Use recover with this state directory');
    const status = await request('/v1/status');
    if (!status.ok) {
      await status.body?.cancel();
      throw new Error(`Staging status HTTP ${status.status}`);
    }
    if (!testStatus.safeParse(await boundedJson(status)).success) {
      throw new Error('This buyer requires an enabled Base Sepolia staging deployment');
    }
    const service = (await discover()).find(
      (candidate) => candidate.id === 'contract' && candidate.path === contractPath,
    );
    if (service?.availability !== 'available' || service.network !== network || service.currency !== 'USDC') {
      throw new Error('Available Base Sepolia contract snapshot required');
    }
    if (BigInt(service.priceAtomic) > budget)
      throw new Error('Catalog price exceeds the explicit test budget');
    const body = JSON.stringify({ chainId: 84532, address: usdc, depth: 'basic' });
    const headers = { 'Content-Type': 'application/json' };
    const quote = await request(contractPath, { method: 'POST', headers, body });
    if (quote.status !== 402) {
      await quote.body?.cancel();
      throw new Error(`Expected a payment quote, received HTTP ${quote.status}`);
    }
    const quoteHeader = quote.headers.get('PAYMENT-REQUIRED');
    const handle = recovery.parse(await boundedJson(quote));
    if (!quoteHeader) throw new Error('Missing x402 challenge');
    const challenge = decodePaymentRequiredHeader(quoteHeader);
    if (
      challenge.x402Version !== 2 ||
      challenge.resource?.url !== contractUrl ||
      challenge.accepts?.length !== 1
    ) {
      throw new Error('Unexpected x402 version, resource or number of offers');
    }
    const offer = terms.parse(challenge.accepts[0]);
    if (offer.asset.toLowerCase() !== usdc || offer.payTo.toLowerCase() !== recipient)
      throw new Error('Unexpected test USDC asset or recipient');
    if (BigInt(offer.amount) > budget) throw new Error('Quoted price exceeds the explicit test budget');
    if (offer.amount !== service.priceAtomic || offer.extra.midasOrderId !== handle.orderId)
      throw new Error('Quote disagrees with the catalog or order reference');
    const journal = { ...handle, origin, amount: offer.amount, payer } as const;
    // Exclusive creation covers concurrent buyer processes using the same state directory.
    await writePrivate(journalPath, journal).catch((error) => {
      if (error.code === 'EEXIST')
        throw new Error('An order is already recorded. Use recover with this state directory');
      throw error;
    });
    await syncDirectory(options.stateDir);
    const sdk = new x402Client().register(network, new ExactEvmScheme(options.account));
    const payment = await sdk.createPaymentPayload({
      x402Version: 2,
      resource: { url: contractUrl },
      accepts: [offer],
    });
    try {
      const result = await request(contractPath, {
        method: 'POST',
        body,
        headers: { ...headers, 'PAYMENT-SIGNATURE': encodePaymentSignatureHeader(payment) },
      });
      if (result.status === 200) return await storeDelivery(options.stateDir, journal, result);
      await result.body?.cancel();
      return { status: 'recovery_required', httpStatus: result.status };
    } catch {
      return { status: 'recovery_required' };
    }
  }
  async function recover(stateDir: string): Promise<Outcome> {
    const journal = await loadJournal(await privatePath(stateDir, 'order.json'));
    if (journal.origin !== origin) throw new Error('Use the original origin in the recovery journal');
    const result = await request('/v1/orders/' + journal.orderId, {
      headers: { Authorization: `Bearer ${journal.recoveryToken}` },
    });
    if (result.status === 200) return storeDelivery(stateDir, journal, result);
    await result.body?.cancel();
    if (result.status === 202) return { status: 'pending', httpStatus: 202 };
    if (result.status === 409) return { status: 'failed', httpStatus: 409 };
    return { status: 'recovery_required', httpStatus: result.status };
  }
  return { discover, buy, recover };
}
