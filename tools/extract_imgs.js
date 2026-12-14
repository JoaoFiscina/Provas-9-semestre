// usage: node extract_imgs.js <pdf> <outdir>
const fs = require("fs"), zlib = require("zlib"), path = require("path");
const [,, pdf, outdir] = process.argv;
const buf = fs.readFileSync(pdf); const s = buf.toString("latin1");
const CT = crcTable();
fs.mkdirSync(outdir, { recursive: true });
const objRe = /(\d+) 0 obj\s*<</g; let m; const objs = {};
while ((m = objRe.exec(s))) {
  const num = +m[1]; const dictStart = m.index + m[0].length - 2;
  const sIdx = s.indexOf("stream", dictStart);
  const endDict = s.indexOf(">>", dictStart);
  const dict = s.slice(dictStart, sIdx > 0 && sIdx - endDict < 5 ? endDict : (sIdx > 0 ? sIdx : endDict));
  const hasStream = sIdx > 0 && s.slice(endDict, sIdx).replace(/\s/g,"") === "" || (sIdx>0 && s.slice(endDict,sIdx).trim()==="");
  objs[num] = { dict: s.slice(m.index + m[0].length, endDict), pos: m.index, sIdx, endDict };
}
const get = (d, k) => { const r = new RegExp("/" + k + "\\s*(\\d+ 0 R|\\[[^\\]]*\\]|/\\w+|\\d+)"); const x = d.match(r); return x ? x[1] : null; };
// image streams
const images = {};
for (const [num, o] of Object.entries(objs)) {
  if (!/\/Subtype\s*\/Image/.test(o.dict)) continue;
  const W = +get(o.dict, "Width"), H = +get(o.dict, "Height"), bpc = +get(o.dict, "BitsPerComponent");
  const len = +get(o.dict, "Length");
  const st = s.indexOf("stream", o.endDict) + 6; const data = buf.subarray(st + (buf[st]===13?2:1), st + (buf[st]===13?2:1) + len);
  if (/DCTDecode/.test(o.dict)) { const fnj = path.join(outdir, `img_${num}_${W}x${H}.jpg`); fs.writeFileSync(fnj, data); images[num] = fnj; continue; }
  let raw; try { raw = zlib.inflateSync(data); } catch (e) { console.log("skip", num, o.dict.replace(/\s+/g," ").slice(0,160)); continue; }
  const ch = raw.length / (W * H);
  const png = encodePNG(W, H, raw, ch === 1 ? 0 : 2);
  const fn = path.join(outdir, `img_${num}_${W}x${H}.png`);
  fs.writeFileSync(fn, png); images[num] = fn;
}
function crcTable(){const t=[];for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;t[n]=c>>>0;}return t;}

function crc(b){let c=0xffffffff;for(const x of b)c=CT[(c^x)&0xff]^(c>>>8);return (c^0xffffffff)>>>0;}
function chunk(type,data){const len=Buffer.alloc(4);len.writeUInt32BE(data.length);const td=Buffer.concat([Buffer.from(type,"ascii"),data]);const c=Buffer.alloc(4);c.writeUInt32BE(crc(td));return Buffer.concat([len,td,c]);}
function encodePNG(W,H,raw,colorType){
  const bpp = colorType===0?1:3; const stride=W*bpp; const out=Buffer.alloc((stride+1)*H);
  for(let y=0;y<H;y++){out[y*(stride+1)]=0; raw.copy(out,y*(stride+1)+1,y*stride,(y+1)*stride);}
  const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(W,0);ihdr.writeUInt32BE(H,4);ihdr[8]=8;ihdr[9]=colorType;ihdr[10]=0;ihdr[11]=0;ihdr[12]=0;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk("IHDR",ihdr),chunk("IDAT",zlib.deflateSync(out)),chunk("IEND",Buffer.alloc(0))]);
}
// page order: Kids of root Pages object, then DFS of refs per page (excluding Parent)
const rootM = s.match(/\/Kids\s*\[([^\]]*)\]/);
const kids = rootM ? [...rootM[1].matchAll(/(\d+) 0 R/g)].map(x=>+x[1]) : [];
const objText = (n) => { const i = s.search(new RegExp("(^|[^0-9])" + n + " 0 obj")); if (i < 0) return ""; const e = s.indexOf("endobj", i); return s.slice(i, e); };
function collect(n, depth, seen, out) {
  if (depth > 5 || seen.has(n)) return; seen.add(n);
  const txt = objText(n).replace(/\/Parent\s*\d+ 0 R/g, "");
  if (images[n]) { out.add(n); return; }
  for (const r of txt.matchAll(/(\d+) 0 R/g)) collect(+r[1], depth + 1, seen, out);
}
const map = kids.map((p, i) => { const out = new Set(); collect(p, 0, new Set(), out); return { page: i + 1, obj: p, imgs: [...out].map(r => path.basename(images[r])) }; });
fs.writeFileSync(path.join(outdir, "map.json"), JSON.stringify({ images: Object.keys(images).length, pages: kids.length, map }, null, 1));
console.log("images:", Object.keys(images).length, "pages:", kids.length);
console.log(JSON.stringify(map.map(p => [p.page, p.imgs.length])));
