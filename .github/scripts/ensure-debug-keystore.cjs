const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

// Deterministic seed for internal CI debug signing (never for Play Store release)
const SEED = 'com.scangudang.wms::fasco-sanwira-debug-keystore-v1';

function createDeterministicRng(label) {
  let counter = 0;
  let pool = Buffer.alloc(0);
  let offset = 0;

  return function nextBytes(n) {
    const out = Buffer.alloc(n);
    let written = 0;
    while (written < n) {
      if (offset >= pool.length) {
        pool = crypto
          .createHash('sha512')
          .update(`${SEED}:${label}:${counter++}`)
          .digest();
        offset = 0;
      }
      const take = Math.min(n - written, pool.length - offset);
      pool.copy(out, written, offset, offset + take);
      written += take;
      offset += take;
    }
    return out;
  };
}

function modPow(base, exp, mod) {
  let result = 1n;
  let b = base % mod;
  let e = exp;
  while (e > 0n) {
    if (e & 1n) result = (result * b) % mod;
    e >>= 1n;
    b = (b * b) % mod;
  }
  return result;
}

function modInverse(a, m) {
  let m0 = m;
  let x0 = 0n;
  let x1 = 1n;
  let aa = a % m;
  if (m === 1n) return 0n;
  while (aa > 1n) {
    const q = aa / m;
    let t = m;
    m = aa % m;
    aa = t;
    t = x0;
    x0 = x1 - q * x0;
    x1 = t;
  }
  if (x1 < 0n) x1 += m0;
  return x1;
}

const SMALL_PRIMES = [
  3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n, 41n, 43n, 47n, 53n,
  59n, 61n, 67n, 71n, 73n, 79n, 83n, 89n, 97n, 101n, 103n, 107n, 109n, 113n,
  127n, 131n, 137n, 139n, 149n, 151n, 157n, 163n, 167n, 173n, 179n, 181n,
  191n, 193n, 197n, 199n, 211n, 223n, 227n, 229n, 233n, 239n, 241n, 251n,
];

function isProbablePrime(n, nextBytes) {
  if (n < 2n || (n & 1n) === 0n) return false;
  for (const sp of SMALL_PRIMES) {
    if (n === sp) return true;
    if (n % sp === 0n) return false;
  }
  let d = n - 1n;
  let s = 0;
  while ((d & 1n) === 0n) {
    d >>= 1n;
    s++;
  }
  const bitLen = n.toString(2).length;
  const byteLen = Math.ceil(bitLen / 8);

  for (let round = 0; round < 16; round++) {
    let a = 0n;
    while (a < 2n || a >= n - 1n) {
      a = BigInt('0x' + nextBytes(byteLen).toString('hex')) % (n - 3n) + 2n;
    }
    let x = modPow(a, d, n);
    if (x === 1n || x === n - 1n) continue;
    let passed = false;
    for (let r = 1; r < s; r++) {
      x = (x * x) % n;
      if (x === n - 1n) {
        passed = true;
        break;
      }
    }
    if (!passed) return false;
  }
  return true;
}

function generateDeterministicPrime(bits, label) {
  const nextBytes = createDeterministicRng(label);
  const byteLen = bits / 8;
  const buf = nextBytes(byteLen);
  buf[0] |= 0xc0; // ensure top two bits set so p*q has full 2048 bits
  buf[byteLen - 1] |= 0x01; // ensure odd
  let candidate = BigInt('0x' + buf.toString('hex'));
  const e = 65537n;

  while (true) {
    if ((candidate - 1n) % e !== 0n && isProbablePrime(candidate, nextBytes)) {
      return candidate;
    }
    candidate += 2n;
  }
}

// Minimal DER encoder helpers
function derLen(len) {
  if (len < 0x80) return Buffer.from([len]);
  const bytes = [];
  let n = len;
  while (n > 0) {
    bytes.unshift(n & 0xff);
    n >>= 8;
  }
  return Buffer.from([0x80 | bytes.length, ...bytes]);
}

function derTag(tag, content) {
  const buf = Buffer.isBuffer(content) ? content : Buffer.concat(content);
  return Buffer.concat([Buffer.from([tag]), derLen(buf.length), buf]);
}

function bigIntToSignedDerInt(n) {
  let hex = n.toString(16);
  if (hex.length % 2 !== 0) hex = '0' + hex;
  let buf = Buffer.from(hex, 'hex');
  if (buf[0] & 0x80) {
    buf = Buffer.concat([Buffer.from([0x00]), buf]);
  }
  return derTag(0x02, buf);
}

function derOid(bytes) {
  return derTag(0x06, Buffer.from(bytes));
}

function derSeq(items) {
  return derTag(0x30, items);
}

function derSet(items) {
  return derTag(0x31, items);
}

function derBitString(buf) {
  return derTag(0x03, Buffer.concat([Buffer.from([0x00]), buf]));
}

function buildDeterministicRsaKeyDer() {
  const p = generateDeterministicPrime(1024, 'prime-p');
  const q = generateDeterministicPrime(1024, 'prime-q');
  const [p1, q1] = p > q ? [p, q] : [q, p];
  const n = p1 * q1;
  const e = 65537n;
  const phi = (p1 - 1n) * (q1 - 1n);
  const d = modInverse(e, phi);
  const dP = d % (p1 - 1n);
  const dQ = d % (q1 - 1n);
  const qInv = modInverse(q1, p1);

  const rsaPkcs1 = derSeq([
    bigIntToSignedDerInt(0n),
    bigIntToSignedDerInt(n),
    bigIntToSignedDerInt(e),
    bigIntToSignedDerInt(d),
    bigIntToSignedDerInt(p1),
    bigIntToSignedDerInt(q1),
    bigIntToSignedDerInt(dP),
    bigIntToSignedDerInt(dQ),
    bigIntToSignedDerInt(qInv),
  ]);

  const rsaAlgId = derSeq([
    derOid([0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01]), // rsaEncryption
    Buffer.from([0x05, 0x00]), // NULL
  ]);

  const pkcs8Der = derSeq([
    bigIntToSignedDerInt(0n),
    rsaAlgId,
    derTag(0x04, rsaPkcs1),
  ]);

  const spkiDer = derSeq([
    rsaAlgId,
    derBitString(derSeq([bigIntToSignedDerInt(n), bigIntToSignedDerInt(e)])),
  ]);

  return { pkcs8Der, spkiDer };
}

function buildSelfSignedCertDer(pkcs8Der, spkiDer) {
  const privateKey = crypto.createPrivateKey({ key: pkcs8Der, format: 'der', type: 'pkcs8' });
  const sha256WithRsaAlgId = derSeq([
    derOid([0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x0b]), // sha256WithRSAEncryption
    Buffer.from([0x05, 0x00]),
  ]);

  const rdn = (oidBytes, value) =>
    derSet([
      derSeq([
        derOid(oidBytes),
        derTag(0x13, Buffer.from(value, 'ascii')), // PrintableString
      ]),
    ]);

  const subject = derSeq([
    rdn([0x55, 0x04, 0x03], 'Android Debug'), // CN
    rdn([0x55, 0x04, 0x0a], 'Android'),       // O
    rdn([0x55, 0x04, 0x06], 'US'),            // C
  ]);

  const validity = derSeq([
    derTag(0x17, Buffer.from('260101000000Z', 'ascii')), // UTCTime 2026-01-01
    derTag(0x18, Buffer.from('20560101000000Z', 'ascii')), // GeneralizedTime 2056-01-01
  ]);

  const serial = bigIntToSignedDerInt(0x1a2b3c4d5e6f7788n);

  const tbs = derSeq([
    derTag(0xa0, bigIntToSignedDerInt(2n)), // v3
    serial,
    sha256WithRsaAlgId,
    subject,
    validity,
    subject,
    spkiDer,
  ]);

  // RSA PKCS#1 v1.5 signature is 100% deterministic
  const signature = crypto.sign('sha256', tbs, privateKey);

  return derSeq([
    tbs,
    sha256WithRsaAlgId,
    derBitString(signature),
  ]);
}

function toPem(der, label) {
  const b64 = der.toString('base64').match(/.{1,64}/g).join('\n');
  return `-----BEGIN ${label}-----\n${b64}\n-----END ${label}-----\n`;
}

function installDebugKeystore() {
  const targets = [];
  const homeDir = process.env.HOME || os.homedir();
  const defaultAndroidDir = path.join(homeDir, '.android');
  targets.push(path.join(defaultAndroidDir, 'debug.keystore'));

  if (process.env.ANDROID_USER_HOME && process.env.ANDROID_USER_HOME !== defaultAndroidDir) {
    targets.push(path.join(process.env.ANDROID_USER_HOME, 'debug.keystore'));
  }

  // Optional CLI override for testing
  if (process.argv[2]) {
    targets.length = 0;
    targets.push(process.argv[2]);
  }

  let sourceKeystoreBuffer;

  if (process.env.ANDROID_KEYSTORE_BASE64 && process.env.ANDROID_KEYSTORE_BASE64.trim()) {
    sourceKeystoreBuffer = Buffer.from(process.env.ANDROID_KEYSTORE_BASE64.trim(), 'base64');
    console.log('Using ANDROID_KEYSTORE_BASE64 from environment.');
  } else {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sg-ks-'));
    const keyPath = path.join(tmpDir, 'key.pem');
    const certPath = path.join(tmpDir, 'cert.pem');
    const outPath = path.join(tmpDir, 'debug.keystore');

    try {
      const { pkcs8Der, spkiDer } = buildDeterministicRsaKeyDer();
      const certDer = buildSelfSignedCertDer(pkcs8Der, spkiDer);

      fs.writeFileSync(keyPath, toPem(pkcs8Der, 'PRIVATE KEY'), { mode: 0o600 });
      fs.writeFileSync(certPath, toPem(certDer, 'CERTIFICATE'), { mode: 0o644 });

      execFileSync(
        'openssl',
        [
          'pkcs12',
          '-export',
          '-in', certPath,
          '-inkey', keyPath,
          '-name', 'androiddebugkey',
          '-passout', 'pass:android',
          '-out', outPath,
        ],
        { stdio: 'inherit' }
      );

      sourceKeystoreBuffer = fs.readFileSync(outPath);
      const certFingerprint = crypto.createHash('sha256').update(certDer).digest('hex');
      console.log(`Generated deterministic debug keystore (SHA-256: ${certFingerprint})`);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }

  for (const target of targets) {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, sourceKeystoreBuffer, { mode: 0o644 });
    console.log(`Installed debug keystore at ${target}`);
  }
}

installDebugKeystore();
