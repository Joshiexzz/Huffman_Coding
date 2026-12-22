// Everything that touches the web page. The algorithm itself is in huffman.js.

const MAX_FILE_SIZE = 200 * 1024 * 1024

// Create an element with some text and an optional class
function createElement(tag, text, className = "") {
  const element = document.createElement(tag)
  element.textContent = text
  if (className) element.className = className
  return element
}

function formatBytes(count) {
  return `${count.toLocaleString("en-US")} ${count === 1 ? "byte" : "bytes"}`
}

// ---------------------------------------------------------------------------
// Tabs
// ---------------------------------------------------------------------------

const tabButtons = document.querySelectorAll(".tabs button")

function showPanel(id) {
  for (const panel of document.querySelectorAll(".panel")) {
    panel.hidden = panel.id !== id
  }
  for (const button of tabButtons) {
    button.setAttribute("aria-pressed", button.dataset.panel === id)
  }
}

for (const button of tabButtons) {
  button.addEventListener("click", () => showPanel(button.dataset.panel))
}

// ---------------------------------------------------------------------------
// Compress a file, and open a .huff file
// ---------------------------------------------------------------------------

let currentUrl = null

// A button that saves the bytes as a file on the user's computer
function createDownloadButton(bytes, fileName, text) {
  if (currentUrl) URL.revokeObjectURL(currentUrl) // free the memory of the last result
  currentUrl = URL.createObjectURL(new Blob([bytes], { type: "application/octet-stream" }))
  const link = createElement("a", text, "button")
  link.href = currentUrl
  link.download = fileName
  return link
}

function showCompressed(result, file, original) {
  const compressed = compressFile(original, file.name)
  const saved = (1 - compressed.length / original.length) * 100
  const headline =
    compressed.length < original.length ? `${saved.toFixed(1)}% smaller` : "This file didn't get smaller"
  result.append(
    createElement("p", headline, "headline"),
    createElement("p", `${file.name}: ${formatBytes(original.length)} before, ${formatBytes(compressed.length)} after`),
    createDownloadButton(compressed, file.name + ".huff", "Download the .huff file")
  )
}

function showOpened(result, file, data) {
  const { bytes, fileName } = decompressFile(data, file.name)
  result.append(
    createElement("p", "Your file is back", "headline"),
    createElement("p", `${fileName}: ${formatBytes(bytes.length)}`),
    createDownloadButton(bytes, fileName, "Download the original file")
  )
}

// Connect one panel: read the chosen or dropped file, then call showResult
function setUpFilePanel(panelId, showResult) {
  const panel = document.getElementById(panelId)
  const input = panel.querySelector("input")
  const dropZone = panel.querySelector(".drop-zone")
  const loader = panel.querySelector(".loader")
  const result = panel.querySelector(".result")

  async function handleFile(file) {
    if (!file || input.disabled) return
    result.replaceChildren()
    if (file.size > MAX_FILE_SIZE) {
      result.append(createElement("p", "This file is larger than 200 MB, which is too much for a browser page."))
      return
    }
    input.disabled = true
    loader.hidden = false
    try {
      const data = new Uint8Array(await file.arrayBuffer())
      // Wait a moment so the browser can draw the loader before the heavy work
      await new Promise((resolve) => setTimeout(resolve, 30))
      showResult(result, file, data)
    } catch (error) {
      // Our own errors have a clear message. Anything else is a reading problem.
      const known = error.message === DAMAGED || error.message === NOT_HUFF
      result.replaceChildren(createElement("p", known ? error.message : "This file couldn't be read. Please try again."))
    }
    loader.hidden = true
    input.disabled = false
  }

  input.addEventListener("change", () => {
    handleFile(input.files[0])
    input.value = "" // so the same file can be chosen again
  })
  dropZone.addEventListener("dragover", () => dropZone.classList.add("dragging"))
  dropZone.addEventListener("dragleave", () => dropZone.classList.remove("dragging"))
  dropZone.addEventListener("drop", (event) => {
    dropZone.classList.remove("dragging")
    handleFile(event.dataTransfer.files[0])
  })
}

// Without this, a file dropped on the page would replace the page
for (const eventName of ["dragover", "drop"]) {
  document.addEventListener(eventName, (event) => event.preventDefault())
}

setUpFilePanel("compress", showCompressed)
setUpFilePanel("open", showOpened)

// ---------------------------------------------------------------------------
// See how it works
// ---------------------------------------------------------------------------

const learnText = document.getElementById("learnText")
const treeBox = document.getElementById("tree")

let root = null // the finished tree
let merges = [] // the joined nodes, in the order they were made
let step = 0 // how many joins are shown right now

// Spaces and line breaks are invisible, so show a name for them instead.
// Vowel signs such as ा need a circle to sit on.
function characterLabel(char) {
  const names = { " ": "space", "\n": "line", "\r": "return", "\t": "tab" }
  if (names[char]) return names[char]
  return /\p{M}/u.test(char) ? "◌" + char : char
}

// What to call a node in the step text: a character, or a joined node's count
function nodeLabel(node) {
  return node.symbol === null ? `the joined node (${node.freq})` : `"${characterLabel(node.symbol)}" (${node.freq})`
}

function updateLearnPanel() {
  const text = learnText.value
  document.getElementById("learnResult").hidden = text === ""
  if (text === "") return

  const freqMap = buildFrequencyMap(text)
  merges = []
  root = buildHuffmanTree(freqMap, merges)
  const codes = generateHuffmanCodes(root)
  placeNodes(root)
  showCodes(text, freqMap, codes)
  showStep(merges.length)
}

function showCodes(text, freqMap, codes) {
  const rows = []
  let totalBits = 0
  const mostCommonFirst = [...freqMap].sort((a, b) => b[1] - a[1])
  for (const [char, freq] of mostCommonFirst) {
    const code = codes.get(char)
    const bits = freq * code.length
    totalBits += bits
    const row = document.createElement("tr")
    for (const cell of [characterLabel(char), freq, code, `${freq} × ${code.length} = ${bits}`]) {
      row.append(createElement("td", cell))
    }
    rows.push(row)
  }
  document.getElementById("codeRows").replaceChildren(...rows)

  const characters = Array.from(text)
  document
    .getElementById("encodedBits")
    .replaceChildren(...characters.map((char) => createElement("span", codes.get(char))))

  const normalBits = new TextEncoder().encode(text).length * 8
  document.getElementById("learnSummary").textContent =
    `Stored normally (UTF-8), this text takes ${normalBits.toLocaleString("en-US")} bits. ` +
    `With Huffman codes it takes ${totalBits.toLocaleString("en-US")} bits, ` +
    `or ${(totalBits / characters.length).toFixed(2)} bits per character on average. ` +
    `A real file also has to store the character counts, so very short texts don't get smaller.`
}

// Drawing the tree. Every node gets its final place once. A step then shows only
// the nodes that exist at that point, so nothing moves around.
const COLUMN_WIDTH = 52
const ROW_HEIGHT = 64
const RADIUS = 19

function placeNodes(tree) {
  let leafCount = 0
  function place(node, depth) {
    node.y = 28 + depth * ROW_HEIGHT
    if (node.symbol !== null) {
      node.x = 30 + leafCount * COLUMN_WIDTH
      leafCount++
      return
    }
    place(node.left, depth + 1)
    place(node.right, depth + 1)
    node.x = (node.left.x + node.right.x) / 2
  }
  place(tree, 0)
}

function listNodes(node, list = []) {
  if (!node) return list
  list.push(node)
  listNodes(node.left, list)
  listNodes(node.right, list)
  return list
}

function createSvgElement(tag, attributes, text = "") {
  const element = document.createElementNS("http://www.w3.org/2000/svg", tag)
  for (const [name, value] of Object.entries(attributes)) {
    element.setAttribute(name, value)
  }
  element.textContent = text
  return element
}

function drawTree() {
  const nodes = listNodes(root)
  const width = Math.max(...nodes.map((node) => node.x)) + 30
  const height = Math.max(...nodes.map((node) => node.y)) + 48
  const svg = createSvgElement("svg", {
    width,
    height,
    viewBox: `0 0 ${width} ${height}`,
    "font-family": "Poppins, sans-serif",
    "font-size": 14,
    "text-anchor": "middle",
  })

  const joined = merges.slice(0, step)
  const newest = joined[joined.length - 1]

  // Lines first, so the circles are drawn on top of them
  for (const parent of joined) {
    for (const [child, bit] of [[parent.left, "0"], [parent.right, "1"]]) {
      svg.append(
        createSvgElement("line", { x1: parent.x, y1: parent.y, x2: child.x, y2: child.y, stroke: "#7b8f80", "stroke-width": 2 }),
        createSvgElement(
          "text",
          { x: (parent.x + child.x) / 2 + (bit === "0" ? -9 : 9), y: (parent.y + child.y) / 2 + 2, fill: "#b23c17", "font-weight": 600 },
          bit
        )
      )
    }
  }

  for (const node of nodes) {
    const isLeaf = node.symbol !== null
    if (!isLeaf && !joined.includes(node)) continue
    svg.append(
      createSvgElement("circle", {
        cx: node.x,
        cy: node.y,
        r: RADIUS,
        fill: isLeaf ? "#2e7d32" : "#ffffff",
        stroke: node === newest ? "#b23c17" : "#2e7d32",
        "stroke-width": node === newest ? 4 : 2,
      }),
      createSvgElement("text", { x: node.x, y: node.y + 5, fill: isLeaf ? "#ffffff" : "#1c2a20" }, String(node.freq))
    )
    if (isLeaf) {
      svg.append(
        createSvgElement("text", { x: node.x, y: node.y + RADIUS + 18, fill: "#1c2a20", "font-weight": 600 }, characterLabel(node.symbol))
      )
    }
  }
  treeBox.replaceChildren(svg)
}

function showStep(newStep) {
  step = newStep
  drawTree()

  let text
  if (merges.length === 0) {
    text = "There is only one distinct character, so there is nothing to join. It gets the code 0."
  } else if (step === 0) {
    text = `Start: ${merges.length + 1} separate nodes, one for each character. The number is its count.`
  } else {
    const node = merges[step - 1]
    text =
      `Step ${step} of ${merges.length}: the two lowest are ${nodeLabel(node.left)} and ${nodeLabel(node.right)}. ` +
      `Join them into a node with count ${node.freq}.`
    if (step === merges.length) text += " Only one node is left, so the tree is finished."
  }
  document.getElementById("stepText").textContent = text

  document.getElementById("firstStep").disabled = step === 0
  document.getElementById("previousStep").disabled = step === 0
  document.getElementById("nextStep").disabled = step === merges.length
  document.getElementById("lastStep").disabled = step === merges.length
}

document.getElementById("firstStep").addEventListener("click", () => showStep(0))
document.getElementById("previousStep").addEventListener("click", () => showStep(step - 1))
document.getElementById("nextStep").addEventListener("click", () => showStep(step + 1))
document.getElementById("lastStep").addEventListener("click", () => showStep(merges.length))

document.getElementById("saveTree").addEventListener("click", () => {
  const svgText = new XMLSerializer().serializeToString(treeBox.querySelector("svg"))
  const link = document.createElement("a")
  link.href = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgText)
  link.download = "huffman-tree.svg"
  link.click()
})

learnText.addEventListener("input", updateLearnPanel)
for (const button of document.querySelectorAll(".examples button")) {
  button.addEventListener("click", () => {
    learnText.value = button.textContent
    updateLearnPanel()
  })
}
updateLearnPanel()
