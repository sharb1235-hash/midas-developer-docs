import { fromRlp, keccak256, toRlp } from 'viem';
import { z } from 'zod';
// Offline inclusion checking only. The caller must establish the canonical root independently.
const word = z
    .string()
    .regex(/^0x[0-9a-f]{64}$/i)
    .transform((v) => v.toLowerCase());
const account = z
    .string()
    .regex(/^0x[0-9a-f]{40}$/i)
    .transform((v) => v.toLowerCase());
const quantity = z.string().regex(/^0x(?:0|[1-9a-f][0-9a-f]{0,63})$/i);
const proofNodes = z
    .array(z
    .string()
    .min(4)
    .max(2050)
    .regex(/^0x(?:[0-9a-f]{2})+$/i)
    .transform((v) => v.toLowerCase()))
    .min(1)
    .max(65);
const supplied = z.object({
    address: account,
    nonce: quantity,
    balance: quantity,
    codeHash: word,
    storageHash: word,
    accountProof: proofNodes,
    storageProof: z
        .array(z.object({ key: z.string().regex(/^0x[0-9a-f]{1,64}$/i), value: quantity, proof: proofNodes }))
        .max(8),
});
function fail() {
    throw Error('Invalid or unsupported inclusion proof');
}
function bytes(node) {
    return typeof node === 'string' ? node : fail();
}
function integer(node) {
    const raw = bytes(node);
    if (raw.length > 66 || raw.startsWith('0x00'))
        return fail();
    return raw === '0x' ? 0n : BigInt(raw);
}
function included(root, key, nodes) {
    let next = root, used = 0, position = 0;
    const nibbles = key.slice(2);
    for (let steps = 0; steps <= 64; steps++) {
        let node;
        if (typeof next === 'string') {
            const encoded = nodes[used++];
            if (next.length !== 66 || !encoded || keccak256(encoded) !== next || (used > 1 && encoded.length < 66))
                return fail();
            node = fromRlp(encoded);
        }
        else {
            if (toRlp(next).length >= 66)
                return fail();
            node = next;
        }
        if (typeof node === 'string')
            return fail();
        if (node.length === 17) {
            if (position === nibbles.length)
                return used === nodes.length && node[16] !== '0x' ? bytes(node[16]) : fail();
            next = node[parseInt(nibbles[position++], 16)];
            continue;
        }
        if (node.length !== 2)
            return fail();
        const compact = bytes(node[0]).slice(2), flag = parseInt(compact[0] ?? '', 16);
        if (!Number.isInteger(flag) || flag > 3 || (flag % 2 === 0 && compact[1] !== '0'))
            return fail();
        const path = compact.slice(flag % 2 === 0 ? 2 : 1);
        if (!nibbles.startsWith(path, position))
            return fail();
        position += path.length;
        if (flag >= 2)
            return position === nibbles.length && used === nodes.length ? bytes(node[1]) : fail();
        if (!path.length)
            return fail();
        next = node[1];
    }
    return fail();
}
const slotWord = (value) => word.parse('0x' + value.slice(2).padStart(64, '0'));
export function verifyAccountProof(trustedRoot, expectedAddress, expectedSlots, input) {
    const root = word.parse(trustedRoot), address = account.parse(expectedAddress), candidate = supplied.parse(input);
    if (address !== candidate.address ||
        expectedSlots.length > 8 ||
        expectedSlots.length !== candidate.storageProof.length)
        return fail();
    const wanted = expectedSlots.map((v) => slotWord(z
        .string()
        .regex(/^0x[0-9a-f]{1,64}$/i)
        .parse(v)));
    if (new Set(wanted).size !== wanted.length)
        return fail();
    const values = fromRlp(included(root, keccak256(address), candidate.accountProof));
    if (typeof values === 'string' ||
        values.length !== 4 ||
        integer(values[0]) !== BigInt(candidate.nonce) ||
        integer(values[1]) !== BigInt(candidate.balance) ||
        bytes(values[2]) !== candidate.storageHash ||
        bytes(values[3]) !== candidate.codeHash)
        return fail();
    const storage = wanted.map((key) => {
        const entry = candidate.storageProof.find((p) => slotWord(p.key) === key);
        if (!entry)
            return fail();
        const value = integer(fromRlp(included(candidate.storageHash, keccak256(key), entry.proof)));
        if (value === 0n || value !== BigInt(entry.value))
            return fail();
        return { key, value: value.toString() };
    });
    return { address, codeHash: candidate.codeHash, storageHash: candidate.storageHash, storage };
}
