import { h, hoja, campo, aviso } from './ui.js';

const cargar = (src) => new Promise((ok, mal) => {
  if (document.querySelector(`script[src="${src}"]`)) return ok();
  document.head.append(Object.assign(document.createElement('script'), { src, onload: ok, onerror: mal }));
});

export async function pintar(el, texto) {
  await cargar('vendor/qrcode.js');
  const q = window.qrcode(0, 'M');
  q.addData(texto);
  q.make();
  el.replaceChildren(h('img', { src: q.createDataURL(6, 2), alt: 'Código QR' }));
}

// Cámara + PIN de respaldo. Resuelve con lo leído o escrito; null si se cierra.
export function escaner(titulo) {
  return new Promise((resolver) => {
    let flujo = null, listo = false;
    const video = h('video', { playsinline: true, muted: true });
    const nota = h('p', { class: 'sub' }, 'Apunta al código QR o escribe el PIN de 6 dígitos.');
    const pin = campo('PIN', { inputmode: 'numeric', maxlength: 6, autocomplete: 'off' });
    const fin = (valor) => { if (listo) return; listo = true; flujo?.getTracks().forEach((t) => t.stop()); resolver(valor); velo.remove(); };
    const velo = hoja(titulo, video, nota, pin,
      h('button', { type: 'button', onclick: () => /^\d{6}$/.test(pin.control_.value) ? fin(pin.control_.value) : aviso('El PIN tiene 6 dígitos', true) }, 'Confirmar con PIN'));
    velo.alCerrar = () => fin(null);
    (async () => {
      try {
        await cargar('vendor/jsQR.js');
        flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (listo) return flujo.getTracks().forEach((t) => t.stop());
        video.srcObject = flujo;
        await video.play();
        const lienzo = document.createElement('canvas'), ctx = lienzo.getContext('2d', { willReadFrequently: true });
        const leer = () => {
          if (listo) return;
          if (video.videoWidth) {
            lienzo.width = video.videoWidth; lienzo.height = video.videoHeight;
            ctx.drawImage(video, 0, 0);
            const r = window.jsQR(ctx.getImageData(0, 0, lienzo.width, lienzo.height).data, lienzo.width, lienzo.height);
            if (r?.data) return fin(r.data);
          }
          setTimeout(leer, 200);
        };
        leer();
      } catch {
        video.remove();
        nota.textContent = 'No se pudo usar la cámara. Escribe el PIN de 6 dígitos.';
      }
    })();
  });
}
