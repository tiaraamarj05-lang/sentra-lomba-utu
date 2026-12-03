window.UTU = window.UTU || {};

window.UTU.NetworkPage = ({
  user,
  teams,
  onOpenDirectChat,
  onNavigate,
  onRefreshAll,
  showToast,
}) => {
  const {
    Icon,
    VerifiedBadge,
    FACULTIES,
    COMPETITION_CATEGORIES,
    getInitials,
    api,
  } = window.UTU;

  const [tab, setTab] = React.useState("explore"); // 'explore' | 'connections' | 'requests'
  const [students, setStudents] = React.useState([]);
  const [connectionsData, setConnectionsData] = React.useState({
    accepted: [],
    pending_received: [],
    pending_sent: [],
    stats: { connected_count: 0, pending_received_count: 0, pending_sent_count: 0 },
  });
  const [loading, setLoading] = React.useState(true);

  // Filters
  const [search, setSearch] = React.useState("");
  const [facultyFilter, setFacultyFilter] = React.useState("Semua");
  const [interestFilter, setInterestFilter] = React.useState("Semua");
  const [statusFilter, setStatusFilter] = React.useState("all"); // 'all' | 'open_to_team' | 'connected'

  // Modals
  const [selectedProfile, setSelectedProfile] = React.useState(null);
  const [connectModalTarget, setConnectModalTarget] = React.useState(null);
  const [connectNote, setConnectNote] = React.useState("");
  const [sendingConnect, setSendingConnect] = React.useState(false);

  const [recruitTarget, setRecruitTarget] = React.useState(null);
  const [recruitForm, setRecruitForm] = React.useState({ team_id: "", message: "" });
  const [sendingRecruit, setSendingRecruit] = React.useState(false);

  const myOpenLeaderTeams = (teams || []).filter(
    (t) => t.leader_id === user.id && t.status === "open"
  );

  const loadNetworkData = React.useCallback(async () => {
    try {
      setLoading(true);
      const [stuResult, connResult] = await Promise.allSettled([
        api.getStudents({
          faculty: facultyFilter,
          interest: interestFilter,
          search: search,
          open_to_team: statusFilter === "open_to_team" ? "true" : "false",
        }),
        api.getConnections(),
      ]);

      if (stuResult.status === "fulfilled") {
        setStudents(stuResult.value.students || []);
      } else {
        showToast(stuResult.reason?.message || "Gagal memuat daftar talenta.", "error");
      }

      if (connResult.status === "fulfilled") {
        setConnectionsData(
          connResult.value || {
            accepted: [],
            pending_received: [],
            pending_sent: [],
            stats: { connected_count: 0, pending_received_count: 0, pending_sent_count: 0 },
          }
        );
      } else if (stuResult.status === "fulfilled") {
        showToast(
          (connResult.reason?.message || "Gagal memuat data koneksi.") +
            " (Pastikan server backend sudah di-restart)",
          "error"
        );
      }
    } finally {
      setLoading(false);
    }
  }, [facultyFilter, interestFilter, search, statusFilter, showToast]);

  React.useEffect(() => {
    loadNetworkData();
  }, [loadNetworkData]);

  const otherStudents = students.filter((s) => {
    if (s.id === user.id) return false;
    if (statusFilter === "connected" && s.connection_status !== "connected") return false;
    return true;
  });

  const handleOpenConnectModal = (student) => {
    setConnectModalTarget(student);
    setConnectNote(
      `Halo ${student.name}, saya ${user.name} (${user.study_program}). Mari saling terhubung untuk kolaborasi lomba di UTU!`
    );
  };

  const handleSendConnectRequest = async (e) => {
    e.preventDefault();
    if (!connectModalTarget) return;
    setSendingConnect(true);
    try {
      const res = await api.requestConnection(connectModalTarget.id, connectNote);
      showToast(res.message, "success");
      setConnectModalTarget(null);
      setConnectNote("");
      await loadNetworkData();
      if (onRefreshAll) await onRefreshAll();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setSendingConnect(false);
    }
  };

  const handleRespondConnection = async (connId, decision) => {
    try {
      const res = await api.respondConnection(connId, decision);
      showToast(res.message, decision === "accepted" ? "success" : "warning");
      await loadNetworkData();
      if (onRefreshAll) await onRefreshAll();
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const handleRemoveConnection = async (connId, label = "koneksi ini") => {
    if (!confirm(`Hapus / batalkan ${label}?`)) return;
    try {
      const res = await api.removeConnection(connId);
      showToast(res.message, "warning");
      await loadNetworkData();
      if (onRefreshAll) await onRefreshAll();
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const handleOpenRecruitModal = (student) => {
    if (myOpenLeaderTeams.length === 0) {
      showToast(
        "Anda belum memiliki tim aktif yang membuka rekrutmen. Buat tim terlebih dahulu di menu Team Matchmaking.",
        "warning"
      );
      return;
    }
    setRecruitTarget(student);
    setRecruitForm({
      team_id: String(myOpenLeaderTeams[0].id),
      message: `Halo ${student.name}, keahlian Anda (${(student.skills || []).slice(0, 2).join(", ")}) sangat cocok untuk tim kami. Yuk bergabung!`,
    });
  };

  const handleSendRecruitInvite = async (e) => {
    e.preventDefault();
    if (!recruitTarget || !recruitForm.team_id) return;
    setSendingRecruit(true);
    try {
      const res = await api.inviteToTeam({
        team_id: Number(recruitForm.team_id),
        invitee_id: recruitTarget.id,
        message: recruitForm.message,
      });
      showToast(res.message, "success");
      setRecruitTarget(null);
      if (onRefreshAll) await onRefreshAll();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setSendingRecruit(false);
    }
  };

  const renderConnectionButton = (student, compact = false) => {
    const st = student.connection_status || "none";
    if (st === "connected") {
      return (
        <span
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold ${
            compact ? "px-2.5 py-1.5 text-[11px]" : "px-3 py-2 text-xs"
          }`}
        >
          <Icon name="CheckCheck" className="w-3.5 h-3.5" />
          Mutual
        </span>
      );
    }
    if (st === "pending_sent") {
      return (
        <button
          type="button"
          onClick={() => handleRemoveConnection(student.connection_id, `permintaan ke ${student.name}`)}
          title="Klik untuk membatalkan permintaan"
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-700 border border-slate-200 font-bold transition-colors ${
            compact ? "px-2.5 py-1.5 text-[11px]" : "px-3 py-2 text-xs"
          }`}
        >
          <Icon name="Clock" className="w-3.5 h-3.5" />
          Menunggu
        </button>
      );
    }
    if (st === "pending_received") {
      return (
        <button
          type="button"
          onClick={() => handleRespondConnection(student.connection_id, "accepted")}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold shadow-sm transition-colors ${
            compact ? "px-2.5 py-1.5 text-[11px]" : "px-3 py-2 text-xs"
          }`}
        >
          <Icon name="UserCheck" className="w-3.5 h-3.5" />
          Terima Mutual
        </button>
      );
    }
    return (
      <button
        type="button"
        onClick={() => handleOpenConnectModal(student)}
        className={`inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0F172A] hover:bg-[#1E3A8A] text-white font-bold shadow-sm transition-colors ${
          compact ? "px-2.5 py-1.5 text-[11px]" : "px-3 py-2 text-xs"
        }`}
      >
        <Icon name="UserPlus" className="w-3.5 h-3.5 text-[#38BDF8]" />
        Mutualan
      </button>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="glass-hero rounded-3xl p-6 sm:p-8 text-white shadow-xl">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-amber-400 mb-2">
              <span className="w-4 h-px bg-amber-400/80" />
              <span>Jaringan Mahasiswa Universitas Teuku Umar</span>
            </div>
            <h1 className="text-xl sm:text-3xl font-black tracking-tight">
              Cari Talenta, Mutualan &amp; Bangun Koneksi Kampus
            </h1>
            <p className="text-slate-300 text-xs sm:text-sm mt-1.5 leading-relaxed line-clamp-2 sm:line-clamp-none">
              Temukan mahasiswa lintas fakultas &amp; program studi berdasarkan keahlian, minat lomba, dan portofolio untuk kolaborasi tim.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:gap-3 shrink-0">
            <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl p-2.5 sm:p-3.5 text-center">
              <p className="text-xl sm:text-2xl font-black text-white">{connectionsData.stats?.connected_count || 0}</p>
              <p className="text-[10px] sm:text-[11px] text-sky-200 font-semibold mt-0.5">Koneksi Mutual</p>
            </div>
            <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl p-2.5 sm:p-3.5 text-center">
              <p className="text-xl sm:text-2xl font-black text-amber-300">{connectionsData.stats?.pending_received_count || 0}</p>
              <p className="text-[10px] sm:text-[11px] text-sky-200 font-semibold mt-0.5">Permintaan Masuk</p>
            </div>
            <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl p-2.5 sm:p-3.5 text-center">
              <p className="text-xl sm:text-2xl font-black text-emerald-300">{otherStudents.filter((s) => s.open_to_team).length}</p>
              <p className="text-[10px] sm:text-[11px] text-sky-200 font-semibold mt-0.5">Open to Team</p>
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2 p-1.5 bg-white border border-slate-200 rounded-2xl">
          <button
            type="button"
            onClick={() => setTab("explore")}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition-all ${
              tab === "explore"
                ? "bg-[#0F172A] text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Icon name="Search" className="w-4 h-4" />
            Jelajahi Talenta ({otherStudents.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("connections")}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition-all ${
              tab === "connections"
                ? "bg-[#0F172A] text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Icon name="CheckCheck" className="w-4 h-4" />
            Koneksi Saya ({connectionsData.accepted?.length || 0})
          </button>
          <button
            type="button"
            onClick={() => setTab("requests")}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition-all ${
              tab === "requests"
                ? "bg-[#0F172A] text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Icon name="UserPlus" className="w-4 h-4" />
            Permintaan Koneksi
            {connectionsData.pending_received?.length > 0 && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-400 text-[#0F172A]">
                {connectionsData.pending_received.length}
              </span>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={() => onNavigate && onNavigate("matchmaking")}
          className="px-4 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-[#0369A1] border border-sky-200 text-xs font-bold flex items-center gap-1.5 transition-colors"
        >
          <Icon name="Sparkles" className="w-4 h-4" />
          Buka Team Matchmaking
        </button>
      </div>

      {/* TAB 1: EXPLORE TALENTS */}
      {tab === "explore" && (
        <div className="space-y-5">
          {/* Search & Filters */}
          <div className="glass-card rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative">
              <Icon name="Search" className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama, NIM, skill, prodi..."
                className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
              />
            </div>

            <select
              value={facultyFilter}
              onChange={(e) => setFacultyFilter(e.target.value)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
            >
              <option value="Semua">Semua Fakultas UTU</option>
              {Object.keys(FACULTIES).map((fac) => (
                <option key={fac} value={fac}>
                  {fac}
                </option>
              ))}
            </select>

            <select
              value={interestFilter}
              onChange={(e) => setInterestFilter(e.target.value)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
            >
              <option value="Semua">Semua Minat Lomba</option>
              {COMPETITION_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  Minat: {cat}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
            >
              <option value="all">Semua Mahasiswa</option>
              <option value="open_to_team">Hanya Open to Team</option>
              <option value="connected">Sudah Mutual / Terhubung</option>
            </select>
          </div>

          {/* Talent Cards Grid */}
          {loading ? (
            <div className="glass-card rounded-3xl p-12 text-center text-xs text-slate-500">
              <div className="inline-block animate-spin w-6 h-6 border-2 border-[#0284C7] border-t-transparent rounded-full mb-2" />
              <p>Memuat profil talenta mahasiswa UTU...</p>
            </div>
          ) : otherStudents.length === 0 ? (
            <div className="glass-card rounded-3xl p-12 text-center space-y-2">
              <Icon name="Users" className="w-10 h-10 text-slate-300 mx-auto" />
              <h3 className="text-sm font-bold text-slate-700">Tidak ada profil mahasiswa yang cocok</h3>
              <p className="text-xs text-slate-400">Coba ubah kata kunci pencarian atau filter fakultas/minat.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {otherStudents.map((st) => (
                <div
                  key={st.id}
                  className="glass-card rounded-3xl overflow-hidden flex flex-col justify-between hover:border-sky-300 transition-all hover:shadow-lg"
                >
                  <div>
                    {/* LinkedIn-style Banner Strip */}
                    <div
                      className="h-16 relative"
                      style={{
                        background: `linear-gradient(135deg, ${st.avatar_color || "#1E3A8A"} 0%, #0284C7 100%)`,
                      }}
                    >
                      {st.open_to_team && (
                        <span className="absolute top-2.5 right-3 px-2.5 py-0.5 rounded-full bg-emerald-500/95 text-white text-[10px] font-bold shadow-sm">
                          #OpenToTeam
                        </span>
                      )}
                    </div>

                    <div className="px-5 pb-4 -mt-8 relative">
                      {/* Avatar */}
                      <div className="flex items-end justify-between gap-2 mb-2.5">
                        <div
                          className="w-16 h-16 rounded-2xl text-white font-black text-lg flex items-center justify-center border-4 border-white shadow-md cursor-pointer"
                          style={{ backgroundColor: st.avatar_color || "#1E3A8A" }}
                          onClick={() => setSelectedProfile(st)}
                        >
                          {getInitials(st.name)}
                        </div>
                        <div className="text-right text-[11px] text-slate-500 font-semibold pb-1">
                          <span>{st.connections_count || 0} koneksi</span>
                          {st.mutual_connections_count > 0 && (
                            <span className="text-[#0284C7] font-bold ml-1.5">
                              • {st.mutual_connections_count} mutual
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Identity */}
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h3
                          onClick={() => setSelectedProfile(st)}
                          className="text-sm font-extrabold text-[#0F172A] hover:text-[#0284C7] cursor-pointer truncate"
                        >
                          {st.name}
                        </h3>
                        {st.is_utu_verified && <VerifiedBadge compact={true} />}
                      </div>
                      <p className="text-xs font-bold text-[#0284C7] mt-0.5">
                        {st.study_program} • Semester {st.semester}
                      </p>
                      <p className="text-[11px] text-slate-500">{st.faculty}</p>

                      {st.is_competition_contributor && (
                        <div className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
                          <Icon name="Award" className="w-3 h-3 text-amber-600" />
                          Kontributor Info Lomba
                        </div>
                      )}

                      {/* Bio */}
                      <p className="text-xs text-slate-600 mt-2.5 line-clamp-2 leading-relaxed">
                        {st.bio || "Mahasiswa Universitas Teuku Umar yang siap berkolaborasi."}
                      </p>

                      {/* Skills */}
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {(st.skills || []).slice(0, 4).map((sk) => (
                          <span
                            key={sk}
                            className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 text-[10px] font-semibold"
                          >
                            {sk}
                          </span>
                        ))}
                        {(st.skills || []).length > 4 && (
                          <span className="px-2 py-0.5 rounded-lg bg-slate-50 text-slate-400 text-[10px] font-semibold">
                            +{st.skills.length - 4}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Card Footer Actions */}
                  <div className="px-5 py-3.5 bg-slate-50/80 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {renderConnectionButton(st, true)}
                      <button
                        type="button"
                        onClick={() => onOpenDirectChat && onOpenDirectChat(st.id)}
                        className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-sky-50 text-slate-700 hover:text-[#0369A1] border border-slate-200 text-[11px] font-bold flex items-center gap-1 transition-colors"
                        title="Kirim pesan pribadi"
                      >
                        <Icon name="MessageSquare" className="w-3.5 h-3.5" />
                        Chat
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleOpenRecruitModal(st)}
                        className="px-2.5 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-[#0369A1] border border-sky-200 text-[11px] font-bold flex items-center gap-1 transition-colors"
                        title="Undang bergabung ke tim lomba Anda"
                      >
                        <Icon name="Send" className="w-3 h-3" />
                        Rekrut
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedProfile(st)}
                        className="px-2.5 py-1.5 rounded-xl text-slate-500 hover:text-[#0F172A] hover:bg-slate-200/60 text-[11px] font-bold"
                      >
                        Profil
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: MY CONNECTIONS (MUTUAL) */}
      {tab === "connections" && (
        <div className="glass-card rounded-3xl p-5 sm:p-6 space-y-4">
          <div>
            <h3 className="text-base font-extrabold text-[#0F172A]">
              Daftar Koneksi Mutual Mahasiswa UTU ({connectionsData.accepted?.length || 0})
            </h3>
            <p className="text-xs text-slate-500">
              Mahasiswa yang telah saling terhubung dengan Anda. Anda dapat langsung mengajak berdiskusi atau merekrut mereka ke tim lomba.
            </p>
          </div>

          {(connectionsData.accepted || []).length === 0 ? (
            <div className="p-10 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-2">
              <Icon name="Users" className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-700">Belum ada koneksi mutual</p>
              <p className="text-xs text-slate-500">
                Buka tab "Jelajahi Talenta" untuk menemukan dan terhubung dengan mahasiswa lintas program studi!
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {connectionsData.accepted.map((item) => {
                const u = item.user;
                return (
                  <div
                    key={item.connection_id}
                    className="p-4 rounded-2xl bg-white border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-sky-300 transition-all"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className="w-12 h-12 rounded-2xl text-white font-bold text-sm flex items-center justify-center shrink-0 cursor-pointer"
                        style={{ backgroundColor: u.avatar_color || "#1E3A8A" }}
                        onClick={() => setSelectedProfile({ ...u, connection_status: "connected", connection_id: item.connection_id })}
                      >
                        {getInitials(u.name)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h4
                            onClick={() => setSelectedProfile({ ...u, connection_status: "connected", connection_id: item.connection_id })}
                            className="text-sm font-extrabold text-[#0F172A] hover:text-[#0284C7] cursor-pointer truncate"
                          >
                            {u.name}
                          </h4>
                          {u.is_utu_verified && <VerifiedBadge compact={true} />}
                        </div>
                        <p className="text-xs font-semibold text-[#0284C7] truncate">
                          {u.study_program} • {u.faculty}
                        </p>
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {(u.skills || []).slice(0, 3).map((sk) => (
                            <span key={sk} className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold">
                              {sk}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenDirectChat && onOpenDirectChat(u.id)}
                        className="px-3 py-1.5 rounded-xl bg-[#0F172A] hover:bg-[#1E3A8A] text-white text-xs font-bold flex items-center gap-1.5"
                      >
                        <Icon name="MessageSquare" className="w-3.5 h-3.5 text-[#38BDF8]" />
                        Chat
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenRecruitModal(u)}
                        className="px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-[#0369A1] border border-sky-200 text-xs font-bold flex items-center gap-1"
                      >
                        <Icon name="Send" className="w-3.5 h-3.5" />
                        Rekrut
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveConnection(item.connection_id, `koneksi dengan ${u.name}`)}
                        className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                        title="Putuskan koneksi"
                      >
                        <Icon name="X" className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: CONNECTION REQUESTS (RECEIVED & SENT) */}
      {tab === "requests" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Incoming Requests */}
          <div className="glass-card rounded-3xl p-5 sm:p-6 space-y-4">
            <h3 className="text-base font-extrabold text-[#0F172A] flex items-center gap-2">
              <Icon name="UserPlus" className="w-4 h-4 text-[#0284C7]" />
              Permintaan Koneksi Masuk ({connectionsData.pending_received?.length || 0})
            </h3>

            {(connectionsData.pending_received || []).length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center bg-slate-50 rounded-2xl border border-slate-200">
                Tidak ada permintaan koneksi baru saat ini.
              </p>
            ) : (
              <div className="space-y-3">
                {connectionsData.pending_received.map((req) => {
                  const u = req.user;
                  return (
                    <div key={req.connection_id} className="p-4 rounded-2xl bg-white border border-slate-200 space-y-3">
                      <div className="flex items-start gap-3">
                        <div
                          className="w-11 h-11 rounded-xl text-white text-xs font-bold flex items-center justify-center shrink-0"
                          style={{ backgroundColor: u.avatar_color || "#1E3A8A" }}
                        >
                          {getInitials(u.name)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <p className="text-sm font-extrabold text-[#0F172A] truncate">{u.name}</p>
                            {u.is_utu_verified && <VerifiedBadge compact={true} />}
                          </div>
                          <p className="text-xs font-semibold text-[#0284C7]">
                            {u.study_program} • {u.faculty}
                          </p>
                          {req.note && (
                            <p className="text-xs text-slate-600 mt-1.5 p-2.5 rounded-xl bg-slate-50 border border-slate-100 italic">
                              "{req.note}"
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => handleRespondConnection(req.connection_id, "rejected")}
                          className="px-3 py-1.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-rose-50 hover:text-rose-700 text-xs font-bold"
                        >
                          Abaikan
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRespondConnection(req.connection_id, "accepted")}
                          className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
                        >
                          <Icon name="Check" className="w-3.5 h-3.5" />
                          Terima Mutual
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Sent Requests */}
          <div className="glass-card rounded-3xl p-5 sm:p-6 space-y-4">
            <h3 className="text-base font-extrabold text-[#0F172A] flex items-center gap-2">
              <Icon name="Clock" className="w-4 h-4 text-amber-500" />
              Permintaan Terkirim ({connectionsData.pending_sent?.length || 0})
            </h3>

            {(connectionsData.pending_sent || []).length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center bg-slate-50 rounded-2xl border border-slate-200">
                Belum ada permintaan koneksi yang sedang menunggu konfirmasi.
              </p>
            ) : (
              <div className="space-y-3">
                {connectionsData.pending_sent.map((req) => {
                  const u = req.user;
                  return (
                    <div key={req.connection_id} className="p-4 rounded-2xl bg-white border border-slate-200 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-10 h-10 rounded-xl text-white text-xs font-bold flex items-center justify-center shrink-0"
                          style={{ backgroundColor: u.avatar_color || "#1E3A8A" }}
                        >
                          {getInitials(u.name)}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-[#0F172A] truncate">{u.name}</p>
                          <p className="text-[11px] text-slate-500 truncate">{u.study_program}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveConnection(req.connection_id, `permintaan ke ${u.name}`)}
                        className="px-3 py-1.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-rose-50 hover:text-rose-700 text-xs font-bold shrink-0"
                      >
                        Batalkan
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL 1: FULL LINKEDIN-STYLE PROFILE DETAIL */}
      {selectedProfile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div data-lenis-prevent className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200">
            {/* Banner */}
            <div
              className="h-20 sm:h-24 relative"
              style={{
                background: `linear-gradient(135deg, ${selectedProfile.avatar_color || "#1E3A8A"} 0%, #0284C7 100%)`,
              }}
            >
              <button
                type="button"
                onClick={() => setSelectedProfile(null)}
                className="absolute top-3.5 right-3.5 p-2 rounded-full bg-black/30 hover:bg-black/50 text-white transition-colors"
              >
                <Icon name="X" className="w-4 h-4" />
              </button>
            </div>

            <div className="relative z-10 px-5 sm:px-6 pb-6 space-y-5">
              <div className="space-y-4">
                <div className="flex items-start gap-4">
                  <div
                    className="-mt-10 sm:-mt-12 w-20 h-20 sm:w-24 sm:h-24 rounded-3xl text-white font-black text-xl sm:text-2xl flex items-center justify-center border-4 border-white shadow-lg shrink-0 relative z-10"
                    style={{ backgroundColor: selectedProfile.avatar_color || "#1E3A8A" }}
                  >
                    {getInitials(selectedProfile.name)}
                  </div>
                  <div className="pt-2.5 sm:pt-3 min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-lg sm:text-xl font-black text-[#0F172A] leading-tight">
                        {selectedProfile.name}
                      </h3>
                      {selectedProfile.is_utu_verified && <VerifiedBadge />}
                    </div>
                    <p className="text-xs sm:text-sm font-bold text-[#0284C7] mt-1">
                      {selectedProfile.study_program} • Semester {selectedProfile.semester}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {selectedProfile.faculty} • NIM {selectedProfile.nim}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {renderConnectionButton(selectedProfile)}
                  <button
                    type="button"
                    onClick={() => {
                      const targetId = selectedProfile.id;
                      setSelectedProfile(null);
                      if (onOpenDirectChat) onOpenDirectChat(targetId);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1.5"
                  >
                    <Icon name="MessageSquare" className="w-3.5 h-3.5" />
                    Kirim Pesan
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const target = selectedProfile;
                      setSelectedProfile(null);
                      handleOpenRecruitModal(target);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <Icon name="Send" className="w-3.5 h-3.5" />
                    Rekrut ke Tim
                  </button>
                </div>
              </div>

              {/* Bio */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
                <h4 className="text-xs font-extrabold text-slate-500 uppercase tracking-wider mb-1.5">Tentang</h4>
                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                  {selectedProfile.bio || "Mahasiswa aktif Universitas Teuku Umar."}
                </p>
              </div>

              {/* Skills & Interests */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <h4 className="text-xs font-extrabold text-slate-500 uppercase tracking-wider mb-2">
                    Keahlian (Hard Skills)
                  </h4>
                  <div className="flex flex-wrap gap-1.5">
                    {(selectedProfile.skills || []).map((sk) => (
                      <span key={sk} className="px-2.5 py-1 rounded-lg bg-sky-50 text-[#0369A1] border border-sky-200 text-xs font-semibold">
                        {sk}
                      </span>
                    ))}
                  </div>
                </div>
                <div>
                  <h4 className="text-xs font-extrabold text-slate-500 uppercase tracking-wider mb-2">
                    Minat Kategori Lomba
                  </h4>
                  <div className="flex flex-wrap gap-1.5">
                    {(selectedProfile.competition_interests || []).map((ci) => (
                      <span key={ci} className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold">
                        {ci}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Riwayat Lomba & Keanggotaan Tim */}
              {(selectedProfile.competition_history || []).length > 0 && (
                <div>
                  <h4 className="text-xs font-extrabold text-slate-500 uppercase tracking-wider mb-2">
                    Riwayat Lomba &amp; Keanggotaan Tim ({selectedProfile.competition_history.length})
                  </h4>
                  <div className="space-y-2.5">
                    {selectedProfile.competition_history.map((ch) => (
                      <div key={ch.team_id} className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-1">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <p className="text-xs font-extrabold text-[#0F172A]">{ch.competition_title}</p>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              ch.competition_status === "Meraih Prestasi"
                                ? "bg-emerald-100 text-emerald-800"
                                : ch.competition_status === "Lolos Finalis"
                                ? "bg-sky-100 text-[#0369A1]"
                                : "bg-slate-200 text-slate-700"
                            }`}
                          >
                            {ch.competition_status}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-[#0284C7]">
                          Tim {ch.team_name} • Peran: {ch.role_in_team}
                        </p>
                        {ch.achievement_title && (
                          <p className="text-xs font-bold text-emerald-700">🏆 {ch.achievement_title}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Projects */}
              {(selectedProfile.projects || []).length > 0 && (
                <div>
                  <h4 className="text-xs font-extrabold text-slate-500 uppercase tracking-wider mb-2">
                    Pengalaman Proyek &amp; Portofolio
                  </h4>
                  <div className="space-y-2.5">
                    {selectedProfile.projects.map((p, idx) => (
                      <div key={idx} className="p-3.5 rounded-2xl border border-slate-200 bg-white">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-bold text-[#0F172A]">{p.title}</p>
                          <span className="text-[11px] font-bold text-slate-400">{p.year}</span>
                        </div>
                        <p className="text-xs font-semibold text-[#0284C7]">{p.role}</p>
                        <p className="text-xs text-slate-600 mt-1">{p.description}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Portfolio Links */}
              {selectedProfile.portfolio_links && Object.values(selectedProfile.portfolio_links).some(Boolean) && (
                <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                  {selectedProfile.portfolio_links.github && (
                    <a
                      href={selectedProfile.portfolio_links.github}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold"
                    >
                      <Icon name="ExternalLink" className="w-3.5 h-3.5" />
                      GitHub
                    </a>
                  )}
                  {selectedProfile.portfolio_links.linkedin && (
                    <a
                      href={selectedProfile.portfolio_links.linkedin}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0A66C2] text-white text-xs font-bold"
                    >
                      <Icon name="ExternalLink" className="w-3.5 h-3.5" />
                      LinkedIn
                    </a>
                  )}
                  {selectedProfile.portfolio_links.website && (
                    <a
                      href={selectedProfile.portfolio_links.website}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-50 text-[#0369A1] border border-sky-200 text-xs font-bold"
                    >
                      <Icon name="ExternalLink" className="w-3.5 h-3.5" />
                      Portofolio Web
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: SEND CONNECTION REQUEST WITH NOTE */}
      {connectModalTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <form
            onSubmit={handleSendConnectRequest}
            className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#0F172A]">
                Terhubung dengan {connectModalTarget.name}
              </h3>
              <button
                type="button"
                onClick={() => setConnectModalTarget(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700"
              >
                <Icon name="X" className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              {connectModalTarget.study_program} • {connectModalTarget.faculty}
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Catatan Perkenalan (Opsional)
              </label>
              <textarea
                rows={3}
                value={connectNote}
                onChange={(e) => setConnectNote(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConnectModalTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={sendingConnect}
                className="px-5 py-2 rounded-xl bg-[#0F172A] hover:bg-[#1E3A8A] text-white text-xs font-bold disabled:opacity-60"
              >
                {sendingConnect ? "Mengirim..." : "Kirim Permintaan Mutual"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 3: RECRUIT STUDENT TO TEAM */}
      {recruitTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <form
            onSubmit={handleSendRecruitInvite}
            className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#0F172A]">
                Rekrut {recruitTarget.name} ke Tim
              </h3>
              <button
                type="button"
                onClick={() => setRecruitTarget(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700"
              >
                <Icon name="X" className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Pilih Tim Lomba Anda *
              </label>
              <select
                required
                value={recruitForm.team_id}
                onChange={(e) => setRecruitForm({ ...recruitForm, team_id: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
              >
                {myOpenLeaderTeams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.team_name} — {t.competition_title} ({t.current_members_count}/{t.max_members})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Pesan Ajakan Kolaborasi *
              </label>
              <textarea
                rows={3}
                required
                value={recruitForm.message}
                onChange={(e) => setRecruitForm({ ...recruitForm, message: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRecruitTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={sendingRecruit}
                className="px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold disabled:opacity-60"
              >
                {sendingRecruit ? "Mengirim..." : "Kirim Undangan Tim"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
