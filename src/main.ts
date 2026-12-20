import './style.css'

/** Ajuste un canevas à sa taille affichée et à la densité de l'écran. */
function fit(canvas: HTMLCanvasElement) {
  const dpr = window.devicePixelRatio || 1
  canvas.width = Math.round(canvas.clientWidth * dpr)
  canvas.height = Math.round(canvas.clientHeight * dpr)
  canvas.getContext('2d')!.setTransform(dpr, 0, 0, dpr, 0, 0)
}

const canvases = [...document.querySelectorAll<HTMLCanvasElement>('.stage canvas')]
const resize = () => canvases.forEach(fit)
new ResizeObserver(resize).observe(document.querySelector('.stage')!)
resize()
