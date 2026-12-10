window.UTU = window.UTU || {};

window.UTU.LandingPage = function LandingPage({ onOpenLogin, onOpenRegister, onQuickStudentDemo, defaultStudent, defaultAdmin }) {
  const Icon = window.UTU.Icon;
  const M = window.UTU.motion || { div: "div", button: "button", h1: "h1", p: "p" };
  const landingRef = React.useRef(null);

  React.useEffect(() => {
    const rootEl = landingRef.current;
    if (!rootEl || !window.gsap) return undefined;
    const prefersReduced =
      window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return undefined;

    const ctx = window.gsap.context(() => {
      if (window.ScrollTrigger) {
        window.gsap.to(".lp-parallax-bg-1", {
          y: -45,
          ease: "none",
          scrollTrigger: { trigger: rootEl, start: "top top", end: "bottom top", scrub: 1 },
        });
        window.gsap.to(".lp-parallax-bg-2", {
          y: 50,
          ease: "none",
          scrollTrigger: { trigger: rootEl, start: "top top", end: "bottom top", scrub: 1 },
        });
        window.gsap.to(".lp-parallax-cards", {
          y: -14,
          ease: "none",
          scrollTrigger: { trigger: ".lp-parallax-cards", start: "top 95%", end: "bottom top", scrub: 1 },
        });
      }
    }, landingRef);

    const onPointerMove = (e) => {
      if (window.innerWidth < 768) return;
      const nx = (e.clientX / window.innerWidth - 0.5) * 2;
      const ny = (e.clientY / window.innerHeight - 0.5) * 2;
      window.gsap.to(".lp-parallax-bg-1", { x: nx * 16, y: ny * 10, duration: 0.9, ease: "power2.out", overwrite: "auto" });
      window.gsap.to(".lp-parallax-bg-2", { x: -nx * 20, duration: 1.0, ease: "power2.out", overwrite: "auto" });
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      ctx.revert();
    };
  }, []);

  return (
    <div
      ref={landingRef}
      className="min-h-screen bg-[#090E1A] text-slate-100 flex flex-col justify-between pt-16 sm:pt-20 selection:bg-amber-400 selection:text-slate-950 relative overflow-hidden"
    >
      {/* Subtle Architectural Grid + Vignette */}
      <div
        className="pointer-events-none fixed inset-0 z-0 opacity-35"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(148, 163, 184, 0.09) 1px, transparent 1px), linear-gradient(to bottom, rgba(148, 163, 184, 0.09) 1px, transparent 1px)",
          backgroundSize: "40px 40px",
          maskImage: "radial-gradient(ellipse at 35% 30%, black 30%, transparent 82%)",
          WebkitMaskImage: "radial-gradient(ellipse at 35% 30%, black 30%, transparent 82%)",
        }}
      />

      {/* Fine Film Grain Texture (Offline SVG) */}
      <div
        className="pointer-events-none fixed inset-0 z-0 opacity-[0.03]"
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
        }}
      />

      {/* Restrained Directional Glows (Warm Gold & Deep Sky, no purple) */}
      <div className="lp-parallax-bg-1 pointer-events-none fixed top-20 right-[8%] w-[300px] sm:w-[460px] h-[240px] sm:h-[320px] bg-sky-500/10 rounded-full blur-3xl z-0" />
      <div className="lp-parallax-bg-2 pointer-events-none fixed bottom-[15%] left-[6%] w-[240px] sm:w-[360px] h-[200px] bg-amber-500/10 rounded-full blur-3xl z-0" />

      {/* Top Navigation */}
      <header className="border-b border-slate-800/80 bg-[#090E1A]/90 backdrop-blur-md fixed top-0 inset-x-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-20 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-white p-1.5 flex items-center justify-center shadow-md border border-slate-200/40 shrink-0">
              <img
                src="/assets/Logo_Universitas_Teuku_Umar.png"
                alt="Logo Universitas Teuku Umar"
                className="w-full h-full object-contain"
                onError={(e) => {
                  e.target.style.display = "none";
                  e.target.parentElement.innerHTML = '<span class="text-sky-900 font-black text-sm">UTU</span>';
                }}
              />
            </div>
            <div className="min-w-0">
              <div className="text-xs sm:text-base font-bold text-white tracking-tight truncate">
                Sentra Lomba &amp; Kolaborasi
              </div>
              <p className="text-[10px] sm:text-xs text-slate-400 truncate">Universitas Teuku Umar</p>
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-2 text-xs font-semibold text-slate-400 shrink-0">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span>Portal Prestasi Mahasiswa • 2026</span>
          </div>
        </div>
      </header>

      {/* Announcement Ticker Strip */}
      <div className="border-b border-slate-800/70 bg-[#0D1424]/90 backdrop-blur-sm relative z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-9 flex items-center gap-3 overflow-hidden">
          <span className="shrink-0 px-2 py-0.5 rounded bg-amber-400/15 border border-amber-400/30 text-amber-300 text-[10px] font-extrabold uppercase tracking-wider">
            Info Kampus
          </span>
          <div className="utu-marquee-wrap flex-1 overflow-hidden min-w-0">
            <div className="utu-marquee-track items-center gap-8 text-xs text-slate-300 whitespace-nowrap">
              {[0, 1].map((dup) => (
                <div key={dup} className="flex items-center gap-8 pr-8">
                  <span>Direktori Lomba Nasional &amp; Internasional UTU 2026 Aktif</span>
                  <span className="text-slate-600">&bull;</span>
                  <span>Matchmaking Tim Lintas Fakultas &amp; Program Studi</span>
                  <span className="text-slate-600">&bull;</span>
                  <span>Template Proposal &amp; Surat Pengantar DOCX/PDF Siap Unduh</span>
                  <span className="text-slate-600">&bull;</span>
                  <span>Pelaporan 3 Bukti Wajib &amp; Rekap CSV SIMKATMAWA</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Main Editorial Asymmetric Layout */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 lg:py-16 relative z-10 space-y-12 sm:space-y-16">
        {/* Top Asymmetric Hero: 7-col Editorial Copy + 5-col Live Campus Preview */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left Column: Crisp Editorial Typography */}
          <div className="lg:col-span-7 text-left space-y-5">
            <div className="flex items-center gap-2.5 text-[11px] font-bold uppercase tracking-[0.18em] text-amber-400/90">
              <span className="w-6 h-px bg-amber-400/70" />
              <span>Universitas Teuku Umar • Meulaboh</span>
            </div>

            <M.h1
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="text-3xl sm:text-4xl lg:text-[3.1rem] font-black text-white tracking-tight leading-[1.08]"
            >
              Satu Pintu Lomba,{" "}
              <span className="text-sky-400">Tim Lintas Prodi</span>, dan Rekam Prestasi Mahasiswa.
            </M.h1>

            <M.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.08 }}
              className="text-slate-300 text-sm sm:text-base lg:text-[17px] max-w-xl leading-relaxed"
            >
              Direktori kompetisi nasional &amp; internasional terkurasi, pencocokan rekan tim antar fakultas berdasarkan keahlian nyata, hingga pelaporan berkas <strong className="text-white font-semibold">SIMKATMAWA</strong> terintegrasi.
            </M.p>

            {/* Primary & Secondary Actions */}
            <M.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.14 }}
              className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1"
            >
              <button
                onClick={onOpenRegister}
                className="utu-shimmer w-full sm:w-auto px-6 py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-sm shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2 transition-all hover:-translate-y-0.5"
              >
                <Icon name="user-plus" className="w-4 h-4" />
                Daftar Akun Mahasiswa
              </button>
              <button
                onClick={onOpenLogin}
                className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-white border border-slate-700 font-bold text-sm flex items-center justify-center gap-2 transition-all"
              >
                <Icon name="log-in" className="w-4 h-4 text-sky-400" />
                Masuk ke Sistem
              </button>
            </M.div>

            {/* Quick Student & Admin Demo Shortcuts */}
            {(defaultStudent || defaultAdmin) && onQuickStudentDemo && (
              <div className="pt-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2.5">
                  {defaultStudent && (
                    <button
                      type="button"
                      onClick={() => onQuickStudentDemo(defaultStudent.id)}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 border border-amber-400/35 text-xs font-bold transition-all w-full sm:w-fit"
                    >
                      <Icon name="Zap" className="w-3.5 h-3.5 text-amber-400" />
                      Akun Demo Mahasiswa
                    </button>
                  )}
                  {defaultAdmin && (
                    <button
                      type="button"
                      onClick={() => onQuickStudentDemo(defaultAdmin.id)}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-sky-300 border border-sky-400/35 text-xs font-bold transition-all w-full sm:w-fit"
                    >
                      <Icon name="ShieldCheck" className="w-3.5 h-3.5 text-sky-400" />
                      Akun Demo Admin
                    </button>
                  )}
                </div>
                {defaultStudent && (
                  <p className="text-[11px] text-slate-400">
                    Uji langsung sebagai <strong className="text-slate-200">{defaultStudent.name}</strong> ({defaultStudent.study_program}) atau <strong className="text-sky-300">Admin UTU</strong>
                  </p>
                )}
              </div>
            )}

            {/* Editorial Index Strip */}
            <div className="pt-4 border-t border-slate-800 grid grid-cols-3 gap-3 sm:gap-6 max-w-xl">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">01 / Direktori</p>
                <p className="text-xs sm:text-sm font-bold text-white mt-0.5">Info Lomba Resmi</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">02 / Matchmaking</p>
                <p className="text-xs sm:text-sm font-bold text-white mt-0.5">Kolaborasi Fakultas</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">03 / SIMKATMAWA</p>
                <p className="text-xs sm:text-sm font-bold text-white mt-0.5">3 Bukti Tervalidasi</p>
              </div>
            </div>
          </div>

          {/* Right Column: Asymmetric Live Campus Preview + Frameless Floating Trophy */}
          <div className="lg:col-span-5 relative">
            {/* Frameless Floating Gold Trophy overlapping top-right */}
            <M.div
              initial={{ opacity: 0, scale: 0.85, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: [0, -8, 0] }}
              transition={{
                opacity: { duration: 0.45 },
                scale: { duration: 0.45 },
                y: { duration: 3.4, repeat: Infinity, ease: "easeInOut" },
              }}
              className="hidden sm:block absolute -top-9 -right-3 z-20 pointer-events-none"
              style={{ filter: "drop-shadow(0 14px 24px rgba(245, 158, 11, 0.35))" }}
            >
              <svg viewBox="0 0 64 64" className="w-20 h-20" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                <defs>
                  <linearGradient id="utuTrophyGold" x1="12" y1="8" x2="52" y2="56" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#FDE68A" />
                    <stop offset="50%" stopColor="#F59E0B" />
                    <stop offset="100%" stopColor="#B45309" />
                  </linearGradient>
                </defs>
                <path d="M18 16H11C8.8 16 7 17.8 7 20V22C7 27 10.6 31.2 15.5 32.1L18.5 32.6" stroke="url(#utuTrophyGold)" strokeWidth="3.2" strokeLinecap="round" />
                <path d="M46 16H53C55.2 16 57 17.8 57 20V22C57 27 53.4 31.2 48.5 32.1L45.5 32.6" stroke="url(#utuTrophyGold)" strokeWidth="3.2" strokeLinecap="round" />
                <path d="M18 12H46V25C46 33.284 39.732 40 32 40C24.268 40 18 33.284 18 25V12Z" fill="url(#utuTrophyGold)" />
                <path d="M23 16V24C23 28.5 25.5 32.2 28.5 34" stroke="#FEF3C7" strokeWidth="2.2" strokeLinecap="round" opacity="0.7" />
                <rect x="29" y="39" width="6" height="9" rx="1.5" fill="url(#utuTrophyGold)" />
                <path d="M21 50C21 48.343 22.343 47 24 47H40C41.657 47 43 48.343 43 50V53H21V50Z" fill="url(#utuTrophyGold)" />
                <rect x="17" y="53" width="30" height="4.5" rx="2.25" fill="url(#utuTrophyGold)" />
              </svg>
            </M.div>

            {/* Campus Preview Stack */}
            <M.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.16 }}
              className="space-y-3"
            >
              <div className="rounded-2xl bg-[#111827]/90 border border-slate-700/80 p-5 shadow-2xl shadow-black/40 space-y-4">
                <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
                      Contoh Kolaborasi Tim UTU
                    </p>
                    <h3 className="text-sm font-extrabold text-white mt-0.5">
                      Meulaboh Tech Innovators — GEMASTIK XIX
                    </h3>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-extrabold shrink-0">
                    94% Cocok
                  </span>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between text-slate-300">
                    <span className="text-slate-400">Komposisi Fakultas</span>
                    <span className="font-semibold text-white">FT • FE • FISIP</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-300">
                    <span className="text-slate-400">Kebutuhan Peran</span>
                    <span className="font-semibold text-sky-300">UI/UX, Pitching, Backend</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-300">
                    <span className="text-slate-400">Status Berkas SIMKATMAWA</span>
                    <span className="font-semibold text-amber-300">3/3 Dokumen Siap</span>
                  </div>
                </div>
              </div>

              {/* Offset Secondary Strip */}
              <div className="sm:ml-6 rounded-2xl bg-slate-900/90 border border-slate-800 p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-sky-500/15 text-sky-400 flex items-center justify-center shrink-0">
                    <Icon name="FileText" className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">Template Resmi &amp; Booklet Lomba</p>
                    <p className="text-[11px] text-slate-400 truncate">Format DOCX &amp; PDF siap unduh mandiri</p>
                  </div>
                </div>
                <span className="text-[11px] font-bold text-amber-300 shrink-0">UTU 2026</span>
              </div>
            </M.div>
          </div>
        </div>

        {/* Hairline Section Divider */}
        <div className="h-px w-full bg-gradient-to-r from-slate-800 via-slate-700 to-transparent" />

        {/* Asymmetric Bento Feature Grid (7/5 + 5/7 instead of rigid symmetric boxes) */}
        <div className="lp-parallax-cards grid grid-cols-1 lg:grid-cols-12 gap-4 text-left">
          <M.div
            whileHover={{ y: -3 }}
            className="lg:col-span-7 rounded-2xl bg-[#111827]/80 border border-slate-800 hover:border-sky-500/40 p-5 sm:p-6 transition-colors flex flex-col justify-between gap-4"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
                  01 • Kolaborasi Multidisiplin
                </span>
                <Icon name="Users" className="w-4 h-4 text-sky-400" />
              </div>
              <h3 className="text-base sm:text-lg font-extrabold text-white">
                Smart Team Matchmaking Lintas Program Studi
              </h3>
              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                Algoritma mencocokkan keahlian mahasiswa dengan kebutuhan tim lomba sehingga mahasiswa teknik, ekonomi, pertanian, perikanan, dan ilmu sosial dapat langsung berkolaborasi.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {["Teknologi Informasi", "Manajemen", "Ilmu Kelautan", "Ilmu Komunikasi", "Agribisnis"].map((prodi) => (
                <span key={prodi} className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 border border-slate-700/80 text-[11px] font-medium">
                  {prodi}
                </span>
              ))}
            </div>
          </M.div>

          <M.div
            whileHover={{ y: -3 }}
            className="lg:col-span-5 rounded-2xl bg-[#111827]/80 border border-slate-800 hover:border-amber-400/40 p-5 sm:p-6 transition-colors flex flex-col justify-between gap-4"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                  02 • Direktori &amp; Tenggat
                </span>
                <Icon name="Clock" className="w-4 h-4 text-amber-400" />
              </div>
              <h3 className="text-base sm:text-lg font-extrabold text-white">
                Detail Lomba Lengkap &amp; Deadline Tracker
              </h3>
              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                Tema, subtema, ketentuan peserta, biaya, lokasi, booklet resmi, serta filter hitung mundur otomatis.
              </p>
            </div>
            <div className="flex items-center gap-2 text-[11px] font-bold">
              <span className="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-300 border border-rose-500/30">&lt; 3 Hari</span>
              <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-500/30">3–7 Hari</span>
              <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">&gt; 7 Hari</span>
            </div>
          </M.div>

          <M.div
            whileHover={{ y: -3 }}
            className="lg:col-span-5 rounded-2xl bg-[#111827]/80 border border-slate-800 hover:border-emerald-400/40 p-5 sm:p-6 transition-colors space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                03 • Administrasi Mandiri
              </span>
              <Icon name="FileText" className="w-4 h-4 text-emerald-400" />
            </div>
            <h3 className="text-base sm:text-lg font-extrabold text-white">
              Pusat Unduhan Template DOCX &amp; PDF
            </h3>
            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
              Template proposal PKM, surat pengantar Dekan, lembar pengesahan pembimbing, dan pedoman SIMKATMAWA siap unduh tanpa format `.txt`.
            </p>
          </M.div>

          <M.div
            whileHover={{ y: -3 }}
            className="lg:col-span-7 rounded-2xl bg-[#111827]/80 border border-slate-800 hover:border-sky-400/40 p-5 sm:p-6 transition-colors flex flex-col justify-between gap-4"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
                  04 • Pelaporan Terstandar
                </span>
                <Icon name="BarChart3" className="w-4 h-4 text-sky-400" />
              </div>
              <h3 className="text-base sm:text-lg font-extrabold text-white">
                Validasi 3 Bukti Wajib &amp; Ekspor Rekap SIMKATMAWA
              </h3>
              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                Mahasiswa mengunggah Sertifikat, Surat Tugas, dan Foto Dokumentasi beserta NIDN pembimbing; Admin Akademik &amp; Kemahasiswaan memvalidasi dan mengekspor rekap CSV siap lapor.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-300">
              <span>1. Unggah 3 Bukti</span>
              <span className="text-slate-600">→</span>
              <span>2. Validasi Admin</span>
              <span className="text-slate-600">→</span>
              <span className="text-amber-300 font-bold">3. Ekspor CSV SIMKATMAWA</span>
            </div>
          </M.div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800/80 bg-[#090E1A]/90 py-5 px-4 text-center text-xs text-slate-500 relative z-10">
        <p>&copy; 2026 Akademik &amp; Kemahasiswaan UTU &bull; Universitas Teuku Umar. Alue Peunyareng, Meulaboh, Aceh Barat.</p>
      </footer>
    </div>
  );
};
