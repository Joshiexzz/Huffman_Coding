// Run with: node tests.js
const assert = require("node:assert")
const {
  MinHeap,
  buildFrequencyMap,
  buildHuffmanTree,
  generateHuffmanCodes,
  compressFile,
  decompressFile,
} = require("./huffman.js")

const toBytes = (text) => new TextEncoder().encode(text)
let passed = 0

function test(name, run) {
  run()
  passed++
  console.log("ok   " + name)
}

function checkRoundTrip(bytes, fileName = "file.bin") {
  const result = decompressFile(compressFile(bytes, fileName))
  assert.deepStrictEqual(result.bytes, bytes)
  assert.strictEqual(result.fileName, fileName)
}

// A small random generator with a fixed start, so every run is the same
function randomBytes(length) {
  let seed = 12345
  return Uint8Array.from({ length }, () => {
    seed = (seed * 1103515245 + 12345) % 2147483648
    return seed >> 16
  })
}

test("the heap gives nodes back from smallest to largest", () => {
  const heap = new MinHeap()
  for (const freq of [5, 3, 8, 1, 9, 2, 3]) heap.insert({ freq })
  const order = []
  while (heap.size() > 0) order.push(heap.extractMin().freq)
  assert.deepStrictEqual(order, [1, 2, 3, 3, 5, 8, 9])
})

test("banana needs 9 bits", () => {
  const freqMap = buildFrequencyMap("banana")
  const codes = generateHuffmanCodes(buildHuffmanTree(freqMap))
  let bits = 0
  for (const [char, freq] of freqMap) bits += freq * codes.get(char).length
  assert.strictEqual(bits, 9)
})

test("no code is the start of another code", () => {
  const codes = [...generateHuffmanCodes(buildHuffmanTree(buildFrequencyMap("the quick brown fox"))).values()]
  for (const a of codes) {
    for (const b of codes) assert.ok(a === b || !b.startsWith(a))
  }
})

test("an empty file comes back", () => checkRoundTrip(new Uint8Array(0)))
test("a file with 1 byte comes back", () => checkRoundTrip(toBytes("a")))
test("a file with one repeated letter comes back", () => checkRoundTrip(toBytes("aaaaaaaaa")))
test("English text comes back", () => checkRoundTrip(toBytes("Hello, world!\r\n".repeat(50)), "hello.txt"))
test("Nepali text and a Nepali file name come back", () =>
  checkRoundTrip(toBytes("नेपालको राजधानी काठमाडौं हो। ".repeat(20)), "नेपाली नमुना.txt"))
test("a file with every possible byte comes back", () => checkRoundTrip(randomBytes(50000), "photo.jpg"))

test("very long codes work", () => {
  // Fibonacci frequencies give the deepest possible tree
  const bytes = []
  let [a, b] = [1, 1]
  for (let symbol = 0; symbol < 22; symbol++) {
    for (let i = 0; i < a; i++) bytes.push(symbol)
    ;[a, b] = [b, a + b]
  }
  checkRoundTrip(Uint8Array.from(bytes))
})

test("a changed or cut file is reported as damaged", () => {
  const good = compressFile(toBytes("some text to protect ".repeat(20)), "a.txt")
  for (let i = 4; i < good.length - 1; i++) {
    if (i >= 8 && i < 15) continue // the file name isn't part of the checksum
    const bad = good.slice()
    bad[i] ^= 16
    assert.throws(() => decompressFile(bad), /damaged/, "byte " + i)
  }
  for (let length = 4; length < good.length; length++) {
    assert.throws(() => decompressFile(good.slice(0, length)), /damaged/)
  }
})

test("other files are refused", () => {
  assert.throws(() => decompressFile(toBytes("just a normal text file")), /isn't a .huff file/)
  assert.throws(() => decompressFile(new Uint8Array(0)), /isn't a .huff file/)
})

test("a file from the first version still opens", () => {
  // "abab" with codes a = 0 and b = 1, padded with 4 zeros
  const table = toBytes('{"a":"0","b":"1"}')
  const old = Uint8Array.from([table.length, 0, 0, 0, 4, ...table, 0b01010000])
  const result = decompressFile(old, "notes.huff")
  assert.strictEqual(new TextDecoder().decode(result.bytes), "abab")
  assert.strictEqual(result.fileName, "notes.txt")
})

console.log(`\nAll ${passed} tests passed.`)
