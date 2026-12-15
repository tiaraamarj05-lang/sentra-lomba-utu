window.UTU = window.UTU || {};

window.UTU.PortfolioPage = ({ user, onUserUpdated, onLogout, showToast }) => {
  const { Icon, VerifiedBadge, FACULTIES, COMPETITION_CATEGORIES, SKILL_SUGGESTIONS, getInitials, api } = window.UTU;

  const [form, setForm] = React.useState({
    name: user.name || "",
    nim: user.nim || "",
    faculty: user.faculty || Object.keys(FACULTIES)[0],
    study_program: user.study_program || "Teknologi Informasi",
    semester: user.semester || 6,
    bio: user.bio || "",
    skills: user.skills || [],
    competition_interests: user.competition_interests || [],
    portfolio_links: {
      github: user.portfolio_links?.github || "",
      linkedin: user.portfolio_links?.linkedin || "",
      website: user.portfolio_links?.website || "",
    },
    projects: user.projects || [],
    open_to_team: Boolean(user.open_to_team),
  });

  const [customSkill, setCustomSkill] = React.useState("");
  const [newProject, setNewProject] = React.useState({
    title: "",
    role: "",
    year: "2026",
    description: "",
    link: "",
  });
  const [saving, setSaving] = React.useState(false);
  const [accountForm, setAccountForm] = React.useState({
    email: user.email || "",
    current_password: "",
    new_password: "",
    confirm_password: "",
  });
  const [savingAccount, setSavingAccount] = React.useState(false);
  const [activeSubTab, setActiveSubTab] = React.useState("profil"); // 'profil' | 'keahlian' | 'portofolio' | 'akun'

  const handleSaveAccountSecurity = async () => {
    if (!accountForm.email.trim()) {
      showToast("Email akun wajib diisi.", "error");
      return;
    }
    if (accountForm.new_password) {
      if (!accountForm.current_password) {
        showToast("Masukkan kata sandi saat ini untuk mengganti kata sandi.", "error");
        return;
      }
      if (accountForm.new_password.length < 6) {
        showToast("Kata sandi baru minimal 6 karakter.", "error");
        return;
      }
      if (accountForm.new_password !== accountForm.confirm_password) {
        showToast("Konfirmasi kata sandi baru tidak cocok.", "error");
        return;
      }
    }
    setSavingAccount(true);
    try {
      const res = await api.updateAccountSettings({
        email: accountForm.email.trim(),
        current_password: accountForm.current_password,
        new_password: accountForm.new_password,
      });
      await onUserUpdated(res.user);
      setAccountForm((prev) => ({
        ...prev,
        email: res.user.email || prev.email,
        current_password: "",
        new_password: "",
        confirm_password: "",
      }));
      showToast(res.message, "success");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setSavingAccount(false);
    }
  };

  const toggleSkill = (sk) => {
    setForm((prev) => ({
      ...prev,
      skills: prev.skills.includes(sk)
        ? prev.skills.filter((s) => s !== sk)
        : [...prev.skills, sk],
    }));
  };

  const addCustomSkill = () => {
    const s = customSkill.trim();
    if (!s) return;
    if (!form.skills.includes(s)) {
      setForm((prev) => ({ ...prev, skills: [...prev.skills, s] }));
    }
    setCustomSkill("");
  };

  const toggleInterest = (cat) => {
    setForm((prev) => ({
      ...prev,
      competition_interests: prev.competition_interests.includes(cat)
        ? prev.competition_interests.filter((c) => c !== cat)
        : [...prev.competition_interests, cat],
    }));
  };

  const addProject = () => {
    if (!newProject.title.trim()) {
      showToast("Judul proyek wajib diisi.", "warning");
      return;
    }
    setForm((prev) => ({
      ...prev,
      projects: [newProject, ...prev.projects],
    }));
    setNewProject({ title: "", role: "", year: "2026", description: "", link: "" });
  };

  const removeProject = (index) => {
    setForm((prev) => ({
      ...prev,
      projects: prev.projects.filter((_, i) => i !== index),
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.updateProfile(form);
      onUserUpdated(res.user);
      showToast(res.message, "success");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-[#0F172A]">Profil &amp; Portofolio Keahlian Mahasiswa</h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Tag keahlian dan portofolio Anda digunakan oleh mesin Smart Matchmaking untuk merekomendasikan tim terbaik.
          </p>
        </div>

        {activeSubTab !== "akun" && (
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#0F172A] to-[#1E3A8A] text-white text-sm font-bold shadow-sm hover:opacity-95 flex items-center justify-center gap-2 shrink-0 disabled:opacity-60"
          >
            <Icon name="Save" className="w-4 h-4 text-[#38BDF8]" />
            {saving ? "Menyimpan..." : "Simpan Perubahan Profil"}
          </button>
        )}
      </div>

      {/* Sub-Tab Navigasi Profil Mahasiswa */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        {[
          { id: "profil", label: "Profil & Akademik", icon: "User" },
          { id: "keahlian", label: "Keahlian & Minat", icon: "Sparkles" },
          { id: "portofolio", label: "Portofolio & Proyek", icon: "FolderKanban" },
          { id: "akun", label: "Pengaturan Akun", icon: "Settings" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveSubTab(t.id)}
            className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap flex items-center gap-2 transition-all border ${
              activeSubTab === t.id
                ? "bg-[#0F172A] text-white border-[#0F172A] shadow-sm"
                : "bg-white text-slate-600 border-slate-200 hover:border-sky-300 hover:text-[#0F172A]"
            }`}
          >
            <Icon name={t.icon} className={`w-4 h-4 ${activeSubTab === t.id ? "text-[#38BDF8]" : "text-slate-400"}`} />
            {t.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Identity Card */}
        <div className="lg:col-span-4 space-y-5 lg:sticky lg:top-24 lg:self-start">
          <div className="glass-card rounded-3xl p-6 text-center space-y-4">
            <div
              className="w-20 h-20 rounded-3xl text-white text-2xl font-extrabold flex items-center justify-center mx-auto shadow-md"
              style={{ backgroundColor: user.avatar_color || "#1E3A8A" }}
            >
              {getInitials(form.name)}
            </div>
            <div>
              <div className="flex items-center justify-center gap-1.5 flex-wrap">
                <h3 className="text-lg font-extrabold text-[#0F172A]">{form.name}</h3>
                {user.is_utu_verified && <VerifiedBadge />}
              </div>
              <p className="text-xs font-semibold text-[#0284C7] mt-0.5">NIM {form.nim || user.nim}</p>
              <p className="text-xs text-slate-500 mt-0.5">
                {form.study_program} • {form.faculty}
              </p>

              {/* Lencana Kontributor Info Lomba & Riwayat Keaktifan */}
              {user.is_competition_contributor && (
                <div className="mt-3 space-y-2 flex flex-col items-center">
                  <div className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-800 text-xs font-bold shadow-sm">
                    <Icon name="Award" className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>Kontributor Lomba • {user.approved_submissions_count || 1} Disetujui</span>
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed max-w-xs mx-auto">
                    Aktif membagikan {user.approved_submissions_count || 1} info kompetisi terverifikasi Akademik &amp; Kemahasiswaan UTU.
                  </p>
                </div>
              )}
            </div>

            {/* Open to Team Switch */}
            <div
              className={`p-4 rounded-2xl border text-left transition-colors ${
                form.open_to_team
                  ? "bg-emerald-50/80 border-emerald-200"
                  : "bg-slate-50 border-slate-200"
              }`}
            >
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <p className="text-xs font-extrabold text-[#0F172A]">Status "Open to Team"</p>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    {form.open_to_team
                      ? "Profil Anda tampil di rekomendasi kandidat lintas prodi."
                      : "Profil disembunyikan dari pencari anggota tim."}
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={form.open_to_team}
                  onChange={(e) => setForm({ ...form, open_to_team: e.target.checked })}
                  className="w-5 h-5 accent-emerald-600 rounded"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Right Tabbed Content */}
        <div className="lg:col-span-8 space-y-5">
          {/* TAB 1: Profil & Akademik */}
          {activeSubTab === "profil" && (
            <>
          {/* Academic Info */}
          <div className="glass-card rounded-3xl p-5 sm:p-6 space-y-4">
            <h4 className="text-sm font-extrabold text-[#0F172A]">Identitas Akademik &amp; Bio</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Nama Lengkap</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  NIM (Nomor Induk Mahasiswa)
                </label>
                <input
                  type="text"
                  required
                  inputMode="numeric"
                  maxLength={13}
                  pattern="[0-9]{13}"
                  title="NIM harus terdiri dari tepat 13 digit angka"
                  value={form.nim}
                  onChange={(e) => setForm({ ...form, nim: e.target.value.replace(/\D/g, "") })}
                  placeholder="Contoh: 2405903040042"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Semester</label>
                <select
                  value={form.semester}
                  onChange={(e) => setForm({ ...form, semester: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                    <option key={s} value={s}>
                      Semester {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Fakultas UTU</label>
                <select
                  value={form.faculty}
                  onChange={(e) => {
                    const fac = e.target.value;
                    setForm({
                      ...form,
                      faculty: fac,
                      study_program: FACULTIES[fac][0],
                    });
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                >
                  {Object.keys(FACULTIES).map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Program Studi</label>
                <select
                  value={form.study_program}
                  onChange={(e) => setForm({ ...form, study_program: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                >
                  {(FACULTIES[form.faculty] || []).map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Bio Singkat</label>
              <textarea
                rows={3}
                value={form.bio}
                onChange={(e) => setForm({ ...form, bio: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>

          {/* Riwayat Lomba & Prestasi Tim (Otomatis untuk Ketua & Anggota) */}
          <div className="glass-card rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-extrabold text-[#0F172A] flex items-center gap-2">
                  <Icon name="Trophy" className="w-4 h-4 text-amber-500" />
                  Riwayat Lomba &amp; Prestasi Tim ({(user.competition_history || []).length})
                </h4>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Tercatat otomatis untuk seluruh mahasiswa yang terdaftar sebagai Ketua Tim maupun Anggota Tim.
                </p>
              </div>
            </div>

            {(user.competition_history || []).length === 0 ? (
              <p className="text-xs text-slate-500">
                Anda belum terdaftar dalam tim perlombaan mana pun. Bergabung atau buat tim di menu Team Matchmaking!
              </p>
            ) : (
              <div className="space-y-3">
                {user.competition_history.map((ch) => (
                  <div
                    key={ch.team_id}
                    className="p-4 rounded-2xl bg-white border border-slate-200 space-y-2"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <span className="inline-block px-2 py-0.5 rounded-lg bg-sky-50 text-[#0369A1] text-[10px] font-bold mb-1">
                          {ch.competition_category}
                          {ch.competition_level && ch.competition_level !== "Belum Ditentukan"
                            ? ` • ${ch.competition_level}`
                            : ""}
                        </span>
                        <h5 className="text-sm font-extrabold text-[#0F172A]">{ch.competition_title}</h5>
                        <p className="text-xs text-slate-600 mt-0.5">
                          Tim: <strong className="text-[#0F172A]">{ch.team_name}</strong> • Peran:{" "}
                          <span className="font-semibold text-[#1E3A8A]">{ch.role_in_team || ch.my_role}</span>
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                          ch.competition_status === "Meraih Prestasi"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {ch.competition_status}
                      </span>
                    </div>

                    {ch.achievement_title && (
                      <p className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl">
                        🏆 {ch.achievement_title}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span>
                        {ch.advisor_name ? `Dosen Pembimbing: ${ch.advisor_name}` : ""}
                      </span>
                      {ch.certificate_url && (
                        <a
                          href={ch.certificate_url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#0284C7] font-bold hover:underline inline-flex items-center gap-1"
                        >
                          <Icon name="ExternalLink" className="w-3 h-3" />
                          Lihat Sertifikat
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
            </>
          )}

          {/* TAB 2: Keahlian & Minat */}
          {activeSubTab === "keahlian" && (
          <div className="glass-card rounded-3xl p-5 sm:p-6 space-y-4">
            <h4 className="text-sm font-extrabold text-[#0F172A]">Tag Keahlian (Hard Skills)</h4>
            <div className="flex flex-wrap gap-2">
              {Array.from(new Set([...SKILL_SUGGESTIONS, ...form.skills])).map((sk) => {
                const active = form.skills.includes(sk);
                return (
                  <button
                    key={sk}
                    type="button"
                    onClick={() => toggleSkill(sk)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                      active
                        ? "bg-[#1E3A8A] text-white border-[#1E3A8A] shadow-sm"
                        : "bg-white text-slate-600 border-slate-200 hover:border-[#38BDF8]"
                    }`}
                  >
                    {active ? `✓ ${sk}` : `+ ${sk}`}
                  </button>
                );
              })}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={customSkill}
                onChange={(e) => setCustomSkill(e.target.value)}
                placeholder="Tambah keahlian kustom (cth: AutoCAD, SPSS, Flutter)..."
                className="flex-1 px-3.5 py-2 rounded-xl border border-slate-200 text-xs"
              />
              <button
                type="button"
                onClick={addCustomSkill}
                className="px-4 py-2 rounded-xl bg-sky-50 border border-sky-200 text-[#0369A1] text-xs font-bold"
              >
                Tambah Tag
              </button>
            </div>

            <div className="pt-3 border-t border-slate-100">
              <h4 className="text-sm font-extrabold text-[#0F172A] mb-2">Minat Kategori Lomba</h4>
              <div className="flex flex-wrap gap-2">
                {COMPETITION_CATEGORIES.map((cat) => {
                  const active = form.competition_interests.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => toggleInterest(cat)}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                        active
                          ? "bg-[#38BDF8]/20 text-[#0369A1] border-[#38BDF8]"
                          : "bg-white text-slate-600 border-slate-200"
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
          )}

          {/* TAB 3: Portofolio & Proyek */}
          {activeSubTab === "portofolio" && (
            <>
          <div className="glass-card rounded-3xl p-5 sm:p-6 space-y-3">
            <h4 className="text-sm font-extrabold text-[#0F172A]">Tautan Portofolio</h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">GitHub</label>
                <input
                  type="url"
                  value={form.portfolio_links.github}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      portfolio_links: { ...form.portfolio_links, github: e.target.value },
                    })
                  }
                  placeholder="https://github.com/username"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">LinkedIn</label>
                <input
                  type="url"
                  value={form.portfolio_links.linkedin}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      portfolio_links: { ...form.portfolio_links, linkedin: e.target.value },
                    })
                  }
                  placeholder="https://linkedin.com/in/username"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Website / Behance</label>
                <input
                  type="url"
                  value={form.portfolio_links.website}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      portfolio_links: { ...form.portfolio_links, website: e.target.value },
                    })
                  }
                  placeholder="https://..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>
            </div>
          </div>

          <div className="glass-card rounded-3xl p-5 sm:p-6 space-y-4">
            <h4 className="text-sm font-extrabold text-[#0F172A]">Portofolio Proyek &amp; Pengalaman Lomba</h4>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
              <p className="text-xs font-bold text-[#1E3A8A]">+ Tambah Proyek Baru</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  value={newProject.title}
                  onChange={(e) => setNewProject({ ...newProject, title: e.target.value })}
                  placeholder="Judul proyek / karya"
                  className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                />
                <input
                  type="text"
                  value={newProject.year}
                  onChange={(e) => setNewProject({ ...newProject, year: e.target.value })}
                  placeholder="Tahun (2026)"
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={newProject.role}
                  onChange={(e) => setNewProject({ ...newProject, role: e.target.value })}
                  placeholder="Peran Anda (cth: UI/UX Designer)"
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                />
                <input
                  type="url"
                  value={newProject.link}
                  onChange={(e) => setNewProject({ ...newProject, link: e.target.value })}
                  placeholder="Link demo / GitHub (opsional)"
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                />
              </div>
              <textarea
                rows={2}
                value={newProject.description}
                onChange={(e) => setNewProject({ ...newProject, description: e.target.value })}
                placeholder="Ringkasan pencapaian atau teknologi yang digunakan..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
              />
              <button
                type="button"
                onClick={addProject}
                className="px-4 py-2 rounded-xl bg-[#1E3A8A] text-white text-xs font-bold"
              >
                Tambahkan ke Daftar Portofolio
              </button>
            </div>

            <div className="space-y-2.5">
              {form.projects.length === 0 ? (
                <p className="text-xs text-slate-500">Belum ada portofolio proyek ditambahkan.</p>
              ) : (
                form.projects.map((p, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-2xl bg-white border border-slate-200 flex items-start justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-bold text-[#0F172A]">
                        {p.title}{" "}
                        <span className="text-xs font-semibold text-slate-400">({p.year})</span>
                      </p>
                      <p className="text-xs font-semibold text-[#0284C7]">{p.role}</p>
                      <p className="text-xs text-slate-600 mt-1">{p.description}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeProject(idx)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      title="Hapus proyek"
                    >
                      <Icon name="Trash2" className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
            </>
          )}

          {/* TAB 4: Pengaturan Akun */}
          {activeSubTab === "akun" && (
            <>
      {/* Pengaturan Keamanan & Akun (Email & Ganti Kata Sandi) */}
      <div className="glass-card rounded-3xl p-5 sm:p-6 border border-sky-200/80 bg-white space-y-4">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-2xl bg-sky-100 text-[#0369A1] flex items-center justify-center shrink-0 border border-sky-200">
            <Icon name="KeyRound" className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm sm:text-base font-extrabold text-[#0F172A]">
              Pengaturan Keamanan &amp; Akun
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              Perbarui email login terdaftar atau ubah kata sandi akun mahasiswa Anda.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-1">Email Akun Terdaftar</label>
            <input
              type="email"
              value={accountForm.email}
              onChange={(e) => setAccountForm({ ...accountForm, email: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Kata Sandi Saat Ini (jika ingin ganti sandi)</label>
            <input
              type="password"
              value={accountForm.current_password}
              onChange={(e) => setAccountForm({ ...accountForm, current_password: e.target.value })}
              placeholder="Masukkan kata sandi saat ini"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Kata Sandi Baru</label>
            <input
              type="password"
              value={accountForm.new_password}
              onChange={(e) => setAccountForm({ ...accountForm, new_password: e.target.value })}
              placeholder="Minimal 6 karakter"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Konfirmasi Kata Sandi Baru</label>
            <input
              type="password"
              value={accountForm.confirm_password}
              onChange={(e) => setAccountForm({ ...accountForm, confirm_password: e.target.value })}
              placeholder="Ulangi kata sandi baru"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
            />
          </div>
        </div>

        <div className="flex justify-end pt-2 border-t border-slate-100">
          <button
            type="button"
            disabled={savingAccount}
            onClick={handleSaveAccountSecurity}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F172A] hover:bg-[#1E3A8A] text-white text-xs font-bold shadow-sm transition-colors disabled:opacity-60"
          >
            <Icon name="ShieldCheck" className="w-4 h-4 text-[#38BDF8]" />
            {savingAccount ? "Menyimpan..." : "Simpan Pengaturan Akun"}
          </button>
        </div>
      </div>

      {/* Informasi Pengelolaan & Penghapusan Akun Mahasiswa */}
      <div className="glass-card rounded-3xl p-5 sm:p-6 border border-amber-200/90 bg-gradient-to-br from-amber-50/70 via-white to-sky-50/40 space-y-4">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0 border border-amber-200">
            <Icon name="ShieldAlert" className="w-5 h-5" />
          </div>
          <div className="space-y-2 flex-1">
            <h4 className="text-sm sm:text-base font-extrabold text-[#0F172A]">
              Pengelolaan &amp; Penghapusan Akun
            </h4>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Demi menjaga integritas data akademik (NIM), keanggotaan tim aktif, serta rekam jejak prestasi{" "}
              <strong className="text-[#0F172A]">SIMKATMAWA</strong>, mahasiswa tidak dapat menghapus akun secara mandiri melalui aplikasi.
            </p>
            <div className="p-3.5 rounded-2xl bg-white/90 border border-amber-200/80 text-xs text-slate-700 leading-relaxed">
              <p className="font-semibold text-[#0F172A]">
                Untuk mengajukan penghapusan atau penonaktifan akun, mahasiswa wajib mendatangi langsung Bagian Akademik &amp; Kemahasiswaan di Gedung Rektorat Universitas Teuku Umar (UTU) pada jam kerja dengan membawa bukti kepemilikan akun yang sah (Kartu Tanda Mahasiswa / KTM fisik maupun digital serta identitas akun terdaftar).
              </p>
            </div>
          </div>
        </div>

        {onLogout && (
          <div className="pt-3 border-t border-amber-200/60 flex justify-end">
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition-colors"
            >
              <Icon name="LogOut" className="w-4 h-4" />
              Keluar / Logout
            </button>
          </div>
        )}
      </div>
            </>
          )}
        </div>
      </div>
    </form>
  );
};
