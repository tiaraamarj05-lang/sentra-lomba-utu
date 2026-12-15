window.UTU = window.UTU || {};

window.UTU.AdminPanelPage = ({
  mode = "monitoring", // 'monitoring' | 'simkatmawa'
  pendingCompetitions,
  allCompetitions,
  onRefreshAll,
  showToast,
}) => {
  const { Icon, FACULTIES, COMPETITION_CATEGORIES, formatDateID, getUrgencyStyle, api } = window.UTU;

  const isSimkatmawaMode = mode === "simkatmawa";

  const [tab, setTab] = React.useState(isSimkatmawaMode ? "simkatmawa" : "monitoring"); // 'monitoring' | 'curation' | 'users' | 'simkatmawa'
  const [simkatmawa, setSimkatmawa] = React.useState({ summary: {}, teams: [] });
  const [adminUsers, setAdminUsers] = React.useState([]);
  const [searchUser, setSearchUser] = React.useState("");
  const [userToDelete, setUserToDelete] = React.useState(null);
  const [deletingUserId, setDeletingUserId] = React.useState(null);
  const [editingStudent, setEditingStudent] = React.useState(null);
  const [editStudentForm, setEditStudentForm] = React.useState({});
  const [savingStudentEdit, setSavingStudentEdit] = React.useState(false);
  const [processingId, setProcessingId] = React.useState(null);
  const [exporting, setExporting] = React.useState(false);
  const [searchTeam, setSearchTeam] = React.useState("");
  const [teamTab, setTeamTab] = React.useState(isSimkatmawaMode ? "winners" : "all_active"); // 'all_active' | 'candidates' | 'finalized' | 'winners' | 'all'
  const [previewFile, setPreviewFile] = React.useState(null); // { title, url }

  // Filter Recap (Tahun, Bulan, Tanggal, Kategori Lomba, Tingkat, Status Validasi, Fakultas, Prodi)
  const [filterYear, setFilterYear] = React.useState("Semua");
  const [filterMonth, setFilterMonth] = React.useState("Semua");
  const [filterDay, setFilterDay] = React.useState("Semua");
  const [filterCategory, setFilterCategory] = React.useState("Semua");
  const [filterLevel, setFilterLevel] = React.useState("Semua");
  const [filterSimkatStatus, setFilterSimkatStatus] = React.useState("Semua");
  const [filterFaculty, setFilterFaculty] = React.useState("Semua");
  const [filterProgram, setFilterProgram] = React.useState("Semua");
  const [revisionModalTeam, setRevisionModalTeam] = React.useState(null);
  const [revisionNotes, setRevisionNotes] = React.useState("");
  const [validatingTeamId, setValidatingTeamId] = React.useState(null);
  const [editingTeam, setEditingTeam] = React.useState(null);
  const [editTeamForm, setEditTeamForm] = React.useState({});
  const [savingTeamEdit, setSavingTeamEdit] = React.useState(false);
  const [teamToDelete, setTeamToDelete] = React.useState(null);
  const [deletingTeamId, setDeletingTeamId] = React.useState(null);

  const MONTHS_ID = [
    { val: "01", label: "Januari" },
    { val: "02", label: "Februari" },
    { val: "03", label: "Maret" },
    { val: "04", label: "April" },
    { val: "05", label: "Mei" },
    { val: "06", label: "Juni" },
    { val: "07", label: "Juli" },
    { val: "08", label: "Agustus" },
    { val: "09", label: "September" },
    { val: "10", label: "Oktober" },
    { val: "11", label: "November" },
    { val: "12", label: "Desember" },
  ];

  const resetRecapFilters = () => {
    setFilterYear("Semua");
    setFilterMonth("Semua");
    setFilterDay("Semua");
    setFilterCategory("Semua");
    setFilterLevel("Semua");
    setFilterSimkatStatus("Semua");
    setFilterFaculty("Semua");
    setFilterProgram("Semua");
    setSearchTeam("");
  };

  React.useEffect(() => {
    if (isSimkatmawaMode) {
      setTab("simkatmawa");
      setTeamTab("winners");
    } else {
      setTab("monitoring");
      setTeamTab("all_active");
    }
  }, [mode]);

  const loadSimkatmawa = React.useCallback(async () => {
    try {
      const data = await api.getAdminSimkatmawa();
      setSimkatmawa(data);
    } catch (err) {
      showToast(err.message, "error");
    }
  }, []);

  const loadAdminUsers = React.useCallback(async () => {
    try {
      const data = await api.getAdminUsers();
      setAdminUsers(data.users || []);
    } catch (err) {
      showToast(err.message, "error");
    }
  }, []);

  React.useEffect(() => {
    loadSimkatmawa();
    loadAdminUsers();
  }, [loadSimkatmawa, loadAdminUsers, allCompetitions]);

  const handleDeleteStudentUser = async () => {
    if (!userToDelete) return;
    setDeletingUserId(userToDelete.id);
    try {
      const res = await api.deleteAdminUser(userToDelete.id);
      showToast(res.message, "success");
      setUserToDelete(null);
      await loadAdminUsers();
      await onRefreshAll();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setDeletingUserId(null);
    }
  };

  const openEditStudentModal = (stu) => {
    setEditingStudent(stu);
    setEditStudentForm({
      name: stu.name || "",
      nim: stu.nim || "",
      email: stu.email || "",
      faculty: stu.faculty || Object.keys(FACULTIES)[0],
      study_program: stu.study_program || FACULTIES[Object.keys(FACULTIES)[0]][0],
      semester: stu.semester || 1,
      new_password: "",
    });
  };

  const handleSaveStudentEdit = async (e) => {
    e.preventDefault();
    if (!editingStudent) return;
    setSavingStudentEdit(true);
    try {
      const res = await api.updateAdminUser(editingStudent.id, {
        ...editStudentForm,
        semester: Number(editStudentForm.semester) || 1,
      });
      showToast(res.message, "success");
      setEditingStudent(null);
      await loadAdminUsers();
      await onRefreshAll();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setSavingStudentEdit(false);
    }
  };

  const handleVerify = async (compId, decision) => {
    setProcessingId(compId);
    try {
      const res = await api.verifyCompetition(compId, decision);
      showToast(res.message, decision === "approved" ? "success" : "warning");
      await onRefreshAll();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setProcessingId(null);
    }
  };

  const handleValidateSimkatmawa = async (teamId, simkatmawa_status, biro_notes = "") => {
    setValidatingTeamId(teamId);
    try {
      const res = await api.validateTeamSimkatmawa(teamId, {
        simkatmawa_status,
        biro_notes,
      });
      showToast(res.message, simkatmawa_status === "verified" ? "success" : "warning");
      setRevisionModalTeam(null);
      setRevisionNotes("");
      await loadSimkatmawa();
      await onRefreshAll();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setValidatingTeamId(null);
    }
  };

  const handleExportData = async (format = "excel") => {
    setExporting(true);
    try {
      await api.exportSimkatmawaCsv({
        format,
        team_tab: teamTab,
        year: filterYear,
        month: filterMonth,
        day: filterDay,
        category: filterCategory,
        level: filterLevel,
        simkatmawa_status: filterSimkatStatus,
        faculty: filterFaculty,
        program: filterProgram,
        search: searchTeam,
      });
      showToast(
        "Rekap SIMKATMAWA (.xls) rapi sesuai filter berhasil diunduh dan siap dibuka di Excel!",
        "success"
      );
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setExporting(false);
    }
  };

  const handleExportPdf = () => {
    const esc = (v) =>
      String(v ?? "-")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    const simkatLabel = (s) =>
      s === "verified"
        ? "Tervalidasi SIMKATMAWA"
        : s === "needs_revision"
        ? "Perlu Revisi Berkas"
        : "Menunggu Verifikasi Admin";
    const rowsHtml = filteredTeams
      .map((t, idx) => {
        const membersList = (t.members || [])
          .map((m) => `${esc(m.nim)} - ${esc(m.name)}`)
          .join("<br/>");
        const prodiList = esc((t.distinct_programs || []).join(", "));
        const tingkat = esc(t.achievement_level || t.competition_level || "-");
        const penyelenggara = esc(t.event_organizer || t.competition_organizer || "-");
        const tanggal = t.event_start_date && t.event_end_date
          ? `${esc(t.event_start_date)} s.d. ${esc(t.event_end_date)}`
          : esc(t.event_start_date || t.competition_deadline || "-");
        const capaian = esc(t.achievement_title || t.competition_status || "-");
        const pembimbing = `${esc(t.advisor_name || "-")}${t.mentor_nidn ? `<br/><span style="color:#475569;font-size:10px;">NIDN: ${esc(t.mentor_nidn)}</span>` : ""}`;
        const statusText = `${t.docs_complete_count || 0}/3 Berkas<br/><strong>${esc(simkatLabel(t.simkatmawa_status))}</strong>`;
        return `
          <tr>
            <td style="text-align:center;">${idx + 1}</td>
            <td><strong>${esc(t.team_name)}</strong><br/><span style="color:#0369A1;">${esc(t.competition_title)}</span></td>
            <td>${tingkat}<br/><span style="color:#475569;font-size:10px;">${penyelenggara}</span></td>
            <td>${tanggal}</td>
            <td>${capaian}</td>
            <td>${membersList || "-"}</td>
            <td>${prodiList || "-"}</td>
            <td>${pembimbing}</td>
            <td>${statusText}</td>
          </tr>
        `;
      })
      .join("");

    const win = window.open("", "_blank", "width=1120,height=780");
    if (!win) {
      window.print();
      return;
    }
    const nowStr = new Date().toLocaleString("id-ID", {
      dateStyle: "long",
      timeStyle: "short",
    });
    win.document.write(`<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>Rekap SIMKATMAWA UTU</title>
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    * { box-sizing: border-box; }
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #0F172A; margin: 0; padding: 16px; font-size: 11px; }
    .header { border-bottom: 2px solid #0F172A; padding-bottom: 10px; margin-bottom: 12px; display: flex; justify-content: space-between; align-items: flex-end; }
    .header h1 { font-size: 16px; margin: 0 0 3px 0; color: #0F172A; }
    .header p { margin: 0; font-size: 11px; color: #475569; }
    .meta { text-align: right; font-size: 10px; color: #475569; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border: 1px solid #CBD5E1; padding: 6px 7px; vertical-align: top; text-align: left; }
    th { background: #0F172A; color: #FFFFFF; font-size: 10px; text-transform: uppercase; letter-spacing: 0.4px; }
    tr:nth-child(even) td { background: #F8FAFC; }
    @media print { body { padding: 0; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1>REKAPITULASI PRESTASI MAHASISWA &amp; SIMKATMAWA</h1>
      <p>Universitas Teuku Umar &bull; Akademik dan Kemahasiswaan UTU</p>
    </div>
    <div class="meta">
      <div>Dicetak: ${esc(nowStr)} WIB</div>
      <div>Total Data: <strong>${filteredTeams.length}</strong> Tim/Peserta</div>
    </div>
  </div>
  <table>
    <thead>
      <tr>
        <th style="width:28px;text-align:center;">No</th>
        <th>Tim &amp; Lomba</th>
        <th>Tingkat &amp; Penyelenggara</th>
        <th>Tanggal</th>
        <th>Capaian Juara</th>
        <th>NIM &amp; Nama Mahasiswa</th>
        <th>Program Studi</th>
        <th>Dosen Pembimbing</th>
        <th>Berkas &amp; Validasi</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml || '<tr><td colspan="9" style="text-align:center;padding:18px;color:#64748B;">Tidak ada data sesuai filter aktif.</td></tr>'}
    </tbody>
  </table>
  <script>
    window.onload = function () { setTimeout(function () { window.print(); }, 250); };
  </script>
</body>
</html>`);
    win.document.close();
  };

  const openEditTeamModal = (t) => {
    setEditingTeam(t);
    setEditTeamForm({
      team_name: t.team_name || "",
      title: t.title || "",
      description: t.description || "",
      max_members: t.max_members || 3,
      status: t.status || "open",
      is_finalized: Boolean(t.is_finalized),
      competition_status: t.competition_status || "Persiapan",
      achievement_title: t.achievement_title || "",
      achievement_level: t.achievement_level || t.competition_level || "",
      event_organizer: t.event_organizer || t.competition_organizer || "",
      event_start_date: t.event_start_date || "",
      event_end_date: t.event_end_date || "",
      advisor_name: t.advisor_name || "",
      mentor_nidn: t.mentor_nidn || "",
      simkatmawa_status: t.simkatmawa_status || "pending_verification",
    });
  };

  const handleSaveTeamEdit = async (e) => {
    e.preventDefault();
    if (!editingTeam) return;
    setSavingTeamEdit(true);
    try {
      const res = await api.updateAdminTeam(editingTeam.id, {
        ...editTeamForm,
        max_members: Number(editTeamForm.max_members) || 3,
      });
      showToast(res.message || "Data tim berhasil diperbarui.", "success");
      setEditingTeam(null);
      await loadSimkatmawa();
      await onRefreshAll();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setSavingTeamEdit(false);
    }
  };

  const handleDeleteTeam = async () => {
    if (!teamToDelete) return;
    setDeletingTeamId(teamToDelete.id);
    try {
      const res = await api.deleteAdminTeam(teamToDelete.id);
      showToast(res.message || "Tim berhasil dihapus.", "success");
      setTeamToDelete(null);
      await loadSimkatmawa();
      await onRefreshAll();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setDeletingTeamId(null);
    }
  };

  const allTeams = simkatmawa.teams || [];
  const winnerTeams = allTeams.filter((t) => t.competition_status === "Meraih Prestasi");
  const activeParticipantTeams = allTeams.filter((t) => t.competition_status !== "Meraih Prestasi");
  const candidateTeams = activeParticipantTeams.filter((t) => !t.is_finalized);
  const finalizedParticipantTeams = activeParticipantTeams.filter((t) => t.is_finalized);

  const availableYears = React.useMemo(() => {
    const yrs = new Set(["2025", "2026", "2027"]);
    allTeams.forEach((t) => {
      const y = (t.competition_deadline || "").slice(0, 4);
      if (/^\d{4}$/.test(y)) yrs.add(y);
    });
    return Array.from(yrs).sort().reverse();
  }, [allTeams]);

  const availablePrograms = React.useMemo(() => {
    if (filterFaculty !== "Semua" && FACULTIES[filterFaculty]) {
      return FACULTIES[filterFaculty];
    }
    return Object.values(FACULTIES).flat();
  }, [filterFaculty, FACULTIES]);

  const filteredTeams = allTeams.filter((t) => {
    if (teamTab === "winners" && t.competition_status !== "Meraih Prestasi") return false;
    if (teamTab === "all_active" && t.competition_status === "Meraih Prestasi") return false;
    if (teamTab === "candidates" && (t.is_finalized || t.competition_status === "Meraih Prestasi")) return false;
    if (teamTab === "finalized" && (!t.is_finalized || t.competition_status === "Meraih Prestasi")) return false;

    const dl = (t.event_start_date || t.competition_deadline || "").slice(0, 10);
    const [dlYear, dlMonth, dlDay] = dl.length === 10 ? dl.split("-") : ["", "", ""];
    if (filterYear !== "Semua" && dlYear !== filterYear) return false;
    if (filterMonth !== "Semua" && dlMonth !== filterMonth) return false;
    if (filterDay !== "Semua" && dlDay !== filterDay) return false;
    if (filterCategory !== "Semua" && t.competition_category !== filterCategory) return false;
    if (filterLevel !== "Semua" && (t.achievement_level || t.competition_level) !== filterLevel) return false;
    if (filterSimkatStatus !== "Semua" && (t.simkatmawa_status || "pending_verification") !== filterSimkatStatus) return false;
    if (filterFaculty !== "Semua") {
      const facMatch =
        t.leader.faculty === filterFaculty ||
        (t.members || []).some((m) => m.faculty === filterFaculty);
      if (!facMatch) return false;
    }
    if (filterProgram !== "Semua") {
      const progMatch =
        t.leader.study_program === filterProgram ||
        (t.members || []).some((m) => m.study_program === filterProgram);
      if (!progMatch) return false;
    }

    if (!searchTeam.trim()) return true;
    const q = searchTeam.toLowerCase();
    const hay = `${t.team_name} ${t.competition_title} ${t.leader.name} ${t.achievement_title || ""} ${t.distinct_programs.join(" ")} ${t.distinct_faculties.join(" ")}`.toLowerCase();
    return hay.includes(q);
  });

  const historyComps = allCompetitions.filter((c) => c.approval_status !== "pending");

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-[#0F172A] text-[#38BDF8] text-[11px] font-bold mb-1.5">
            <Icon name="ShieldCheck" className="w-3.5 h-3.5" />
            AKADEMIK DAN KEMAHASISWAAN UTU
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A]">
            {isSimkatmawaMode
              ? "Rekap SIMKATMAWA & Daftar Prestasi"
              : "Monitoring Tim & Pendaftar Kompetisi"}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {isSimkatmawaMode
              ? "Daftar tim peraih prestasi (pemenang), peserta lomba terfinalisasi, dan ekspor pelaporan SIMKATMAWA."
              : "Pantau calon pendaftar, peserta lomba aktif, serta validasi antrean pengajuan informasi lomba mahasiswa."}
          </p>
        </div>

        {isSimkatmawaMode && (
          <div className="flex flex-wrap items-center gap-2 no-print">
            <button
              type="button"
              onClick={() => handleExportData("excel")}
              disabled={exporting}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-sm flex items-center justify-center gap-2 shrink-0 transition-colors disabled:opacity-60"
            >
              <Icon name="FileSpreadsheet" className="w-4 h-4" />
              {exporting ? "Menyiapkan..." : "Unduh Excel (.xls)"}
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              className="px-4 py-2.5 rounded-xl bg-[#0F172A] hover:bg-[#1E3A8A] text-white font-bold text-sm shadow-sm flex items-center justify-center gap-2 shrink-0 transition-colors"
            >
              <Icon name="FileText" className="w-4 h-4 text-[#38BDF8]" />
              Unduh PDF (.pdf)
            </button>
          </div>
        )}
      </div>

      {/* Sub-tabs (Only shown in Monitoring mode to switch between Team Monitoring and Curation) */}
      {!isSimkatmawaMode && (
        <div className="flex flex-wrap gap-2 p-1.5 bg-white border border-slate-200 rounded-2xl w-fit">
          <button
            type="button"
            onClick={() => setTab("monitoring")}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
              tab === "monitoring"
                ? "bg-[#0F172A] text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            Monitoring Tim &amp; Pendaftar ({activeParticipantTeams.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("curation")}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition-all ${
              tab === "curation"
                ? "bg-[#0F172A] text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <span>Kurasi &amp; Verifikasi Lomba</span>
            {pendingCompetitions.length > 0 && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-400 text-[#0F172A]">
                {pendingCompetitions.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab("users")}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition-all ${
              tab === "users"
                ? "bg-[#0F172A] text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Icon name="Users" className="w-4 h-4" />
            <span>Kontrol Akun Mahasiswa ({adminUsers.length})</span>
          </button>
        </div>
      )}

      {/* TAB 1: CURATION */}
      {tab === "curation" && (
        <div className="space-y-6">
          {/* Pending Queue */}
          <div className="glass-card rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-[#0F172A]">
                  Antrean Pengajuan Info Lomba Mahasiswa ({pendingCompetitions.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Klik Setujui agar lomba langsung tayang di Direktori Mahasiswa, atau Tolak jika tidak valid.
                </p>
              </div>
            </div>

            {pendingCompetitions.length === 0 ? (
              <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200/80 text-center">
                <p className="text-sm font-semibold text-slate-600">
                  Seluruh pengajuan informasi lomba telah diverifikasi.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[720px]">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                      <th className="py-3 pr-4">Informasi Lomba</th>
                      <th className="py-3 px-3">Kategori &amp; Tingkat</th>
                      <th className="py-3 px-3">Pengaju (Mahasiswa UTU)</th>
                      <th className="py-3 px-3">Deadline</th>
                      <th className="py-3 pl-3 text-right">Aksi Verifikasi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {pendingCompetitions.map((comp) => {
                      const uStyle = getUrgencyStyle(comp.urgency);
                      return (
                        <tr key={comp.id} className="hover:bg-sky-50/30">
                          <td className="py-3.5 pr-4 max-w-xs">
                            <p className="font-extrabold text-sm text-[#0F172A]">{comp.title}</p>
                            <p className="text-[#0284C7] font-semibold mt-0.5">{comp.organizer}</p>
                            <p className="text-slate-500 line-clamp-2 mt-1">{comp.description}</p>
                            {comp.proof_url && (
                              <div className="mt-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewFile({
                                      title: `Bukti Pengajuan: ${comp.title}`,
                                      url: comp.proof_url,
                                    })
                                  }
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-50 text-sky-700 hover:bg-sky-100 border border-sky-200 text-[11px] font-bold"
                                >
                                  <Icon name="Eye" className="w-3 h-3" />
                                  Lihat Bukti Pengajuan
                                </button>
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-3">
                            <span className="inline-block px-2.5 py-0.5 rounded-lg bg-slate-100 font-bold text-[#1E3A8A]">
                              {comp.category}
                            </span>
                            <p className="text-slate-600 font-medium mt-1">Tingkat {comp.level}</p>
                          </td>
                          <td className="py-3.5 px-3">
                            {comp.submitter ? (
                              <>
                                <p className="font-bold text-[#0F172A]">{comp.submitter.name}</p>
                                <p className="text-slate-500">
                                  {comp.submitter.study_program} ({comp.submitter.faculty})
                                </p>
                              </>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                          <td className="py-3.5 px-3">
                            <p className="font-semibold text-[#0F172A]">{formatDateID(comp.deadline)}</p>
                            <span
                              className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${uStyle.badge}`}
                            >
                              {comp.countdown_label}
                            </span>
                          </td>
                          <td className="py-3.5 pl-3 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                disabled={processingId === comp.id}
                                onClick={() => handleVerify(comp.id, "rejected")}
                                className="px-3 py-1.5 rounded-xl border border-rose-200 text-rose-700 hover:bg-rose-50 font-bold transition-colors"
                              >
                                Tolak
                              </button>
                              <button
                                type="button"
                                disabled={processingId === comp.id}
                                onClick={() => handleVerify(comp.id, "approved")}
                                className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold transition-colors"
                              >
                                Setujui (Approve)
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Verified History */}
          <div className="glass-card rounded-3xl p-5 sm:p-6 space-y-3">
            <h3 className="text-sm font-extrabold text-[#0F172A]">
              Riwayat Lomba Terverifikasi ({historyComps.length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[640px] text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase">
                    <th className="py-2.5 pr-3">Judul Lomba</th>
                    <th className="py-2.5 px-3">Kategori</th>
                    <th className="py-2.5 px-3">Tingkat</th>
                    <th className="py-2.5 px-3">Deadline</th>
                    <th className="py-2.5 pl-3">Status Kurasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {historyComps.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2.5 pr-3 font-bold text-[#0F172A]">{c.title}</td>
                      <td className="py-2.5 px-3 text-slate-600">{c.category}</td>
                      <td className="py-2.5 px-3 text-slate-600">{c.level}</td>
                      <td className="py-2.5 px-3 text-slate-600">{formatDateID(c.deadline)}</td>
                      <td className="py-2.5 pl-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            c.approval_status === "approved"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-rose-100 text-rose-700"
                          }`}
                        >
                          {c.approval_status === "approved" ? "Tayang (Disetujui)" : "Ditolak"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2 & 3: TEAM MONITORING OR SIMKATMAWA REKAP */}
      {(tab === "monitoring" || tab === "simkatmawa") && (
        <div className="space-y-5">
          {/* Summary Stats */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {isSimkatmawaMode ? (
              <>
                <div className="glass-card rounded-2xl p-4 border-l-4 border-l-emerald-500">
                  <p className="text-xs font-semibold text-slate-500">Daftar Prestasi / Pemenang</p>
                  <p className="text-2xl font-extrabold text-emerald-700 mt-1">
                    {winnerTeams.length}
                  </p>
                </div>
                <div className="glass-card rounded-2xl p-4">
                  <p className="text-xs font-semibold text-slate-500">Peserta Lomba Terfinalisasi</p>
                  <p className="text-2xl font-extrabold text-[#0284C7] mt-1">
                    {finalizedParticipantTeams.length}
                  </p>
                </div>
                <div className="glass-card rounded-2xl p-4">
                  <p className="text-xs font-semibold text-slate-500">Tim Lintas Program Studi</p>
                  <p className="text-2xl font-extrabold text-[#1E3A8A] mt-1">
                    {simkatmawa.summary?.cross_prodi_teams ?? 0}
                  </p>
                </div>
                <div className="glass-card rounded-2xl p-4">
                  <p className="text-xs font-semibold text-slate-500">Total Mahasiswa Berpartisipasi</p>
                  <p className="text-2xl font-extrabold text-[#0F172A] mt-1">
                    {simkatmawa.summary?.total_participants ?? 0}
                  </p>
                </div>
              </>
            ) : (
              <>
                <div className="glass-card rounded-2xl p-4">
                  <p className="text-xs font-semibold text-slate-500">Total Peserta &amp; Calon Aktif</p>
                  <p className="text-2xl font-extrabold text-[#0F172A] mt-1">
                    {activeParticipantTeams.length}
                  </p>
                </div>
                <div className="glass-card rounded-2xl p-4 border-l-4 border-l-amber-500">
                  <p className="text-xs font-semibold text-slate-500">Calon Pendaftar (Rekrutmen)</p>
                  <p className="text-2xl font-extrabold text-amber-700 mt-1">
                    {candidateTeams.length}
                  </p>
                </div>
                <div className="glass-card rounded-2xl p-4 border-l-4 border-l-sky-500">
                  <p className="text-xs font-semibold text-slate-500">Peserta Lomba Terfinalisasi</p>
                  <p className="text-2xl font-extrabold text-[#0284C7] mt-1">
                    {finalizedParticipantTeams.length}
                  </p>
                </div>
                <div className="glass-card rounded-2xl p-4">
                  <p className="text-xs font-semibold text-slate-500">Tim Meraih Prestasi (Pemenang)</p>
                  <p className="text-2xl font-extrabold text-emerald-700 mt-1">
                    {winnerTeams.length}
                  </p>
                </div>
              </>
            )}
          </div>

          {/* Search & Table */}
          <div className="glass-card rounded-3xl p-5 sm:p-6 space-y-4">
            {/* Official UTU Hallmark Print Header */}
            <div className="hidden print:flex items-center justify-between pb-4 border-b-2 border-slate-800">
              <div className="flex items-center gap-3">
                <img
                  src="/assets/Logo_Universitas_Teuku_Umar.png"
                  alt="Logo UTU"
                  className="w-12 h-12 object-contain"
                />
                <div>
                  <p className="text-sm font-black uppercase tracking-wider">
                    Universitas Teuku Umar — Akademik &amp; Kemahasiswaan
                  </p>
                  <p className="text-xs text-slate-600">
                    Laporan Resmi Rekapitulasi Prestasi &amp; SIMKATMAWA Mahasiswa
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold text-[#0F172A]">
                  {isSimkatmawaMode
                    ? "Rekapitulasi Prestasi & Partisipasi Lomba Mahasiswa UTU"
                    : "Daftar Calon Pendaftar & Peserta Lomba Aktif"}
                </h3>
                <p className="text-xs text-slate-500">
                  {isSimkatmawaMode
                    ? "Tim yang sudah memenangkan lomba tercatat pada tab Daftar Prestasi / Pemenang."
                    : "Tim yang sudah meraih prestasi / juara dipisahkan ke halaman Rekap SIMKATMAWA (Daftar Prestasi / Pemenang)."}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-xl">
                  {isSimkatmawaMode ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setTeamTab("winners")}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${
                          teamTab === "winners" ? "bg-emerald-600 text-white shadow-sm" : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        <Icon name="Trophy" className="w-3 h-3" />
                        Daftar Prestasi / Pemenang ({winnerTeams.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setTeamTab("finalized")}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${
                          teamTab === "finalized" ? "bg-[#0284C7] text-white shadow-sm" : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        <Icon name="CheckCircle2" className="w-3 h-3" />
                        Peserta Lomba ({finalizedParticipantTeams.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setTeamTab("candidates")}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${
                          teamTab === "candidates" ? "bg-amber-500 text-white shadow-sm" : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        <Icon name="Clock" className="w-3 h-3" />
                        Calon Pendaftar ({candidateTeams.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setTeamTab("all")}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                          teamTab === "all" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        Semua ({allTeams.length})
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setTeamTab("all_active")}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                          teamTab === "all_active" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        Semua Peserta Aktif ({activeParticipantTeams.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setTeamTab("candidates")}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${
                          teamTab === "candidates" ? "bg-amber-500 text-white shadow-sm" : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        <Icon name="Clock" className="w-3 h-3" />
                        Calon Pendaftar ({candidateTeams.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setTeamTab("finalized")}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${
                          teamTab === "finalized" ? "bg-[#0284C7] text-white shadow-sm" : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        <Icon name="CheckCircle2" className="w-3 h-3" />
                        Peserta Terfinalisasi ({finalizedParticipantTeams.length})
                      </button>
                    </>
                  )}
                </div>

                <input
                  type="text"
                  value={searchTeam}
                  onChange={(e) => setSearchTeam(e.target.value)}
                  placeholder="Cari tim, lomba, prodi..."
                  className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:w-56 no-print"
                />
              </div>
            </div>

            {/* Ringkasan Pemeringkatan SIMKATMAWA (Juara 1, 2, 3, Finalis/Harapan & Validasi) */}
            {isSimkatmawaMode && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 no-print">
                <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200/80">
                  <p className="text-[11px] font-bold text-amber-700">Juara 1</p>
                  <p className="text-xl font-black text-amber-900 mt-0.5">{simkatmawa.summary?.juara_1_count || 0}</p>
                </div>
                <div className="p-3 rounded-2xl bg-slate-100 border border-slate-200">
                  <p className="text-[11px] font-bold text-slate-600">Juara 2</p>
                  <p className="text-xl font-black text-slate-900 mt-0.5">{simkatmawa.summary?.juara_2_count || 0}</p>
                </div>
                <div className="p-3 rounded-2xl bg-orange-50 border border-orange-200/80">
                  <p className="text-[11px] font-bold text-orange-700">Juara 3</p>
                  <p className="text-xl font-black text-orange-900 mt-0.5">{simkatmawa.summary?.juara_3_count || 0}</p>
                </div>
                <div className="p-3 rounded-2xl bg-sky-50 border border-sky-200/80">
                  <p className="text-[11px] font-bold text-[#0369A1]">Finalis / Harapan</p>
                  <p className="text-xl font-black text-[#0F172A] mt-0.5">{simkatmawa.summary?.finalis_harapan_count || 0}</p>
                </div>
                <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200/80 col-span-2 sm:col-span-1">
                  <p className="text-[11px] font-bold text-emerald-700">Tervalidasi Admin</p>
                  <p className="text-xl font-black text-emerald-900 mt-0.5">{simkatmawa.summary?.verified_count || 0}</p>
                </div>
              </div>
            )}

            {/* Filter Recap Bar: Tahun, Bulan, Tanggal, Kategori Lomba, Tingkat, Status Validasi, Fakultas, Prodi */}
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2.5 no-print">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
                  <Icon name="Filter" className="w-3.5 h-3.5 text-[#0284C7]" />
                  Filter Data Rekap &amp; Cetak
                </span>
                {(filterYear !== "Semua" ||
                  filterMonth !== "Semua" ||
                  filterDay !== "Semua" ||
                  filterCategory !== "Semua" ||
                  filterLevel !== "Semua" ||
                  filterSimkatStatus !== "Semua" ||
                  filterFaculty !== "Semua" ||
                  filterProgram !== "Semua" ||
                  searchTeam.trim() !== "") && (
                  <button
                    type="button"
                    onClick={resetRecapFilters}
                    className="text-[11px] font-bold text-rose-600 hover:text-rose-700 flex items-center gap-1"
                  >
                    <Icon name="RotateCcw" className="w-3 h-3" />
                    Reset Filter
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {/* Tahun */}
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Tahun</label>
                  <select
                    value={filterYear}
                    onChange={(e) => setFilterYear(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                  >
                    <option value="Semua">Semua Tahun</option>
                    {availableYears.map((yr) => (
                      <option key={yr} value={yr}>
                        {yr}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Bulan */}
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Bulan</label>
                  <select
                    value={filterMonth}
                    onChange={(e) => setFilterMonth(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                  >
                    <option value="Semua">Semua Bulan</option>
                    {MONTHS_ID.map((m) => (
                      <option key={m.val} value={m.val}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Tanggal */}
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Tanggal</label>
                  <select
                    value={filterDay}
                    onChange={(e) => setFilterDay(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                  >
                    <option value="Semua">Semua Tanggal</option>
                    {Array.from({ length: 31 }, (_, idx) => {
                      const d = String(idx + 1).padStart(2, "0");
                      return (
                        <option key={d} value={d}>
                          Tanggal {d}
                        </option>
                      );
                    })}
                  </select>
                </div>

                {/* Kategori Lomba */}
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Kategori Lomba</label>
                  <select
                    value={filterCategory}
                    onChange={(e) => setFilterCategory(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                  >
                    <option value="Semua">Semua Kategori</option>
                    {COMPETITION_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Tingkat Prestasi */}
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Tingkat Prestasi</label>
                  <select
                    value={filterLevel}
                    onChange={(e) => setFilterLevel(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                  >
                    <option value="Semua">Semua Tingkat</option>
                    {["Internasional", "Nasional", "Regional", "Provinsi"].map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Status Validasi SIMKATMAWA */}
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Status Validasi</label>
                  <select
                    value={filterSimkatStatus}
                    onChange={(e) => setFilterSimkatStatus(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                  >
                    <option value="Semua">Semua Status</option>
                    <option value="verified">Tervalidasi SIMKATMAWA</option>
                    <option value="pending_verification">Menunggu Verifikasi</option>
                    <option value="needs_revision">Perlu Revisi Berkas</option>
                  </select>
                </div>

                {/* Fakultas */}
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Fakultas</label>
                  <select
                    value={filterFaculty}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFilterFaculty(val);
                      if (val !== "Semua" && FACULTIES[val] && !FACULTIES[val].includes(filterProgram)) {
                        setFilterProgram("Semua");
                      }
                    }}
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                  >
                    <option value="Semua">Semua Fakultas</option>
                    {Object.keys(FACULTIES).map((fac) => (
                      <option key={fac} value={fac}>
                        {fac}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Program Studi */}
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Program Studi</label>
                  <select
                    value={filterProgram}
                    onChange={(e) => setFilterProgram(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                  >
                    <option value="Semua">Semua Prodi</option>
                    {availablePrograms.map((prog) => (
                      <option key={prog} value={prog}>
                        {prog}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                <span>
                  Menampilkan <strong className="text-[#0F172A]">{filteredTeams.length}</strong> data sesuai filter
                </span>
                <span>Data Excel &amp; PDF otomatis mengikuti filter aktif di atas.</span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[820px] text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 pr-3">Tim &amp; Lomba</th>
                    <th className="py-3 px-3">Ketua &amp; Anggota Tim</th>
                    <th className="py-3 px-3">Capaian &amp; Pembimbing</th>
                    <th className="py-3 px-3">3 Bukti Wajib &amp; Validasi SIMKATMAWA</th>
                    <th className="py-3 pl-3 text-right no-print">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTeams.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-slate-500">
                        Tidak ada data tim yang sesuai dengan kombinasi filter tahun/bulan/tanggal/kategori/fakultas/prodi yang dipilih.
                      </td>
                    </tr>
                  ) : (
                    filteredTeams.map((t) => (
                    <tr key={t.id} className="hover:bg-sky-50/30">
                      <td className="py-3.5 pr-3 max-w-[230px] align-top">
                        <p className="font-extrabold text-sm text-[#0F172A]">{t.team_name}</p>
                        <p className="text-[#0284C7] font-semibold mt-0.5 leading-snug">{t.competition_title}</p>
                        <div className="flex flex-wrap items-center gap-1 mt-1.5">
                          <span className="inline-block px-2 py-0.5 rounded bg-slate-100 text-[10px] font-bold text-slate-700">
                            {t.competition_category} • {t.competition_level}
                          </span>
                          <span className="inline-block px-2 py-0.5 rounded bg-sky-50 text-[10px] font-semibold text-[#0369A1]">
                            {formatDateID(t.competition_deadline)}
                          </span>
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              t.competition_status === "Meraih Prestasi"
                                ? "bg-emerald-100 text-emerald-800"
                                : t.is_finalized
                                ? "bg-sky-100 text-[#0369A1]"
                                : t.status === "full"
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-amber-50 text-amber-800"
                            }`}
                          >
                            {t.competition_status === "Meraih Prestasi"
                              ? "Pemenang"
                              : t.is_finalized
                              ? "Terfinalisasi"
                              : t.status === "full"
                              ? "Penuh"
                              : "Rekrutmen"}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 align-top max-w-[240px]">
                        <div className="mb-1.5">
                          <p className="font-bold text-[#0F172A]">{t.leader.name} <span className="text-[10px] font-semibold text-slate-500">(Ketua)</span></p>
                          <p className="text-[11px] text-slate-500">NIM {t.leader.nim} • {t.leader.study_program}</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1 mb-1">
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-[#0F172A] text-[10px] font-bold">
                            {t.current_members_count}/{t.max_members} Anggota
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              t.is_cross_prodi_team
                                ? "bg-sky-100 text-[#0369A1]"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {t.is_cross_prodi_team
                              ? `Lintas ${t.distinct_programs.length} Prodi`
                              : "1 Prodi"}
                          </span>
                          {t.is_cross_faculty_team && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                              Lintas {t.distinct_faculties.length} Fak.
                            </span>
                          )}
                        </div>
                        <div className="space-y-0.5">
                          {t.members.map((m) => (
                            <div key={m.user_id} className="text-[11px] text-slate-600 truncate">
                              • <span className="font-semibold text-[#0F172A]">{m.name}</span> ({m.study_program})
                            </div>
                          ))}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 align-top max-w-[210px]">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold mb-1 ${
                            t.competition_status === "Meraih Prestasi"
                              ? "bg-emerald-100 text-emerald-800"
                              : t.competition_status === "Lolos Finalis"
                              ? "bg-sky-100 text-[#0369A1]"
                              : t.competition_status === "Terdaftar Lomba"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {t.competition_status || "Proses Seleksi"}
                        </span>
                        <p className="text-[11px] font-semibold text-[#0F172A]">
                          {t.achievement_title || "-"}
                        </p>
                        <div className="mt-1.5 pt-1.5 border-t border-slate-100 text-[11px]">
                          <p className="font-semibold text-slate-700 truncate">{t.advisor_name || "Pembimbing: -"}</p>
                          {t.mentor_nidn && (
                            <p className="text-slate-500">NIDN: {t.mentor_nidn}</p>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 pl-3 min-w-[260px] space-y-2">
                        {/* Checklist 3 Bukti Wajib */}
                        <div className="flex flex-wrap gap-1.5">
                          {[
                            { key: "certificate_url", label: "Sertifikat", title: `Sertifikat — ${t.team_name}` },
                            { key: "assignment_letter_url", label: "Surat Tugas", title: `Surat Tugas — ${t.team_name}` },
                            { key: "documentation_photo_url", label: "Foto Kegiatan", title: `Foto Dokumentasi — ${t.team_name}` },
                          ].map((doc) => {
                            const url = t[doc.key];
                            return url ? (
                              <button
                                key={doc.key}
                                type="button"
                                onClick={() => setPreviewFile({ title: doc.title, url })}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-sky-50 border border-sky-200 text-[#0369A1] text-[11px] font-bold hover:bg-sky-100"
                              >
                                <Icon name="CheckCircle2" className="w-3 h-3 text-emerald-600" />
                                {doc.label}
                              </button>
                            ) : (
                              <span
                                key={doc.key}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 border border-slate-200 text-slate-400 text-[11px] font-semibold"
                              >
                                {doc.label} (Kosong)
                              </span>
                            );
                          })}
                        </div>

                        {/* Status Validasi + Aksi Biro */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          {t.simkatmawa_status === "verified" ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                              <Icon name="ShieldCheck" className="w-3 h-3" />
                              Tervalidasi SIMKATMAWA
                            </span>
                          ) : t.simkatmawa_status === "needs_revision" ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-bold">
                              <Icon name="AlertTriangle" className="w-3 h-3" />
                              Perlu Revisi Berkas
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                              <Icon name="Clock" className="w-3 h-3" />
                              Menunggu Verifikasi Admin
                            </span>
                          )}
                        </div>

                        {t.biro_notes && (
                          <p className="text-[11px] text-slate-600 italic">
                            Catatan: {t.biro_notes}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5 no-print">
                          {t.simkatmawa_status !== "verified" && (
                            <button
                              type="button"
                              disabled={validatingTeamId === t.id}
                              onClick={() => handleValidateSimkatmawa(t.id, "verified", "Berkas lengkap dan tervalidasi siap lapor SIMKATMAWA.")}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold disabled:opacity-60"
                            >
                              <Icon name="CheckCircle2" className="w-3 h-3" />
                              Validasi Siap Lapor
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={validatingTeamId === t.id}
                            onClick={() => {
                              setRevisionModalTeam(t);
                              setRevisionNotes(t.biro_notes || "");
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-bold disabled:opacity-60"
                          >
                            <Icon name="Edit3" className="w-3 h-3" />
                            Minta Revisi Berkas
                          </button>
                        </div>
                      </td>
                      <td className="py-3.5 pl-3 text-right align-top no-print">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            title="Edit Data Tim & Peserta"
                            onClick={() => openEditTeamModal(t)}
                            className="p-2 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 transition-colors"
                          >
                            <Icon name="Pencil" className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Hapus Data Tim"
                            onClick={() => setTeamToDelete(t)}
                            className="p-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition-colors"
                          >
                            <Icon name="Trash2" className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
      {/* Modal Pratinjau Bukti Lomba & Sertifikat */}
      {previewFile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <h3 className="text-sm sm:text-base font-extrabold text-[#0F172A] truncate">
                {previewFile.title}
              </h3>
              <button
                type="button"
                onClick={() => setPreviewFile(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <Icon name="X" className="w-5 h-5" />
              </button>
            </div>

            <div data-lenis-prevent className="flex-1 overflow-y-auto p-6 bg-slate-50 flex flex-col items-center justify-center min-h-[300px]">
              {previewFile.url.startsWith("data:image/") ||
              /\.(png|jpe?g|webp|gif)(\?.*)?$/i.test(previewFile.url) ? (
                <img
                  src={previewFile.url}
                  alt={previewFile.title}
                  className="max-h-[60vh] w-auto rounded-2xl border border-slate-200 shadow-sm object-contain"
                />
              ) : previewFile.url.startsWith("data:application/pdf") ||
                /\.pdf(\?.*)?$/i.test(previewFile.url) ? (
                <iframe
                  src={previewFile.url}
                  title={previewFile.title}
                  className="w-full h-[60vh] rounded-2xl border border-slate-200 bg-white"
                />
              ) : (
                <div className="text-center space-y-3 p-6 bg-white rounded-2xl border border-slate-200 max-w-md">
                  <Icon name="ExternalLink" className="w-10 h-10 text-[#0284C7] mx-auto" />
                  <p className="text-xs font-semibold text-slate-600 break-all">{previewFile.url}</p>
                  <a
                    href={previewFile.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0F172A] text-white text-xs font-bold"
                  >
                    <Icon name="ExternalLink" className="w-3.5 h-3.5" />
                    Buka Tautan Sumber
                  </a>
                </div>
              )}
            </div>

            <div className="px-6 py-3.5 border-t border-slate-100 bg-white flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500">Pratinjau Dokumen Resmi UTU</span>
              <div className="flex items-center gap-2">
                <a
                  href={previewFile.url}
                  download="dokumen-bukti-utu"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-[#0369A1] border border-sky-200 text-xs font-bold"
                >
                  <Icon name="Download" className="w-3.5 h-3.5" />
                  Unduh Berkas
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewFile(null)}
                  className="px-4 py-2 rounded-xl bg-[#0F172A] text-white text-xs font-bold"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: KONTROL AKUN MAHASISWA */}
      {tab === "users" && (
        <div className="glass-card rounded-3xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold text-[#0F172A]">
                Kontrol Akun Mahasiswa Terdaftar ({adminUsers.length})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Kelola akun mahasiswa. Penghapusan hanya dilakukan setelah verifikasi KTM langsung di Ruang Kemahasiswaan / Rektorat UTU.
              </p>
            </div>
            <div className="relative w-full sm:w-80">
              <Icon name="Search" className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchUser}
                onChange={(e) => setSearchUser(e.target.value)}
                placeholder="Cari Nama, NIM, atau Program Studi..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
              />
            </div>
          </div>

          {(() => {
            const q = searchUser.trim().toLowerCase();
            const filteredUsers = adminUsers.filter((u) => {
              if (!q) return true;
              return (
                (u.name || "").toLowerCase().includes(q) ||
                (u.nim || "").toLowerCase().includes(q) ||
                (u.study_program || "").toLowerCase().includes(q) ||
                (u.faculty || "").toLowerCase().includes(q) ||
                (u.email || "").toLowerCase().includes(q)
              );
            });

            if (filteredUsers.length === 0) {
              return (
                <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200/80 text-center">
                  <p className="text-sm font-semibold text-slate-600">
                    Tidak ada akun mahasiswa yang sesuai dengan pencarian.
                  </p>
                </div>
              );
            }

            return (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[740px]">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                      <th className="py-3 pr-4">Mahasiswa &amp; NIM</th>
                      <th className="py-3 px-3">Email UTU</th>
                      <th className="py-3 px-3">Fakultas &amp; Program Studi</th>
                      <th className="py-3 px-3 text-center">Tim &amp; Lomba</th>
                      <th className="py-3 pl-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredUsers.map((stu) => (
                      <tr key={stu.id} className="hover:bg-sky-50/30">
                        <td className="py-3.5 pr-4">
                          <p className="font-extrabold text-sm text-[#0F172A]">{stu.name}</p>
                          <p className="text-slate-500 font-semibold mt-0.5">NIM: {stu.nim} • Sem {stu.semester}</p>
                        </td>
                        <td className="py-3.5 px-3 text-[#0284C7] font-semibold">{stu.email}</td>
                        <td className="py-3.5 px-3">
                          <p className="font-semibold text-[#0F172A]">{stu.study_program}</p>
                          <p className="text-slate-500">{stu.faculty}</p>
                        </td>
                        <td className="py-3.5 px-3 text-center">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 font-bold">
                            {stu.teams_count} Tim • {stu.competitions_count} Lomba
                          </span>
                        </td>
                        <td className="py-3.5 pl-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditStudentModal(stu)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-[#0369A1] border border-sky-200 font-bold text-xs transition-colors"
                            >
                              <Icon name="Pencil" className="w-3.5 h-3.5" />
                              Edit / Sandi
                            </button>
                            <button
                              type="button"
                              onClick={() => setUserToDelete(stu)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs transition-colors"
                            >
                              <Icon name="Trash2" className="w-3.5 h-3.5" />
                              Hapus
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })()}
        </div>
      )}

      {/* Modal Edit & Reset Kata Sandi Akun Mahasiswa (Admin) */}
      {editingStudent && (
        <div
          data-lenis-prevent
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm overflow-y-auto"
        >
          <form
            onSubmit={handleSaveStudentEdit}
            className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 my-8"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-[#0F172A]">
                  Kelola Akun &amp; Reset Kata Sandi Mahasiswa
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  NIM: <strong className="text-[#0284C7]">{editingStudent.nim}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingStudent(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <Icon name="X" className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Nama Lengkap *</label>
                <input
                  type="text"
                  required
                  value={editStudentForm.name || ""}
                  onChange={(e) => setEditStudentForm({ ...editStudentForm, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">NIM (13 Digit) *</label>
                <input
                  type="text"
                  required
                  maxLength={13}
                  value={editStudentForm.nim || ""}
                  onChange={(e) => setEditStudentForm({ ...editStudentForm, nim: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Semester</label>
                <input
                  type="number"
                  min={1}
                  max={14}
                  value={editStudentForm.semester || 1}
                  onChange={(e) => setEditStudentForm({ ...editStudentForm, semester: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Email Terdaftar *</label>
                <input
                  type="email"
                  required
                  value={editStudentForm.email || ""}
                  onChange={(e) => setEditStudentForm({ ...editStudentForm, email: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Fakultas</label>
                <select
                  value={editStudentForm.faculty || ""}
                  onChange={(e) => {
                    const fac = e.target.value;
                    setEditStudentForm({
                      ...editStudentForm,
                      faculty: fac,
                      study_program: FACULTIES[fac]?.[0] || "",
                    });
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-sky-400"
                >
                  {Object.keys(FACULTIES).map((fac) => (
                    <option key={fac} value={fac}>{fac}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Program Studi</label>
                <select
                  value={editStudentForm.study_program || ""}
                  onChange={(e) => setEditStudentForm({ ...editStudentForm, study_program: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-sky-400"
                >
                  {(FACULTIES[editStudentForm.faculty] || []).map((prodi) => (
                    <option key={prodi} value={prodi}>{prodi}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2 pt-1 border-t border-slate-100">
                <label className="block font-semibold text-slate-700 mb-1">
                  Reset Kata Sandi Baru (Opsional)
                </label>
                <input
                  type="password"
                  minLength={6}
                  value={editStudentForm.new_password || ""}
                  onChange={(e) => setEditStudentForm({ ...editStudentForm, new_password: e.target.value })}
                  placeholder="Kosongkan jika tidak ingin mereset kata sandi mahasiswa"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={savingStudentEdit}
                onClick={() => setEditingStudent(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingStudentEdit}
                className="px-4 py-2 rounded-xl bg-[#0F172A] hover:bg-[#1E3A8A] text-white text-xs font-bold shadow-sm disabled:opacity-60"
              >
                {savingStudentEdit ? "Menyimpan..." : "Simpan Perubahan"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Konfirmasi Penghapusan Akun Mahasiswa (Admin Biro UTU) */}
      {userToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-rose-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <Icon name="ShieldAlert" className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-[#0F172A]">
                  Konfirmasi Penghapusan Akun
                </h3>
                <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                  Konfirmasi Penghapusan Akun: Pastikan mahasiswa bersangkutan telah melapor langsung ke Ruang Kemahasiswaan / Rektorat UTU dengan menunjukkan KTM yang sah. Hapus akun{" "}
                  <strong className="text-[#0F172A]">
                    {userToDelete.name} ({userToDelete.nim})
                  </strong>{" "}
                  secara permanen?
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={deletingUserId === userToDelete.id}
                onClick={() => setUserToDelete(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingUserId === userToDelete.id}
                onClick={handleDeleteStudentUser}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm disabled:opacity-60 flex items-center gap-1.5"
              >
                <Icon name="Trash2" className="w-3.5 h-3.5" />
                {deletingUserId === userToDelete.id ? "Menghapus..." : "Ya, Hapus Akun"}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Modal Minta Revisi Berkas SIMKATMAWA */}
      {revisionModalTeam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-amber-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <Icon name="AlertTriangle" className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-[#0F172A]">
                  Minta Revisi Berkas SIMKATMAWA
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tim: <strong className="text-[#0F172A]">{revisionModalTeam.team_name}</strong>
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Catatan Revisi untuk Ketua Tim *
              </label>
              <textarea
                rows={3}
                value={revisionNotes}
                onChange={(e) => setRevisionNotes(e.target.value)}
                placeholder="Contoh: Mohon unggah Surat Tugas resmi yang telah ditandatangani Dekan/WR3 serta foto dokumentasi penyerahan hadiah."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={validatingTeamId === revisionModalTeam.id}
                onClick={() => setRevisionModalTeam(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={validatingTeamId === revisionModalTeam.id || !revisionNotes.trim()}
                onClick={() =>
                  handleValidateSimkatmawa(revisionModalTeam.id, "needs_revision", revisionNotes.trim())
                }
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-sm disabled:opacity-60"
              >
                {validatingTeamId === revisionModalTeam.id ? "Menyimpan..." : "Kirim Permintaan Revisi"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Edit Data Tim & Peserta (Admin) */}
      {editingTeam && (
        <div
          data-lenis-prevent
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm overflow-y-auto"
        >
          <form
            onSubmit={handleSaveTeamEdit}
            className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 my-8"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-[#0F172A]">
                  Edit Data Tim &amp; Peserta
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Lomba: <strong className="text-[#0284C7]">{editingTeam.competition_title}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingTeam(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <Icon name="X" className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nama Tim *</label>
                <input
                  type="text"
                  required
                  value={editTeamForm.team_name || ""}
                  onChange={(e) => setEditTeamForm({ ...editTeamForm, team_name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Kuota Maks. Anggota</label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={editTeamForm.max_members || 3}
                  onChange={(e) => setEditTeamForm({ ...editTeamForm, max_members: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Status Rekrutmen</label>
                <select
                  value={editTeamForm.status || "open"}
                  onChange={(e) => setEditTeamForm({ ...editTeamForm, status: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-sky-400"
                >
                  <option value="open">Terbuka (Open)</option>
                  <option value="closed">Ditutup (Closed)</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Status Finalisasi Pendaftaran</label>
                <select
                  value={editTeamForm.is_finalized ? "1" : "0"}
                  onChange={(e) => setEditTeamForm({ ...editTeamForm, is_finalized: e.target.value === "1" })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-sky-400"
                >
                  <option value="0">Calon Pendaftar (Belum Finalisasi)</option>
                  <option value="1">Terfinalisasi (Siap Lomba)</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Status Lomba</label>
                <select
                  value={editTeamForm.competition_status || "Persiapan"}
                  onChange={(e) => setEditTeamForm({ ...editTeamForm, competition_status: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-sky-400"
                >
                  <option value="Persiapan">Persiapan</option>
                  <option value="Sedang Berlangsung">Sedang Berlangsung</option>
                  <option value="Finalis">Finalis</option>
                  <option value="Meraih Prestasi">Meraih Prestasi</option>
                  <option value="Selesai">Selesai</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Capaian Juara</label>
                <input
                  type="text"
                  value={editTeamForm.achievement_title || ""}
                  onChange={(e) => setEditTeamForm({ ...editTeamForm, achievement_title: e.target.value })}
                  placeholder="Contoh: Juara 1 Nasional / Harapan 2"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tingkat Prestasi</label>
                <select
                  value={editTeamForm.achievement_level || ""}
                  onChange={(e) => setEditTeamForm({ ...editTeamForm, achievement_level: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-sky-400"
                >
                  <option value="">-- Pilih Tingkat --</option>
                  <option value="Internasional">Internasional</option>
                  <option value="Nasional">Nasional</option>
                  <option value="Regional">Regional</option>
                  <option value="Provinsi">Provinsi</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Instansi Penyelenggara</label>
                <input
                  type="text"
                  value={editTeamForm.event_organizer || ""}
                  onChange={(e) => setEditTeamForm({ ...editTeamForm, event_organizer: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tanggal Mulai Lomba</label>
                <input
                  type="date"
                  value={editTeamForm.event_start_date || ""}
                  onChange={(e) => setEditTeamForm({ ...editTeamForm, event_start_date: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tanggal Selesai Lomba</label>
                <input
                  type="date"
                  value={editTeamForm.event_end_date || ""}
                  onChange={(e) => setEditTeamForm({ ...editTeamForm, event_end_date: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Dosen Pembimbing</label>
                <input
                  type="text"
                  value={editTeamForm.advisor_name || ""}
                  onChange={(e) => setEditTeamForm({ ...editTeamForm, advisor_name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">NIDN Pembimbing</label>
                <input
                  type="text"
                  value={editTeamForm.mentor_nidn || ""}
                  onChange={(e) => setEditTeamForm({ ...editTeamForm, mentor_nidn: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                disabled={savingTeamEdit}
                onClick={() => setEditingTeam(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingTeamEdit}
                className="px-4 py-2 rounded-xl bg-[#0F172A] hover:bg-[#1E3A8A] text-white text-xs font-bold shadow-sm disabled:opacity-60"
              >
                {savingTeamEdit ? "Menyimpan..." : "Simpan Perubahan"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Data Tim (Admin) */}
      {teamToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-rose-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <Icon name="Trash2" className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-[#0F172A]">
                  Hapus Data Tim &amp; Peserta?
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Tim <strong className="text-[#0F172A]">{teamToDelete.team_name}</strong> beserta seluruh riwayat anggota dan diskusinya pada lomba{" "}
                  <strong className="text-[#0284C7]">{teamToDelete.competition_title}</strong> akan dihapus permanen.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={deletingTeamId === teamToDelete.id}
                onClick={() => setTeamToDelete(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingTeamId === teamToDelete.id}
                onClick={handleDeleteTeam}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm disabled:opacity-60 flex items-center gap-1.5"
              >
                <Icon name="Trash2" className="w-3.5 h-3.5" />
                {deletingTeamId === teamToDelete.id ? "Menghapus..." : "Ya, Hapus Tim"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
