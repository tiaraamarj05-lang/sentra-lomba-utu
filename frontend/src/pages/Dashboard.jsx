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
  const { Icon, getUrgencyStyle, formatDateID, getInitials } = window.UTU;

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

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="glass-hero rounded-3xl p-6 sm:p-8 text-white shadow-lg">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-xs font-semibold text-[#38BDF8]">
              <Icon name="Compass" className="w-3.5 h-3.5" />
              <span>
                {user.role === "admin"
                  ? "Panel Kendali Akademik dan Kemahasiswaan UTU"
                  : `${user.faculty} • ${user.study_program}`}
              </span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Selamat datang, {user.name}!
            </h2>
            <p className="text-sm sm:text-base text-sky-100/90 leading-relaxed">
              {user.role === "admin"
                ? `Terdapat ${stats?.pending_verifications || 0} pengajuan lomba mahasiswa yang menunggu verifikasi serta ${stats?.cross_prodi_teams || 0} tim lintas program studi yang siap dipantau untuk pelaporan SIMKATMAWA.`
                : "Temukan lomba bergengsi sesuai minat Anda, pantau hitungan mundur deadline, dan bentuk tim multidisiplin lintas program studi di Universitas Teuku Umar."}
            </p>
          </div>

          <div className="flex flex-wrap gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate("matchmaking")}
              className="px-4 py-2.5 rounded-xl bg-[#38BDF8] hover:bg-sky-300 text-[#0F172A] font-bold text-sm shadow-md flex items-center gap-2 transition-colors"
            >
              <Icon name="Users" className="w-4 h-4" />
              Cari Tim Matchmaking
            </button>
            <button
              type="button"
              onClick={() => onNavigate(user.role === "admin" ? "admin" : "competitions")}
              className="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white font-semibold text-sm flex items-center gap-2 transition-colors"
            >
              <Icon name={user.role === "admin" ? "ShieldCheck" : "Trophy"} className="w-4 h-4" />
              {user.role === "admin" ? "Verifikasi & SIMKATMAWA" : "Jelajahi Lomba"}
            </button>
          </div>
        </div>
      </div>

      {/* 4 Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {statCards.map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={card.onClick}
            className="glass-card rounded-2xl p-5 text-left hover:border-[#38BDF8] hover:-translate-y-0.5 transition-all group"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-500">{card.label}</p>
                <p className="text-3xl font-extrabold text-[#0F172A] mt-1.5">{card.value}</p>
              </div>
              <div
                className={`w-11 h-11 rounded-2xl bg-gradient-to-br ${card.accent} text-white flex items-center justify-center shadow-sm shrink-0`}
              >
                <Icon name={card.icon} className="w-5 h-5" />
              </div>
            </div>
            <p className="text-xs text-slate-500 mt-3 flex items-center justify-between">
              <span>{card.sub}</span>
              <Icon
                name="ChevronRight"
                className="w-4 h-4 text-slate-400 group-hover:text-[#0284C7] group-hover:translate-x-0.5 transition-all"
              />
            </p>
          </button>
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
          {facultyDistribution.map((item) => {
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
      </div>
    </div>
  );
};
