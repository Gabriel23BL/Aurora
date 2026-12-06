/* Vista: registro de la conversación en pantalla (burbujas del usuario y de Aurora, avisos del sistema). */
export function log(texto, clase = 'sis') {
  const cont = document.getElementById('log'), d = document.createElement('div');
  d.className = clase; d.textContent = clase === 'sis' ? texto : texto.replace(/^(Tú|Aurora): /, '');
  cont.append(d); cont.scrollTop = cont.scrollHeight;
  while (cont.children.length > 80) cont.firstChild.remove();
}
