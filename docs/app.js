// Site do Deck Clone. Sem dependências: detecta o sistema, busca a versão mais recente no GitHub e anima a demonstração.
// Sem JavaScript a página continua valendo: os links e os números da última versão conhecida já estão no HTML.
'use strict'

const RELEASES = 'https://github.com/hugokaique/deckclone-releases/releases'
const API = 'https://api.github.com/repos/hugokaique/deckclone-releases/releases/latest'
const $ = (sel, root = document) => root.querySelector(sel)
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)]

const ogMode = new URLSearchParams(location.search).has('og')
if (ogMode) document.documentElement.classList.add('og')

// ---------------------------------------------------------------- demonstração da conferência

const ledger = $('#ledger')
const rows = $$('.ledger-rows li', ledger)
const verdict = $('#ledger-verdict')
const replay = $('#ledger-replay')
const LABEL = { wait: 'na fila', last: 'por último', copying: 'copiando', checking: 'conferindo', ok: '✓ igual' }
let timers = []

function setRow(li, state) {
  li.dataset.state = state
  $('.state', li).textContent = LABEL[state]
}

function finishLedger() {
  rows.forEach((li) => setRow(li, 'ok'))
  ledger.classList.remove('is-running')
  ledger.classList.add('is-done')
  verdict.textContent = `${rows.length} de ${rows.length} arquivos iguais ao original. A biblioteca do Rekordbox entrou por último, de uma vez.`
  replay.hidden = ogMode
}

/** Os arquivos passam um a um; os dois da biblioteca ficam esperando e entram juntos no fim, como no app. */
function playLedger() {
  timers.forEach(clearTimeout)
  timers = []
  ledger.classList.remove('is-done')
  ledger.classList.add('is-running')
  replay.hidden = true
  verdict.textContent = 'Copiando e conferindo.'
  const library = rows.filter((li) => 'library' in li.dataset)
  const files = rows.filter((li) => !('library' in li.dataset))
  files.forEach((li) => setRow(li, 'wait'))
  library.forEach((li) => setRow(li, 'last'))
  const at = (ms, fn) => timers.push(setTimeout(fn, ms))
  let t = 500
  for (const li of files) {
    at(t, () => setRow(li, 'copying'))
    at(t + 330, () => setRow(li, 'checking'))
    at(t + 660, () => setRow(li, 'ok'))
    t += 700
  }
  at(t + 150, () => library.forEach((li) => setRow(li, 'copying')))
  at(t + 600, () => library.forEach((li) => setRow(li, 'checking')))
  at(t + 1050, finishLedger)
}

replay.addEventListener('click', playLedger)
if (ogMode || matchMedia('(prefers-reduced-motion: reduce)').matches) finishLedger()
else playLedger()

// ---------------------------------------------------------------- telas do app

const SHOTS = {
  copiar: {
    alt: 'Tela Copiar pendrive: o pendrive ELETRONICAS escolhido como origem, o KINGSTON como destino e a estimativa de tempo da cópia.',
    caption: 'Escolha de onde e para onde. Antes de começar, o app mede a velocidade dos dois pendrives e diz quanto tempo a cópia e a conferência vão levar.'
  },
  conferindo: {
    alt: 'Tela da cópia em andamento, na etapa Conferindo o conteúdo, com arquivos, dados, velocidade e tempo restante.',
    caption: 'Depois de gravar, o app relê o destino e compara com a origem. Dá para cancelar: rodar de novo retoma de onde parou e nada é apagado.'
  },
  'checar-gig': {
    alt: 'Tela Checar para a gig com o veredito "Pode tocar, com ressalvas" e a lista do que foi conferido.',
    caption: 'Um veredito antes de sair de casa: formato do pendrive, leitura de todos os arquivos, biblioteca e músicas que ficaram fora das playlists.'
  },
  'comparar-discos': {
    alt: 'Tela Comparar dois discos: quantas músicas há em cada disco, quantas estão nos dois e quantas faltam em cada um.',
    caption: 'O que falta em cada disco, já marcado para copiar. Quando os dois têm biblioteca do Rekordbox, as músicas entram nela com análises e capas.'
  },
  biblioteca: {
    alt: 'Tela Biblioteca com as playlists do pendrive e a lista de faixas.',
    caption: 'As playlists e faixas como o Rekordbox exportou, com o título completo, e o aviso de músicas sem arquivo.'
  }
}

const tabs = $$('.shots-tabs [role="tab"]')
const shotImg = $('#shot-img')
const shotCaption = $('#shot-caption')
const shotPanel = $('#shot-panel')

function showShot(tab, focus = false) {
  const shot = SHOTS[tab.dataset.shot]
  if (!shot) return
  for (const t of tabs) {
    const on = t === tab
    t.setAttribute('aria-selected', String(on))
    t.tabIndex = on ? 0 : -1
  }
  shotImg.src = `img/${tab.dataset.shot}.webp`
  shotImg.alt = shot.alt
  shotCaption.textContent = shot.caption
  shotPanel.setAttribute('aria-labelledby', tab.id)
  if (focus) tab.focus()
}

tabs.forEach((tab, i) => {
  tab.addEventListener('click', () => showShot(tab))
  tab.addEventListener('keydown', (e) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    e.preventDefault()
    showShot(tabs[(i + step + tabs.length) % tabs.length], true)
  })
})

// ---------------------------------------------------------------- baixar: sistema detectado e versão mais recente

const fmtDate = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Sao_Paulo' })
const fmtSize = (bytes) => `${Math.round(bytes / 1048576)} MB`

/** Os três arquivos, como estão no HTML (a última versão conhecida) até a resposta do GitHub chegar. */
const assets = {}
for (const card of $$('.file[data-asset]')) {
  assets[card.dataset.asset] = {
    card,
    href: $('[data-href]', card).href,
    name: $('[data-name]', card).textContent,
    size: $('[data-size]', card).textContent,
    hash: $('[data-hash]', card).textContent
  }
}
const release = { version: '0.14.0', date: '10 de dezembro de 2026' }

function detectSystem() {
  const ua = navigator.userAgent
  const platform = navigator.userAgentData?.platform || navigator.platform || ''
  // o iPad se apresenta como Mac: o que o entrega é a tela de toque
  if (/android|iphone|ipad|ipod/i.test(ua) || (/mac/i.test(platform) && navigator.maxTouchPoints > 1)) return 'mobile'
  if (/win/i.test(platform) || /windows/i.test(ua)) return 'win'
  if (/mac/i.test(platform) || /mac os x/i.test(ua)) return 'mac'
  return 'other'
}

let system = detectSystem()
let mine = system === 'win' ? 'win' : system === 'mac' ? 'mac-arm64' : null

const mainBtn = $('#dl-main')
const mainMeta = $('#dl-meta')
const mainAlt = $('#dl-alt')

async function shareLink(e) {
  e.preventDefault()
  const url = location.origin + location.pathname
  try {
    if (navigator.share) await navigator.share({ title: 'Deck Clone', text: 'Baixar o Deck Clone no computador', url })
    else {
      await navigator.clipboard.writeText(url)
      mainBtn.textContent = 'Link copiado'
    }
  } catch {
    // a pessoa fechou a folha de compartilhamento: nada a fazer
  }
}

function render() {
  for (const [key, a] of Object.entries(assets)) {
    $('[data-href]', a.card).href = a.href
    $('[data-name]', a.card).textContent = a.name
    $('[data-size]', a.card).textContent = a.size
    $('[data-hash]', a.card).textContent = a.hash
    $('.hash', a.card).hidden = !a.hash
    const isMine = key === mine
    a.card.classList.toggle('is-mine', isMine)
    let note = $('.file-mine-note', a.card)
    if (isMine && !note) {
      note = document.createElement('p')
      note.className = 'file-mine-note'
      note.textContent = 'Para este computador'
      a.card.prepend(note)
    } else if (!isMine && note) note.remove()
  }
  $('#dl-version').textContent = `Versão ${release.version}, publicada em ${release.date}. Depois de instalado, o app se atualiza sozinho.`
  $('#cmd-win').textContent = `Get-FileHash .\\${assets.win.name} -Algorithm SHA256`
  $('#cmd-mac').textContent = `shasum -a 256 ${assets[mine === 'mac-x64' ? 'mac-x64' : 'mac-arm64'].name}`

  const version = `Versão ${release.version}, de ${release.date}.`
  mainBtn.removeEventListener('click', shareLink)
  if (system === 'mobile') {
    mainBtn.textContent = 'Mandar o link para o computador'
    mainBtn.href = '#baixar'
    mainBtn.addEventListener('click', shareLink)
    mainMeta.textContent = `O Deck Clone roda em Windows e Mac. ${version}`
    mainAlt.firstElementChild.textContent = 'Ver os arquivos para baixar'
  } else if (system === 'other') {
    mainBtn.textContent = 'Ver os arquivos para baixar'
    mainBtn.href = '#baixar'
    mainMeta.textContent = `Por enquanto só para Windows e Mac. ${version}`
    mainAlt.hidden = true
  } else {
    const a = assets[mine]
    mainBtn.href = a.href
    mainBtn.textContent = system === 'win' ? 'Baixar para Windows' : 'Baixar para Mac'
    mainMeta.textContent =
      mine === 'win'
        ? `${version} ${a.size}. Windows 10 ou 11 de 64 bits.`
        : mine === 'mac-arm64'
          ? `${version} ${a.size}. Para Mac com Apple Silicon.`
          : `${version} ${a.size}. Para Mac com Intel.`
    mainAlt.firstElementChild.textContent = system === 'win' ? 'Mac, outros arquivos e como conferir o download' : 'Mac com Intel, Windows e como conferir o download'
    if (mine === 'mac-x64') mainAlt.firstElementChild.textContent = 'Mac com Apple Silicon, Windows e como conferir o download'
  }
}

render()

// Mac: o navegador nem sempre diz se o processador é Intel; quando diz, o botão principal acompanha
if (system === 'mac' && navigator.userAgentData?.getHighEntropyValues) {
  navigator.userAgentData
    .getHighEntropyValues(['architecture'])
    .then((v) => {
      if (v.architecture === 'x86') {
        mine = 'mac-x64'
        render()
      }
    })
    .catch(() => {})
}

/** Só endereços do próprio repositório de versões entram nos botões. */
const safeUrl = (u) => (typeof u === 'string' && u.startsWith(`${RELEASES}/download/`) ? u : null)

const PATTERN = { win: /^DeckClone-Setup-[\d.]+\.exe$/, 'mac-arm64': /^DeckClone-[\d.]+-mac-arm64\.dmg$/, 'mac-x64': /^DeckClone-[\d.]+-mac-x64\.dmg$/ }

function applyRelease(rel) {
  if (!rel || typeof rel.tag_name !== 'string' || !Array.isArray(rel.assets)) return
  const found = {}
  for (const [key, re] of Object.entries(PATTERN)) {
    const a = rel.assets.find((x) => typeof x.name === 'string' && re.test(x.name))
    const href = a && safeUrl(a.browser_download_url)
    if (!href) return // versão sem algum dos três arquivos: fica o que já estava na página
    const digest = typeof a.digest === 'string' && /^sha256:[0-9a-f]{64}$/.test(a.digest) ? a.digest.slice(7) : ''
    found[key] = { href, name: a.name, size: fmtSize(a.size), hash: digest }
  }
  for (const [key, data] of Object.entries(found)) Object.assign(assets[key], data)
  release.version = rel.tag_name.replace(/^v/, '')
  const published = new Date(rel.published_at)
  if (!Number.isNaN(published.getTime())) release.date = fmtDate.format(published)
  render()
}

if (!ogMode) {
  fetch(API, { headers: { Accept: 'application/vnd.github+json' } })
    .then((r) => (r.ok ? r.json() : null))
    .then(applyRelease)
    .catch(() => {})
}

// ---------------------------------------------------------------- copiar o SHA-256

document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-copy]')
  if (!btn) return
  const hash = $('[data-hash]', btn.closest('.hash'))?.textContent
  if (!hash) return
  navigator.clipboard.writeText(hash).then(
    () => {
      btn.textContent = 'Copiado'
      setTimeout(() => (btn.textContent = 'Copiar'), 2000)
    },
    () => {}
  )
})
