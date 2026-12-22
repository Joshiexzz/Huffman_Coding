# Huffman Coding

A web page that compresses any file with **Huffman coding** and shows how the algorithm works, step by step. Everything runs in the browser, so files are never uploaded anywhere.

I built the first version as a course project for Data Structures and Algorithms (DSA). The heap, the tree, the encoder and the decoder are written from scratch in plain JavaScript, with no libraries.

**[Try the live demo](https://joshiexzz.github.io/Huffman_Coding/)**

![The learning tab, building the Huffman tree for the word mississippi](screenshot.png)

## What You Can Use It For

**Learn or teach Huffman coding**

* Type any text, in any language, and see its Huffman tree
* Go through the tree one step at a time, to check homework or explain it in class
* See each character's count, code and number of bits
* Save the tree as a picture for a report or slides

**Compress files**

* Compress any type of file into a `.huff` file
* Open a `.huff` file later, on any computer, and get the original back with its name
* Get a warning if a `.huff` file is damaged

![The compress tab after compressing a text file](screenshot-compress.png)

## Results

| File | Original | Compressed | Saved |
| --- | --- | --- | --- |
| `sample.txt` (English) | 3,221 bytes | 2,057 bytes | 36.1% |
| `sample-nepali.txt` (Nepali) | 1,384 bytes | 869 bytes | 37.2% |
| GNU GPL v3 licence text (English) | 35,149 bytes | 20,649 bytes | 41.3% |
| A PNG picture | 892,377 bytes | 893,683 bytes | 0.1% larger |

**When to use ZIP instead:** ZIP also finds repeated words and phrases, so it usually makes files smaller than Huffman coding alone. For the licence text above, gzip, which uses the same method as ZIP, gets down to 12,124 bytes. JPG, PNG, MP4 and ZIP files are already compressed, so this tool can't shrink them much, if at all.

## How to Use It

Open the [live demo](https://joshiexzz.github.io/Huffman_Coding/), or run it on your computer:

```bash
git clone https://github.com/Joshiexzz/Huffman_Coding.git
```

Then open `index.html` in a browser. There is nothing to install.

* **Compress a file:** choose or drop a file, then download the `.huff` file. You can try `sample.txt` or `sample-nepali.txt`.
* **Open a .huff file:** choose or drop it, then download the original.
* **See how it works:** type some text and press **Start**, then **Next step**.

## How It Works

1. Count how often each byte appears in the file.
2. Put one node for each byte into a min heap, ordered by count.
3. Take out the two nodes with the lowest counts, join them under a new node, and put that node back. Repeat until one node, the root, is left.
4. Walk down the tree to get the codes. Left adds a 0 and right adds a 1, so common bytes get short codes.
5. Replace each byte with its code and pack the bits into bytes.

To decode, the program builds the same tree again, then follows the bits from the root to a leaf, one byte at a time.

With `n` bytes in the file and `k` distinct bytes (at most 256), counting takes O(n) and building the tree takes O(k log k).

## The `.huff` File Format

| Part | Size | Purpose |
| --- | --- | --- |
| `HUF2` | 4 bytes | Shows that the file was made by this tool |
| Checksum (CRC-32) | 4 bytes | Finds damage in the file |
| File name length | 2 bytes | Counted in bytes, not characters |
| File name | Varies | The original name, in UTF-8 |
| Number of distinct bytes | 2 bytes | From 0 to 256 |
| Frequencies | 5 bytes each | The byte (1) and how often it appears (4) |
| Encoded data | Varies | The compressed bits |

The first version stored the codes as JSON and only worked with text. Storing the frequencies takes less space, and the page can still open those older files.

## Project Structure

```text
Huffman_Coding/
├── index.html              the page
├── style.css               the design
├── huffman.js              the algorithm and the .huff format
├── app.js                  buttons, file handling and tree drawing
├── tests.js                automatic tests
├── sample.txt              English text to try
├── sample-nepali.txt       Nepali text to try
├── screenshot.png
├── screenshot-compress.png
└── README.md
```

## Tests

With [Node.js](https://nodejs.org) installed, run:

```bash
node tests.js
```

The 13 tests cover the heap, the codes, English and Nepali text, empty files, files with every possible byte, damaged files and files from the first version.

## Limitations

* Files can be up to 200 MB, because the whole file is held in memory.
* Files are not encrypted. Anyone with this tool can open a `.huff` file.
* The learning tab takes up to 1,000 characters.

## Author

**Abhinav Joshi**



GitHub: [Joshiexzz](https://github.com/Joshiexzz)

## License

This project is created for educational purposes.
