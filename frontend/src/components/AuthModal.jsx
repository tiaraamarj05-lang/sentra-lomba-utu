window.UTU = window.UTU || {};

window.UTU.AuthScreen = ({ demoAccounts, onAuthSuccess, showToast, initialMode = "login", onClose }) => {
  const { Icon, VerifiedBadge, isUtuEmail, FACULTIES, COMPETITION_CATEGORIES, SKILL_SUGGESTIONS, api } = window.UTU;
  const [mode, setMode] = React.useState(initialMode === "register" ? "register" : "login"); // 'login' | 'register'
  const [loading, setLoading] = React.useState(false);
  const [regError, setRegError] = React.useState("");

  const [loginForm, setLoginForm] = React.useState({ identifier: "", password: "" });
  const [forgotForm, setForgotForm] = React.useState({
    email: "",
    nim: "",
    new_password: "",
    confirm_password: "",
  });
  const [forgotError, setForgotError] = React.useState("");
  const facultyKeys = Object.keys(FACULTIES);
  const [regForm, setRegForm] = React.useState({
    name: "",
    nim: "",
    email: "",
    password: "",
    faculty: facultyKeys[0],
    study_program: FACULTIES[facultyKeys[0]][0],
    semester: 4,
    skills: ["Web Developer", "Penulis KTI"],
    competition_interests: ["PKM", "GEMASTIK"],
    bio: "",
  });

  const studentDemos = demoAccounts.filter((a) => a.role === "student");
  const adminDemo = demoAccounts.find((a) => a.role === "admin");
  const defaultStudent = studentDemos[0];

  const getPasswordStrength = (pw) => {
    if (!pw) return null;
    let score = 0;
    if (pw.length >= 6) score += 1;
    if (pw.length >= 9) score += 1;
    if (/[A-Z]/.test(pw) && /[0-9]/.test(pw)) score += 1;
    if (/[^A-Za-z0-9]/.test(pw)) score += 1;
    if (score <= 1) return { label: "Lemah", cls: "text-rose-600 bg-rose-50 border-rose-200" };
    if (score <= 2) return { label: "Sedang", cls: "text-amber-700 bg-amber-50 border-amber-200" };
    return { label: "Kuat", cls: "text-emerald-700 bg-emerald-50 border-emerald-200" };
  };

  const handleQuickDemo = async (accountId) => {
    setLoading(true);
    try {
      const data = await api.login({ demo_user_id: accountId });
      api.setToken(data.token);
      onAuthSuccess(data.user);
      showToast(`Selamat datang, ${data.user.name}!`, "success");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const data = await api.login(loginForm);
      api.setToken(data.token);
      onAuthSuccess(data.user);
      showToast(`Berhasil masuk sebagai ${data.user.name}`, "success");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    setRegError("");
    const nimClean = regForm.nim.trim();
    if (!/^\d{13}$/.test(nimClean)) {
      const msg = "Format NIM standar UTU tidak valid. Harus tepat 13 digit angka (contoh: 2405903040042).";
      setRegError(msg);
      showToast(msg, "error");
      return;
    }

    setLoading(true);
    try {
      const data = await api.register({ ...regForm, nim: nimClean });
      api.setToken(data.token);
      onAuthSuccess(data.user);
      showToast("Akun mahasiswa UTU berhasil didaftarkan!", "success");
    } catch (err) {
      setRegError(err.message);
      showToast(err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    setForgotError("");
    if (forgotForm.new_password.length < 6) {
      const msg = "Kata sandi baru minimal 6 karakter.";
      setForgotError(msg);
      showToast(msg, "error");
      return;
    }
    if (forgotForm.new_password !== forgotForm.confirm_password) {
      const msg = "Konfirmasi kata sandi baru tidak cocok.";
      setForgotError(msg);
      showToast(msg, "error");
      return;
    }
    setLoading(true);
    try {
      const res = await api.forgotPassword({
        email: forgotForm.email.trim(),
        nim: forgotForm.nim.trim(),
        new_password: forgotForm.new_password,
      });
      showToast(res.message, "success");
      setLoginForm({ identifier: forgotForm.email.trim(), password: "" });
      setForgotForm({ email: "", nim: "", new_password: "", confirm_password: "" });
      setMode("login");
    } catch (err) {
      setForgotError(err.message);
      showToast(err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const toggleSkill = (skill) => {
    setRegForm((prev) => {
      const exists = prev.skills.includes(skill);
      return {
        ...prev,
        skills: exists ? prev.skills.filter((s) => s !== skill) : [...prev.skills, skill],
      };
    });
  };

  const toggleInterest = (cat) => {
    setRegForm((prev) => {
      const exists = prev.competition_interests.includes(cat);
      return {
        ...prev,
        competition_interests: exists
          ? prev.competition_interests.filter((c) => c !== cat)
          : [...prev.competition_interests, cat],
      };
    });
  };

  return (
    <div className="min-h-screen app-ambient-bg flex flex-col justify-center py-8 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Back to Landing Page button */}
      {onClose && (
        <div className="max-w-6xl w-full mx-auto mb-4 relative z-20">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:text-sky-600 shadow-sm transition-all"
          >
            <Icon name="ArrowLeft" className="w-3.5 h-3.5" />
            <span>Kembali ke Halaman Utama</span>
          </button>
        </div>
      )}

      <div className="max-w-6xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center relative z-10">
        {/* Left Hero Brand Panel */}
        <div className="lg:col-span-5 space-y-6">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-amber-700">
            <span className="w-5 h-px bg-amber-500" />
            <span>Universitas Teuku Umar • Meulaboh</span>
          </div>

          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#0F172A] to-[#1E3A8A] text-white flex items-center justify-center shadow-lg">
                <Icon name="Trophy" className="w-6 h-6 text-[#38BDF8]" />
              </div>
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] tracking-tight leading-tight">
                  Sentra Lomba &amp; Kolaborasi Mahasiswa UTU
                </h1>
              </div>
            </div>
            <p className="text-slate-600 text-sm sm:text-base leading-relaxed">
              Platform terpadu direktori kompetisi bergengsi, pelacak tenggat waktu otomatis, serta{" "}
              <span className="font-semibold text-[#1E3A8A]">
                Smart Team Matchmaking Lintas Program Studi
              </span>{" "}
              untuk mendorong prestasi mahasiswa Universitas Teuku Umar menuju SIMKATMAWA unggul.
            </p>
          </div>

          <div className="space-y-3 border-t border-slate-200 pt-4">
            <div className="pl-3.5 border-l-2 border-amber-500">
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700">01 / Direktori Terkurasi</p>
              <p className="text-xs text-slate-600 mt-0.5">
                Info lomba lengkap dengan tema, ketentuan, booklet resmi, dan pelacak tenggat waktu.
              </p>
            </div>
            <div className="pl-3.5 border-l-2 border-[#0284C7]">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#0284C7]">02 / Matchmaking Lintas Prodi</p>
              <p className="text-xs text-slate-600 mt-0.5">
                Pencocokan skor keahlian otomatis untuk membentuk tim kolaborasi antar fakultas UTU.
              </p>
            </div>
            <div className="pl-3.5 border-l-2 border-emerald-600">
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">03 / Pelaporan SIMKATMAWA</p>
              <p className="text-xs text-slate-600 mt-0.5">
                Validasi 3 bukti wajib dan ekspor rekap prestasi mahasiswa siap lapor ke format Excel/CSV.
              </p>
            </div>
          </div>
        </div>

        {/* Right Auth Card */}
        <div className="lg:col-span-7 glass-card rounded-3xl p-6 sm:p-8 shadow-xl">
          <div className="flex flex-wrap gap-2 p-1 bg-slate-100 rounded-2xl mb-6">
            <button
              type="button"
              onClick={() => setMode("login")}
              className={`flex-1 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                mode === "login"
                  ? "bg-white text-[#0F172A] shadow-sm"
                  : "text-slate-600 hover:text-[#0F172A]"
              }`}
            >
              Masuk Akun
            </button>
            <button
              type="button"
              onClick={() => setMode("register")}
              className={`flex-1 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                mode === "register"
                  ? "bg-white text-[#0F172A] shadow-sm"
                  : "text-slate-600 hover:text-[#0F172A]"
              }`}
            >
              Daftar Mahasiswa
            </button>
          </div>

          {mode === "login" && (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <h2 className="text-lg font-bold text-[#0F172A]">Masuk dengan Akun UTU</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Gunakan Email UTU atau NIM dan kata sandi akun Anda.
                </p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Email UTU atau NIM</label>
                <input
                  type="text"
                  required
                  placeholder="contoh: farhan.ti@utu.ac.id atau 2205903040001"
                  value={loginForm.identifier}
                  onChange={(e) => setLoginForm({ ...loginForm, identifier: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-slate-700">Kata Sandi</label>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotError("");
                      setMode("forgot");
                    }}
                    className="text-[11px] font-semibold text-[#0284C7] hover:underline"
                  >
                    Lupa kata sandi?
                  </button>
                </div>
                <input
                  type="password"
                  required
                  placeholder="Masukkan kata sandi"
                  value={loginForm.password}
                  onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-xl bg-[#1E3A8A] hover:bg-[#0F172A] text-white font-semibold text-sm shadow-sm transition-colors disabled:opacity-60"
              >
                {loading ? "Memproses..." : "Masuk Sekarang"}
              </button>

              {(defaultStudent || adminDemo) && (
                <div className="pt-3 border-t border-slate-200/80 space-y-2">
                  <p className="text-[11px] text-center text-slate-500">
                    Ingin langsung mencoba sistem tanpa mendaftar?
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {defaultStudent && (
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => handleQuickDemo(defaultStudent.id)}
                        className="w-full py-2.5 px-3 rounded-xl bg-sky-50 hover:bg-sky-100 text-[#0369A1] border border-sky-200 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
                      >
                        <Icon name="Zap" className="w-4 h-4 text-[#0284C7]" />
                        Demo Mahasiswa
                      </button>
                    )}
                    {adminDemo && (
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => handleQuickDemo(adminDemo.id)}
                        className="w-full py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0F172A] border border-slate-300 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
                      >
                        <Icon name="ShieldCheck" className="w-4 h-4 text-[#1E3A8A]" />
                        Demo Admin
                      </button>
                    )}
                  </div>
                </div>
              )}
            </form>
          )}

          {mode === "forgot" && (
            <form onSubmit={handleForgotSubmit} className="space-y-4">
              <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-[11px] text-sky-900 leading-relaxed">
                Verifikasi identitas akun mahasiswa menggunakan <strong>Email</strong> dan <strong>NIM (13 digit)</strong> yang terdaftar untuk mengatur ulang kata sandi Anda.
              </div>
              {forgotError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                  {forgotError}
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email Terdaftar *</label>
                <input
                  type="email"
                  required
                  placeholder="nama@mhs.utu.ac.id"
                  value={forgotForm.email}
                  onChange={(e) => setForgotForm({ ...forgotForm, email: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">NIM (13 Digit) *</label>
                <input
                  type="text"
                  required
                  maxLength={13}
                  placeholder="2405903040042"
                  value={forgotForm.nim}
                  onChange={(e) => setForgotForm({ ...forgotForm, nim: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Kata Sandi Baru *</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    placeholder="Min. 6 karakter"
                    value={forgotForm.new_password}
                    onChange={(e) => setForgotForm({ ...forgotForm, new_password: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Ulangi Kata Sandi *</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    placeholder="Ulangi sandi baru"
                    value={forgotForm.confirm_password}
                    onChange={(e) => setForgotForm({ ...forgotForm, confirm_password: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
                  />
                </div>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setMode("login")}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Kembali Masuk
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-[#1E3A8A] hover:bg-[#0F172A] text-white font-semibold text-sm shadow-sm transition-colors disabled:opacity-60"
                >
                  {loading ? "Menyimpan..." : "Reset Kata Sandi"}
                </button>
              </div>
            </form>
          )}

          {mode === "register" && (
            <form onSubmit={handleRegisterSubmit} data-lenis-prevent className="space-y-3.5 max-h-[540px] overflow-y-auto custom-scroll pr-1">
              <div>
                <h2 className="text-lg font-bold text-[#0F172A]">Registrasi Mahasiswa Aktif UTU</h2>
                <p className="text-xs text-slate-500">Lengkapi profil akademik agar langsung terhubung ke fitur matchmaking.</p>
              </div>

              {regError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-start gap-2">
                  <Icon name="AlertCircle" className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{regError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Lengkap *</label>
                  <input
                    type="text"
                    required
                    value={regForm.name}
                    onChange={(e) => setRegForm({ ...regForm, name: e.target.value })}
                    placeholder="cth: Cut Nyak Dhien"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    NIM Standar UTU (13 Digit) *
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={13}
                    required
                    value={regForm.nim}
                    onChange={(e) => {
                      setRegError("");
                      setRegForm({ ...regForm, nim: e.target.value.replace(/\D/g, "") });
                    }}
                    placeholder="cth: 2405903040042"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">Tepat 13 digit angka sesuai KTM UTU.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-700">Email Mahasiswa *</label>
                    {isUtuEmail(regForm.email) && <VerifiedBadge compact={true} />}
                  </div>
                  <input
                    type="email"
                    required
                    value={regForm.email}
                    onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                    placeholder="nama@mhs.utu.ac.id"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">
                    Gunakan <span className="font-semibold text-[#0284C7]">@utu.ac.id</span> /{" "}
                    <span className="font-semibold text-[#0284C7]">@mhs.utu.ac.id</span> untuk badge kampus.
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Kata Sandi *</label>
                  <input
                    type="password"
                    required
                    value={regForm.password}
                    onChange={(e) => setRegForm({ ...regForm, password: e.target.value })}
                    placeholder="Minimal 6 karakter"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
                  />
                  {regForm.password && (() => {
                    const st = getPasswordStrength(regForm.password);
                    return st ? (
                      <span className={`inline-block mt-1 px-2 py-0.5 rounded-md border text-[10px] font-bold ${st.cls}`}>
                        Kekuatan Sandi: {st.label}
                      </span>
                    ) : null;
                  })()}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Fakultas</label>
                  <select
                    value={regForm.faculty}
                    onChange={(e) => {
                      const fac = e.target.value;
                      setRegForm({
                        ...regForm,
                        faculty: fac,
                        study_program: FACULTIES[fac][0],
                      });
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
                  >
                    {facultyKeys.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Program Studi</label>
                  <select
                    value={regForm.study_program}
                    onChange={(e) => setRegForm({ ...regForm, study_program: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
                  >
                    {(FACULTIES[regForm.faculty] || []).map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Semester</label>
                  <select
                    value={regForm.semester}
                    onChange={(e) => setRegForm({ ...regForm, semester: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                      <option key={s} value={s}>
                        Semester {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Pilih Keahlian Utama (Hard Skills)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {SKILL_SUGGESTIONS.slice(0, 12).map((sk) => {
                    const active = regForm.skills.includes(sk);
                    return (
                      <button
                        key={sk}
                        type="button"
                        onClick={() => toggleSkill(sk)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${
                          active
                            ? "bg-[#1E3A8A] text-white border-[#1E3A8A]"
                            : "bg-white text-slate-600 border-slate-200 hover:border-[#38BDF8]"
                        }`}
                      >
                        {sk}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Minat Kategori Lomba</label>
                <div className="flex flex-wrap gap-1.5">
                  {COMPETITION_CATEGORIES.map((cat) => {
                    const active = regForm.competition_interests.includes(cat);
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => toggleInterest(cat)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${
                          active
                            ? "bg-[#38BDF8]/20 text-[#0369A1] border-[#38BDF8]"
                            : "bg-white text-slate-600 border-slate-200 hover:border-slate-300"
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Bio Singkat</label>
                <textarea
                  rows={2}
                  value={regForm.bio}
                  onChange={(e) => setRegForm({ ...regForm, bio: e.target.value })}
                  placeholder="Ceritakan pengalaman riset, proyek, atau peran tim yang Anda sukai..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-xl bg-[#1E3A8A] hover:bg-[#0F172A] text-white font-semibold text-sm transition-colors disabled:opacity-60"
              >
                {loading ? "Mendaftarkan..." : "Daftar & Masuk ke Sentra UTU"}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
