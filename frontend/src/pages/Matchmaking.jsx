window.UTU = window.UTU || {};

window.UTU.MatchmakingPage = ({
  user,
  teams,
  competitions,
  invitations,
  preselectedCompetition,
  onClearPreselectedCompetition,
  onOpenApplyModal,
  onOpenDirectChat,
  onOpenTeamChat,
  onRefreshAll,
  showToast,
}) => {
  const {
    Icon,
    VerifiedBadge,
    FACULTIES,
    SKILL_SUGGESTIONS,
    TEAM_COMPETITION_STATUSES,
    getInitials,
    getUrgencyStyle,
    api,
  } = window.UTU;

  const [tab, setTab] = React.useState("openings"); // 'openings' | 'my_teams' | 'talents'
  const [search, setSearch] = React.useState("");
  const [sortByMatch, setSortByMatch] = React.useState(true);
  const [showCreateModal, setShowCreateModal] = React.useState(false);
  const [creating, setCreating] = React.useState(false);

  // Talents recommender state
  const [talents, setTalents] = React.useState([]);
  const [selectedTeamForMatch, setSelectedTeamForMatch] = React.useState("");
  const [facultyFilter, setFacultyFilter] = React.useState("Semua");
  const [talentSearch, setTalentSearch] = React.useState("");
  const [selectedStudentModal, setSelectedStudentModal] = React.useState(null);
  const [detailTeamModal, setDetailTeamModal] = React.useState(null);
  const [processingAppId, setProcessingAppId] = React.useState(null);
  const [processingInvId, setProcessingInvId] = React.useState(null);

  // Direct Invite modal state
  const [inviteModalStudent, setInviteModalStudent] = React.useState(null);
  const [inviteForm, setInviteForm] = React.useState({ team_id: "", message: "" });
  const [sendingInvite, setSendingInvite] = React.useState(false);

  // SIMKATMAWA Achievement modal state
  const [achievementModalTeam, setAchievementModalTeam] = React.useState(null);
  const [achievementForm, setAchievementForm] = React.useState({
    competition_status: "Proses Seleksi",
    achievement_title: "",
    achievement_level: "Nasional",
    event_organizer: "",
    event_start_date: "",
    event_end_date: "",
    advisor_name: "",
    mentor_nidn: "",
    certificate_url: "",
    assignment_letter_url: "",
    documentation_photo_url: "",
  });
  const [savingAchievement, setSavingAchievement] = React.useState(false);

  const [newTeam, setNewTeam] = React.useState({
    competition_id: competitions[0]?.id || "",
    team_name: "",
    title: "",
    description: "",
    max_members: 4,
    leader_role: "Ketua Tim",
    needed_skills: ["Web Developer", "UI/UX Design"],
    target_faculties: ["Fakultas Teknik", "Fakultas Ekonomi"],
    target_programs: [],
  });
  const [customSkill, setCustomSkill] = React.useState("");

  React.useEffect(() => {
    if (preselectedCompetition) {
      setNewTeam((prev) => ({
        ...prev,
        competition_id: preselectedCompetition.id,
      }));
      setShowCreateModal(true);
      onClearPreselectedCompetition();
    }
  }, [preselectedCompetition]);

  React.useEffect(() => {
    if (!selectedTeamForMatch && teams.length > 0) {
      const ownLeaderTeam = teams.find((t) => t.leader_id === user.id && t.status === "open");
      const firstOpen = teams.find((t) => t.status === "open") || teams[0];
      setSelectedTeamForMatch(String((ownLeaderTeam || firstOpen).id));
    }
  }, [teams]);

  const loadTalents = React.useCallback(async () => {
    try {
      const params = {
        open_to_team: "true",
        faculty: facultyFilter,
        search: talentSearch,
      };
      if (selectedTeamForMatch) {
        params.for_team_id = selectedTeamForMatch;
      }
      const data = await api.getStudents(params);
      setTalents(data.students || []);
    } catch (err) {
      showToast(err.message, "error");
    }
  }, [facultyFilter, talentSearch, selectedTeamForMatch]);

  React.useEffect(() => {
    if (tab === "talents") {
      loadTalents();
    }
  }, [tab, loadTalents]);

  const myLeaderTeams = teams.filter((t) => t.leader_id === user.id);
  const myOpenMemberTeams = teams.filter((t) => (t.leader_id === user.id || t.is_member) && t.status === "open");
  const myMemberTeams = teams.filter((t) => t.is_member);
  const myAppliedTeams = teams.filter((t) => !t.is_member && t.viewer_application);
  const receivedInvitations = (invitations && invitations.received) || [];
  const pendingInvitations = receivedInvitations.filter((i) => i.status === "pending");
  const totalPendingInbox =
    myLeaderTeams.reduce((sum, t) => sum + (t.pending_applications_count || 0), 0) +
    pendingInvitations.length;

  const filteredOpenings = teams
    .filter((t) => {
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      const hay = `${t.team_name} ${t.title} ${t.competition_title} ${t.competition_category} ${t.needed_skills.join(" ")} ${t.target_programs.join(" ")}`.toLowerCase();
      return hay.includes(q);
    })
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === "open" ? -1 : 1;
      if (sortByMatch && user.role === "student") {
        return (b.viewer_match?.match_score || 0) - (a.viewer_match?.match_score || 0);
      }
      return b.id - a.id;
    });

  const handleCreateTeam = async (e) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await api.createTeam({
        ...newTeam,
        competition_id: Number(newTeam.competition_id),
      });
      showToast(res.message, "success");
      setShowCreateModal(false);
      setTab("my_teams");
      await onRefreshAll();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setCreating(false);
    }
  };

  const handleRespondApp = async (appId, decision) => {
    setProcessingAppId(appId);
    try {
      const res = await api.respondToApplication(appId, decision);
      showToast(res.message, decision === "accepted" ? "success" : "warning");
      await onRefreshAll();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setProcessingAppId(null);
    }
  };

  const handleRespondInvitation = async (invId, decision) => {
    setProcessingInvId(invId);
    try {
      const res = await api.respondToInvitation(invId, decision);
      showToast(res.message, decision === "accepted" ? "success" : "warning");
      await onRefreshAll();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setProcessingInvId(null);
    }
  };

  const openInviteModal = (student) => {
    if (myOpenMemberTeams.length === 0) {
      showToast("Buat atau ikuti tim yang masih membuka kuota terlebih dahulu untuk mengundang kandidat.", "warning");
      return;
    }
    const defaultTeam = myOpenMemberTeams[0];
    setInviteModalStudent(student);
    setInviteForm({
      team_id: String(defaultTeam.id),
      message: `Halo ${student.name}! Keahlian Anda sangat cocok untuk melengkapi kolaborasi lintas prodi di tim ${defaultTeam.team_name}. Yuk bergabung!`,
    });
  };

  const handleSendInvite = async (e) => {
    e.preventDefault();
    if (!inviteModalStudent) return;
    setSendingInvite(true);
    try {
      const res = await api.inviteToTeam({
        team_id: Number(inviteForm.team_id),
        invitee_id: inviteModalStudent.id,
        message: inviteForm.message,
      });
      showToast(res.message, "success");
      setInviteModalStudent(null);
      await onRefreshAll();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setSendingInvite(false);
    }
  };

  const openAchievementModal = (team) => {
    setAchievementModalTeam(team);
    setAchievementForm({
      competition_status: team.competition_status || "Proses Seleksi",
      achievement_title: team.achievement_title || "",
      achievement_level: team.achievement_level || team.competition_level || "Nasional",
      event_organizer: team.event_organizer || team.competition_organizer || "",
      event_start_date: team.event_start_date || "",
      event_end_date: team.event_end_date || "",
      advisor_name: team.advisor_name || "",
      mentor_nidn: team.mentor_nidn || "",
      certificate_url: team.certificate_url || "",
      assignment_letter_url: team.assignment_letter_url || "",
      documentation_photo_url: team.documentation_photo_url || "",
    });
  };

  const handleSaveAchievement = async (e) => {
    e.preventDefault();
    if (!achievementModalTeam) return;
    setSavingAchievement(true);
    try {
      const res = await api.updateTeamAchievement(achievementModalTeam.id, achievementForm);
      showToast(res.message, "success");
      setAchievementModalTeam(null);
      await onRefreshAll();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setSavingAchievement(false);
    }
  };

  const toggleArrItem = (field, value) => {
    setNewTeam((prev) => {
      const arr = prev[field] || [];
      return {
        ...prev,
        [field]: arr.includes(value) ? arr.filter((x) => x !== value) : [...arr, value],
      };
    });
  };

  const addCustomSkill = () => {
    const val = customSkill.trim();
    if (!val) return;
    if (!newTeam.needed_skills.includes(val)) {
      setNewTeam((prev) => ({ ...prev, needed_skills: [...prev.needed_skills, val] }));
    }
    setCustomSkill("");
  };

  const userSkillsLower = (user.skills || []).map((s) => s.toLowerCase());

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 sm:gap-4">
        <div>
          <h2 className="text-lg sm:text-2xl font-extrabold text-[#0F172A]">
            Team Matchmaking Lintas Program Studi
          </h2>
          <p className="hidden sm:block text-xs sm:text-sm text-slate-500 mt-0.5">
            Temukan rekan tim multidisiplin antar fakultas UTU dengan pencocokan skor keahlian otomatis.
          </p>
        </div>

        {user.role === "student" && (
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#0F172A] to-[#1E3A8A] hover:opacity-95 text-white font-bold text-sm shadow-sm flex items-center justify-center gap-2 shrink-0"
          >
            <Icon name="UserPlus" className="w-4 h-4 text-[#38BDF8]" />
            Buka Rekrutmen Tim
          </button>
        )}
      </div>

      {/* Sub-tabs (Horizontal scroll on mobile) */}
      <div className="flex items-center gap-1.5 sm:gap-2 p-1.5 bg-white border border-slate-200 rounded-2xl w-full sm:w-fit overflow-x-auto scrollbar-none">
        <button
          type="button"
          onClick={() => setTab("openings")}
          className={`whitespace-nowrap px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all shrink-0 ${
            tab === "openings"
              ? "bg-[#0F172A] text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          Lowongan Tim ({teams.filter((t) => t.status === "open").length})
        </button>

        {user.role === "student" && (
          <button
            type="button"
            onClick={() => setTab("my_teams")}
            className={`whitespace-nowrap px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 sm:gap-2 transition-all shrink-0 ${
              tab === "my_teams"
                ? "bg-[#0F172A] text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <span>Tim &amp; Undangan</span>
            {totalPendingInbox > 0 && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#38BDF8] text-[#0F172A]">
                {totalPendingInbox}
              </span>
            )}
          </button>
        )}

        <button
          type="button"
          onClick={() => setTab("talents")}
          className={`whitespace-nowrap px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all shrink-0 ${
            tab === "talents"
              ? "bg-[#0F172A] text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          Talenta Open to Team
        </button>
      </div>

      {/* TAB 1: OPENINGS */}
      {tab === "openings" && (
        <div className="space-y-4">
          <div className="glass-card rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Icon name="Search" className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari lowongan tim, keahlian (Web Developer, Penulis KTI...), atau prodi..."
                className="w-full pl-10 pr-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
              />
            </div>
            {user.role === "student" && (
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#1E3A8A] cursor-pointer px-2">
                <input
                  type="checkbox"
                  checked={sortByMatch}
                  onChange={(e) => setSortByMatch(e.target.checked)}
                  className="rounded accent-[#1E3A8A]"
                />
                Urutkan Match Score % Tertinggi
              </label>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {filteredOpenings.map((team) => {
              const match = team.viewer_match;
              const uStyle = getUrgencyStyle(team.competition_countdown?.urgency);
              const isFull = team.status === "full" || team.current_members_count >= team.max_members;

              return (
                <div
                  key={team.id}
                  className="glass-card rounded-2xl sm:rounded-3xl p-4 sm:p-6 flex flex-col justify-between hover:border-[#38BDF8] transition-all"
                >
                  <div className="space-y-2.5 sm:space-y-3.5">
                    {/* Top Row: Badges + Match Score */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2.5 py-0.5 rounded-lg bg-[#1E3A8A]/10 text-[#1E3A8A] text-[11px] font-bold">
                          {team.competition_category}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold ${
                            isFull
                              ? "bg-slate-200 text-slate-700"
                              : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          }`}
                        >
                          {isFull ? "Kuota Penuh" : `Rekrutmen Terbuka (${team.current_members_count}/${team.max_members})`}
                        </span>
                        {team.is_cross_prodi_team && (
                          <span className="px-2.5 py-0.5 rounded-lg bg-sky-50 text-[#0369A1] text-[11px] font-bold border border-sky-200">
                            Lintas Prodi
                          </span>
                        )}
                      </div>

                      {match && (
                        <div className="text-right shrink-0">
                          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-gradient-to-r from-[#0F172A] to-[#1E3A8A] text-[#38BDF8] text-xs font-extrabold shadow-sm">
                            <Icon name="Sparkles" className="w-3 h-3" />
                            {match.match_score}% Cocok
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Team Name & Title */}
                    <div>
                      <p className="text-xs font-bold text-[#0284C7] uppercase tracking-wider truncate">
                        Tim {team.team_name} • {team.competition_title}
                      </p>
                      <h3 className="text-sm sm:text-base font-extrabold text-[#0F172A] mt-1 leading-snug line-clamp-2">
                        {team.title}
                      </h3>
                    </div>

                    {/* Needed Skills (Max 3 on Card; full list in Detail Tim) */}
                    <div>
                      <div className="flex flex-wrap gap-1.5">
                        {team.needed_skills.map((sk, skIdx) => {
                          const isHit = userSkillsLower.some(
                            (us) => us.includes(sk.toLowerCase()) || sk.toLowerCase().includes(us)
                          );
                          return (
                            <span
                              key={sk}
                              className={`${skIdx >= 3 ? "hidden" : "inline-flex"} px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                                isHit
                                  ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                                  : "bg-white text-slate-700 border-slate-200"
                              }`}
                            >
                              {isHit ? `✓ ${sk}` : sk}
                            </span>
                          );
                        })}
                        {team.needed_skills.length > 3 && (
                          <span className="px-2 py-1 rounded-lg text-[11px] font-bold bg-slate-100 text-slate-600">
                            +{team.needed_skills.length - 3} skill
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Compact Members Summary */}
                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] text-slate-600 font-medium">
                      <span>
                        Anggota: <strong className="text-[#0F172A]">{team.current_members_count}/{team.max_members}</strong>
                      </span>
                      <span className="text-[#0284C7] font-semibold">
                        {team.distinct_programs.length} Program Studi
                      </span>
                    </div>
                  </div>

                  {/* Footer CTA */}
                  <div className="mt-4 pt-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${uStyle.badge}`}
                    >
                      <Icon name={uStyle.icon} className="w-3 h-3" />
                      Deadline: {team.competition_countdown?.label}
                    </span>

                    <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
                      <button
                        type="button"
                        onClick={() => setDetailTeamModal(team)}
                        className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0F172A] text-xs font-bold flex items-center gap-1.5"
                      >
                        <Icon name="Info" className="w-3.5 h-3.5 text-[#0284C7]" />
                        Detail Tim
                      </button>

                      {user.role === "student" && (
                        <>
                        {(team.is_leader || team.is_member) && (
                          <button
                            type="button"
                            onClick={() => onOpenTeamChat(team.id)}
                            className="px-3 py-1.5 rounded-xl bg-sky-50 border border-sky-200 text-[#0369A1] text-xs font-bold hover:bg-sky-100 flex items-center gap-1.5"
                          >
                            <Icon name="MessageSquare" className="w-3.5 h-3.5" />
                            Buka Ruang Diskusi Tim
                          </button>
                        )}
                        {team.is_leader ? (
                          <button
                            type="button"
                            onClick={() => setTab("my_teams")}
                            className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold hover:bg-amber-100"
                          >
                            Kelola Pelamar ({team.pending_applications_count})
                          </button>
                        ) : team.is_member ? (
                          <span className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-bold">
                            Sudah Bergabung
                          </span>
                        ) : team.viewer_application ? (
                          <span
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                              team.viewer_application.status === "accepted"
                                ? "bg-emerald-50 text-emerald-700"
                                : team.viewer_application.status === "rejected"
                                ? "bg-rose-50 text-rose-700"
                                : "bg-amber-50 text-amber-800"
                            }`}
                          >
                            {team.viewer_application.status === "pending"
                              ? "Lamaran Menunggu Respon"
                              : team.viewer_application.status === "accepted"
                              ? "Lamaran Diterima"
                              : "Lamaran Ditolak"}
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={isFull}
                            onClick={() => onOpenApplyModal(team)}
                            className="px-4 py-2 rounded-xl bg-[#1E3A8A] hover:bg-[#0F172A] text-white text-xs font-bold shadow-sm transition-colors disabled:opacity-40"
                          >
                            Ajukan Gabung Tim
                          </button>
                        )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: MY TEAMS, INVITATIONS & INCOMING APPLICATIONS */}
      {tab === "my_teams" && user.role === "student" && (
        <div className="space-y-6">
          {/* Undangan Masuk (Direct Invitations) */}
          <div className="glass-card rounded-3xl p-5 sm:p-6 space-y-3 border-2 border-sky-200/80">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-[#0F172A] flex items-center gap-2">
                <Icon name="Mail" className="w-4 h-4 text-[#0284C7]" />
                Undangan Masuk Kolaborasi Tim ({pendingInvitations.length} Menunggu)
              </h3>
            </div>
            {receivedInvitations.length === 0 ? (
              <p className="text-xs text-slate-500">
                Belum ada undangan bergabung dari tim lain.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {receivedInvitations.map((inv) => (
                  <div
                    key={inv.id}
                    className="p-4 rounded-2xl border border-slate-200 bg-white space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="px-2 py-0.5 rounded bg-sky-50 text-[#0369A1] text-[10px] font-bold">
                          {inv.competition_category} • {inv.current_members_count}/{inv.max_members} Anggota
                        </span>
                        <h4 className="text-sm font-extrabold text-[#0F172A] mt-1">
                          Undangan Tim {inv.team_name}
                        </h4>
                        <p className="text-[11px] text-slate-500">{inv.competition_title}</p>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                          inv.status === "accepted"
                            ? "bg-emerald-100 text-emerald-800"
                            : inv.status === "rejected"
                            ? "bg-rose-100 text-rose-700"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {inv.status === "pending"
                          ? "Menunggu"
                          : inv.status === "accepted"
                          ? "Diterima"
                          : "Ditolak"}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 bg-slate-50 p-2.5 rounded-xl border border-slate-100 italic">
                      "{inv.message}"
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Diundang oleh{" "}
                      <span className="font-bold text-[#0F172A]">{inv.inviter_name}</span> (
                      {inv.inviter_program})
                    </p>

                    {inv.status === "pending" && (
                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          disabled={processingInvId === inv.id}
                          onClick={() => handleRespondInvitation(inv.id, "rejected")}
                          className="px-3 py-1.5 rounded-xl border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-bold"
                        >
                          Tolak Undangan
                        </button>
                        <button
                          type="button"
                          disabled={processingInvId === inv.id}
                          onClick={() => handleRespondInvitation(inv.id, "accepted")}
                          className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                        >
                          Terima Undangan
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Teams I Lead */}
          <div className="space-y-4">
            <h3 className="text-base font-extrabold text-[#0F172A] flex items-center gap-2">
              <Icon name="Crown" className="w-4 h-4 text-amber-500" />
              Tim yang Anda Pimpin ({myLeaderTeams.length})
            </h3>

            {myLeaderTeams.length === 0 ? (
              <div className="glass-card rounded-3xl p-8 text-center space-y-3">
                <p className="text-sm text-slate-600">
                  Anda belum membuka lowongan rekrutmen tim sebagai ketua.
                </p>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(true)}
                  className="px-4 py-2 rounded-xl bg-[#1E3A8A] text-white text-xs font-bold"
                >
                  + Buka Rekrutmen Tim Pertama
                </button>
              </div>
            ) : (
              myLeaderTeams.map((team) => (
                <div key={team.id} className="glass-card rounded-3xl p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <span className="text-xs font-bold text-[#0284C7]">
                        {team.team_name} • {team.competition_title}
                      </span>
                      <h4 className="text-lg font-extrabold text-[#0F172A] mt-0.5">{team.title}</h4>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-3 py-1 rounded-full bg-slate-100 text-[#0F172A] text-xs font-bold">
                        Anggota: {team.current_members_count} / {team.max_members}
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenTeamChat(team.id)}
                        className="px-3 py-1.5 rounded-xl bg-sky-50 border border-sky-200 text-[#0369A1] text-xs font-bold hover:bg-sky-100 flex items-center gap-1.5"
                      >
                        <Icon name="MessageSquare" className="w-3.5 h-3.5" />
                        Buka Ruang Diskusi Tim
                      </button>
                      <button
                        type="button"
                        onClick={() => openAchievementModal(team)}
                        className="px-3 py-1.5 rounded-xl bg-[#1E3A8A] hover:bg-[#0F172A] text-white text-xs font-bold flex items-center gap-1.5"
                      >
                        <Icon name="Award" className="w-3.5 h-3.5 text-[#38BDF8]" />
                        Update Capaian &amp; Sertifikat
                      </button>
                      {!team.is_finalized ? (
                        <button
                          type="button"
                          onClick={async () => {
                            if (confirm(`Finalisasi pendaftaran tim "${team.team_name}" untuk perlombaan ini? Tim akan tercatat resmi di Admin Akademik & Kemahasiswaan UTU.`)) {
                              try {
                                await api.finalizeTeam(team.id);
                                showToast("Pendaftaran tim berhasil difinalisasi!", "success");
                                await onRefreshAll();
                              } catch (err) {
                                showToast(err.message, "error");
                              }
                            }
                          }}
                          className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
                        >
                          <Icon name="CheckCircle2" className="w-3.5 h-3.5" />
                          Finalisasi Pendaftaran Tim
                        </button>
                      ) : (
                        <span className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-300 text-xs font-bold flex items-center gap-1.5">
                          <Icon name="CheckCheck" className="w-3.5 h-3.5 text-emerald-600" />
                          Pendaftar Terfinalisasi
                        </span>
                      )}
                    </div>
                  </div>

                  {/* SIMKATMAWA Status Strip */}
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#0F172A] text-[#38BDF8] font-bold text-[11px]">
                        Status Lomba: {team.competition_status || "Proses Seleksi"}
                      </span>
                      {team.simkatmawa_status === "verified" ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-[11px] inline-flex items-center gap-1">
                          <Icon name="CheckCircle2" className="w-3.5 h-3.5" />
                          Tervalidasi SIMKATMAWA
                        </span>
                      ) : team.simkatmawa_status === "needs_revision" ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200 font-bold text-[11px] inline-flex items-center gap-1">
                          <Icon name="AlertTriangle" className="w-3.5 h-3.5" />
                          Perlu Revisi Berkas
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 font-bold text-[11px] inline-flex items-center gap-1">
                          <Icon name="Clock" className="w-3.5 h-3.5" />
                          Menunggu Verifikasi Admin
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-600 font-semibold text-[11px]">
                        Berkas: {team.docs_complete_count || 0}/3 Lengkap
                      </span>
                    </div>

                    {team.achievement_title ? (
                      <p className="text-emerald-700 font-bold bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200 inline-block">
                        🏆 {team.achievement_title} ({team.achievement_level || team.competition_level}) {team.advisor_name ? `— Pembimbing: ${team.advisor_name}${team.mentor_nidn ? ` (NIDN: ${team.mentor_nidn})` : ""}` : ""}
                      </p>
                    ) : team.advisor_name ? (
                      <p className="text-slate-600">
                        Dosen Pembimbing: <strong className="text-[#0F172A]">{team.advisor_name}</strong>
                        {team.mentor_nidn ? ` (NIDN: ${team.mentor_nidn})` : ""}
                      </p>
                    ) : null}

                    {team.simkatmawa_status === "needs_revision" && team.biro_notes && (
                      <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
                        <strong>Catatan Revisi Admin:</strong> {team.biro_notes}
                      </div>
                    )}

                    {(team.certificate_url || team.assignment_letter_url || team.documentation_photo_url) && (
                      <div className="flex flex-wrap items-center gap-3 pt-0.5">
                        {team.certificate_url && (
                          <a href={team.certificate_url} target="_blank" rel="noreferrer" className="text-[#0284C7] font-bold hover:underline">
                            Sertifikat ↗
                          </a>
                        )}
                        {team.assignment_letter_url && (
                          <a href={team.assignment_letter_url} target="_blank" rel="noreferrer" className="text-[#0284C7] font-bold hover:underline">
                            Surat Tugas ↗
                          </a>
                        )}
                        {team.documentation_photo_url && (
                          <a href={team.documentation_photo_url} target="_blank" rel="noreferrer" className="text-[#0284C7] font-bold hover:underline">
                            Foto Dokumentasi ↗
                          </a>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Incoming Applicants List */}
                  <div className="pt-3 border-t border-slate-200/80 space-y-3">
                    <h5 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Daftar Pelamar Masuk ({team.applications.length})
                    </h5>

                    {team.applications.length === 0 ? (
                      <p className="text-xs text-slate-500 italic">
                        Belum ada pelamar masuk. Cek tab "Talenta Open to Team" untuk melihat kandidat yang cocok!
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                        {team.applications.map((app) => (
                          <div
                            key={app.id}
                            className="p-4 rounded-2xl border border-slate-200 bg-white space-y-2.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2.5">
                                <div
                                  className="w-9 h-9 rounded-xl text-white text-xs font-bold flex items-center justify-center shrink-0"
                                  style={{ backgroundColor: app.applicant_avatar_color }}
                                >
                                  {getInitials(app.applicant_name)}
                                </div>
                                <div>
                                  <p className="text-sm font-bold text-[#0F172A]">
                                    {app.applicant_name}
                                  </p>
                                  <p className="text-[11px] text-[#0284C7] font-semibold">
                                    {app.applicant_program} • {app.applicant_faculty}
                                  </p>
                                </div>
                              </div>
                              <span className="px-2.5 py-0.5 rounded-full bg-[#0F172A] text-[#38BDF8] text-[11px] font-extrabold">
                                {app.match_info?.match_score || 0}% Cocok
                              </span>
                            </div>

                            <div className="text-xs text-slate-600 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                              <span className="font-bold text-[#0F172A]">Peran diajukan: </span>
                              {app.proposed_role}
                              <p className="mt-1 italic">"{app.message}"</p>
                            </div>

                            <div className="flex flex-wrap gap-1">
                              {app.applicant_skills.map((s) => (
                                <span
                                  key={s}
                                  className="px-2 py-0.5 rounded-md bg-sky-50 text-[#0369A1] text-[10px] font-semibold"
                                >
                                  {s}
                                </span>
                              ))}
                            </div>

                            <div className="pt-2 flex items-center justify-end gap-2">
                              {app.status === "pending" ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={processingAppId === app.id}
                                    onClick={() => handleRespondApp(app.id, "rejected")}
                                    className="px-3 py-1.5 rounded-xl border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-bold transition-colors"
                                  >
                                    Tolak
                                  </button>
                                  <button
                                    type="button"
                                    disabled={processingAppId === app.id}
                                    onClick={() => handleRespondApp(app.id, "accepted")}
                                    className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
                                  >
                                    Terima Anggota
                                  </button>
                                </>
                              ) : (
                                <span
                                  className={`px-3 py-1 rounded-full text-xs font-bold ${
                                    app.status === "accepted"
                                      ? "bg-emerald-100 text-emerald-800"
                                      : "bg-rose-100 text-rose-800"
                                  }`}
                                >
                                  {app.status === "accepted" ? "✓ Diterima di Tim" : "✕ Ditolak"}
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Teams I Joined or Applied */}
          {(myMemberTeams.length > 0 || myAppliedTeams.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="glass-card rounded-3xl p-5 space-y-3">
                <h4 className="text-sm font-extrabold text-[#0F172A]">Tim yang Anda Ikuti</h4>
                {myMemberTeams.map((t) => (
                  <div
                    key={t.id}
                    className="p-3 rounded-2xl bg-white border border-slate-200 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#0284C7]">{t.competition_category}</p>
                      <p className="text-sm font-bold text-[#0F172A] truncate">{t.team_name}</p>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        {t.distinct_programs.join(" • ")}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenTeamChat(t.id)}
                      className="px-3 py-1.5 rounded-xl bg-sky-50 border border-sky-200 text-[#0369A1] text-xs font-bold hover:bg-sky-100 shrink-0 flex items-center gap-1"
                    >
                      <Icon name="MessageSquare" className="w-3.5 h-3.5" />
                      Diskusi Tim
                    </button>
                  </div>
                ))}
              </div>

              <div className="glass-card rounded-3xl p-5 space-y-3">
                <h4 className="text-sm font-extrabold text-[#0F172A]">Status Lamaran Saya</h4>
                {myAppliedTeams.length === 0 ? (
                  <p className="text-xs text-slate-500">Belum ada lamaran aktif ke tim lain.</p>
                ) : (
                  myAppliedTeams.map((t) => (
                    <div
                      key={t.id}
                      className="p-3 rounded-2xl bg-white border border-slate-200 flex items-center justify-between gap-2"
                    >
                      <div>
                        <p className="text-sm font-bold text-[#0F172A]">{t.team_name}</p>
                        <p className="text-xs text-slate-500">{t.viewer_application.proposed_role}</p>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                          t.viewer_application.status === "accepted"
                            ? "bg-emerald-100 text-emerald-800"
                            : t.viewer_application.status === "rejected"
                            ? "bg-rose-100 text-rose-700"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {t.viewer_application.status === "pending"
                          ? "Menunggu"
                          : t.viewer_application.status === "accepted"
                          ? "Diterima"
                          : "Ditolak"}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: TALENTS OPEN TO TEAM */}
      {tab === "talents" && (
        <div className="space-y-4">
          <div className="glass-card rounded-2xl p-4 grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                Hitung Match Score Terhadap Tim:
              </label>
              <select
                value={selectedTeamForMatch}
                onChange={(e) => setSelectedTeamForMatch(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
              >
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.team_name} ({t.competition_category})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">Filter Fakultas UTU:</label>
              <select
                value={facultyFilter}
                onChange={(e) => setFacultyFilter(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
              >
                <option value="Semua">Semua Fakultas UTU</option>
                {Object.keys(FACULTIES).map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">Cari Keahlian / Nama:</label>
              <input
                type="text"
                value={talentSearch}
                onChange={(e) => setTalentSearch(e.target.value)}
                placeholder="cth: Video Editing, Data Science..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {talents.map((st) => {
              const M = window.UTU.motion || { div: "div" };
              return (
              <M.div
                key={st.id}
                whileHover={{ y: -4 }}
                transition={{ duration: 0.2 }}
                className="glass-card rounded-3xl overflow-hidden flex flex-col justify-between hover:border-[#38BDF8] hover:shadow-lg transition-colors"
              >
                <div className="h-1.5 w-full bg-gradient-to-r from-[#0F172A] via-[#1E3A8A] to-[#0284C7]" />
                <div className="p-5 flex-1 flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-11 h-11 rounded-2xl text-white font-bold text-sm flex items-center justify-center shrink-0 ring-2 ring-sky-100 shadow-sm"
                        style={{ backgroundColor: st.avatar_color }}
                      >
                        {getInitials(st.name)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h4 className="text-sm font-extrabold text-[#0F172A] truncate">{st.name}</h4>
                          {st.is_utu_verified && <VerifiedBadge compact={true} />}
                        </div>
                        <p className="text-xs font-semibold text-[#0284C7] truncate">
                          {st.study_program} • Sem {st.semester}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">{st.faculty}</p>
                      </div>
                    </div>

                    {st.match_info && (
                      <span className="px-2.5 py-1 rounded-full bg-[#0F172A] text-[#38BDF8] text-[11px] font-extrabold shrink-0">
                        {st.match_info.match_score}% Cocok
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">{st.bio}</p>

                  <div className="flex flex-wrap gap-1.5">
                    {st.skills.slice(0, 3).map((sk) => {
                      const hit = st.match_info?.matched_skills?.includes(sk);
                      return (
                        <span
                          key={sk}
                          className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold border ${
                            hit
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-slate-50 text-slate-700 border-slate-200"
                          }`}
                        >
                          {hit ? `✓ ${sk}` : sk}
                        </span>
                      );
                    })}
                    {st.skills.length > 3 && (
                      <span className="px-2 py-0.5 rounded-lg text-[11px] font-bold bg-slate-100 text-slate-600">
                        +{st.skills.length - 3}
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      Open to Team
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedStudentModal(st)}
                      className="text-xs font-bold text-[#0284C7] hover:underline"
                    >
                      Lihat Portofolio
                    </button>
                  </div>

                  {st.id !== user.id && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenDirectChat(st.id)}
                        className="flex-1 py-2 px-2.5 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-[#0369A1] text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Icon name="MessageCircle" className="w-3.5 h-3.5" />
                        Chat
                      </button>
                      {user.role === "student" && (
                        <button
                          type="button"
                          onClick={() => openInviteModal(st)}
                          className="flex-1 py-2 px-2.5 rounded-xl bg-[#1E3A8A] hover:bg-[#0F172A] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Icon name="UserPlus" className="w-3.5 h-3.5 text-[#38BDF8]" />
                          Undang Tim
                        </button>
                      )}
                    </div>
                  )}
                </div>
                </div>
              </M.div>
              );
            })}
          </div>
        </div>
      )}

      {/* Modal: Create Team Post */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <form
            onSubmit={handleCreateTeam}
            data-lenis-prevent
            className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto custom-scroll p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-extrabold text-[#0F172A]">Buka Rekrutmen Tim Lintas Prodi</h3>
                <p className="text-xs text-slate-500">
                  Sistem akan otomatis merekomendasikan mahasiswa UTU yang cocok dengan kebutuhan Anda.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-500"
              >
                <Icon name="X" className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Pilih Lomba Target *</label>
                <select
                  required
                  value={newTeam.competition_id}
                  onChange={(e) => setNewTeam({ ...newTeam, competition_id: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
                >
                  {competitions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Tim *</label>
                <input
                  type="text"
                  required
                  value={newTeam.team_name}
                  onChange={(e) => setNewTeam({ ...newTeam, team_name: e.target.value })}
                  placeholder="cth: Teuku Umar AgriTech"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Judul Postingan Rekrutmen *</label>
              <input
                type="text"
                required
                value={newTeam.title}
                onChange={(e) => setNewTeam({ ...newTeam, title: e.target.value })}
                placeholder="cth: Dicari UI/UX & Business Analyst untuk PKM-KC Smart Farming"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Kuota Total Anggota</label>
                <select
                  value={newTeam.max_members}
                  onChange={(e) => setNewTeam({ ...newTeam, max_members: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                >
                  {[2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n}>
                      {n} Mahasiswa
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Peran Anda di Tim</label>
                <input
                  type="text"
                  value={newTeam.leader_role}
                  onChange={(e) => setNewTeam({ ...newTeam, leader_role: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Keahlian yang Dibutuhkan (Needed Skills)
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {SKILL_SUGGESTIONS.slice(0, 14).map((sk) => {
                  const active = newTeam.needed_skills.includes(sk);
                  return (
                    <button
                      key={sk}
                      type="button"
                      onClick={() => toggleArrItem("needed_skills", sk)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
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
              <div className="flex gap-2">
                <input
                  type="text"
                  value={customSkill}
                  onChange={(e) => setCustomSkill(e.target.value)}
                  placeholder="Tambah keahlian lain..."
                  className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                />
                <button
                  type="button"
                  onClick={addCustomSkill}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-[#0F172A]"
                >
                  + Tambah
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Target Fakultas Kolaborasi (Opsional)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {Object.keys(FACULTIES).map((fac) => {
                  const active = newTeam.target_faculties.includes(fac);
                  return (
                    <button
                      key={fac}
                      type="button"
                      onClick={() => toggleArrItem("target_faculties", fac)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                        active
                          ? "bg-sky-50 text-[#0369A1] border-[#38BDF8]"
                          : "bg-white text-slate-600 border-slate-200"
                      }`}
                    >
                      {fac}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Rencana Karya &amp; Deskripsi *</label>
              <textarea
                rows={3}
                required
                value={newTeam.description}
                onChange={(e) => setNewTeam({ ...newTeam, description: e.target.value })}
                placeholder="Jelaskan ide proyek Anda dan kontribusi apa yang diharapkan dari anggota baru..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={creating}
                className="px-5 py-2 rounded-xl bg-[#1E3A8A] hover:bg-[#0F172A] text-white text-xs font-bold"
              >
                {creating ? "Menerbitkan..." : "Terbitkan Lowongan Tim"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Student Portfolio Viewer */}
      {selectedStudentModal && (() => {
        const M = window.UTU.motion || { div: "div" };
        const stu = selectedStudentModal;
        return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-sm">
          <M.div
            data-lenis-prevent
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            className="bg-white rounded-3xl max-w-lg w-full max-h-[88vh] overflow-y-auto custom-scroll shadow-2xl overflow-hidden"
          >
            {/* Header Banner */}
            <div className="bg-[#090E1A] px-6 py-5 text-white flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className="w-14 h-14 rounded-2xl text-white font-extrabold text-lg flex items-center justify-center shrink-0 ring-2 ring-white/20 shadow-md"
                  style={{ backgroundColor: stu.avatar_color }}
                >
                  {getInitials(stu.name)}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h3 className="text-base sm:text-lg font-extrabold text-white truncate">
                      {stu.name}
                    </h3>
                    {stu.is_utu_verified && <VerifiedBadge compact={true} />}
                  </div>
                  <p className="text-xs font-semibold text-sky-300 truncate mt-0.5">
                    NIM {stu.nim} • {stu.study_program}
                  </p>
                  <p className="text-[11px] text-slate-400 truncate">
                    {stu.faculty} • Semester {stu.semester}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStudentModal(null)}
                className="p-2 rounded-xl hover:bg-white/10 text-slate-300 shrink-0"
              >
                <Icon name="X" className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-4">
              {/* Status & Match Score */}
              <div className="flex flex-wrap items-center gap-2">
                {stu.open_to_team && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-700">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    Open to Team
                  </span>
                )}
                {stu.match_info && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#090E1A] text-amber-300 text-[11px] font-extrabold">
                    {stu.match_info.match_score}% Cocok dengan Tim Anda
                  </span>
                )}
              </div>

              {stu.bio && (
                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">{stu.bio}</p>
              )}

              <div>
                <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                  Keahlian
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(stu.skills || []).map((s) => {
                    const hit = stu.match_info?.matched_skills?.includes(s);
                    return (
                      <span
                        key={s}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                          hit
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-sky-50 text-[#0369A1] border-sky-200/70"
                        }`}
                      >
                        {hit ? `✓ ${s}` : s}
                      </span>
                    );
                  })}
                </div>
              </div>

              {stu.competition_interests?.length > 0 && (
                <div>
                  <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                    Minat Bidang Lomba
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {stu.competition_interests.map((ci) => (
                      <span
                        key={ci}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold"
                      >
                        {ci}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {stu.projects?.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    Portofolio Proyek
                  </p>
                  {stu.projects.map((p, i) => (
                    <div key={i} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-bold text-[#0F172A]">
                          {p.title} {p.year ? `(${p.year})` : ""}
                        </p>
                        {p.link && (
                          <a
                            href={p.link}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[11px] font-bold text-[#0284C7] hover:underline shrink-0"
                          >
                            Buka ↗
                          </a>
                        )}
                      </div>
                      <p className="text-xs text-[#0284C7] font-semibold">{p.role}</p>
                      <p className="text-xs text-slate-600 leading-relaxed">{p.description}</p>
                    </div>
                  ))}
                </div>
              )}

              {(stu.portfolio_links?.github || stu.portfolio_links?.linkedin || stu.portfolio_links?.website) && (
                <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100 text-xs">
                  {stu.portfolio_links.github && (
                    <a
                      href={stu.portfolio_links.github}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 text-white font-semibold hover:bg-slate-800"
                    >
                      <Icon name="ExternalLink" className="w-3.5 h-3.5" />
                      GitHub
                    </a>
                  )}
                  {stu.portfolio_links.linkedin && (
                    <a
                      href={stu.portfolio_links.linkedin}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0284C7] text-white font-semibold hover:bg-sky-700"
                    >
                      <Icon name="ExternalLink" className="w-3.5 h-3.5" />
                      LinkedIn
                    </a>
                  )}
                  {stu.portfolio_links.website && (
                    <a
                      href={stu.portfolio_links.website}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 text-[#0F172A] border border-slate-200 font-semibold hover:bg-slate-200"
                    >
                      <Icon name="Globe" className="w-3.5 h-3.5" />
                      Website
                    </a>
                  )}
                </div>
              )}

              {stu.id !== user.id && (
                <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedStudentModal(null);
                      onOpenDirectChat(stu.id);
                    }}
                    className="flex-1 py-2.5 px-3 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-[#0369A1] text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <Icon name="MessageCircle" className="w-4 h-4" />
                    Kirim Pesan / Chat
                  </button>
                  {user.role === "student" && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedStudentModal(null);
                        openInviteModal(stu);
                      }}
                      className="flex-1 py-2.5 px-3 rounded-xl bg-[#1E3A8A] hover:bg-[#0F172A] text-white text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <Icon name="UserPlus" className="w-4 h-4 text-[#38BDF8]" />
                      Undang ke Tim
                    </button>
                  )}
                </div>
              )}
            </div>
          </M.div>
        </div>
        );
      })()}

      {/* Modal: Direct Invite Candidate to Team */}
      {inviteModalStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <form
            onSubmit={handleSendInvite}
            data-lenis-prevent
            className="bg-white rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="px-2.5 py-0.5 rounded-full bg-sky-50 text-[#0369A1] text-[11px] font-bold">
                  Undang Kolaborasi Lintas Prodi
                </span>
                <h3 className="text-lg font-extrabold text-[#0F172A] mt-1">
                  Undang {inviteModalStudent.name}
                </h3>
                <p className="text-xs text-slate-500">
                  {inviteModalStudent.study_program} • {inviteModalStudent.faculty}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInviteModalStudent(null)}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-500"
              >
                <Icon name="X" className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Pilih Tim Anda yang Membuka Rekrutmen *
              </label>
              <select
                required
                value={inviteForm.team_id}
                onChange={(e) => setInviteForm({ ...inviteForm, team_id: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
              >
                {myOpenMemberTeams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.team_name} ({t.current_members_count}/{t.max_members} Anggota — {t.competition_category})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Pesan Undangan Personal *
              </label>
              <textarea
                rows={3}
                required
                value={inviteForm.message}
                onChange={(e) => setInviteForm({ ...inviteForm, message: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setInviteModalStudent(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={sendingInvite}
                className="px-5 py-2 rounded-xl bg-[#1E3A8A] hover:bg-[#0F172A] text-white text-xs font-bold disabled:opacity-60"
              >
                {sendingInvite ? "Mengirim..." : "Kirim Undangan Tim"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Update Capaian Prestasi & Sertifikat (SIMKATMAWA) */}
      {achievementModalTeam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <form
            onSubmit={handleSaveAchievement}
            data-lenis-prevent
            className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-bold">
                  Instrumen Pelaporan SIMKATMAWA UTU
                </span>
                <h3 className="text-lg font-extrabold text-[#0F172A] mt-1">
                  Update Capaian &amp; 3 Berkas Bukti — {achievementModalTeam.team_name}
                </h3>
                <p className="text-xs text-slate-500">{achievementModalTeam.competition_title}</p>
              </div>
              <button
                type="button"
                onClick={() => setAchievementModalTeam(null)}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-500"
              >
                <Icon name="X" className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Status Partisipasi Lomba *
                </label>
                <select
                  value={achievementForm.competition_status}
                  onChange={(e) =>
                    setAchievementForm({ ...achievementForm, competition_status: e.target.value })
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold"
                >
                  {TEAM_COMPETITION_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tingkat Prestasi / Lomba *
                </label>
                <select
                  value={achievementForm.achievement_level}
                  onChange={(e) =>
                    setAchievementForm({ ...achievementForm, achievement_level: e.target.value })
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold"
                >
                  {["Internasional", "Nasional", "Regional", "Provinsi"].map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Instansi Penyelenggara Lomba
                </label>
                <input
                  type="text"
                  value={achievementForm.event_organizer}
                  onChange={(e) =>
                    setAchievementForm({ ...achievementForm, event_organizer: e.target.value })
                  }
                  placeholder="cth: BPTI Kemendikbudristek / LLDIKTI XIII"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Judul Capaian Prestasi / Juara
                </label>
                <input
                  type="text"
                  value={achievementForm.achievement_title}
                  onChange={(e) =>
                    setAchievementForm({ ...achievementForm, achievement_title: e.target.value })
                  }
                  placeholder="cth: Juara 1 / Juara 2 / Finalis Nasional"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tanggal Mulai Kegiatan
                </label>
                <input
                  type="date"
                  value={achievementForm.event_start_date}
                  onChange={(e) =>
                    setAchievementForm({ ...achievementForm, event_start_date: e.target.value })
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tanggal Selesai Kegiatan
                </label>
                <input
                  type="date"
                  value={achievementForm.event_end_date}
                  onChange={(e) =>
                    setAchievementForm({ ...achievementForm, event_end_date: e.target.value })
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Dosen Pembimbing UTU
                </label>
                <input
                  type="text"
                  value={achievementForm.advisor_name}
                  onChange={(e) =>
                    setAchievementForm({ ...achievementForm, advisor_name: e.target.value })
                  }
                  placeholder="cth: Akhyar, S.Kom., M.Cs."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  NIDN Dosen Pembimbing
                </label>
                <input
                  type="text"
                  value={achievementForm.mentor_nidn}
                  onChange={(e) =>
                    setAchievementForm({ ...achievementForm, mentor_nidn: e.target.value })
                  }
                  placeholder="cth: 0014088902"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            </div>

            {/* 3 Dokumen Bukti Wajib SIMKATMAWA */}
            <div className="space-y-3 pt-1">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#1E3A8A]">
                3 Dokumen Bukti Wajib SIMKATMAWA (Unggah Gambar/PDF Maks 2 MB atau Tempel URL)
              </p>
              {[
                {
                  key: "certificate_url",
                  label: "1. Sertifikat / Piagam / SK Juara",
                  doneLabel: "File sertifikat siap disimpan",
                  placeholder: "Atau tempel URL sertifikat: https://drive.google.com/...",
                },
                {
                  key: "assignment_letter_url",
                  label: "2. Surat Tugas / Delegasi Resmi (Kampus / Fakultas)",
                  doneLabel: "File surat tugas siap disimpan",
                  placeholder: "Atau tempel URL surat tugas: https://drive.google.com/...",
                },
                {
                  key: "documentation_photo_url",
                  label: "3. Foto Dokumentasi Kegiatan / Penyerahan Penghargaan",
                  doneLabel: "File foto dokumentasi siap disimpan",
                  placeholder: "Atau tempel URL foto dokumentasi: https://drive.google.com/...",
                },
              ].map((doc) => {
                const val = achievementForm[doc.key] || "";
                const isDataUrl = val.startsWith("data:");
                return (
                  <div key={doc.key} className="space-y-2 p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
                    <label className="block text-xs font-bold text-slate-700">{doc.label}</label>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-sky-50 text-[#0369A1] border border-sky-200 text-xs font-bold cursor-pointer shadow-sm transition-colors">
                        <Icon name="Upload" className="w-3.5 h-3.5" />
                        <span>Unggah Berkas (Maks 2 MB)</span>
                        <input
                          type="file"
                          accept="image/*,.pdf"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            try {
                              const dataUrl = await window.UTU.readAndCompressFile(file, 2);
                              setAchievementForm((prev) => ({ ...prev, [doc.key]: dataUrl }));
                              showToast(`Berkas "${file.name}" siap disimpan!`, "success");
                            } catch (err) {
                              showToast(err.message, "error");
                            }
                          }}
                        />
                      </label>
                      {isDataUrl && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
                          <Icon name="CheckCircle2" className="w-3.5 h-3.5" />
                          {doc.doneLabel}
                          <button
                            type="button"
                            onClick={() => setAchievementForm((prev) => ({ ...prev, [doc.key]: "" }))}
                            className="text-rose-600 hover:text-rose-800 ml-1"
                          >
                            ×
                          </button>
                        </span>
                      )}
                    </div>
                    <input
                      type="text"
                      value={isDataUrl ? "" : val}
                      disabled={isDataUrl}
                      onChange={(e) => setAchievementForm({ ...achievementForm, [doc.key]: e.target.value })}
                      placeholder={isDataUrl ? "Menggunakan file yang diunggah di atas" : doc.placeholder}
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm disabled:bg-slate-100 disabled:text-slate-500"
                    />
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAchievementModalTeam(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingAchievement}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-60"
              >
                {savingAchievement ? "Menyimpan..." : "Simpan Instrumen SIMKATMAWA"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Detail Tim Matchmaking Modal (Mobile & Quick Inspect) */}
      {detailTeamModal && (() => {
        const M = window.UTU.motion || { div: "div" };
        const dTeam = detailTeamModal;
        const dMatch = dTeam.viewer_match;
        const dFull = dTeam.status === "full" || dTeam.current_members_count >= dTeam.max_members;
        const dUrgency = getUrgencyStyle(dTeam.competition_countdown?.urgency || "safe");
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-sm">
            <M.div
              data-lenis-prevent
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
              className="bg-white rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto custom-scroll p-5 sm:p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2.5 py-0.5 rounded-lg bg-[#1E3A8A]/10 text-[#1E3A8A] text-[11px] font-bold">
                      {dTeam.competition_category}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold ${
                        dFull
                          ? "bg-slate-200 text-slate-700"
                          : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      }`}
                    >
                      {dFull ? "Kuota Penuh" : `Terbuka (${dTeam.current_members_count}/${dTeam.max_members})`}
                    </span>
                    {dMatch && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#0F172A] to-[#1E3A8A] text-[#38BDF8] text-[11px] font-extrabold">
                        <Icon name="Sparkles" className="w-3 h-3" />
                        {dMatch.match_score}% Cocok
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-bold text-[#0284C7] uppercase tracking-wider">
                    Tim {dTeam.team_name} • {dTeam.competition_title}
                  </p>
                  <h3 className="text-base font-extrabold text-[#0F172A] leading-snug">{dTeam.title}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailTeamModal(null)}
                  className="p-2 rounded-xl hover:bg-slate-100 text-slate-500 shrink-0"
                >
                  <Icon name="X" className="w-5 h-5" />
                </button>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">{dTeam.description}</p>

              {dMatch && dMatch.reasons?.length > 0 && (
                <div className="p-3 rounded-2xl bg-sky-50/70 border border-sky-200/80 space-y-1">
                  <p className="text-[11px] font-bold text-[#0369A1]">Alasan Kecocokan:</p>
                  <div className="flex flex-wrap gap-1.5">
                    {dMatch.reasons.map((r, i) => (
                      <span key={i} className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0369A1]">
                        <Icon name="CheckCircle2" className="w-3 h-3 text-[#0284C7]" />
                        {r}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                  Keahlian yang Dibutuhkan
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {dTeam.needed_skills.map((sk) => {
                    const isHit = userSkillsLower.some(
                      (us) => us.includes(sk.toLowerCase()) || sk.toLowerCase().includes(us)
                    );
                    return (
                      <span
                        key={sk}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                          isHit
                            ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                            : "bg-white text-slate-700 border-slate-200"
                        }`}
                      >
                        {isHit ? `✓ ${sk}` : sk}
                      </span>
                    );
                  })}
                </div>
              </div>

              {(dTeam.target_faculties.length > 0 || dTeam.target_programs.length > 0) && (
                <div className="text-xs text-slate-600 bg-slate-50 p-3 rounded-2xl border border-slate-200/80">
                  <span className="font-bold text-[#0F172A]">Target Lintas Prodi/Fakultas: </span>
                  {[...dTeam.target_programs, ...dTeam.target_faculties].join(", ")}
                </div>
              )}

              <div className="pt-2 border-t border-slate-100 space-y-2">
                <p className="text-[11px] font-bold text-slate-500">
                  Anggota Saat Ini ({dTeam.distinct_programs.length} Program Studi):
                </p>
                <div className="flex flex-wrap gap-2">
                  {dTeam.members.map((m) => (
                    <div
                      key={m.user_id}
                      className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200/80"
                    >
                      <span
                        className="w-5 h-5 rounded-md text-white text-[9px] font-bold flex items-center justify-center"
                        style={{ backgroundColor: m.avatar_color }}
                      >
                        {getInitials(m.name)}
                      </span>
                      <span className="text-[11px] font-semibold text-[#0F172A]">{m.name}</span>
                      <span className="text-[10px] text-[#0284C7] font-medium">({m.study_program})</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${dUrgency.badge}`}>
                  <Icon name={dUrgency.icon} className="w-3 h-3" />
                  Deadline: {dTeam.competition_countdown?.label}
                </span>

                {user.role === "student" && !dTeam.is_leader && !dTeam.is_member && !dTeam.viewer_application && (
                  <button
                    type="button"
                    disabled={dFull}
                    onClick={() => {
                      setDetailTeamModal(null);
                      onOpenApplyModal(dTeam);
                    }}
                    className="px-4 py-2 rounded-xl bg-[#1E3A8A] hover:bg-[#0F172A] text-white text-xs font-bold shadow-sm disabled:opacity-40"
                  >
                    Ajukan Gabung Tim
                  </button>
                )}
              </div>
            </M.div>
          </div>
        );
      })()}
    </div>
  );
};
