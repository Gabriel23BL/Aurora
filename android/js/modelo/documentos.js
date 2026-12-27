/* Lógica pura de los documentos (equivale a dev/aurora/adaptadores/documentos.py): interpreta las marcas
   «# Título», «- viñeta» y arma el .docx, que es un ZIP con unos XML dentro. Sin librerías. */

/** [{ nivel, texto }]: nivel 1-3 = encabezado, 'lista' = viñeta, 0 = párrafo. */
export function bloques(titulo, contenido) {
  const lista = String(contenido).split('\n').map(l => l.replace(/\*\*|`/g, '').trim()).filter(Boolean).map(l => {
    let m;
    if ((m = l.match(/^(#{1,6})\s+(.*)/))) return { nivel: Math.min(m[1].length, 3), texto: m[2] };
    if ((m = l.match(/^[-*•]\s+(.*)/))) return { nivel: 'lista', texto: m[1] };
    return { nivel: 0, texto: l };
  });
  // el modelo a veces repite el título dentro del contenido
  if (lista[0]?.nivel === 1 && lista[0].texto.toLowerCase() === String(titulo).trim().toLowerCase()) lista.shift();
  return lista;
}

export const nombreArchivo = titulo =>
  String(titulo).replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').replace(/^[ .]+|[ .]+$/g, '').slice(0, 80) || 'documento';

// ---- ZIP sin compresión ----
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc32 = datos => (datos.reduce((c, b) => CRC[(c ^ b) & 255] ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0;

function zip(archivos) {
  const enc = new TextEncoder(), partes = [], indice = [];
  let pos = 0;
  const registro = (campos, extra) => { // campos: [valor, bytes] en little-endian
    const b = new Uint8Array(campos.reduce((n, c) => n + c[1], 0) + extra.length);
    let i = 0;
    for (const [v, n] of campos) for (let k = 0; k < n; k++) b[i++] = (v >>> (8 * k)) & 255;
    b.set(extra, i);
    return b;
  };
  for (const [nombre, texto] of Object.entries(archivos)) {
    const n = enc.encode(nombre), d = enc.encode(texto);
    // versión, banderas (UTF-8), método, hora, fecha (1-1-1980), crc, tamaños, largo del nombre y del extra
    const comun = [[20, 2], [0x800, 2], [0, 2], [0, 2], [33, 2], [crc32(d), 4], [d.length, 4], [d.length, 4], [n.length, 2], [0, 2]];
    const local = registro([[0x04034b50, 4], ...comun], n);
    indice.push(registro([[0x02014b50, 4], [20, 2], ...comun, [0, 2], [0, 2], [0, 2], [0, 4], [pos, 4]], n));
    partes.push(local, d);
    pos += local.length + d.length;
  }
  const largo = indice.reduce((n, b) => n + b.length, 0);
  const fin = registro([[0x06054b50, 4], [0, 2], [0, 2], [indice.length, 2], [indice.length, 2], [largo, 4], [pos, 4], [0, 2]], []);
  const todo = [...partes, ...indice, fin], salida = new Uint8Array(pos + largo + fin.length);
  todo.reduce((i, b) => (salida.set(b, i), i + b.length), 0);
  return salida;
}

// ---- Word ----
const xml = s => String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const CABECERA = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const TIPO = 'application/vnd.openxmlformats-officedocument.wordprocessingml';

const parrafo = (texto, estilo) =>
  `<w:p>${estilo ? `<w:pPr><w:pStyle w:val="${estilo}"/></w:pPr>` : ''}<w:r><w:t xml:space="preserve">${xml(texto)}</w:t></w:r></w:p>`;

const estiloXml = (id, nombre, medios, extra = '', fuente = '') =>
  `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${nombre}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>`
  + `<w:pPr>${extra}</w:pPr><w:rPr>${fuente}<w:sz w:val="${medios}"/></w:rPr></w:style>`;
const titular = (id, nombre, medios, nivel) =>
  estiloXml(id, nombre, medios, `<w:keepNext/><w:spacing w:before="240" w:after="120"/><w:outlineLvl w:val="${nivel}"/>`, '<w:b/><w:color w:val="1F3864"/>');

/** Devuelve los bytes de un .docx. */
export function crearDocx(titulo, contenido) {
  const cuerpo = parrafo(titulo, 'Title') + bloques(titulo, contenido)
    .map(b => parrafo(b.texto, b.nivel === 'lista' ? 'ListBullet' : b.nivel ? 'Heading' + b.nivel : '')).join('');
  return zip({
    '[Content_Types].xml': `${CABECERA}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
      + `<Override PartName="/word/document.xml" ContentType="${TIPO}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${TIPO}.styles+xml"/>`
      + `<Override PartName="/word/numbering.xml" ContentType="${TIPO}.numbering+xml"/></Types>`,
    '_rels/.rels': `${CABECERA}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
      + `<Relationship Id="rId1" Type="${REL}/officeDocument" Target="word/document.xml"/></Relationships>`,
    'word/_rels/document.xml.rels': `${CABECERA}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
      + `<Relationship Id="rId1" Type="${REL}/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${REL}/numbering" Target="numbering.xml"/></Relationships>`,
    'word/styles.xml': `${CABECERA}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>`
      + '<w:sz w:val="22"/><w:lang w:val="es-ES"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="259" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>'
      + '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>'
      + titular('Title', 'Title', 40, 0) + titular('Heading1', 'heading 1', 32, 0) + titular('Heading2', 'heading 2', 28, 1) + titular('Heading3', 'heading 3', 24, 2)
      + estiloXml('ListBullet', 'List Bullet', 22, '<w:numPr><w:numId w:val="1"/></w:numPr><w:spacing w:after="80"/>') + '</w:styles>',
    'word/numbering.xml': `${CABECERA}<w:numbering ${W}><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/>`
      + '<w:lvlText w:val="•"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>',
    'word/document.xml': `${CABECERA}<w:document ${W}><w:body>${cuerpo}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>`
      + '<w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr></w:body></w:document>',
  });
}
