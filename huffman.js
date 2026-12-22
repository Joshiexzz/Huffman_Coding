// Huffman coding, written from scratch.
// This file holds only the algorithm and the .huff file format.
// Everything that touches the web page is in app.js.

// ---------------------------------------------------------------------------
// 1. The algorithm
// A "symbol" is a byte (0 to 255) when we compress files, and a character when
// we explain the method on the "See how it works" tab. The steps are the same.
// ---------------------------------------------------------------------------

// Count how often each symbol appears
function buildFrequencyMap(symbols) {
  const freqMap = new Map()
  for (const symbol of symbols) {
    freqMap.set(symbol, (freqMap.get(symbol) || 0) + 1)
  }
  return freqMap
}

// A min heap keeps the node with the lowest frequency at the top.
// insert and extractMin both take O(log n) time.
class MinHeap {
  constructor() {
    this.heap = []
  }

  insert(node) {
    this.heap.push(node)
    this.heapifyUp()
  }

  extractMin() {
    if (this.heap.length === 0) return null
    const minNode = this.heap[0]
    const lastNode = this.heap.pop()
    if (this.heap.length > 0) {
      this.heap[0] = lastNode
      this.heapifyDown()
    }
    return minNode
  }

  heapifyUp() {
    let index = this.heap.length - 1
    while (index > 0) {
      const parentIndex = Math.floor((index - 1) / 2)
      if (this.heap[index].freq >= this.heap[parentIndex].freq) break
      ;[this.heap[index], this.heap[parentIndex]] = [this.heap[parentIndex], this.heap[index]]
      index = parentIndex
    }
  }

  heapifyDown() {
    let index = 0
    const length = this.heap.length
    while (index < length) {
      const leftChild = 2 * index + 1
      const rightChild = 2 * index + 2
      let smallest = index

      if (leftChild < length && this.heap[leftChild].freq < this.heap[smallest].freq) {
        smallest = leftChild
      }
      if (rightChild < length && this.heap[rightChild].freq < this.heap[smallest].freq) {
        smallest = rightChild
      }

      if (smallest === index) break
      ;[this.heap[index], this.heap[smallest]] = [this.heap[smallest], this.heap[index]]
      index = smallest
    }
  }

  size() {
    return this.heap.length
  }
}

// A leaf holds a symbol. An inner node has symbol null and two children.
class HuffmanNode {
  constructor(symbol, freq, left = null, right = null) {
    this.symbol = symbol
    this.freq = freq
    this.left = left
    this.right = right
  }
}

// Join the two rarest nodes again and again until one node, the root, is left.
// If a "merges" array is passed in, every joined node is added to it in order,
// so the page can replay the steps.
function buildHuffmanTree(freqMap, merges = []) {
  const minHeap = new MinHeap()
  for (const [symbol, freq] of freqMap) {
    minHeap.insert(new HuffmanNode(symbol, freq))
  }

  while (minHeap.size() > 1) {
    const left = minHeap.extractMin()
    const right = minHeap.extractMin()
    const merged = new HuffmanNode(null, left.freq + right.freq, left, right)
    merges.push(merged)
    minHeap.insert(merged)
  }

  return minHeap.extractMin()
}

// Walk the tree: going left adds a 0 and going right adds a 1
function generateHuffmanCodes(node, prefix = "", codes = new Map()) {
  if (!node) return codes
  if (node.symbol !== null) {
    // With only one distinct symbol the root is also the leaf, so its prefix
    // is empty. Give it the code "0".
    codes.set(node.symbol, prefix || "0")
    return codes
  }
  generateHuffmanCodes(node.left, prefix + "0", codes)
  generateHuffmanCodes(node.right, prefix + "1", codes)
  return codes
}

// Replace every byte with its code and pack the bits, 8 at a time, into bytes
function huffmanEncode(bytes, freqMap, codes) {
  let totalBits = 0
  for (const [symbol, freq] of freqMap) {
    totalBits += freq * codes.get(symbol).length
  }
  const encoded = new Uint8Array(Math.ceil(totalBits / 8))

  // Turn "0110" into [0, 1, 1, 0] once per symbol, which is faster to loop over
  const codeBits = []
  for (const [symbol, code] of codes) {
    codeBits[symbol] = Array.from(code, Number)
  }

  let currentByte = 0
  let bitsInByte = 0
  let position = 0
  for (let i = 0; i < bytes.length; i++) {
    const bits = codeBits[bytes[i]]
    for (let j = 0; j < bits.length; j++) {
      currentByte = (currentByte << 1) | bits[j]
      bitsInByte++
      if (bitsInByte === 8) {
        encoded[position++] = currentByte
        currentByte = 0
        bitsInByte = 0
      }
    }
  }
  // Fill the last byte with zeros
  if (bitsInByte > 0) {
    encoded[position] = currentByte << (8 - bitsInByte)
  }
  return encoded
}

// Read the bits one by one and walk down the tree. Reaching a leaf gives one
// byte, then the walk starts again at the root. We stop after "length" bytes,
// so the zeros that fill the last byte are ignored.
function huffmanDecode(encoded, root, length) {
  // Every symbol uses at least 1 bit. Checking this first also stops a damaged
  // file from asking for a huge amount of memory.
  if (length > encoded.length * 8) throw new Error(DAMAGED)
  const decoded = new Uint8Array(length)
  if (length === 0) return decoded
  if (root.symbol !== null) return decoded.fill(root.symbol)

  let node = root
  let position = 0
  for (let i = 0; i < encoded.length; i++) {
    for (let bit = 7; bit >= 0; bit--) {
      node = (encoded[i] >> bit) & 1 ? node.right : node.left
      if (node.symbol !== null) {
        decoded[position++] = node.symbol
        if (position === length) return decoded
        node = root
      }
    }
  }
  throw new Error(DAMAGED)
}

// ---------------------------------------------------------------------------
// 2. The .huff file format
//
//   4 bytes   the letters HUF2, so we can recognise our own files
//   4 bytes   checksum of the original file
//   2 bytes   length of the file name in bytes
//   ...       the file name in UTF-8
//   2 bytes   number of distinct bytes (0 to 256)
//   5 bytes   for each one: the byte (1) and its frequency (4)
//   ...       the encoded bits
//
// The codes are not stored. The decoder builds the same tree again from the
// frequencies. This works because the same input always gives the same tree.
// ---------------------------------------------------------------------------

const MAGIC = "HUF2"
const DAMAGED = "This file is damaged or incomplete, so the original can't be restored."
const NOT_HUFF = "This isn't a .huff file made by this tool."

// CRC-32, the same checksum that ZIP uses. If even one bit of the file changes,
// the checksum changes too, so we can warn about damage.
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) {
    n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1
  }
  return n >>> 0
})

function checksum(bytes) {
  let crc = 0xffffffff
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 255] ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

// Turn a file (its bytes and its name) into the bytes of a .huff file
function compressFile(bytes, fileName) {
  // Sort by byte value so the encoder and the decoder fill the heap in the same order
  const freqMap = new Map([...buildFrequencyMap(bytes)].sort((a, b) => a[0] - b[0]))
  const codes = generateHuffmanCodes(buildHuffmanTree(freqMap))
  const encoded = huffmanEncode(bytes, freqMap, codes)
  const name = new TextEncoder().encode(fileName)

  const headerSize = 4 + 4 + 2 + name.length + 2 + freqMap.size * 5
  const output = new Uint8Array(headerSize + encoded.length)
  const view = new DataView(output.buffer)

  output.set(new TextEncoder().encode(MAGIC), 0)
  view.setUint32(4, checksum(bytes))
  view.setUint16(8, name.length)
  output.set(name, 10)
  let position = 10 + name.length
  view.setUint16(position, freqMap.size)
  position += 2
  for (const [byte, freq] of freqMap) {
    view.setUint8(position, byte)
    view.setUint32(position + 1, freq)
    position += 5
  }
  output.set(encoded, position)
  return output
}

// Turn the bytes of a .huff file back into the original file.
// huffName is only needed for old files, which don't store the original name.
function decompressFile(data, huffName = "decoded.huff") {
  const magic = new TextDecoder().decode(data.subarray(0, 4))
  if (magic !== MAGIC) return decompressOldFile(data, huffName)

  let fileName, bytes, storedChecksum
  try {
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
    storedChecksum = view.getUint32(4)
    const nameLength = view.getUint16(8)
    fileName = new TextDecoder().decode(data.subarray(10, 10 + nameLength))
    let position = 10 + nameLength
    const symbolCount = view.getUint16(position)
    position += 2

    const freqMap = new Map()
    let originalSize = 0
    for (let i = 0; i < symbolCount; i++) {
      const freq = view.getUint32(position + 1)
      freqMap.set(view.getUint8(position), freq)
      originalSize += freq
      position += 5
    }
    bytes = huffmanDecode(data.subarray(position), buildHuffmanTree(freqMap), originalSize)
  } catch (error) {
    throw new Error(DAMAGED)
  }
  if (checksum(bytes) !== storedChecksum) throw new Error(DAMAGED)
  return { bytes, fileName }
}

// Files from the first version of this project stored the codes as JSON:
// 4 bytes table length, 1 byte padding, the JSON table, then the encoded bits.
function decompressOldFile(data, huffName) {
  let codes
  let tableLength
  try {
    tableLength = new DataView(data.buffer, data.byteOffset, data.byteLength).getUint32(0, true)
    codes = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(data.subarray(5, 5 + tableLength)))
  } catch (error) {
    throw new Error(NOT_HUFF)
  }
  const isTable =
    codes !== null &&
    typeof codes === "object" &&
    Object.values(codes).every((code) => typeof code === "string" && /^[01]+$/.test(code))
  if (!isTable) throw new Error(NOT_HUFF)

  const characters = new Map(Object.entries(codes).map(([char, code]) => [code, char]))
  const encoded = data.subarray(5 + tableLength)
  const totalBits = encoded.length * 8 - data[4]
  const decoded = []
  let currentCode = ""
  for (let i = 0; i < totalBits; i++) {
    currentCode += (encoded[i >> 3] >> (7 - (i & 7))) & 1
    if (characters.has(currentCode)) {
      decoded.push(characters.get(currentCode))
      currentCode = ""
    }
  }
  if (currentCode !== "") throw new Error(DAMAGED)
  return {
    bytes: new TextEncoder().encode(decoded.join("")),
    fileName: huffName.replace(/\.huff$/i, "") + ".txt",
  }
}

// Lets tests.js load this file with Node.js. Browsers skip it.
if (typeof module !== "undefined") {
  module.exports = {
    MinHeap,
    buildFrequencyMap,
    buildHuffmanTree,
    generateHuffmanCodes,
    compressFile,
    decompressFile,
  }
}
