/* DICTAR · lo que se dice se escribe donde está el cursor. Lo hace el navegador (en Chrome, con los servidores de Google);
   donde no se puede, el botón no sale. La puntuación se dice: «coma», «punto y seguido», «punto y aparte», «dos puntos»… */
import { estado } from './ui.js';

const Oido = window.SpeechRecognition || window.webkitSpeechRecognition;
export const sePuede = !!Oido;
const SIGNOS = [[/\s*\bpunto y aparte\b\s*/gi, '.\n'], [/\s*\b(?:nueva línea|nuevo párrafo)\b\s*/gi, '\n'], [/\s*\bpunto y coma\b/gi, ';'], [/\s*\bpunto (?:y seguido|final)\b/gi, '.'], [/\s*\bdos puntos\b/gi, ':'], [/\s*\bcoma\b/gi, ','], [/\s*\bcerrar (?:la )?interrogación\b/gi, '?'], [/\babrir (?:la )?interrogación\b\s*/gi, '¿'], [/\babrir (?:el )?paréntesis\b\s*/gi, '('], [/\s*\bcerrar (?:el )?paréntesis\b/gi, ')'], [/\babrir (?:las )?comillas\b\s*/gi, '«'], [/\s*\bcerrar (?:las )?comillas\b/gi, '»']];
/* Lo dicho, con sus signos, y pegado a lo que ya hay delante del cursor */
export function arreglar(dicho, delante) {
    let t = dicho.trim(); SIGNOS.forEach(([de, a]) => { t = t.replace(de, a); });
    if (/^$|[.?!\n]\s*$/.test(delante)) t = t.replace(/^([¿¡(«]*)(\p{Ll})/u, (_, a, b) => a + b.toUpperCase());
    t = t.replace(/([.?!]\s+|\n)([¿¡(«]*)(\p{Ll})/gu, (_, a, b, c) => a + b + c.toUpperCase());
    return (delante && !/[\s(«¿¡]$/.test(delante) && !/^[.,;:?!)»\n]/.test(t) ? ' ' : '') + t;
}
let oyendo = null; const oyentes = new Set();
export const dictando = () => !!oyendo;
export const alCambiar = fn => { oyentes.add(fn); fn(!!oyendo); };
const avisar = () => oyentes.forEach(f => { if (f(!!oyendo) === false) oyentes.delete(f); });      // «false»: su botón ya no está
export function parar() { if (oyendo) { const o = oyendo; oyendo = null; try { o.stop(); } catch (e) { /* ya estaba parado */ } avisar(); } }
const PORQUE = { 'not-allowed': 'El navegador no deja usar el micrófono: dale permiso en el candado de la dirección.', 'service-not-allowed': 'El navegador no deja usar el micrófono: dale permiso en el candado de la dirección.', 'audio-capture': 'No se encuentra ningún micrófono.', network: 'Para dictar hace falta conexión a internet.' };
/* caja(): la caja donde se escribe ahora, o null */
export function dictar(caja) {
    if (oyendo) return parar(); if (!caja()) return estado('Pon antes el cursor en un texto.');
    const o = new Oido(); Object.assign(o, { lang: 'es-ES', continuous: true, interimResults: false, maxAlternatives: 1 }); let malo = false;
    o.onresult = e => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) { const c = caja(); if (c) c.escribir(delante => arreglar(e.results[i][0].transcript, delante)); } };
    o.onerror = e => { if (['no-speech', 'aborted'].includes(e.error)) return; malo = true; estado(PORQUE[e.error] || 'No se ha podido dictar.', 'mal'); };
    o.onend = () => { if (oyendo !== o) return; if (malo || document.hidden || !caja()) return parar(); try { o.start(); } catch (e) { parar(); } };      // el navegador se para solo tras un silencio
    oyendo = o; try { o.start(); } catch (e) { return parar(); } avisar(); estado('Escuchando. Di «coma», «punto y seguido» o «punto y aparte». Pulsa otra vez para parar.');
}
addEventListener('pagehide', parar);
