window.UTU = window.UTU || {};

window.UTU.LandingPage = function LandingPage({ onOpenLogin, onOpenRegister, onQuickStudentDemo, defaultStudent }) {
  const Icon = window.UTU.Icon;

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col justify-between pt-20 selection:bg-sky-500 selection:text-white">
      {/* Top Navbar Guest */}
      <header className="border-b border-slate-800/80 bg-slate-900/90 backdrop-blur fixed top-0 inset-x-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-white/95 p-1.5 flex items-center justify-center shadow-lg shadow-sky-500/20 border border-white/30 shrink-0">
              <img
                src="/assets/Logo_Universitas_Teuku_Umar.png"
                alt="Logo Universitas Teuku Umar"
                className="w-full h-full object-contain"
                onError={(e) => {
                  e.target.style.display = 'none';
                  e.target.parentElement.innerHTML = '<span class="text-sky-900 font-black text-sm">UTU</span>';
                }}
              />
            </div>
            <div>
              <div className="text-sm sm:text-base font-bold text-white tracking-tight flex items-center gap-2">
                Sentra Lomba &amp; Kolaborasi
                <span className="hidden sm:inline-flex text-[10px] font-semibold uppercase tracking-widest px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-400 border border-sky-500/20">
                  UTU Juara
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-400">Universitas Teuku Umar</p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              onClick={onOpenLogin}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-slate-800/80 hover:bg-slate-700 text-sky-300 border border-sky-500/30 transition-all"
            >
              <Icon name="log-in" className="w-4 h-4" />
              Masuk
            </button>
            <button
              onClick={onOpenRegister}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 hover:from-sky-400 hover:to-indigo-500 text-white shadow-lg shadow-sky-500/25 transition-all"
            >
              <Icon name="user-plus" className="w-4 h-4" />
              Daftar
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16 flex flex-col items-center justify-center text-center relative">
        {/* Glow decoration */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[300px] bg-sky-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute top-1/3 left-1/3 -translate-x-1/2 -translate-y-1/2 w-[350px] h-[250px] bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

        {/* Modern Vector Trophy & Award Glass Badge (No external images) */}
        <div className="relative inline-flex items-center justify-center mb-6">
          <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-3xl bg-gradient-to-tr from-sky-500/20 via-indigo-500/20 to-amber-500/25 border border-sky-400/35 backdrop-blur-md flex items-center justify-center shadow-2xl shadow-sky-500/25 relative">
            <Icon name="Trophy" className="w-12 h-12 sm:w-14 sm:h-14 text-amber-400 drop-shadow" />
            <div className="absolute -top-2.5 -right-2.5 w-9 h-9 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center text-white shadow-lg shadow-amber-500/30 border border-white/30">
              <Icon name="Award" className="w-5 h-5 text-white" />
            </div>
          </div>
        </div>

        {/* Title */}
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-sky-500/10 border border-sky-500/30 text-sky-300 text-xs font-semibold mb-4 backdrop-blur-sm">
          <Icon name="sparkles" className="w-3.5 h-3.5 text-sky-400" />
          Platform Resmi Prestasi & SIMKATMAWA Mahasiswa UTU
        </div>

        <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black text-white tracking-tight max-w-4xl leading-tight mb-4">
          Halo Calon Juara! <br className="hidden sm:inline" />
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-sky-400 via-sky-200 to-indigo-300">
            Selamat Datang di Sentra Lomba UTU
          </span>
        </h1>

        <p className="text-slate-300 text-base sm:text-lg max-w-2xl font-normal leading-relaxed mb-8">
          Temukan kompetisi bergengsi (PKM, GEMASTIK, LIDM, Hackathon), bangun tim kolaborasi lintas program studi dengan algoritma kecocokan cerdas, dan bawa nama harum <span className="text-sky-300 font-semibold">Universitas Teuku Umar</span> ke tingkat nasional & internasional!
        </p>

        {/* Call to Actions */}
        <div className="flex flex-col sm:flex-row items-center gap-3 w-full max-w-md justify-center mb-4">
          <button
            onClick={onOpenRegister}
            className="w-full sm:w-auto px-7 py-3.5 rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-600 hover:from-sky-400 hover:to-indigo-500 text-white font-bold text-sm shadow-xl shadow-sky-500/30 flex items-center justify-center gap-2 transition-all hover:scale-[1.02]"
          >
            <Icon name="rocket" className="w-4 h-4" />
            Daftar Akun Mahasiswa
          </button>
          <button
            onClick={onOpenLogin}
            className="w-full sm:w-auto px-7 py-3.5 rounded-2xl bg-slate-800/90 hover:bg-slate-700/90 text-slate-100 border border-slate-700 font-bold text-sm flex items-center justify-center gap-2 transition-all hover:border-sky-500/50"
          >
            <Icon name="log-in" className="w-4 h-4 text-sky-400" />
            Mulai Sekarang / Masuk
          </button>
        </div>

        {/* 1-Click Student Demo Shortcut */}
        {defaultStudent && onQuickStudentDemo && (
          <div className="mb-10 flex flex-col items-center">
            <button
              type="button"
              onClick={() => onQuickStudentDemo(defaultStudent.id)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-400/35 text-xs sm:text-sm font-bold shadow-lg shadow-amber-500/10 transition-all hover:scale-[1.02]"
            >
              <Icon name="Zap" className="w-4 h-4 text-amber-400" />
              Masuk Cepat (Akun Demo Mahasiswa)
            </button>
            <p className="text-[11px] text-slate-400 mt-1.5">
              Coba langsung sebagai <span className="text-slate-200 font-semibold">{defaultStudent.name}</span> ({defaultStudent.study_program}) tanpa mendaftar.
            </p>
          </div>
        )}

        {/* Feature Highlights Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full max-w-5xl mt-12 text-left">
          <div className="p-5 rounded-2xl bg-slate-800/40 border border-slate-700/60 backdrop-blur">
            <div className="w-10 h-10 rounded-xl bg-sky-500/10 text-sky-400 flex items-center justify-center mb-3">
              <Icon name="users" className="w-5 h-5" />
            </div>
            <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-1">Matchmaking Lintas Prodi</h4>
            <p className="text-xs text-slate-400">Skor kecocokan cerdas mempertemukan keahlian teknik, sains, bisnis, dan sosial humaniora.</p>
          </div>

          <div className="p-5 rounded-2xl bg-slate-800/40 border border-slate-700/60 backdrop-blur">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-400 flex items-center justify-center mb-3">
              <Icon name="clock" className="w-5 h-5" />
            </div>
            <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-1">Deadline Tracker</h4>
            <p className="text-xs text-slate-400">Hitung mundur otomatis dengan indikator warna agar mahasiswa UTU tidak melewatkan tenggat pendaftaran.</p>
          </div>

          <div className="p-5 rounded-2xl bg-slate-800/40 border border-slate-700/60 backdrop-blur">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center mb-3">
              <Icon name="file-text" className="w-5 h-5" />
            </div>
            <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-1">Pusat Unduhan Template</h4>
            <p className="text-xs text-slate-400">Akses format kosong proposal PKM, surat pengantar Dekan, dan lembar pengesahan resmi secara mandiri.</p>
          </div>

          <div className="p-5 rounded-2xl bg-slate-800/40 border border-slate-700/60 backdrop-blur">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-400 flex items-center justify-center mb-3">
              <Icon name="bar-chart-3" className="w-5 h-5" />
            </div>
            <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-1">Rekap SIMKATMAWA</h4>
            <p className="text-xs text-slate-400">Admin Akademik &amp; Kemahasiswaan memantau status finalisasi calon pendaftar dan mengekspor rekap capaian prestasi berstandar Excel.</p>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800/80 bg-slate-900/90 py-6 text-center text-xs text-slate-500">
        <p>&copy; 2026 Akademik dan Kemahasiswaan UTU &bull; Universitas Teuku Umar. Alue Peunyareng, Meulaboh, Aceh Barat.</p>
      </footer>
    </div>
  );
};
