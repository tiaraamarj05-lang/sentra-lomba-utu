window.UTU = window.UTU || {};

window.UTU.DashboardPage = ({
  user,
  stats,
  facultyDistribution,
  competitions,
  teams,
  onNavigate,
  onOpenApplyTeam,
}) => {
  const { Icon, getUrgencyStyle, formatDateID, getInitials, api } = window.UTU;
  const M = window.UTU.motion || { button: "button", div: "div" };
  const [auditLogs, setAuditLogs] = React.useState([]);
  const [showAllFaculties, setShowAllFaculties] = React.useState(false);
  const [showAllLogs, setShowAllLogs] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    if (user?.role === "admin" && api?.getAdminAuditLogs) {
      api.getAdminAuditLogs().then((res) => {
        if (!cancelled) setAuditLogs(res.logs || []);
      }).catch(() => {});
    }
    return () => { cancelled = true; };
  }, [user && user.id, user && user.role]);

  const myTeamsCount = React.useMemo(() => {
    if (!user || !teams) return 0;
    return teams.filter(
      (t) => t.leader?.id === user.id || (t.members || []).some((m) => m.user_id === user.id)
    ).length;
  }, [user, teams]);

  React.useEffect(() => {
    if (!window.gsap) return;
    const els = document.querySelectorAll(".utu-stat-counter");
    els.forEach((el) => {
      const targetVal = Number(el.getAttribute("data-target") || "0");
      const counter = { val: 0 };
      window.gsap.to(counter, {
        val: targetVal,
        duration: 0.9,
        ease: "power2.out",
        onUpdate: () => {
          el.textContent = String(Math.round(counter.val));
        },
      });
    });
  }, [stats]);

  const urgentCompetitions = competitions
    .filter((c) => c.days_left >= 0 && c.days_left <= 7)
    .sort((a, b) => a.days_left - b.days_left)
    .slice(0, 4);

  const recommendedTeams = teams
    .filter((t) => t.status === "open")
    .sort((a, b) => (b.viewer_match?.match_score || 0) - (a.viewer_match?.match_score || 0))
    .slice(0, 3);

  const maxFacCount = Math.max(1, ...facultyDistribution.map((f) => f.count));

  const statCards = [
    {
      label: "Lomba Aktif Terkurasi",
      value: stats?.active_competitions ?? 0,
      sub: "Nasional, Regional & Internasional",
      icon: "Trophy",
      accent: "from-[#1E3A8A] to-[#0284C7]",
      onClick: () => onNavigate("competitions"),
    },
    {
      label: "Deadline Segera Tutup",
      value: stats?.urgent_competitions ?? 0,
      sub: "Batas daftar ≤ 7 hari lagi",
      icon: "Clock",
      accent: "from-rose-600 to-amber-500",
      onClick: () => onNavigate("bookmarks"),
    },
    {
      label: "Tim Membuka Rekrutmen",
      value: stats?.open_teams ?? 0,
      sub: `${stats?.cross_prodi_teams ?? 0} tim kolaborasi lintas prodi`,
      icon: "Users",
      accent: "from-[#0284C7] to-[#38BDF8]",
      onClick: () => onNavigate("matchmaking"),
    },
    {
      label: "Mahasiswa Open to Team",
      value: stats?.open_to_team_students ?? 0,
      sub: `Dari ${stats?.total_students ?? 0} talenta terdaftar UTU`,
      icon: "Sparkles",
      accent: "from-emerald-600 to-teal-500",
      onClick: () => onNavigate("matchmaking"),
    },
  ];

  const tickerItems = (urgentCompetitions.length > 0 ? urgentCompetitions : competitions.slice(0, 4)).map(
    (c) => `${c.title} (${c.countdown_label})`
  );

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Dynamic Announcement / Deadline Ticker */}
      {tickerItems.length > 0 && (
        <button
          type="button"
          onClick={() => onNavigate("competitions")}
          className="w-full text-left rounded-xl bg-white/95 border border-slate-200 px-3 py-2 flex items-center gap-3 overflow-hidden hover:border-[#38BDF8] transition-colors shadow-sm"
        >
          <span className="shrink-0 px-2 py-0.5 rounded bg-[#090E1A] text-amber-400 text-[10px] font-extrabold uppercase tracking-wider">
            Tenggat Terdekat
          </span>
          <div className="utu-marquee-wrap flex-1 overflow-hidden min-w-0">
            <div className="utu-marquee-track items-center gap-6 text-xs font-medium text-slate-700 whitespace-nowrap">
              {[0, 1].map((dup) => (
                <div key={dup} className="flex items-center gap-6 pr-6">
                  {tickerItems.map((txt, idx) => (
                    <React.Fragment key={idx}>
                      <span>{txt}</span>
                      <span className="text-slate-300">&bull;</span>
                    </React.Fragment>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </button>
      )}

      {/* Hero Banner */}
      <div className="glass-hero rounded-2xl sm:rounded-3xl p-4 sm:p-7 text-white shadow-lg">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 sm:gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-amber-400">
              <span className="w-4 h-px bg-amber-400/80" />
              <span className="truncate">
                {user.role === "admin"
                  ? "Panel Kendali Akademik & Kemahasiswaan UTU"
                  : `${user.faculty} • ${user.study_program}`}
              </span>
            </div>
            <h2 className="text-xl sm:text-3xl font-black tracking-tight">
              Selamat datang, {user.name}
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed line-clamp-2 sm:line-clamp-none">
              {user.role === "admin"
                ? `Terdapat ${stats?.pending_verifications || 0} pengajuan lomba mahasiswa yang menunggu verifikasi serta ${stats?.cross_prodi_teams || 0} tim lintas program studi yang siap dipantau untuk pelaporan SIMKATMAWA.`
                : "Pantau tenggat perlombaan, kelola keanggotaan tim lintas program studi, dan lengkapi rekam prestasi SIMKATMAWA Universitas Teuku Umar."}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2.5 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate("matchmaking")}
              className="px-3 sm:px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs sm:text-sm shadow-md flex items-center justify-center gap-1.5 sm:gap-2 transition-colors"
            >
              <Icon name="Users" className="w-4 h-4 shrink-0" />
              <span className="truncate">Matchmaking</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate(user.role === "admin" ? "admin" : "competitions")}
              className="px-3 sm:px-4 py-2.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-white font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 sm:gap-2 transition-colors"
            >
              <Icon name={user.role === "admin" ? "ShieldCheck" : "Trophy"} className="w-4 h-4 shrink-0 text-sky-400" />
              <span className="truncate">{user.role === "admin" ? "Verifikasi" : "Jelajahi Lomba"}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Panduan Langkah Cepat untuk Mahasiswa Baru (belum tergabung di tim mana pun) */}
      {user?.role === "student" && myTeamsCount === 0 && (
        <div className="glass-card rounded-3xl p-5 sm:p-6 border border-sky-200/80 bg-gradient-to-br from-sky-50/70 via-white to-emerald-50/40 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-[#0F172A] flex items-center gap-2">
                <Icon name="Compass" className="w-4 h-4 text-[#0284C7]" />
                Panduan Langkah Cepat Mahasiswa UTU
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Ikuti 3 langkah berikut untuk mulai berkolaborasi dan mengumpulkan poin prestasi:
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => onNavigate("portfolio")}
              className="p-3.5 rounded-2xl bg-white border border-slate-200 hover:border-sky-400 text-left transition-all shadow-sm"
            >
              <span className="inline-block px-2 py-0.5 rounded-md bg-sky-100 text-[#0369A1] text-[10px] font-extrabold mb-1">
                Langkah 1
              </span>
              <p className="text-xs font-extrabold text-[#0F172A]">Lengkapi Keahlian &amp; Minat</p>
              <p className="text-[11px] text-slate-500 mt-0.5">Agar Smart Matchmaking mencocokkan tim terbaik.</p>
            </button>
            <button
              type="button"
              onClick={() => onNavigate("competitions")}
              className="p-3.5 rounded-2xl bg-white border border-slate-200 hover:border-sky-400 text-left transition-all shadow-sm"
            >
              <span className="inline-block px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[10px] font-extrabold mb-1">
                Langkah 2
              </span>
              <p className="text-xs font-extrabold text-[#0F172A]">Pilih Lomba &amp; Buat / Gabung Tim</p>
              <p className="text-[11px] text-slate-500 mt-0.5">Jelajahi direktori lomba resmi atau rekrut rekan lintas prodi.</p>
            </button>
            <button
              type="button"
              onClick={() => onNavigate("skpi")}
              className="p-3.5 rounded-2xl bg-white border border-slate-200 hover:border-emerald-400 text-left transition-all shadow-sm"
            >
              <span className="inline-block px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-extrabold mb-1">
                Langkah 3
              </span>
              <p className="text-xs font-extrabold text-[#0F172A]">Klaim Prestasi &amp; Poin SKPI</p>
              <p className="text-[11px] text-slate-500 mt-0.5">Catat aktivitas lomba maupun non-lomba dan unduh transkrip PDF.</p>
            </button>
          </div>
        </div>
      )}

      {/* 4 Summary Cards (Compact 2-column grid on mobile) */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-4">
        {statCards.map((card, idx) => (
          <M.button
            key={card.label}
            type="button"
            onClick={card.onClick}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: idx * 0.06 }}
            whileHover={{ y: -4 }}
            whileTap={{ scale: 0.985 }}
            className="glass-card rounded-2xl p-3.5 sm:p-5 text-left hover:border-[#38BDF8] transition-colors group"
          >
            <div className="flex items-start justify-between gap-2 sm:gap-3">
              <div className="min-w-0">
                <p className="text-[11px] sm:text-xs font-semibold text-slate-500 leading-tight line-clamp-2">
                  {card.label}
                </p>
                <p
                  className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] mt-1 sm:mt-1.5 utu-stat-counter"
                  data-target={card.value}
                >
                  {card.value}
                </p>
              </div>
              <div
                className={`w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-gradient-to-br ${card.accent} text-white flex items-center justify-center shadow-sm shrink-0`}
              >
                <Icon name={card.icon} className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
            </div>
            <p className="text-[10px] sm:text-xs text-slate-500 mt-2 sm:mt-3 flex items-center justify-between gap-1">
              <span className="truncate">{card.sub}</span>
              <Icon
                name="ChevronRight"
                className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-400 group-hover:text-[#0284C7] group-hover:translate-x-0.5 transition-all shrink-0"
              />
            </p>
          </M.button>
        ))}
      </div>

      {/* Middle Grid: Urgent Deadlines + Recommended Cross-Prodi Teams */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Urgent Deadlines */}
        <div className="lg:col-span-5 glass-card rounded-3xl p-5 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
                <Icon name="Flame" className="w-4 h-4 text-rose-500" />
                Deadline Mendesak (≤ 7 Hari)
              </h3>
              <p className="text-xs text-slate-500">Segera selesaikan pendaftaran &amp; finalisasi tim</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("competitions")}
              className="text-xs font-bold text-[#0284C7] hover:underline"
            >
              Lihat Semua
            </button>
          </div>

          <div className="space-y-3 flex-1">
            {urgentCompetitions.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">
                Belum ada lomba dengan tenggat mendesak minggu ini.
              </p>
            ) : (
              urgentCompetitions.map((comp) => {
                const uStyle = getUrgencyStyle(comp.urgency);
                return (
                  <div
                    key={comp.id}
                    className="p-3.5 rounded-2xl border border-slate-200/80 bg-white/80 hover:border-[#38BDF8] transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="inline-block px-2 py-0.5 rounded-md bg-slate-100 text-[#1E3A8A] text-[10px] font-bold mb-1">
                          {comp.category} • {comp.level}
                        </span>
                        <h4 className="text-sm font-bold text-[#0F172A] line-clamp-1">{comp.title}</h4>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Tutup: {formatDateID(comp.deadline)}
                        </p>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border shrink-0 ${uStyle.badge}`}
                      >
                        <Icon name={uStyle.icon} className="w-3 h-3" />
                        {comp.countdown_label}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Recommended Teams */}
        <div className="lg:col-span-7 glass-card rounded-3xl p-5 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
                <Icon name="Sparkles" className="w-4 h-4 text-[#0284C7]" />
                {user.role === "student"
                  ? "Rekomendasi Tim Matchmaking untuk Anda"
                  : "Sorotan Lowongan Tim Lintas Prodi"}
              </h3>
              <p className="text-xs text-slate-500">
                Pencocokan otomatis berdasarkan keahlian, minat, dan kolaborasi lintas program studi
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("matchmaking")}
              className="text-xs font-bold text-[#0284C7] hover:underline"
            >
              Buka Matchmaking
            </button>
          </div>

          <div className="space-y-3.5 flex-1">
            {recommendedTeams.map((team) => {
              const score = team.viewer_match?.match_score;
              return (
                <div
                  key={team.id}
                  className="p-4 rounded-2xl border border-slate-200/90 bg-white hover:border-[#38BDF8] transition-all"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="px-2 py-0.5 rounded-md bg-sky-50 text-[#0369A1] text-[11px] font-bold">
                          {team.competition_category}
                        </span>
                        <span className="text-xs font-semibold text-slate-500">
                          {team.team_name} • {team.current_members_count}/{team.max_members} Anggota
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-[#0F172A]">{team.title}</h4>
                    </div>
                    {score !== undefined && score !== null && (
                      <span className="px-3 py-1 rounded-full bg-gradient-to-r from-[#0F172A] to-[#1E3A8A] text-[#38BDF8] text-xs font-extrabold shadow-sm shrink-0">
                        {score}% Cocok
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 mt-3 pt-2.5 border-t border-slate-100">
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className="w-7 h-7 rounded-lg text-white text-[10px] font-bold flex items-center justify-center shrink-0"
                        style={{ backgroundColor: team.leader.avatar_color }}
                      >
                        {getInitials(team.leader.name)}
                      </div>
                      <p className="text-xs text-slate-600 truncate">
                        Ketua: <span className="font-semibold text-[#0F172A]">{team.leader.name}</span> (
                        {team.leader.study_program})
                      </p>
                    </div>

                    {user.role === "student" && !team.is_member && !team.viewer_application && (
                      <button
                        type="button"
                        onClick={() => onOpenApplyTeam(team)}
                        className="px-3 py-1.5 rounded-xl bg-[#1E3A8A] hover:bg-[#0F172A] text-white text-xs font-semibold transition-colors"
                      >
                        Ajukan Gabung Tim
                      </button>
                    )}
                    {team.is_member && (
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-bold">
                        Anda Anggota Tim
                      </span>
                    )}
                    {team.viewer_application && (
                      <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 text-xs font-bold">
                        Lamaran: {team.viewer_application.status === "pending" ? "Menunggu" : team.viewer_application.status}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Faculty Synergy Bar */}
      <div className="glass-card rounded-3xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <div>
            <h3 className="text-base font-bold text-[#0F172A]">
              Partisipasi Talenta Mahasiswa per Fakultas UTU
            </h3>
            <p className="text-xs text-slate-500">
              Sebaran mahasiswa aktif siap berkolaborasi lintas fakultas di Universitas Teuku Umar
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-50 text-[#0369A1] text-xs font-bold">
            <Icon name="Layers" className="w-3.5 h-3.5" />
            {facultyDistribution.length} Fakultas Terhubung
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {(showAllFaculties ? facultyDistribution : facultyDistribution.slice(0, 6)).map((item) => {
            const pct = Math.round((item.count / maxFacCount) * 100);
            return (
              <div key={item.faculty} className="p-3.5 rounded-2xl bg-white border border-slate-200/80">
                <div className="flex items-center justify-between text-xs font-semibold mb-2">
                  <span className="text-[#0F172A] truncate pr-2">{item.faculty}</span>
                  <span className="text-[#0284C7] font-bold shrink-0">{item.count} Mahasiswa</span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#1E3A8A] to-[#38BDF8]"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
        {facultyDistribution.length > 6 && (
          <div className="mt-3 text-center">
            <button
              type="button"
              onClick={() => setShowAllFaculties((v) => !v)}
              className="px-4 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors"
            >
              {showAllFaculties
                ? "Tampilkan Ringkas"
                : `Lihat Semua Fakultas (${facultyDistribution.length})`}
            </button>
          </div>
        )}
      </div>

      {/* Log Aktivitas Admin Terbaru (Audit Trail) */}
      {user?.role === "admin" && (
        <div className="glass-card rounded-3xl p-5 sm:p-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold text-[#0F172A] flex items-center gap-2">
                <Icon name="ShieldCheck" className="w-4 h-4 text-[#0284C7]" />
                Log Aktivitas &amp; Audit Admin Terbaru
              </h3>
              <p className="text-xs text-slate-500">
                Rekam jejak tindakan penting Admin (edit/hapus tim &amp; akun, validasi SIMKATMAWA dan SKPI).
              </p>
            </div>
          </div>
          {auditLogs.length === 0 ? (
            <p className="text-xs text-slate-500 py-3">Belum ada aktivitas audit tercatat pada sesi ini.</p>
          ) : (
            <>
            <div className="space-y-2 max-h-64 overflow-y-auto custom-scroll pr-1">
              {(showAllLogs ? auditLogs.slice(0, 20) : auditLogs.slice(0, 4)).map((log) => (
                <div
                  key={log.id}
                  className="p-3 rounded-2xl bg-white border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs"
                >
                  <div>
                    <span className="inline-block px-2 py-0.5 rounded-md bg-slate-100 text-[#0F172A] font-bold text-[10px] uppercase mr-2">
                      {log.action}
                    </span>
                    <span className="font-semibold text-[#0F172A]">{log.details || `${log.target_type} #${log.target_id}`}</span>
                  </div>
                  <span className="text-[11px] text-slate-400 shrink-0">
                    {log.actor_name} &bull; {(log.created_at || "").replace("T", " ")}
                  </span>
                </div>
              ))}
            </div>
            {auditLogs.length > 4 && (
              <div className="pt-1 text-center">
                <button
                  type="button"
                  onClick={() => setShowAllLogs((v) => !v)}
                  className="px-4 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors"
                >
                  {showAllLogs ? "Tampilkan Ringkas" : `Lihat Semua Log (${Math.min(auditLogs.length, 20)})`}
                </button>
              </div>
            )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
