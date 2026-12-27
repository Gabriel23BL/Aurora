/* Vista: convierte el documento que pidió el modelo en botones de descarga dentro del registro.
   El PDF usa jsPDF, que solo se baja la primera vez que hace falta (con hash de integridad). */
import { bloques, crearDocx, nombreArchivo } from '../modelo/documentos.js';

const JSPDF = {
  src: 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/4.2.1/jspdf.umd.min.js',
  integrity: 'sha512-plOdviVmws4Y3JAvbnpfKb2hVxKM1lCwsi3vmElYRj+tiDLffZ4FVUj5a8vyKJ9pIgl8JCAHEJ4D1iUKBecswg==',
};
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

let carga;
function cargarJsPdf() {
  return carga ||= new Promise((res, rej) => {
    const s = Object.assign(document.createElement('script'), { ...JSPDF, crossOrigin: 'anonymous' });
    s.onload = () => res(window.jspdf.jsPDF);
    s.onerror = () => { carga = null; s.remove(); rej(new Error('No pude cargar el generador de PDF.')); };
    document.head.append(s);
  });
}

async function crearPdf(titulo, contenido) {
  const pdf = new (await cargarJsPdf())({ unit: 'mm', format: 'a4' });
  const margen = 20, ancho = pdf.internal.pageSize.getWidth() - 2 * margen, alto = pdf.internal.pageSize.getHeight() - margen;
  let y = margen;
  // La fuente integrada solo cubre latin-1 ampliado (español completo); el resto (emojis, etc.) se quita.
  const limpiar = t => t.replace(/[^\x20-\x7e\xa0-\xff€‘’“”–—…•]/g, '');
  function escribir(texto, tamano, negrita, antes, sangria = 0) {
    pdf.setFont('helvetica', negrita ? 'bold' : 'normal').setFontSize(tamano);
    y += antes;
    for (const linea of pdf.splitTextToSize(limpiar(texto), ancho - sangria)) {
      if (y + tamano * 0.5 > alto) { pdf.addPage(); y = margen; }
      pdf.text(linea, margen + sangria, y, { baseline: 'top' });
      y += tamano * 0.5;
    }
  }
  escribir(titulo, 18, true, 0);
  for (const b of bloques(titulo, contenido)) {
    if (b.nivel === 'lista') escribir('• ' + b.texto, 11, false, 1, 5);
    else if (b.nivel) escribir(b.texto, [0, 15, 13, 12][b.nivel], true, 4);
    else escribir(b.texto, 11, false, 3);
  }
  return pdf.output('blob');
}

function boton(etiqueta, blob, nombre) {
  const a = Object.assign(document.createElement('a'), { textContent: '⬇ ' + etiqueta, href: URL.createObjectURL(blob), download: nombre });
  return a;
}

/** Añade al registro los botones para bajar el documento. formato: 'word' | 'pdf' | 'ambos'. */
export async function mostrarDocumento({ titulo, contenido, formato }, log) {
  const nombre = nombreArchivo(titulo), caja = document.createElement('div');
  caja.className = 'descarga';
  caja.append(Object.assign(document.createElement('span'), { textContent: titulo }));
  const word = () => caja.append(boton('Word', new Blob([crearDocx(titulo, contenido)], { type: DOCX }), nombre + '.docx'));
  if (formato !== 'pdf') word();
  if (formato !== 'word') {
    try { caja.append(boton('PDF', await crearPdf(titulo, contenido), nombre + '.pdf')); }
    catch (e) { log('[documento] ' + e.message); if (formato === 'pdf') { word(); log('[documento] Te lo dejo en Word.'); } }
  }
  const cont = document.getElementById('log');
  cont.append(caja); cont.scrollTop = cont.scrollHeight;
}
