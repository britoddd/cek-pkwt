import { useCallback, useEffect, useRef, useState } from 'react'
import { draftHrEmail, type CheckResult, type Finding, type HrDraft } from '../api'
import { CopyButton, EmptyState, Icon, Loading, Steps } from '../components'

const SUBJECT = 'Pertanyaan Terkait Draf Kontrak Kerja (PKWT)'
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
const NAME = '[Nama Anda]'
// The name as a whole word only, so "Ani" never matches inside "Anita".
const escapeRe = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const nameRe = (name: string) => new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(name)}(?![\\p{L}\\p{N}])`, 'gu')
// "0812-3456-7890" or "+62 812…" -> "628123456789", the form wa.me expects.
const waNumber = (phone: string) => phone.replace(/\D/g, '').replace(/^0/, '62')

// The input format draft_hr_questions expects: one numbered block per finding.
const findingsText = (findings: Finding[]) =>
  findings.map((f, i) => [
    `${i + 1}. ${f.title}`,
    f.quote && `   Isi kontrak: ${f.quote}`,
    f.issue && `   Potensi masalah: ${f.issue}`,
    f.references.length > 0 && `   Rujukan: ${f.references.map((r) => (r.status ? `${r.label}, status: ${r.status}` : r.label)).join('; ')}`,
    f.hr_question && `   Pertanyaan untuk HR: ${f.hr_question}`,
  ].filter(Boolean).join('\n')).join('\n\n').slice(0, 10_000)

interface Props {
  result: CheckResult | null
  draft: HrDraft | null
  onDraft: (draft: HrDraft) => void
}

export default function HrEmail({ result, draft, onDraft }: Props) {
  const findings = result?.report?.findings ?? []
  const [error, setError] = useState('')
  const [hrEmail, setHrEmail] = useState('')
  const [hrPhone, setHrPhone] = useState('')
  // Kept in memory only, like the HR contacts: the stored draft keeps the [Nama Anda] placeholder.
  const [name, setName] = useState('')
  const requested = useRef(false)

  const generate = useCallback(async () => {
    setError('')
    try {
      const d = await draftHrEmail(findingsText(findings))
      onDraft({ ...d, subject: d.subject || SUBJECT })
    } catch (err) {
      setError((err as Error).message)
    }
  }, [findings, onDraft])

  // Draft once per report; the draft (and the user's edits) live in App state after that.
  useEffect(() => {
    if (findings.length && !draft && !requested.current) {
      requested.current = true
      generate()
    }
  }, [findings.length, draft, generate])

  if (!findings.length) {
    return (
      <EmptyState title="Belum ada temuan untuk ditanyakan">
        <p className="muted">Draf email dibuat dari temuan di laporan pemeriksaan. Periksa kontrakmu dulu.</p>
        <a href="#/cek" className="btn btn-highlight btn-lg" style={{ alignSelf: 'flex-start' }}>Tempel kontrakmu<Icon name="arrowRight" /></a>
      </EmptyState>
    )
  }

  const to = EMAIL.test(hrEmail.trim()) ? hrEmail.trim() : ''
  const who = name.trim()
  // The textarea shows the body with the name filled in; edits are stored with the placeholder back in place.
  const body = draft ? (who ? draft.body.split(NAME).join(who) : draft.body) : ''
  const editBody = (text: string) => draft && onDraft({ ...draft, body: who ? text.replace(nameRe(who), NAME) : text })
  // Gmail's compose window in the browser's signed-in account; no Google login or API access needed.
  const gmail = draft && `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(body)}`
  // Many HR teams reply on WhatsApp rather than by email. Without a number, WhatsApp asks which chat to use.
  const whatsapp = draft && `https://wa.me/${waNumber(hrPhone)}?text=${encodeURIComponent(body)}`

  return (
    <div className="container page">
      <div className="row-between" style={{ alignItems: 'center' }}>
        <a href="#/laporan" className="btn btn-quiet btn-sm back-link"><Icon name="arrowLeft" size={18} />Kembali ke laporan</a>
        <Steps current={3} />
      </div>

      <div className="stack-sm" style={{ gap: 6 }}>
        <h1 className="h1" tabIndex={-1}>Draf pertanyaan untuk HR</h1>
        <p className="muted measure">
          {findings.length} temuan dari laporanmu, ditulis ulang jadi pertanyaan yang sopan dan tidak menuduh. Draf ini belum
          dikirim ke siapa pun: tinjau, edit, lalu kirim sendiri.
        </p>
      </div>

      {error && (
        <div className="alert" role="alert">
          <Icon name="octagonAlert" />
          <span style={{ flex: 1 }}>{error}</span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={generate}>Coba lagi</button>
        </div>
      )}
      {!draft && !error && <Loading>Menyusun draf email dari temuan di laporanmu…</Loading>}

      {draft && (
        <div className="two-col">
          {/* The email itself, set as a letter: address and subject lines on top, the body below. */}
          <section className="main stack" aria-label="Email">
            <div className="letter">
              <div className="letter-line">
                <label htmlFor="hr-email">Kepada</label>
                <input id="hr-email" type="email" autoComplete="off" placeholder="hr@perusahaan.co.id (opsional)"
                  value={hrEmail} onChange={(e) => setHrEmail(e.target.value)} />
              </div>
              <div className="letter-line">
                <label htmlFor="subjek">Subjek</label>
                <input id="subjek" value={draft.subject} onChange={(e) => onDraft({ ...draft, subject: e.target.value })} />
              </div>
              <label htmlFor="isi-email" className="sr-only">Isi email</label>
              <textarea id="isi-email" className="letter-body" rows={16} value={body}
                onChange={(e) => editBody(e.target.value)} aria-describedby="isi-hint" />
            </div>
            {body.includes(NAME) && <p id="isi-hint" className="hint"><mark className="mono">{NAME}</mark> Isi namamu di panel kanan, atau ganti sebelum mengirim.</p>}
          </section>

          <aside className="aside" aria-label="Kirim">
            <section className="card send-card" aria-labelledby="kirim-title">
              <h2 id="kirim-title" className="card-title panel-title">Kirim sendiri</h2>
              <div className="field">
                <label htmlFor="nama" className="label">Nama kamu</label>
                <input id="nama" className="input" autoComplete="name" placeholder="Nama lengkap"
                  value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <CopyButton text={`Subjek: ${draft.subject}\n\n${body}`} label="Salin teks email" className="btn btn-highlight" />
              <a href={gmail ?? undefined} target="_blank" rel="noopener noreferrer" className="btn btn-gmail"><Icon name="mail" size={18} />Buka di Gmail</a>
              <div className="field send-wa">
                <label htmlFor="hr-wa" className="label">WhatsApp HR <span className="muted" style={{ fontWeight: 500 }}>(opsional)</span></label>
                <input id="hr-wa" type="tel" inputMode="tel" className="input" autoComplete="off" placeholder="0812 3456 7890"
                  value={hrPhone} onChange={(e) => setHrPhone(e.target.value)} />
                <a href={whatsapp ?? undefined} target="_blank" rel="noopener noreferrer" className="btn btn-whatsapp"><Icon name="messageCircle" size={18} />Kirim lewat WhatsApp</a>
              </div>
              <p className="hint send-note"><Icon name="lock" size={14} />CekPKWT tidak pernah mengirim pesan. Nama dan kontak HR tidak dikirim ke server kami.</p>
            </section>

            <section className="card stack-sm" aria-labelledby="tips-title">
              <h2 id="tips-title" className="card-title panel-title">Sebelum mengirim</h2>
              <ol className="tips">
                {[
                  ['Bertanya, bukan menuduh', 'Pakai kalimat tanya. Hindari kata seperti “ilegal” atau “melanggar”.'],
                  ['Simpan jawabannya', 'Minta penjelasan tertulis dan simpan balasan HR bersama draf kontrakmu.'],
                  ['Belum jelas? Cari pendampingan', 'Hubungi LBH atau Dinas Tenaga Kerja setempat sebelum tanda tangan.'],
                ].map(([title, text]) => (
                  <li key={title}><strong>{title}</strong><span className="muted">{text}</span></li>
                ))}
              </ol>
            </section>
          </aside>
        </div>
      )}
    </div>
  )
}
