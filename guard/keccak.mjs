// Ethereum Keccak-256. The state starts at zero and contains 25 little-endian 64-bit lanes.
// Algorithm and lane layout: https://keccak.team/keccak_specs_summary.html
const offsets = [
  0, 1, 62, 28, 27, 36, 44, 6, 55, 20, 3, 10, 43, 25, 39, 41, 45, 15, 21, 8, 18, 2, 61, 56, 14,
];
const mask = (1n << 64n) - 1n;
const rotate = (lane, amount) => ((lane << BigInt(amount)) | (lane >> BigInt(64 - amount))) & mask;
const constants = [];
let register = 1;
for (let round = 0; round < 24; round++) {
  let constant = 0n;
  for (let j = 0; j < 7; j++) {
    if (register & 1) constant ^= 1n << BigInt((1 << j) - 1);
    register = ((register << 1) ^ (register & 128 ? 0x71 : 0)) & 255;
  }
  constants.push(constant);
}
function permute(state) {
  const columns = Array(5);
  const moved = Array(25);
  for (const constant of constants) {
    for (let x = 0; x < 5; x++)
      columns[x] = state[x] ^ state[x + 5] ^ state[x + 10] ^ state[x + 15] ^ state[x + 20];
    for (let x = 0; x < 5; x++) {
      const correction = columns[(x + 4) % 5] ^ rotate(columns[(x + 1) % 5], 1);
      for (let y = 0; y < 5; y++) {
        const position = x + 5 * y;
        moved[y + 5 * ((2 * x + 3 * y) % 5)] = rotate(state[position] ^ correction, offsets[position]);
      }
    }
    for (let y = 0; y < 5; y++) {
      for (let x = 0; x < 5; x++) {
        state[x + 5 * y] = moved[x + 5 * y] ^ (~moved[((x + 1) % 5) + 5 * y] & moved[((x + 2) % 5) + 5 * y]);
      }
    }
    state[0] ^= constant;
  }
}
export function keccak256(hex) {
  if (typeof hex !== 'string' || hex.length > 262146 || !/^0x(?:[0-9a-fA-F]{2})*$/.test(hex))
    throw Error('Invalid or oversized bytecode');
  const bytes = Buffer.from(hex.slice(2), 'hex');
  const rate = 136;
  const padded = Buffer.alloc(Math.ceil((bytes.length + 1) / rate) * rate);
  bytes.copy(padded);
  padded[bytes.length] = 0x01;
  padded[padded.length - 1] |= 0x80;
  const state = Array(25).fill(0n);
  for (let i = 0; i < padded.length; i += rate) {
    for (let lane = 0; lane < rate / 8; lane++) state[lane] ^= padded.readBigUInt64LE(i + 8 * lane);
    permute(state);
  }
  const output = Buffer.alloc(32);
  for (let i = 0; i < 4; i++) output.writeBigUInt64LE(state[i], 8 * i);
  return '0x' + output.toString('hex');
}
