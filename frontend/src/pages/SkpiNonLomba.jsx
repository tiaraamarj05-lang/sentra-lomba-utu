window.UTU = window.UTU || {};

window.UTU.SkpiNonLombaPage = ({ user, showToast }) => {
  const { Icon, formatDateID, api } = window.UTU;

  const isAdmin = user?.role === "admin";
  const [activities, setActivities] = React.useState([]);
  const [summary, setSummary] = React.useState({
    total_points: 0,
    verified_count: 0,
    pending_count: 0,
    revision_count: 0,
    total_count: 0,
  });
  const [loading, setLoading] = React.useState(true);
  const [categoryFilter, setCategoryFilter] = React.useState("Semua");
  const [typeFilter, setTypeFilter] = React.useState("Semua"); // 'Semua' | 'Lomba' | 'Non-Lomba'
  const [statusFilter, setStatusFilter] = React.useState("Semua");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [showAddModal, setShowAddModal] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [previewProof, setPreviewProof] = React.useState(null);
  const [validatingId, setValidatingId] = React.useState(null);
  const [adminActionTarget, setAdminActionTarget] = React.useState(null);
  const [adminActionPoints, setAdminActionPoints] = React.useState(15);
  const [adminActionNote, setAdminActionNote] = React.useState("");
  const [adminActionStatus, setAdminActionStatus] = React.useState("verified");
  const [activityToDelete, setActivityToDelete] = React.useState(null);

  const LOMBA_CATEGORIES = [
    "Lomba Akademik & Ilmiah (PKM, PIMNAS, LKTI, Debat)",
    "Lomba Teknologi, Sains & Bisnis (GEMASTIK, KRI, P2MW)",
    "Lomba Seni, Olahraga & Keagamaan (PEKSIMINAS, POMNAS, MTQMN)",
    "Lomba Umum, Poster & Kompetisi Mandiri",
  ];

  const NON_LOMBA_CATEGORIES = [
    "Organisasi & Kepemimpinan",
    "Kepanitiaan & Event",
    "Pengabdian & Relawan",
    "Seminar, Pelatihan & Sertifikasi",
    "Karya, Publikasi & Hak Cipta",
    "Minat, Bakat & Keagamaan",
  ];

  const SKPI_CATEGORIES = [...LOMBA_CATEGORIES, ...NON_LOMBA_CATEGORIES];
  const isLombaCategory = (cat) => LOMBA_CATEGORIES.includes(cat) || (cat || "").toLowerCase().includes("lomba");

  const SKPI_LEVELS = [
    { label: "Jurusan / Prodi", points: 5 },
    { label: "Fakultas", points: 10 },
    { label: "Universitas", points: 15 },
    { label: "Regional / Provinsi", points: 20 },
    { label: "Nasional", points: 25 },
    { label: "Internasional", points: 35 },
  ];

  const [activityKind, setActivityKind] = React.useState("Non-Lomba"); // 'Lomba' | 'Non-Lomba'
  const [form, setForm] = React.useState({
    title: "",
    category: "Organisasi & Kepemimpinan",
    role_position: "Pengurus / Panitia",
    level: "Universitas",
    organizer: "",
    activity_date: new Date().toISOString().slice(0, 10),
    skpi_points: 15,
    proof_url: "",
    description: "",
  });

  const handleKindChange = (kind) => {
    setActivityKind(kind);
    if (kind === "Lomba") {
      setForm((prev) => ({
        ...prev,
        category: LOMBA_CATEGORIES[0],
        role_position: "Juara / Delegasi Lomba",
      }));
    } else {
      setForm((prev) => ({
        ...prev,
        category: NON_LOMBA_CATEGORIES[0],
        role_position: "Pengurus / Panitia",
      }));
    }
  };

  const loadActivities = React.useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.getSkpiActivities();
      setActivities(res.activities || []);
      setSummary(res.summary || {});
    } catch (err) {
      showToast(err.message || "Gagal memuat aktivitas poin SKPI.", "error");
    } finally {
      setLoading(false);
    }
  }, [api, showToast]);

  React.useEffect(() => {
    loadActivities();
  }, [loadActivities]);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      showToast("Ukuran file maksimal 2 MB.", "error");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setForm((prev) => ({ ...prev, proof_url: String(reader.result || "") }));
      showToast("Berkas bukti berhasil dimuat.", "success");
    };
    reader.readAsDataURL(file);
  };

  const handleLevelChange = (lvl) => {
    const found = SKPI_LEVELS.find((l) => l.label === lvl);
    setForm((prev) => ({
      ...prev,
      level: lvl,
      skpi_points: found ? found.points : prev.skpi_points,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      const res = await api.createSkpiActivity(form);
      showToast(res.message || "Aktivitas SKPI berhasil diajukan!", "success");
      setShowAddModal(false);
      setForm({
        title: "",
        category: "Organisasi & Kepemimpinan",
        role_position: "Pengurus / Panitia",
        level: "Universitas",
        organizer: "",
        activity_date: new Date().toISOString().slice(0, 10),
        skpi_points: 15,
        proof_url: "",
        description: "",
      });
      loadActivities();
    } catch (err) {
      showToast(err.message || "Gagal mengajukan aktivitas SKPI.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerify = async (id, status, notes = "", points = undefined) => {
    try {
      setValidatingId(id);
      const res = await api.verifySkpiActivity(id, {
        status,
        admin_notes: notes,
        ...(points !== undefined ? { skpi_points: points } : {}),
      });
      showToast(res.message || "Status SKPI diperbarui.", status === "verified" ? "success" : "warning");
      setAdminActionTarget(null);
      setAdminActionNote("");
      loadActivities();
    } catch (err) {
      showToast(err.message || "Gagal memvalidasi aktivitas SKPI.", "error");
    } finally {
      setValidatingId(null);
    }
  };

  const handleDelete = async () => {
    if (!activityToDelete) return;
    try {
      await api.deleteSkpiActivity(activityToDelete.id);
      showToast("Aktivitas SKPI berhasil dihapus.", "success");
      setActivityToDelete(null);
      loadActivities();
    } catch (err) {
      showToast(err.message || "Gagal menghapus aktivitas SKPI.", "error");
    }
  };

  const handleExportSkpiPdf = () => {
    const verifiedRows = activities.filter((a) => a.status === "verified");
    const esc = (v) =>
      String(v ?? "-")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
    const rowsHtml = verifiedRows
      .map(
        (a, idx) => `
        <tr>
          <td style="text-align:center;">${idx + 1}</td>
          <td><strong>${esc(a.title)}</strong><br/><span style="color:#475569;font-size:10px;">${esc(a.category)}</span></td>
          <td>${esc(a.role_position)}</td>
          <td>${esc(a.level)}</td>
          <td>${esc(a.organizer || "-")}</td>
          <td>${esc(a.activity_date || "-")}</td>
          <td style="text-align:center;font-weight:bold;color:#047857;">+${a.skpi_points || 0}</td>
        </tr>
      `
      )
      .join("");
    const totalPts = verifiedRows.reduce((acc, r) => acc + (Number(r.skpi_points) || 0), 0);
    const win = window.open("", "_blank", "width=960,height=740");
    if (!win) {
      window.print();
      return;
    }
    win.document.write(`<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>Transkrip Poin SKPI Mahasiswa UTU</title>
  <style>
    @page { size: A4 portrait; margin: 14mm; }
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #0F172A; font-size: 11px; margin: 0; padding: 12px; }
    .hdr { border-bottom: 2px solid #0B3B66; padding-bottom: 10px; margin-bottom: 14px; }
    .hdr h1 { font-size: 16px; margin: 0 0 4px 0; color: #0B3B66; }
    .hdr p { margin: 0; color: #475569; font-size: 11px; }
    .bio { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 18px; margin-bottom: 14px; background: #F8FAFC; padding: 10px 12px; border: 1px solid #CBD5E1; border-radius: 8px; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border: 1px solid #CBD5E1; padding: 6px 8px; text-align: left; vertical-align: top; }
    th { background: #0B3B66; color: #FFFFFF; font-size: 10px; text-transform: uppercase; }
    .total-box { margin-top: 12px; text-align: right; font-size: 13px; font-weight: bold; color: #047857; }
  </style>
</head>
<body>
  <div class="hdr">
    <h1>TRANSKRIP SEMENTARA POIN SKPI MAHASISWA</h1>
    <p>Universitas Teuku Umar &bull; Surat Keterangan Pendamping Ijazah (Lomba &amp; Non-Lomba)</p>
  </div>
  <div class="bio">
    <div><strong>Nama:</strong> ${esc(user?.name)}</div>
    <div><strong>NIM:</strong> ${esc(user?.nim)}</div>
    <div><strong>Fakultas:</strong> ${esc(user?.faculty)}</div>
    <div><strong>Program Studi:</strong> ${esc(user?.study_program)}</div>
  </div>
  <table>
    <thead>
      <tr>
        <th style="width:28px;text-align:center;">No</th>
        <th>Kegiatan &amp; Kategori</th>
        <th>Peran / Capaian</th>
        <th>Tingkat</th>
        <th>Penyelenggara</th>
        <th>Tanggal</th>
        <th style="width:48px;text-align:center;">Poin</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml || '<tr><td colspan="7" style="text-align:center;padding:16px;color:#64748B;">Belum ada aktivitas SKPI yang tervalidasi.</td></tr>'}
    </tbody>
  </table>
  <div class="total-box">Total Poin SKPI Tervalidasi: ${totalPts} Poin</div>
  <script>window.onload = function () { setTimeout(function () { window.print(); }, 250); };</script>
</body>
</html>`);
    win.document.close();
  };

  const filtered = activities.filter((a) => {
    if (typeFilter === "Lomba" && !isLombaCategory(a.category)) return false;
    if (typeFilter === "Non-Lomba" && isLombaCategory(a.category)) return false;
    if (categoryFilter !== "Semua" && a.category !== categoryFilter) return false;
    if (statusFilter !== "Semua" && a.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const hay = `${a.title} ${a.category} ${a.organizer} ${a.role_position} ${a.student_name || ""} ${a.student_nim || ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header Banner — Agro & Marine UTU */}
      <div className="rounded-3xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden bg-gradient-to-br from-[#0B3B66] via-[#0284C7] to-[#059669]">
        <div className="absolute -top-12 -right-12 w-72 h-72 rounded-full bg-emerald-300/15 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-16 -left-12 w-72 h-72 rounded-full bg-sky-300/15 blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 backdrop-blur-sm border border-white/25 text-white text-[11px] font-bold mb-2.5">
              <Icon name="Award" className="w-3.5 h-3.5 text-emerald-200" />
              Agro &amp; Marine Identity &bull; Surat Keterangan Pendamping Ijazah (SKPI)
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              {isAdmin ? "Validasi Aktivitas Poin SKPI (Lomba & Non-Lomba)" : "Aktivitas & Poin SKPI (Lomba & Non-Lomba)"}
            </h1>
            <p className="text-sky-50/90 text-xs sm:text-sm mt-1.5 leading-relaxed">
              {isAdmin
                ? "Tinjau, sesuaikan poin, dan validasi klaim poin SKPI mahasiswa UTU baik dari kegiatan perlombaan maupun non-perlombaan."
                : "Catat dan ajukan poin SKPI untuk seluruh kegiatan mahasiswa, baik prestasi/partisipasi lomba maupun kegiatan non-lomba (Ormawa, kepanitiaan, relawan, sertifikasi, dan pengabdian)."}
            </p>
          </div>

          {!isAdmin && (
            <div className="flex flex-wrap items-center gap-2 self-start md:self-auto shrink-0">
              <button
                type="button"
                onClick={handleExportSkpiPdf}
                className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl bg-white/15 hover:bg-white/25 text-white border border-white/30 font-bold text-xs sm:text-sm backdrop-blur-sm transition-all"
              >
                <Icon name="FileText" className="w-4 h-4 text-emerald-200" />
                Unduh Transkrip PDF
              </button>
              <button
                type="button"
                onClick={() => setShowAddModal(true)}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-white text-[#0B3B66] hover:bg-emerald-50 font-extrabold text-xs sm:text-sm shadow-lg transition-all"
              >
                <Icon name="PlusCircle" className="w-4 h-4 text-emerald-600" />
                Ajukan Aktivitas SKPI
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Ringkasan SKPI (Biru Gradasi Hijau Agro-Marine) — Dipisah sesuai wewenang Admin vs Mahasiswa */}
      {isAdmin ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="rounded-2xl p-4 text-white shadow-md bg-gradient-to-br from-[#0F4C81] via-[#0369A1] to-[#047857]">
            <p className="text-[11px] font-semibold text-sky-100">Total Pengajuan Mahasiswa</p>
            <p className="text-2xl sm:text-3xl font-black mt-1">{summary.total_count || 0}</p>
          </div>
          <div className="rounded-2xl p-4 text-white shadow-md bg-gradient-to-br from-[#1E3A8A] via-[#0284C7] to-[#10B981]">
            <p className="text-[11px] font-semibold text-sky-100">Menunggu Verifikasi Admin</p>
            <p className="text-2xl sm:text-3xl font-black mt-1">{summary.pending_count || 0}</p>
          </div>
          <div className="rounded-2xl p-4 text-white shadow-md bg-gradient-to-br from-[#0369A1] via-[#0D9488] to-[#059669]">
            <p className="text-[11px] font-semibold text-sky-100">Sudah Tervalidasi</p>
            <p className="text-2xl sm:text-3xl font-black mt-1">{summary.verified_count || 0}</p>
          </div>
          <div className="rounded-2xl p-4 text-white shadow-md bg-gradient-to-br from-[#0B3B66] via-[#0891B2] to-[#059669]">
            <p className="text-[11px] font-semibold text-sky-100">Perlu Revisi Berkas</p>
            <p className="text-2xl sm:text-3xl font-black mt-1">{summary.revision_count || 0}</p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="rounded-2xl p-4 text-white shadow-md bg-gradient-to-br from-[#0F4C81] via-[#0369A1] to-[#047857]">
            <p className="text-[11px] font-semibold text-sky-100">Total Poin SKPI Anda</p>
            <p className="text-2xl sm:text-3xl font-black mt-1">{summary.total_points || 0} <span className="text-xs font-bold text-emerald-200">Poin</span></p>
          </div>
          <div className="rounded-2xl p-4 text-white shadow-md bg-gradient-to-br from-[#0369A1] via-[#0D9488] to-[#059669]">
            <p className="text-[11px] font-semibold text-sky-100">Aktivitas Tervalidasi</p>
            <p className="text-2xl sm:text-3xl font-black mt-1">{summary.verified_count || 0}</p>
          </div>
          <div className="rounded-2xl p-4 text-white shadow-md bg-gradient-to-br from-[#1E3A8A] via-[#0284C7] to-[#10B981]">
            <p className="text-[11px] font-semibold text-sky-100">Menunggu Verifikasi</p>
            <p className="text-2xl sm:text-3xl font-black mt-1">{summary.pending_count || 0}</p>
          </div>
          <div className="rounded-2xl p-4 text-white shadow-md bg-gradient-to-br from-[#0B3B66] via-[#0891B2] to-[#059669]">
            <p className="text-[11px] font-semibold text-sky-100">Perlu Revisi Berkas</p>
            <p className="text-2xl sm:text-3xl font-black mt-1">{summary.revision_count || 0}</p>
          </div>
        </div>
      )}

      {/* Filter & Pencarian */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between shadow-sm">
        <div className="flex flex-wrap gap-2 flex-1">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
          >
            <option value="Semua">Semua Jenis (Lomba &amp; Non-Lomba)</option>
            <option value="Lomba">Lomba / Kompetisi</option>
            <option value="Non-Lomba">Non-Lomba</option>
          </select>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
          >
            <option value="Semua">Semua Kategori SKPI</option>
            {SKPI_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
          >
            <option value="Semua">Semua Status</option>
            <option value="verified">Tervalidasi</option>
            <option value="pending">Menunggu Verifikasi</option>
            <option value="needs_revision">Perlu Revisi</option>
          </select>
        </div>
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Cari kegiatan, peran, penyelenggara..."
          className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs sm:w-64 focus:outline-none focus:ring-2 focus:ring-teal-500"
        />
      </div>

      {/* Grid Kartu Aktivitas (Biru Gradasi Hijau — Simbol Agro & Marine UTU) */}
      {loading ? (
        <div className="bg-white rounded-3xl p-12 text-center border border-slate-200 text-xs text-slate-500">
          Memuat daftar aktivitas SKPI...
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 text-center border border-slate-200 text-slate-500">
          <Icon name="Award" className="w-10 h-10 text-teal-600 mx-auto mb-2 opacity-75" />
          <h3 className="text-sm font-bold text-slate-800">Belum ada aktivitas SKPI yang sesuai</h3>
          <p className="text-xs text-slate-400 mt-1">
            {isAdmin ? "Belum ada pengajuan aktivitas non-lomba dari mahasiswa." : "Klik tombol 'Ajukan Aktivitas SKPI' untuk mulai mencatat poin SKPI Anda."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((act) => (
            <div
              key={act.id}
              className="rounded-3xl p-5 sm:p-6 text-white shadow-lg border border-white/15 bg-gradient-to-br from-[#0B3B66] via-[#0369A1] to-[#047857] flex flex-col justify-between relative overflow-hidden"
            >
              <div className="absolute -right-8 -bottom-8 w-36 h-36 rounded-full bg-emerald-300/10 blur-2xl pointer-events-none" />
              <div className="relative z-10 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2.5 py-0.5 rounded-full bg-white/15 border border-white/20 text-[10px] font-bold">
                      {act.category}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-400/20 border border-emerald-300/30 text-emerald-100 text-[10px] font-bold">
                      {act.level}
                    </span>
                  </div>
                  <span className="shrink-0 px-3 py-1 rounded-xl bg-white text-[#0B3B66] text-xs font-black shadow-sm">
                    +{act.skpi_points} Poin
                  </span>
                </div>

                <div>
                  <h3 className="text-base font-extrabold leading-snug text-white">
                    {act.title}
                  </h3>
                  <p className="text-xs text-sky-100 mt-1">
                    Peran: <strong className="text-white">{act.role_position}</strong>
                    {act.organizer ? ` • ${act.organizer}` : ""}
                  </p>
                  {isAdmin && act.student_name && (
                    <p className="text-[11px] text-emerald-100 mt-1 font-semibold">
                      Mahasiswa: {act.student_name} ({act.student_nim}) &bull; {act.student_program}
                    </p>
                  )}
                </div>

                {act.description && (
                  <p className="text-xs text-sky-50/90 leading-relaxed">
                    {act.description}
                  </p>
                )}

                {act.admin_notes && (
                  <div className="p-2.5 rounded-xl bg-black/20 border border-white/15 text-[11px] text-amber-100">
                    <strong>Catatan Admin:</strong> {act.admin_notes}
                  </div>
                )}
              </div>

              <div className="relative z-10 mt-4 pt-3 border-t border-white/20 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {act.status === "verified" ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-400/25 border border-emerald-200/40 text-white text-[10px] font-bold">
                      <Icon name="CheckCircle2" className="w-3 h-3" />
                      Tervalidasi
                    </span>
                  ) : act.status === "needs_revision" ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/35 border border-rose-200/40 text-white text-[10px] font-bold">
                      <Icon name="AlertTriangle" className="w-3 h-3" />
                      Perlu Revisi
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-400/25 border border-amber-200/40 text-white text-[10px] font-bold">
                      <Icon name="Clock" className="w-3 h-3" />
                      Menunggu Verifikasi
                    </span>
                  )}
                  {act.activity_date && (
                    <span className="text-[11px] text-sky-100">{formatDateID(act.activity_date)}</span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  {act.proof_url && (
                    <button
                      type="button"
                      onClick={() => setPreviewProof({ title: act.title, url: act.proof_url })}
                      className="px-2.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-[11px] font-bold border border-white/25 transition-colors"
                    >
                      Lihat Bukti
                    </button>
                  )}
                  {isAdmin && act.status !== "verified" && (
                    <button
                      type="button"
                      disabled={validatingId === act.id}
                      onClick={() => handleVerify(act.id, "verified", "Tervalidasi Akademik & Kemahasiswaan UTU.")}
                      className="px-2.5 py-1.5 rounded-xl bg-white text-emerald-700 hover:bg-emerald-50 text-[11px] font-extrabold shadow-sm"
                    >
                      Validasi
                    </button>
                  )}
                  {isAdmin && (
                    <button
                      type="button"
                      disabled={validatingId === act.id}
                      onClick={() => {
                        setAdminActionTarget(act);
                        setAdminActionPoints(act.skpi_points || 15);
                        setAdminActionStatus(act.status === "needs_revision" ? "needs_revision" : "verified");
                        setAdminActionNote(act.admin_notes || "");
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-amber-400/25 hover:bg-amber-400/40 text-white text-[11px] font-bold border border-amber-200/30"
                    >
                      Kelola &amp; Nilai
                    </button>
                  )}
                  {(isAdmin || act.status !== "verified") && (
                    <button
                      type="button"
                      title="Hapus aktivitas"
                      onClick={() => setActivityToDelete(act)}
                      className="p-1.5 rounded-xl bg-rose-500/25 hover:bg-rose-500/45 text-white border border-rose-200/30"
                    >
                      <Icon name="Trash2" className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Ajukan Aktivitas SKPI (Mahasiswa) */}
      {showAddModal && (
        <div
          data-lenis-prevent
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm overflow-y-auto"
        >
          <form
            onSubmit={handleSubmit}
            className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 my-8"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-extrabold text-[#0F172A]">
                Ajukan Aktivitas Poin SKPI (Lomba / Non-Lomba)
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <Icon name="X" className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Jenis Aktivitas</label>
                <div className="grid grid-cols-2 gap-2">
                  {["Lomba", "Non-Lomba"].map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => handleKindChange(kind)}
                      className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all ${
                        activityKind === kind
                          ? "bg-gradient-to-r from-[#0B3B66] to-[#059669] text-white border-transparent shadow-sm"
                          : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {kind === "Lomba" ? "Lomba / Kompetisi" : "Non-Lomba"}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Nama Kegiatan / Lomba *</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder={activityKind === "Lomba" ? "Contoh: Juara 2 LKTI Nasional Agro-Marine 2026" : "Contoh: Ketua Panitia Bakti Sosial Mahasiswa UTU"}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Kategori SKPI</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white"
                  >
                    {(activityKind === "Lomba" ? LOMBA_CATEGORIES : NON_LOMBA_CATEGORIES).map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Tingkat Kegiatan</label>
                  <select
                    value={form.level}
                    onChange={(e) => handleLevelChange(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white"
                  >
                    {SKPI_LEVELS.map((l) => (
                      <option key={l.label} value={l.label}>
                        {l.label} ({l.points} Poin)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Jabatan / Peran</label>
                  <input
                    type="text"
                    value={form.role_position}
                    onChange={(e) => setForm({ ...form, role_position: e.target.value })}
                    placeholder="Ketua Panitia / Sekretaris / Peserta"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Tanggal Kegiatan</label>
                  <input
                    type="date"
                    value={form.activity_date}
                    onChange={(e) => setForm({ ...form, activity_date: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Penyelenggara / Lembaga</label>
                <input
                  type="text"
                  value={form.organizer}
                  onChange={(e) => setForm({ ...form, organizer: e.target.value })}
                  placeholder="Contoh: BEM Fakultas Teknik UTU / Kemdikbud"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Bukti SK / Sertifikat (Unggah File maks. 2 MB atau Tautan URL)</label>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  onChange={handleFileChange}
                  className="w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-teal-50 file:text-teal-700 file:font-bold mb-2"
                />
                <input
                  type="text"
                  value={form.proof_url}
                  onChange={(e) => setForm({ ...form, proof_url: e.target.value })}
                  placeholder="Atau tempel URL Google Drive / Sertifikat..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Ringkasan Kegiatan</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Jelaskan kontribusi atau peran Anda pada kegiatan ini..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#0B3B66] to-[#059669] text-white text-xs font-bold shadow-sm disabled:opacity-60"
              >
                {submitting ? "Menyimpan..." : "Ajukan Poin SKPI"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Pratinjau Bukti SKPI */}
      {previewProof && (
        <div
          data-lenis-prevent
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/75 backdrop-blur-sm overflow-y-auto"
        >
          <div className="bg-white rounded-3xl max-w-2xl w-full p-5 shadow-2xl space-y-3 my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h4 className="text-sm font-extrabold text-[#0F172A] truncate pr-4">{previewProof.title}</h4>
              <button
                type="button"
                onClick={() => setPreviewProof(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <Icon name="X" className="w-4 h-4" />
              </button>
            </div>
            {previewProof.url.startsWith("data:image") ? (
              <img src={previewProof.url} alt={previewProof.title} className="max-h-[65vh] mx-auto rounded-xl object-contain" />
            ) : (
              <div className="p-6 rounded-2xl bg-slate-50 text-center space-y-3">
                <p className="text-xs text-slate-600">Berkas bukti siap dibuka atau diunduh:</p>
                <a
                  href={previewProof.url}
                  target="_blank"
                  rel="noreferrer"
                  download
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0B3B66] text-white text-xs font-bold"
                >
                  <Icon name="ExternalLink" className="w-3.5 h-3.5" />
                  Buka / Unduh Berkas Bukti
                </a>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Wewenang Penuh Admin: Validasi, Penyesuaian Poin & Revisi SKPI */}
      {adminActionTarget && (
        <div
          data-lenis-prevent
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm overflow-y-auto"
        >
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-base font-extrabold text-[#0F172A]">
                Kelola &amp; Validasi Poin SKPI
              </h3>
              <button
                type="button"
                onClick={() => setAdminActionTarget(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <Icon name="X" className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs text-slate-600 space-y-1">
              <p>Aktivitas: <strong className="text-[#0F172A]">{adminActionTarget.title}</strong></p>
              {adminActionTarget.student_name && (
                <p>Mahasiswa: <strong className="text-[#0F172A]">{adminActionTarget.student_name}</strong> ({adminActionTarget.student_nim})</p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Keputusan Admin</label>
                <select
                  value={adminActionStatus}
                  onChange={(e) => setAdminActionStatus(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-semibold"
                >
                  <option value="verified">Tervalidasi (Setujui Poin)</option>
                  <option value="needs_revision">Perlu Revisi Berkas</option>
                  <option value="pending">Kembalikan ke Antrean</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Tetapkan Poin SKPI</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={adminActionPoints}
                  onChange={(e) => setAdminActionPoints(Number(e.target.value) || 1)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Catatan Admin Akademik &amp; Kemahasiswaan</label>
              <textarea
                rows={3}
                value={adminActionNote}
                onChange={(e) => setAdminActionNote(e.target.value)}
                placeholder="Contoh: SK kepanitiaan valid / Mohon unggah surat tugas yang bertanda tangan..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setAdminActionTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={validatingId === adminActionTarget.id}
                onClick={() =>
                  handleVerify(
                    adminActionTarget.id,
                    adminActionStatus,
                    adminActionNote.trim(),
                    adminActionPoints
                  )
                }
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#0B3B66] to-[#059669] text-white text-xs font-bold disabled:opacity-60"
              >
                Simpan Keputusan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Aktivitas SKPI (Kustom) */}
      {activityToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-rose-200 space-y-4">
            <h3 className="text-base font-extrabold text-[#0F172A]">Hapus Aktivitas SKPI?</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Aktivitas <strong className="text-[#0F172A]">{activityToDelete.title}</strong> akan dihapus permanen.
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setActivityToDelete(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
              >
                Ya, Hapus Aktivitas
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
