import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { CheckResult, Finding, Severity } from '../api'
import { CitedText, ConfirmDialog, CopyButton, Disclaimer, EmptyState, Icon, Paragraphs, SeverityBadge, References, Steps, type IconName } from '../components'
import { TTL_MINUTES } from '../storage'

const LEVELS: { level: Severity; label: string; icon: IconName }[] = [
  { level: 'tinggi', label: 'Tinggi', icon: 'octagonAlert' },
  { level: 'sedang', label: 'Sedang', icon: 'triangleAlert' },
  { level: 'rendah', label: 'Rendah', icon: 'info' },
]

// A public GitHub issue, prefilled with the finding's title and articles only: never the contract text,
// which can still hold the reader's or the company's details.
const ISSUES_URL = 'https://github.com/britoddd/cek-pkwt/issues/new'
const reportErrorUrl = (f: Finding) => {
  const body = [
    `Temuan: ${f.title}`,
    `Pasal yang dirujuk: ${f.references.map((r) => r.label).join('; ') || '-'}`,
    '',
    'Apa yang keliru menurutmu?',
    '',
    '(Jangan tempel isi kontrak atau data pribadi. Laporan ini bisa dilihat publik.)',
  ].join('\n')
  return `${ISSUES_URL}?${new URLSearchParams({ title: `Laporan kesalahan: ${f.title}`, labels: 'laporan-kesalahan', body })}`
}

// Only the clause itself: the model sometimes adds its reasoning and raw citations after a colon, a dash,
// a second sentence, ", karena …", or a "sesuai [UU … | Pasal …]".
const EXTRA = /:\*?\s|\s[–—-]\s|\.\s+(?=[A-Z])|,\s+karena\s|,?\s+(?:(?:sesuai|selaras|dirujuk|konsisten|mengacu)\s+(?:dengan\s+|ke\s+|pada\s+)?)?\[/
const clauseOnly = (item: string) => item.split(EXTRA)[0].replace(/^\*+|[*.\s]+$/g, '').trim()
// "Tidak ada klausul yang masuk kategori ini…" is the model saying the list is empty, not an item.
// Real items such as "Tidak ada klausul yang jelas tentang komponen upah" are kept.
const NONE = /^tidak ada (?:klausul|temuan) yang\b.*\b(?:bagian ini|kategori|(?:dapat|bisa) diperiksa|di luar|memerlukan pemeriksaan|(?:berdasarkan|dari) data)/i
const clauses = (items: string[]) => items.filter((i) => !NONE.test(i)).map(clauseOnly).filter(Boolean)
// The disclaimer at the bottom of the page already says this: drop the sentence that mentions "nasihat
// hukum" and anything after it ("Ini bukan nasihat hukum. …", "Saya tidak memberikan nasihat hukum; …").
const withoutDisclaimer = (note: string) => note.replace(/(^|[.!?]\s+)[^.!?]*\bnasihat hukum\b[\s\S]*$/i, '$1').trim()

const questionsText = (findings: Finding[]) =>
  ['Pertanyaan terkait draf kontrak PKWT:', ...findings.map((f, i) => `${i + 1}. ${f.hr_question}`)].join('\n')

export default function Report({ result, onClear }: { result: CheckResult | null; onClear: () => void }) {
  // Categories the reader has hidden (severity levels, 'ok', 'unchecked'). None hidden, i.e. every
  // checkbox ticked and every chip in colour, is the default and shows everything.
  const [hidden, setHidden] = useState<string[]>([])
  const [confirming, setConfirming] = useState(false)
  if (!result) {
    return (
      <EmptyState title="Belum ada laporan">
        <p className="muted">Laporan disimpan di browser ini sampai {TTL_MINUTES} menit setelah terakhir dibuka, lalu terhapus otomatis. Tempel kontrakmu untuk memulai pemeriksaan.</p>
        <a href="#/cek" className="btn btn-highlight btn-lg" style={{ alignSelf: 'flex-start' }}>Tempel kontrakmu<Icon name="arrowRight" /></a>
      </EmptyState>
    )
  }

  const { report } = result
  const checkedAt = new Date(result.checkedAt).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  const header = (
    <div className="row-between" style={{ alignItems: 'center' }}>
      <div className="stack-sm" style={{ gap: 6 }}>
        <h1 className="h1 balance" tabIndex={-1}>{report ? 'Laporan pemeriksaan kontrak' : 'Hasil pemeriksaan'}</h1>
        <p className="small muted">Diperiksa {checkedAt}</p>
      </div>
      <a href="#/cek" className="btn btn-secondary no-print">Cek kontrak lain</a>
    </div>
  )

  // The model answered outside the report format (e.g. not a PKWT): show its text as is.
  if (!report) {
    return (
      <div className="container page">
        <Steps current={2} />
        {header}
        <div className="card card-raised card-accent stack measure"><Paragraphs text={result.markdown} /></div>
      </div>
    )
  }

  const regimeAt = report.summary.search(/rezim aturan\s*:/i)
  const lead = regimeAt >= 0 ? report.summary.slice(0, regimeAt).trim() : report.summary
  const regime = regimeAt >= 0 ? report.summary.slice(regimeAt).replace(/^rezim aturan\s*:\s*/i, '') : ''
  const findings = report.findings // sorted most severe first by the backend
  const questions = findings.filter((f) => f.hr_question)
  const noIssues = clauses(report.no_issues)
  const unchecked = clauses(report.unchecked)
  const notes = report.notes.map(withoutDisclaimer).filter(Boolean)

  const chips = [
    ...LEVELS.map(({ level, label, icon }) => ({
      key: level as string, cls: `sev-${level}`, icon, label,
      count: findings.filter((f) => f.severity === level).length,
    })),
    { key: 'ok', cls: 'sev-ok', icon: 'circleCheck' as IconName, label: 'Tanpa masalah', count: noIssues.length },
    { key: 'unchecked', cls: 'sev-unchecked', icon: 'circleDashed' as IconName, label: 'Tidak dapat diperiksa', count: unchecked.length },
  ].filter((c) => c.count > 0)
  const toggle = (key: string) => setHidden((off) => (off.includes(key) ? off.filter((k) => k !== key) : [...off, key]))
  // A finding without a severity has no checkbox, so it only shows while nothing is hidden.
  const shows = (key: string | null) => hidden.length === 0 || (key !== null && !hidden.includes(key))
  const allHidden = chips.length > 0 && chips.every((c) => hidden.includes(c.key))
  // Summary chips: with everything showing, a click shows only that category. After that they toggle,
  // and clicking the last category still shown brings everything back. (The checkboxes simply toggle.)
  const chipClick = (key: string) => {
    const shown = chips.filter((c) => !hidden.includes(c.key))
    if (hidden.length === 0) setHidden(chips.map((c) => c.key).filter((k) => k !== key))
    else if (shown.length === 1 && shown[0].key === key) setHidden([])
    else toggle(key)
  }
  // Keep each finding's original number so its id, label and "Isi laporan" entry stay the same when filtered.
  const visible = findings.map((f, i) => ({ f, n: i + 1 })).filter(({ f }) => shows(f.severity))

  return (
    <div className="container page">
      <Steps current={2} />
      <section className="stack-lg" aria-label="Ringkasan">
        {header}
        <div className="report-summary">
          <p className="summary-lead">
            {lead.split(/(\d+ potensi masalah)/i).map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : <CitedText key={i} text={part} />))}
          </p>
          {regime && <p className="summary-regime"><strong>Rezim aturan:</strong> {regime}</p>}

          {/* How the checked clauses split by category: a bar sized by count, then one toggle per category
              (see chipClick) that filters the report. */}
          {chips.length > 0 && (
            <div className="breakdown">
              <div className="breakdown-bar" aria-hidden="true">
                {chips.map((c) => <span key={c.key} data-key={c.key} className={shows(c.key) ? undefined : 'is-off'} style={{ flexGrow: c.count }} />)}
              </div>
              <ul className="breakdown-keys" aria-label="Saring laporan">
                {chips.map((c) => (
                  <li key={c.key}>
                    <button type="button" className="breakdown-key" data-key={c.key} aria-pressed={shows(c.key)} onClick={() => chipClick(c.key)}>
                      <Icon name={c.icon} size={16} /><strong>{c.count}</strong>{c.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      <div className="two-col">
        <div className="main stack" style={{ gap: 40 }}>
          {allHidden && (
            <p className="card">
              Semua kategori sedang disembunyikan.{' '}
              <button type="button" className="link-btn" onClick={() => setHidden([])}>Tampilkan semua</button>
            </p>
          )}

          {(hidden.length === 0 || visible.length > 0) && <section id="bagian-temuan" className="stack-lg jump-target" aria-labelledby="temuan-title" tabIndex={-1}>
            <h2 id="temuan-title" className="section-title">
              Potensi masalah ({hidden.length > 0 ? `${visible.length} dari ${findings.length}` : findings.length})
            </h2>
            {findings.length === 0 ? (
              <p className="card row" style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
                <span style={{ color: 'var(--color-severity-ok)', display: 'inline-flex' }}><Icon name="circleCheck" /></span>
                <span>
                  Tidak ada potensi masalah yang ditemukan dari pasal di basis regulasi kami.
                  {unchecked.length > 0 && ' Tetap baca bagian “Tidak dapat diperiksa” di bawah.'}
                </span>
              </p>
            ) : visible.map(({ f, n }) => <FindingCard key={n} finding={f} index={n} />)}
          </section>}

          {noIssues.length > 0 && shows('ok') && (
            <section id="bagian-aman" className="stack jump-target" aria-labelledby="aman-title" tabIndex={-1}>
              <h2 id="aman-title" className="section-title title-icon title-ok"><Icon name="circleCheck" size={24} />Klausul tanpa masalah yang ditemukan</h2>
              <ul className="check-list">
                {noIssues.map((item, i) => <li key={i}><Icon name="circleCheck" /><span><CitedText text={item} /></span></li>)}
              </ul>
            </section>
          )}

          {unchecked.length > 0 && shows('unchecked') && (
            <section id="bagian-tidak" className="stack jump-target" aria-labelledby="tidak-title" tabIndex={-1}>
              <div className="stack-sm" style={{ gap: 4 }}>
                <h2 id="tidak-title" className="section-title title-icon title-unchecked"><Icon name="circleDashed" size={24} />Tidak dapat diperiksa</h2>
                <p className="muted">Klausul ini tidak cocok dengan pasal mana pun di basis regulasi kami. Ini bukan berarti aman atau bermasalah.</p>
              </div>
              <ul className="unchecked-list">
                {unchecked.map((item, i) => <li key={i}><Icon name="circleDashed" /><span><CitedText text={item} /></span></li>)}
              </ul>
            </section>
          )}

          {notes.length > 0 && (
            <section id="bagian-catatan" className="stack-sm jump-target" aria-labelledby="catatan-title" tabIndex={-1}>
              <h2 id="catatan-title" className="card-title">Catatan</h2>
              {notes.map((note, i) => <p key={i} className="muted"><CitedText text={note} /></p>)}
            </section>
          )}

          <Disclaimer className="disclaimer" />
        </div>

        <aside className="aside report-aside no-print" aria-label="Tindakan dan filter laporan">
          <section className="card summary-actions" aria-label="Tindakan">
            {findings.length > 0 && <a href="#/email-hr" className="btn btn-highlight"><Icon name="mail" />Draf konfirmasi ke HR</a>}
            {questions.length > 0 && <CopyButton text={questionsText(questions)} label="Salin semua pertanyaan" className="btn btn-secondary" />}
            <button type="button" className="btn btn-secondary" onClick={() => print()}><Icon name="download" size={18} />Simpan sebagai PDF</button>
            <p className="hint">
              Tersimpan sementara di browser ini, tidak di server kami, dan terhapus {TTL_MINUTES} menit setelah terakhir dibuka.{' '}
              <button type="button" className="link-btn" onClick={() => setConfirming(true)}>
                Hapus sekarang
              </button>
            </p>
          </section>
          {/* The chatbot gets its own card: the next step when a finding is unclear. */}
          <section className="card-dark ask-card" aria-labelledby="bantuan-title">
            <h2 id="bantuan-title" className="card-title panel-title">Masih ragu soal aturannya?</h2>
            <p className="small">Tanyakan ke chatbot yang menjawab dari basis regulasi CekPKWT.</p>
            <a href="#/tanya" className="btn btn-highlight"><Icon name="messageCircle" size={18} />Tanya AI soal aturan</a>
          </section>
          {/* The same filters as the summary chips, as checkboxes: ticked = shown. None ticked shows everything. */}
          {chips.length > 0 && (
            <section className="card stack-sm filter-panel" role="group" aria-labelledby="filter-title">
              <h2 id="filter-title" className="card-title panel-title">Filter</h2>
              {chips.map((c) => (
                <label key={c.key} className="filter-option">
                  <input type="checkbox" checked={shows(c.key)} onChange={() => toggle(c.key)} />
                  <span className={`filter-icon ${c.cls}`}><Icon name={c.icon} size={16} /></span>
                  <span className="filter-label">{c.label}</span>
                  <span className="small muted">{c.count}</span>
                </label>
              ))}
              {hidden.length > 0 && (
                <button type="button" className="link-btn small" style={{ alignSelf: 'flex-start' }} onClick={() => setHidden([])}>Tampilkan semua</button>
              )}
            </section>
          )}
          <section className="card legend-card no-print" aria-label="Keterangan">
            <details className="legend no-print">
              <summary>Apa arti keparahan dan keyakinan?</summary>
              <dl>
                <dt>Keparahan tinggi</dt>
                <dd>Berdampak langsung pada upah atau hak utama.</dd>
                <dt>Keparahan sedang dan rendah</dt>
                <dd>Dampaknya lebih kecil, tetapi tetap sebaiknya dikonfirmasi ke HR.</dd>
                <dt>Keyakinan</dt>
                <dd>Seberapa jelas dasarnya. Tinggi: klausul eksplisit dan pasalnya jelas. Sedang: perlu interpretasi. Rendah: klausulnya ambigu.</dd>
              </dl>
            </details>
          </section>
        </aside>
      </div>
      <ConfirmDialog open={confirming} title="Hapus data dari browser ini?" confirmLabel="Hapus sekarang"
        onConfirm={onClear} onClose={() => setConfirming(false)}>
        <p>Laporan, draf email, dan percakapan Tanya aturan dihapus dari browser ini. Tindakan ini tidak bisa dibatalkan.</p>
      </ConfirmDialog>
    </div>
  )
}

// Also the home page preview, so the example looks exactly like a real report.
// defaultOpen=false (home preview) starts collapsed, showing the peek with its "Tampilkan detail" toggle.
// example: the home page's sample finding, which has nothing to report as an error.
export function FindingCard({ finding: f, index, defaultOpen = true, example = false }: { finding: Finding; index: number; defaultOpen?: boolean; example?: boolean }) {
  const missingQuote = !f.quote || /^tidak (disebutkan|ada)/i.test(f.quote)
  const [open, setOpen] = useState(defaultOpen)
  const showBtn = useRef<HTMLButtonElement>(null)
  const details = useRef<HTMLDivElement>(null)
  const clip = useRef<HTMLDivElement>(null)
  // Slide the island as one block from under the header: the clip's height and the island's offset run
  // the same animation, so the island's bottom edge stays on the visible edge throughout. The resting
  // open/closed states are plain CSS; this only animates between them.
  const slide = (opening: boolean) => {
    const c = clip.current, d = details.current
    if (!c || !d || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    c.getAnimations().concat(d.getAnimations()).forEach((a) => a.cancel())
    const h = d.offsetHeight
    const timing = { duration: 300, easing: 'cubic-bezier(0.2, 0, 0, 1)' }
    const height = [{ height: '0px' }, { height: `${h}px` }]
    const move = [{ translate: `0 -${h}px` }, { translate: '0 0' }]
    c.classList.add('is-animating')
    const a = c.animate(opening ? height : height.reverse(), timing)
    d.animate(opening ? move : move.reverse(), timing)
    a.onfinish = a.oncancel = () => c.classList.remove('is-animating')
  }
  // Each toggle removes itself, so focus moves to what replaces it (flushSync renders that first).
  const show = () => { flushSync(() => setOpen(true)); slide(true); details.current?.focus({ preventScroll: true }) }
  const hide = () => { flushSync(() => setOpen(false)); slide(false); showBtn.current?.focus({ preventScroll: true }) }
  // "Simpan sebagai PDF" and Ctrl+P print every finding in full; flushSync renders before the print snapshot.
  useEffect(() => {
    const expand = () => flushSync(() => setOpen(true))
    addEventListener('beforeprint', expand)
    return () => removeEventListener('beforeprint', expand)
  }, [])
  return (
    <article id={`temuan-${index}`} className="finding jump-target" data-severity={f.severity ?? ''} aria-labelledby={`temuan-${index}-judul`} tabIndex={-1}>
      {/* Header island (always shown): number | title | badge, then the contract clause under the title. */}
      <div className="card finding-card">
        <span className="finding-num">{String(index).padStart(2, '0')}</span>
        <h3 id={`temuan-${index}-judul`} className="finding-title balance">{f.title}</h3>
        {f.severity && <SeverityBadge level={f.severity} />}
        {missingQuote
          ? <p className="missing finding-clause">Tidak disebutkan di kontrak.</p>
          : <blockquote className="quote finding-clause"><mark>“{f.quote}”</mark></blockquote>}
      </div>
      {/* Collapsed: the details island peeks out under the header as a short strip holding the toggle. */}
      {!open && (
        <div className="finding-peek no-print">
          <button type="button" ref={showBtn} className="finding-toggle finding-show" aria-expanded={false} aria-controls={`temuan-${index}-isi`} onClick={show}>
            <Icon name="chevronDown" size={18} />Tampilkan detail
            <span className="sr-only">: {f.title}</span>
          </button>
        </div>
      )}
      {/* Closed, the details stay in the page (so they can slide) but are inert, so focus and screen
          readers skip them. See slide() for the animation. */}
      <div className={`drawer${open ? ' is-open' : ''}`}>
      <div className="drawer-clip" ref={clip}>
      <div id={`temuan-${index}-isi`} ref={details} className="finding-body jump-target" tabIndex={-1} inert={!open}>
      {f.issue && (
        <div className="finding-section">
          <span className="kicker">Potensi masalah</span>
          <p><CitedText text={f.issue} /></p>
        </div>
      )}
      {f.references.length > 0 && (
        <div className="finding-section">
          <span className="kicker">Pasal terkait</span>
          <References items={f.references} />
        </div>
      )}
      {f.severity === 'tinggi' && (
        <p className="confirm-note"><Icon name="info" size={18} />Konfirmasi dulu ke HR, atau ke LBH atau Disnaker, sebelum menolak atau menandatangani kontrak karena temuan ini.</p>
      )}
      {f.confidence && (
        <div className="finding-section confidence" data-level={f.confidence.toLowerCase()}>
          <span className="kicker">Keyakinan AI</span>
          {/* Three steps for rendah / sedang / tinggi, coloured red → amber → green; the word carries the meaning. */}
          <p className="confidence-value">
            <span className="meter" aria-hidden="true"><i /><i /><i /></span>
            <strong>{f.confidence.charAt(0).toUpperCase() + f.confidence.slice(1)}</strong>
          </p>
        </div>
      )}
      {f.hr_question && (
        <div className="finding-section">
          <span className="kicker">Pertanyaan untuk HR</span>
          {/* Icon-only copy button, as tall as the question; its name comes from `name`. */}
          <div className="hr-row">
            <p className="hr-question">{f.hr_question}</p>
            <span className="hr-copy no-print"><CopyButton text={f.hr_question} name={`Salin pertanyaan ${index}`} /></span>
          </div>
        </div>
      )}
      {!example && <p className="report-error no-print">
        Temuan ini keliru? <a href={reportErrorUrl(f)} target="_blank" rel="noopener noreferrer">Laporkan kesalahan</a> agar kami perbaiki.
      </p>}
      <button type="button" className="finding-toggle no-print" aria-expanded={true} aria-controls={`temuan-${index}-isi`} onClick={hide}>
        <Icon name="chevronDown" size={18} />Sembunyikan detail
        <span className="sr-only">: {f.title}</span>
      </button>
      </div>
      </div>
      </div>
    </article>
  )
}
