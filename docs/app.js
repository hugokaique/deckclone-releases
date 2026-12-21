// Site do Deck Clone. Sem dependências: anima a cópia no topo, troca as telas do app, detecta o sistema e busca a versão
// mais recente no GitHub. Sem JavaScript a página continua valendo: links, números e instruções já estão no HTML.
'use strict'

const RELEASES = 'https://github.com/hugokaique/deckclone-releases/releases'
// Uma consulta só: a lista de versões traz a mais recente, as notas de cada uma e quantas vezes cada arquivo foi baixado.
const API = 'https://api.github.com/repos/hugokaique/deckclone-releases/releases?per_page=100'
const CACHE_KEY = 'deckclone-releases-v1'
const CACHE_MS = 30 * 60 * 1000
const $ = (sel, root = document) => root.querySelector(sel)
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)]

const root = document.documentElement
root.classList.add('js')
const ogMode = new URLSearchParams(location.search).has('og')
if (ogMode) root.classList.add('og')
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const calm = () => ogMode || reducedMotion.matches

// A página em inglês (/en/) usa este mesmo script: o que ele escreve na página sai da tabela do idioma dela.
const EN = root.lang.toLowerCase().startsWith('en')
const LOCALE = EN ? 'en-US' : 'pt-BR'
const T = EN
  ? {
      final: (n) => `Done: ${n} of ${n} files identical to the original. The Rekordbox library went in last, all at once.`,
      writing: 'Writing the tracks and their analysis',
      checking: 'Reading the copy back and comparing it with the original',
      library: 'Last, the Rekordbox library, all at once',
      idle: 'Copying ELETRONICAS to RESERVA',
      count: (a, b) => `${a} of ${b}`,
      shareText: 'Download Deck Clone on your computer',
      linkCopied: 'Link copied',
      dlVersion: (v, d) => `Version ${v}, released on ${d}. Free, no sign-up. Once installed, the app updates itself.`,
      version: (v, d) => `Version ${v}, ${d}.`,
      mobile: (ver) => `Deck Clone runs on a computer: Windows, Mac or Linux. ${ver}`,
      win: (ver, size) => `${ver} ${size}, free. Windows 10 or 11.`,
      mac: (ver, size, arch) => `${ver} ${size}, free. For Macs with ${arch}.`,
      linux: (ver, size) => `${ver} ${size}, free. AppImage for 64-bit Linux.`,
      noLinux: (ver) => `Deck Clone has no Linux version yet. ${ver} For Windows and Mac.`,
      onGitHub: 'View on GitHub',
      notesOnGitHub: 'Release notes on GitHub (in Portuguese)',
      downloads: (n, month) => `The installers have been downloaded ${n} times since the first version, in ${month}.`,
      copy: 'Copy',
      copied: 'Copied'
    }
  : {
      final: (n) => `Pronto: ${n} de ${n} arquivos iguais ao original. A biblioteca do Rekordbox entrou por último, de uma vez.`,
      writing: 'Gravando as músicas e as análises',
      checking: 'Relendo a cópia e comparando com o original',
      library: 'Por último, a biblioteca do Rekordbox, de uma vez',
      idle: 'Copiando ELETRONICAS para RESERVA',
      count: (a, b) => `${a} de ${b}`,
      shareText: 'Baixar o Deck Clone no computador',
      linkCopied: 'Link copiado',
      dlVersion: (v, d) => `Versão ${v}, publicada em ${d}. Grátis e sem cadastro. Depois de instalado, o app se atualiza sozinho.`,
      version: (v, d) => `Versão ${v}, de ${d}.`,
      mobile: (ver) => `O Deck Clone roda no computador: Windows, Mac ou Linux. ${ver}`,
      win: (ver, size) => `${ver} ${size}, grátis. Windows 10 ou 11.`,
      mac: (ver, size, arch) => `${ver} ${size}, grátis. Para Mac com ${arch}.`,
      linux: (ver, size) => `${ver} ${size}, grátis. AppImage para Linux de 64 bits.`,
      noLinux: (ver) => `O Deck Clone ainda não tem versão para Linux. ${ver} Para Windows e Mac.`,
      onGitHub: 'Ver no GitHub',
      notesOnGitHub: 'Ver esta versão no GitHub',
      downloads: (n, month) => `Os instaladores já foram baixados ${n} vezes desde a primeira versão, em ${month}.`,
      copy: 'Copiar',
      copied: 'Copiado'
    }
const fmtInt = new Intl.NumberFormat(LOCALE)

// ---------------------------------------------------------------- cabeçalho: ganha uma borda quando a página rola

const header = $('#cabecalho')
const onScroll = () => header.classList.toggle('is-scrolled', scrollY > 8)
addEventListener('scroll', onScroll, { passive: true })
onScroll()

// ---------------------------------------------------------------- a onda da cópia

/**
 * O pendrive desenhado como a visão geral de uma faixa no CDJ: cada barra é uma música, e cada grupo de barras tem o
 * volume de uma música. A cópia passa duas vezes, como no app: primeiro grava tudo (laranja), depois relê e compara
 * (ciano). A biblioteca do Rekordbox, as duas barras separadas no fim, entra por último e de uma vez.
 */
const wave = (() => {
  const fig = $('#wave')
  const canvas = $('#wave-canvas')
  const ctx = canvas.getContext('2d')
  const statusEl = $('#wave-status')
  const countEl = $('#wave-count')
  const libEl = $('#wave-lib')
  const replay = $('#wave-replay')

  const FILES = 11005 // músicas e análises; mais os 2 arquivos da biblioteca dá 11.007
  const TOTAL = FILES + 2
  const BAR = 3
  const GAP = 2
  const STEP = BAR + GAP
  const LIB_GAP = 16
  const T_WRITE = 2700
  const T_PAUSE = 300
  const T_CHECK = 2300
  const T_LIB = 1000
  const T_END = T_WRITE + T_PAUSE + T_CHECK + T_LIB
  const FINAL = T.final(fmtInt.format(TOTAL))

  let width = 0
  let height = 0
  let bars = []
  let lib = []
  let start = 0
  let raf = 0
  let lastT = 0
  let phase = 'idle'
  const color = {}

  const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2)

  // sempre a mesma "coleção", para a onda não mudar a cada visita
  function rng(seed) {
    return () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }
  }

  function readColors() {
    const cs = getComputedStyle(fig)
    color.idle = cs.getPropertyValue('--wave-idle').trim() || '#262c39'
    color.write = cs.getPropertyValue('--wave-write').trim() || '#ff6a3d'
    color.check = cs.getPropertyValue('--wave-check').trim() || '#1fe5f4'
  }

  function layout() {
    const rect = canvas.getBoundingClientRect()
    width = rect.width
    height = rect.height
    if (!width || !height) return
    const dpr = Math.min(devicePixelRatio || 1, 2)
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    const n = Math.max(24, Math.floor((width - LIB_GAP - 2 * STEP) / STEP))
    const r = rng(1907)
    bars = []
    while (bars.length < n) {
      const len = 7 + Math.floor(r() * 11) // uma música
      const loud = 0.42 + r() * 0.5
      for (let k = 0; k < len && bars.length < n; k++) {
        const p = k / len
        const env = Math.min(1, 0.25 + p * 4) * (1 - Math.max(0, p - 0.8) * 2.6)
        bars.push(Math.max(0.07, loud * env * (0.72 + r() * 0.28)))
      }
    }
    const libX = n * STEP - GAP + LIB_GAP
    lib = [libX, libX + STEP]
    libEl.style.left = 'auto'
    libEl.style.right = `${Math.max(0, width - (libX + 2 * STEP))}px`
  }

  function bar(x, amp, fill, cy, maxH) {
    const h = Math.max(1.5, amp * maxH)
    ctx.fillStyle = fill
    ctx.fillRect(x, cy - h, BAR, h * 2)
  }

  /** Desenha o estado no instante t (ms desde o início). */
  function draw(t) {
    if (!width) return
    ctx.clearRect(0, 0, width, height)
    const cy = height / 2
    const maxH = cy - 3
    const n = bars.length
    const w = ease(t / T_WRITE) * n
    const v = ease((t - T_WRITE - T_PAUSE) / T_CHECK) * n
    const tl = t - T_WRITE - T_PAUSE - T_CHECK
    const head = phase === 'write' ? w : phase === 'check' ? v : -1
    const headColor = phase === 'write' ? color.write : color.check

    for (let i = 0; i < n; i++) {
      const fill = i < v ? color.check : i < w ? color.write : color.idle
      bar(i * STEP, bars[i], fill, cy, maxH)
    }
    const libFill = tl > T_LIB * 0.55 ? color.check : tl > 0 ? color.write : color.idle
    for (const x of lib) bar(x, 0.62, libFill, cy, maxH)

    // a agulha: uma linha fina, sem brilho
    if (head >= 0) {
      const x = Math.min(head * STEP, n * STEP - GAP)
      ctx.fillStyle = headColor
      ctx.fillRect(x - 1, 2, 2, height - 4)
    }
  }

  function setPhase(next, t) {
    if (next !== phase) {
      phase = next
      statusEl.textContent =
        next === 'write' ? T.writing : next === 'check' ? T.checking : next === 'lib' ? T.library : FINAL
      fig.classList.toggle('is-done', next === 'done')
    }
    const frac = next === 'write' ? ease(t / T_WRITE) : next === 'check' ? ease((t - T_WRITE - T_PAUSE) / T_CHECK) : 1
    const done = next === 'lib' ? FILES + (t - T_WRITE - T_PAUSE - T_CHECK > T_LIB * 0.55 ? 2 : 1) : Math.round(frac * FILES)
    countEl.textContent = next === 'done' ? '' : T.count(fmtInt.format(done), fmtInt.format(TOTAL))
  }

  function frame(now) {
    const t = now - start
    const p = t < T_WRITE + T_PAUSE ? 'write' : t < T_WRITE + T_PAUSE + T_CHECK ? 'check' : t < T_END ? 'lib' : 'done'
    setPhase(p, t)
    lastT = p === 'done' ? T_END + 1 : t
    draw(lastT)
    if (p !== 'done') raf = requestAnimationFrame(frame)
    else replay.hidden = ogMode
  }

  /** Antes de começar: tudo cinza, na fila. */
  function idle() {
    cancelAnimationFrame(raf)
    phase = 'idle'
    lastT = 0
    statusEl.textContent = T.idle
    countEl.textContent = T.count(0, fmtInt.format(TOTAL))
    draw(0)
  }

  function finish() {
    cancelAnimationFrame(raf)
    phase = ''
    setPhase('done', T_END)
    lastT = T_END + 1
    draw(lastT)
    replay.hidden = ogMode
  }

  function play() {
    cancelAnimationFrame(raf)
    replay.hidden = true
    phase = ''
    start = performance.now()
    raf = requestAnimationFrame(frame)
  }

  readColors()
  layout()
  new ResizeObserver(() => {
    layout()
    draw(lastT)
  }).observe(canvas)
  replay.addEventListener('click', play)

  return { play, idle, finish }
})()

if (calm()) wave.finish()
else {
  // começa quando a onda aparece na tela, depois da entrada do título
  wave.idle()
  const io = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return
      io.disconnect()
      setTimeout(wave.play, 650)
    },
    { threshold: 0.35 }
  )
  io.observe($('#wave'))
}

// ---------------------------------------------------------------- o app por dentro

const tourTabs = $$('.tour-list [role="tab"]')
const tourShots = $$('.tour-frame img')
const tourFrame = $('#tour-frame')
const tourCaption = $('#tour-caption')

function showShot(tab, focus = false) {
  for (const t of tourTabs) {
    const on = t === tab
    t.setAttribute('aria-selected', String(on))
    t.tabIndex = on ? 0 : -1
  }
  for (const img of tourShots) {
    const on = img.dataset.shot === tab.dataset.shot
    img.classList.toggle('is-on', on)
    img.setAttribute('aria-hidden', String(!on))
  }
  tourFrame.setAttribute('aria-labelledby', tab.id)
  tourCaption.textContent = $('.tour-text', tab).textContent
  if (focus) {
    tab.focus()
    tab.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: calm() ? 'auto' : 'smooth' })
  }
}

function arrowNav(list, select) {
  list.forEach((tab, i) => {
    tab.addEventListener('click', () => select(tab))
    tab.addEventListener('keydown', (e) => {
      const keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }
      let next = null
      if (e.key in keys) next = list[(i + keys[e.key] + list.length) % list.length]
      else if (e.key === 'Home') next = list[0]
      else if (e.key === 'End') next = list[list.length - 1]
      if (!next) return
      e.preventDefault()
      select(next, true)
    })
  })
}

arrowNav(tourTabs, showShot)
showShot(tourTabs[0])

// ---------------------------------------------------------------- baixar: sistema, plataformas e versão mais recente

const fmtDate = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Sao_Paulo' })
const fmtSize = (bytes) => `${Math.round(bytes / 1048576)} MB`

/** Os arquivos como estão no HTML (a última versão conhecida) até a resposta do GitHub chegar. */
const assets = {}
for (const key of ['win', 'mac-arm64', 'mac-x64', 'linux']) {
  const link = $(`[data-dl="${key}"]`)
  // o Linux só conta se o HTML já traz o endereço de um AppImage (desde a 0.15.0)
  if (key === 'linux' && !/\.AppImage$/i.test(link?.getAttribute('href') ?? '')) {
    assets.linux = null
    continue
  }
  assets[key] = {
    href: link.href,
    name: $(`[data-file="${key}"]`).textContent,
    size: $(`[data-size="${key}"]`).textContent,
    hash: $(`[data-sha="${key}"]`).textContent
  }
}
// a versão e a data do HTML (#dl-version), escritas no idioma da página
const dlVersion = $('#dl-version')
const htmlDate = new Date(dlVersion.dataset.date ?? '')
const release = { version: dlVersion.dataset.version ?? '', date: Number.isNaN(htmlDate.getTime()) ? '' : fmtDate.format(htmlDate) }

function detectSystem() {
  const ua = navigator.userAgent
  const platform = navigator.userAgentData?.platform || navigator.platform || ''
  // o iPad se apresenta como Mac: o que o entrega é a tela de toque
  if (/android|iphone|ipad|ipod/i.test(ua) || (/mac/i.test(platform) && navigator.maxTouchPoints > 1)) return 'mobile'
  if (/win/i.test(platform) || /windows/i.test(ua)) return 'win'
  if (/mac/i.test(platform) || /mac os x/i.test(ua)) return 'mac'
  if (/cros/i.test(ua)) return 'other'
  if (/linux/i.test(platform) || /linux/i.test(ua)) return 'linux'
  return 'other'
}

const system = detectSystem()
let macArch = 'arm64'
const macKey = () => `mac-${macArch}`

// ------- plataformas (Windows, Mac, Linux) na seção Baixar

const platTabs = $$('.platforms [role="tab"]')
const pill = $('.platforms-pill')
const panelsBox = $('#panels')
const panels = $$('.panel', panelsBox)

function movePill(tab) {
  pill.style.width = `${tab.offsetWidth}px`
  pill.style.transform = `translateX(${tab.offsetLeft}px)`
}

function selectPlatform(os, focus = false, animate = true) {
  const tab = platTabs.find((t) => t.dataset.os === os)
  if (!tab) return
  for (const t of platTabs) {
    const on = t === tab
    t.setAttribute('aria-selected', String(on))
    t.tabIndex = on ? 0 : -1
  }
  movePill(tab)
  if (focus) tab.focus()
  const next = $(`#${tab.getAttribute('aria-controls')}`)
  const current = panels.find((p) => !p.hidden && p !== next)
  if (!current) {
    for (const p of panels) p.hidden = p !== next
    return
  }
  const from = panelsBox.offsetHeight
  current.hidden = true
  next.hidden = false
  if (!animate || calm() || !panelsBox.animate) return
  const to = panelsBox.offsetHeight
  panelsBox.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration: 420, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' })
  next.animate(
    [
      { opacity: 0, transform: 'translateY(8px)' },
      { opacity: 1, transform: 'none' }
    ],
    { duration: 380, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' }
  )
}

arrowNav(platTabs, (tab, focus) => selectPlatform(tab.dataset.os, focus))
for (const p of panels) p.hidden = true
selectPlatform(system === 'mac' || system === 'linux' ? system : 'win', false, false)
// a pílula só sabe a largura certa depois que a fonte carrega
document.fonts?.ready.then(() => movePill($('.platforms [aria-selected="true"]')))
addEventListener('resize', () => movePill($('.platforms [aria-selected="true"]')))

// ------- botões do topo e da seção Baixar

const osBtns = $$('.os-btn')
const meta = $('#dl-meta')
const shareBtn = $('#dl-share')

// os botões do topo que levam à seção Baixar já abrem a plataforma certa
for (const btn of osBtns) {
  btn.addEventListener('click', () => {
    if (btn.getAttribute('href') === '#baixar') selectPlatform(btn.dataset.os, false, false)
  })
}

async function shareLink() {
  const url = location.origin + location.pathname
  try {
    if (navigator.share) await navigator.share({ title: 'Deck Clone', text: T.shareText, url })
    else {
      await navigator.clipboard.writeText(url)
      shareBtn.textContent = T.linkCopied
    }
  } catch {
    // a pessoa fechou a folha de compartilhamento: nada a fazer
  }
}
shareBtn.addEventListener('click', shareLink)

function render() {
  for (const [key, a] of Object.entries(assets)) {
    if (!a) continue
    for (const el of $$(`[data-dl="${key}"]`)) el.href = a.href
    for (const el of $$(`[data-file="${key}"]`)) el.textContent = a.name
    for (const el of $$(`[data-size="${key}"]`)) el.textContent = a.size
    for (const el of $$(`[data-sha="${key}"]`)) {
      el.textContent = a.hash
      el.closest('.sha').hidden = !a.hash
    }
  }
  const hasLinux = Boolean(assets.linux)
  for (const el of $$('[data-linux-soon]')) el.hidden = hasLinux
  for (const el of $$('[data-linux-ready]')) el.hidden = !hasLinux

  // Mac: o botão do processador detectado vem primeiro e em laranja
  for (const arch of ['arm64', 'x64']) {
    const btn = $(`.panel-actions [data-dl="mac-${arch}"]`)
    btn.classList.toggle('btn-primary', arch === macArch)
    btn.classList.toggle('btn-quiet', arch !== macArch)
    btn.style.order = arch === macArch ? '-1' : ''
  }

  dlVersion.textContent = T.dlVersion(release.version, release.date)
  $('#cmd-win').textContent = `Get-FileHash .\\${assets.win.name} -Algorithm SHA256`
  $('#cmd-mac').textContent = `shasum -a 256 ${assets[macKey()].name}`
  if (hasLinux) $('#cmd-linux').textContent = `sha256sum ${assets.linux.name}`

  // topo: o sistema detectado ganha o botão principal; os outros ficam ao lado
  const version = T.version(release.version, release.date)
  // no Linux sem versão para Linux, nenhum botão laranja: não há o que baixar para este computador
  const primary = system === 'mac' ? 'mac' : system === 'linux' ? (hasLinux ? 'linux' : null) : 'win'
  for (const btn of osBtns) {
    const os = btn.dataset.os
    btn.classList.toggle('is-primary', os === primary)
    if (os === 'win') btn.href = assets.win.href
    if (os === 'mac') btn.href = system === 'mac' ? assets[macKey()].href : '#baixar'
    if (os === 'linux') btn.href = hasLinux && system === 'linux' ? assets.linux.href : '#baixar'
  }

  if (system === 'mobile') {
    $('#os-buttons').hidden = true
    shareBtn.hidden = false
    meta.textContent = T.mobile(version)
  } else if (primary === 'win') {
    meta.textContent = T.win(version, assets.win.size)
  } else if (primary === 'mac') {
    meta.textContent = T.mac(version, assets[macKey()].size, macArch === 'x64' ? 'Intel' : 'Apple Silicon')
  } else if (hasLinux) {
    meta.textContent = T.linux(version, assets.linux.size)
  } else {
    meta.textContent = T.noLinux(version)
  }
}

render()

// Mac: o navegador nem sempre diz se o processador é Intel; quando diz, os botões acompanham
if (system === 'mac' && navigator.userAgentData?.getHighEntropyValues) {
  navigator.userAgentData
    .getHighEntropyValues(['architecture'])
    .then((v) => {
      if (v.architecture === 'x86') {
        macArch = 'x64'
        render()
      }
    })
    .catch(() => {})
}

// ------- o que vem do GitHub: tudo é conferido antes de entrar na página, e só entra como texto (nunca como HTML)

/** Só endereços do próprio repositório de versões entram nos botões e links. */
const safeDownload = (u) => (typeof u === 'string' && u.startsWith(`${RELEASES}/download/`) ? u : null)
const safeReleasePage = (u) => (typeof u === 'string' && u.startsWith(`${RELEASES}/tag/`) ? u : null)
const isVersion = (v) => typeof v === 'string' && /^\d+(\.\d+){1,3}$/.test(v)
const toDate = (s) => {
  const d = new Date(s)
  return typeof s === 'string' && !Number.isNaN(d.getTime()) ? d : null
}

const PATTERN = {
  win: /^DeckClone-Setup-[\d.]+\.exe$/,
  'mac-arm64': /^DeckClone-[\d.]+-mac-arm64\.dmg$/,
  'mac-x64': /^DeckClone-[\d.]+-mac-x64\.dmg$/,
  linux: /^DeckClone-[\d.]+[\w.-]*\.AppImage$/i
}
const REQUIRED = ['win', 'mac-arm64', 'mac-x64']
const INSTALLER = /\.(exe|dmg|AppImage)$/i

/** O primeiro parágrafo das notas da versão, sem a marcação do Markdown. */
function excerpt(body) {
  if (typeof body !== 'string') return ''
  const para =
    body
      .replace(/\r/g, '')
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .find((p) => p && !p.startsWith('#')) ?? ''
  let text = para
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]*>/g, '')
    .replace(/[*_`~]+/g, '')
    .replace(/^\s*[-+]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (text.length > 260) text = `${text.slice(0, text.lastIndexOf(' ', 257))}…`
  return text
}

/** Da resposta do GitHub fica só o que a página usa. É isso que vai para o cache do navegador. */
function summarize(list) {
  if (!Array.isArray(list)) return null
  const published = list
    .filter((r) => r && !r.draft && !r.prerelease && typeof r.tag_name === 'string' && Array.isArray(r.assets) && toDate(r.published_at))
    .sort((a, b) => toDate(b.published_at) - toDate(a.published_at))
  if (!published.length) return null

  const latest = published[0]
  let files = {}
  for (const [key, re] of Object.entries(PATTERN)) {
    const a = latest.assets.find((x) => typeof x?.name === 'string' && re.test(x.name))
    const href = a && safeDownload(a.browser_download_url)
    if (!href) continue
    const hash = typeof a.digest === 'string' && /^sha256:[0-9a-f]{64}$/.test(a.digest) ? a.digest.slice(7) : ''
    files[key] = { href, name: a.name, bytes: Number(a.size) || 0, hash }
  }
  // versão sem algum dos instaladores de Windows e Mac (no meio da publicação, por exemplo): ficam os do HTML
  if (!REQUIRED.every((k) => files[k])) files = null

  let downloads = 0
  for (const r of published) for (const a of r.assets) if (typeof a?.name === 'string' && INSTALLER.test(a.name) && Number.isInteger(a.download_count)) downloads += a.download_count

  return {
    version: latest.tag_name.replace(/^v/, ''),
    date: latest.published_at,
    files,
    downloads,
    since: published[published.length - 1].published_at,
    releases: published.slice(0, 5).map((r) => ({ version: r.tag_name.replace(/^v/, ''), date: r.published_at, url: safeReleasePage(r.html_url), notes: excerpt(r.body) }))
  }
}

// ------- novidades: os textos do HTML valem; versões novas entram com as notas da release

const log = $('#log')
const curated = {}
for (const li of $$('li[data-version]', log)) curated[li.dataset.version] = $('.log-text', li).textContent.trim()

function renderLog(list) {
  if (!Array.isArray(list)) return
  const items = []
  for (const r of list) {
    if (!isVersion(r?.version)) continue
    const li = document.createElement('li')
    li.dataset.version = r.version
    const v = document.createElement('p')
    v.className = 'log-v'
    v.textContent = r.version
    const t = document.createElement('time')
    const d = toDate(r.date)
    if (d) {
      t.dateTime = r.date.slice(0, 10)
      t.textContent = fmtDate.format(d)
    }
    const p = document.createElement('p')
    p.className = 'log-text'
    // as notas das versões no GitHub são em português: a página em inglês só mostra os textos escritos no HTML dela
    const text = curated[r.version] || (!EN && typeof r.notes === 'string' ? r.notes : '')
    p.textContent = text
    const url = safeReleasePage(r.url)
    if (url) {
      const a = document.createElement('a')
      a.href = url
      a.textContent = text ? T.onGitHub : T.notesOnGitHub
      p.append(a)
    }
    li.append(v, t, p)
    items.push(li)
  }
  if (items.length) log.replaceChildren(...items)
}

// ------- quantas vezes os instaladores foram baixados

const fmtMonth = new Intl.DateTimeFormat(LOCALE, { month: 'long', year: 'numeric', timeZone: 'America/Sao_Paulo' })

function renderDownloads(total, since) {
  const el = $('#dl-count')
  const first = toDate(since)
  if (!Number.isInteger(total) || total <= 0 || !first) return
  el.textContent = T.downloads(fmtInt.format(total), fmtMonth.format(first))
  el.hidden = false
}

function applyData(data) {
  if (!data || !isVersion(data.version)) return
  if (data.files && typeof data.files === 'object') {
    for (const [key, f] of Object.entries(data.files)) {
      // o cache passa pela mesma conferência que a resposta do GitHub
      if (!PATTERN[key] || !safeDownload(f?.href) || typeof f.name !== 'string' || !PATTERN[key].test(f.name)) continue
      assets[key] = { href: f.href, name: f.name, size: fmtSize(Number(f.bytes) || 0), hash: /^[0-9a-f]{64}$/.test(f.hash) ? f.hash : '' }
    }
    release.version = data.version
    const d = toDate(data.date)
    if (d) release.date = fmtDate.format(d)
    render()
  }
  renderDownloads(data.downloads, data.since)
  renderLog(data.releases)
}

function readCache() {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE_KEY))
    if (c && typeof c.at === 'number' && Date.now() - c.at < CACHE_MS) return c.data
  } catch {
    // cache ilegível: busca de novo
  }
  return null
}

function writeCache(data) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), data }))
  } catch {
    // navegador sem espaço ou em modo restrito: segue sem cache
  }
}

if (!ogMode) {
  const cached = readCache()
  if (cached) applyData(cached)
  else {
    fetch(API, { headers: { Accept: 'application/vnd.github+json' } })
      .then((r) => (r.ok ? r.json() : null))
      .then((list) => {
        const data = summarize(list)
        if (!data) return
        writeCache(data)
        applyData(data)
      })
      .catch(() => {})
  }
}

// ---------------------------------------------------------------- copiar o SHA-256

document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-copy]')
  if (!btn) return
  const hash = assets[btn.dataset.copy]?.hash
  if (!hash) return
  navigator.clipboard.writeText(hash).then(
    () => {
      btn.textContent = T.copied
      setTimeout(() => (btn.textContent = T.copy), 2000)
    },
    () => {}
  )
})
