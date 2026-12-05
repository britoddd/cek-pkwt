import { useEffect, useState } from 'react'
import { getRegions } from '../api'
import { Icon } from '../components'

const PROBLEMS = [
  ['Aturannya tersebar', 'Di UU Ketenagakerjaan dan perubahannya, peraturan pemerintah, keputusan upah minimum daerah, sampai putusan Mahkamah Konstitusi.'],
  ['Aturannya sedang berubah', 'UU Pelindungan Ketenagakerjaan baru disahkan DPR pada Oktober 2026, dan aturan turunannya terus terbit. Pasal yang kamu temukan di internet bisa saja sudah diubah.'],
  ['Bertanya terasa canggung', 'Pengacara terlalu mahal untuk pekerja baru, dan bertanya ke HR terasa berisiko saat tawaran kerja belum resmi.'],
]

const STEPS = [
  ['Tempel teks kontrak', 'Salin seluruh isi kontrak PKWT atau unggah PDF-nya. NIK, nomor rekening, alamat, dan data pribadi lain disamarkan sebelum dibaca AI.'],
  ['Baca laporannya', 'Setiap klausul dicocokkan dengan pasal dari basis regulasi resmi. Temuan diberi tingkat keparahan, tingkat keyakinan, dan pasal rujukan.'],
  ['Tanyakan ke HR dengan sopan', 'Temuan diubah jadi pertanyaan yang tidak menuduh. Kamu yang meninjau, mengedit, dan mengirimnya.'],
]

const PRINCIPLES = [
  ['Berbasis pasal', 'Setiap temuan menunjuk ke pasal yang nyata, lengkap dengan status berlakunya. Sumbernya dicek ke situs pemerintah setiap hari.', 'PP 35/2021 · Pasal 12 · berlaku'],
  ['Jujur soal batas', 'Kalau sebuah klausul tidak bisa diperiksa, CekPKWT bilang begitu. Tidak ada pasal, angka, atau akibat hukum yang dikarang.', 'Tidak dapat diperiksa'],
  ['Privasi dulu', 'NIK, NPWP, email, telepon, rekening, nama, alamat, dan tempat/tanggal lahir disamarkan sebelum diproses. Kontrakmu tidak disimpan.', '[NIK] [NAMA] [ALAMAT]'],
  ['Kendali di tanganmu', 'CekPKWT tidak pernah mengirim email. Kamu yang meninjau, mengedit, dan memutuskan kapan mengirim.', 'Hanya draf'],
]

// The region count comes from the corpus via /api/regions, so it follows the daily sync.
const limits = (regionCount: number) => [
  <>Hanya kontrak <strong>PKWT</strong>. PKWTT, magang, outsourcing, dan kemitraan belum bisa diperiksa.</>,
  <>Upah minimum baru tersedia untuk <strong>{regionCount ? `${regionCount} wilayah` : 'sebagian wilayah'}</strong> di Pulau Jawa, termasuk DKI Jakarta.</>,
  <>Kontrak dinilai dengan <strong>aturan yang berlaku saat ini</strong>. UU Pelindungan Ketenagakerjaan yang baru disahkan belum dipakai untuk menilai.</>,
  <>Kontrak hasil scan atau foto belum terbaca. PDF harus berisi <strong>teks</strong> yang bisa disalin.</>,
]

export default function Home() {
  const [regionCount, setRegionCount] = useState(0)
  useEffect(() => { getRegions().then((r) => setRegionCount(r.length)).catch(() => {}) }, [])

  return (
    <>
      <section className="container hero" aria-labelledby="hero-title">
        <div className="hero-copy enter">
          <h1 id="hero-title" className="display" tabIndex={-1}><mark className="swipe">Cek dulu</mark>, baru tanda tangan.</h1>
          <p className="lead">
            CekPKWT membaca kontrak PKWT pertamamu dan menandai klausul yang mungkin bertentangan dengan aturan,
            lengkap dengan pasal rujukan dan pertanyaan sopan untuk HR.
          </p>
          <div className="row">
            <a href="#/cek" className="btn btn-highlight btn-lg">Periksa kontrakmu<Icon name="arrowRight" /></a>
            <a href="#/tanya" className="btn btn-quiet btn-lg">Tanya soal aturan</a>
          </div>
        </div>

        {/* The product's own output, set as the contract it reads: the marked clause, the article behind it, the question for HR. */}
        <div className="sheet enter" role="img" aria-label="Contoh: klausul masa percobaan di Pasal 4 ditandai, dengan rujukan PP 35/2021 Pasal 12 dan pertanyaan untuk HR">
          <p className="sheet-title">Perjanjian Kerja Waktu Tertentu</p>
          <div className="clause">
            <p><b>Pasal 3.</b> Perjanjian ini berlaku selama 12 (dua belas) bulan terhitung sejak tanggal mulai bekerja.</p>
            <p className="note note-ok"><Icon name="circleCheck" size={16} />Sesuai PP 35/2021 Pasal 8</p>
          </div>
          <div className="clause">
            <p><b>Pasal 4.</b> <mark className="swipe swipe-late">Karyawan menjalani masa percobaan selama 3 (tiga) bulan.</mark></p>
            <div className="note note-high">
              <span className="note-sev"><Icon name="octagonAlert" size={16} />Keparahan tinggi</span>
              <span>PKWT tidak dapat mensyaratkan masa percobaan. Jika tetap disyaratkan, batal demi hukum.</span>
              <span className="note-cite">PP 35/2021 · Pasal 12</span>
            </div>
          </div>
          <div className="clause">
            <p><b>Pasal 5.</b> Upah pokok sebesar Rp5.200.000 per bulan. Lokasi kerja: Jakarta Selatan.</p>
          </div>
          <div className="sheet-ask">
            <span className="note-label">Pertanyaan untuk HR</span>
            <p>“Apakah masa percobaan 3 bulan di Pasal 4 bisa dihapus, karena kontrak ini PKWT?”</p>
          </div>
        </div>
      </section>

      <section className="section section-surface" aria-labelledby="masalah-title">
        <div className="container split">
          <h2 id="masalah-title" className="h2">Kerugiannya baru terasa setelah tanda tangan.</h2>
          <div className="stack-lg">
            <p className="lead muted">
              Masa percobaan pada PKWT, upah di bawah upah minimum, denda kalau resign lebih awal. Klausul seperti ini
              sering lolos karena kontrak pertama biasanya ditandatangani dengan cepat.
            </p>
            <ol className="ruled">
              {PROBLEMS.map(([title, text], i) => (
                <li key={title}>
                  <span className="ruled-num">{i + 1}</span>
                  <div><h3 className="h3">{title}</h3><p className="muted">{text}</p></div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <section id="cara-kerja" className="section section-ink" aria-labelledby="cara-title">
        <div className="container stack-xl">
          <h2 id="cara-title" className="h2">Tiga langkah sebelum tanda tangan</h2>
          <ol className="steps-row">
            {STEPS.map(([title, text], i) => (
              <li key={title}>
                <span className="step-big" aria-hidden="true">{i + 1}</span>
                <h3 className="h3">{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
          <a href="#/cek" className="btn btn-highlight btn-lg" style={{ alignSelf: 'flex-start' }}>Periksa kontrakmu<Icon name="arrowRight" /></a>
        </div>
      </section>

      <section id="prinsip" className="section section-surface" aria-labelledby="prinsip-title">
        <div className="container stack-xl">
          <h2 id="prinsip-title" className="h2">Berpihak padamu, <mark className="swipe swipe-static">berpegang pada pasal</mark>.</h2>
          <ul className="principles">
            {PRINCIPLES.map(([title, text, proof]) => (
              <li key={title}>
                <h3 className="h3">{title}</h3>
                <p className="muted">{text}</p>
                <p className="proof">{proof}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="batasan" className="section section-sunken" aria-labelledby="batasan-title">
        <div className="container split">
          <div className="stack">
            <h2 id="batasan-title" className="h2">Yang belum bisa kami periksa</h2>
            <p className="muted">Lebih baik jujur sejak awal. Untuk hal di luar daftar ini, tanyakan ke Disnaker atau LBH setempat.</p>
          </div>
          <ul className="ruled ruled-dashed">
            {limits(regionCount).map((text, i) => <li key={i}><Icon name="circleDashed" size={20} /><span>{text}</span></li>)}
          </ul>
        </div>
      </section>
    </>
  )
}
