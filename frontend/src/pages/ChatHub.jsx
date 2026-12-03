window.UTU = window.UTU || {};

window.UTU.ChatHubPage = ({
  user,
  initialChatTarget,
  onClearChatTarget,
  onRefreshStats,
  showToast,
}) => {
  const { Icon, VerifiedBadge, getInitials, formatChatTime, api } = window.UTU;

  const [tab, setTab] = React.useState("team"); // 'team' | 'dm'
  const [conversations, setConversations] = React.useState({
    team_rooms: [],
    direct_threads: [],
    total_unread_dm: 0,
  });
  const [selectedTeamId, setSelectedTeamId] = React.useState(null);
  const [selectedPartnerId, setSelectedPartnerId] = React.useState(null);
  const [mobileShowingRoom, setMobileShowingRoom] = React.useState(false);

  const [teamMessages, setTeamMessages] = React.useState([]);
  const [dmMessages, setDmMessages] = React.useState([]);
  const [activePartner, setActivePartner] = React.useState(null);
  const [dmMeta, setDmMeta] = React.useState({
    shared_active_competition: false,
    shared_team_name: "",
    shared_competition_title: "",
  });
  const [activeTeamInfo, setActiveTeamInfo] = React.useState(null);

  const [draft, setDraft] = React.useState("");
  const [attachmentLabel, setAttachmentLabel] = React.useState("");
  const [showAttachmentInput, setShowAttachmentInput] = React.useState(false);
  const [sending, setSending] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState("");

  const messagesContainerRef = React.useRef(null);

  React.useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const loadConversations = React.useCallback(async () => {
    try {
      const data = await api.getChatConversations();
      setConversations(data);
      return data;
    } catch (err) {
      return null;
    }
  }, []);

  const loadActiveMessages = React.useCallback(async (currentTab, tId, pId) => {
    try {
      if (currentTab === "team" && tId) {
        const res = await api.getTeamMessages(tId);
        setActiveTeamInfo(res.team);
        setTeamMessages(res.messages || []);
      } else if (currentTab === "dm" && pId) {
        const res = await api.getDirectMessages(pId);
        setActivePartner(res.partner);
        setDmMeta({
          shared_active_competition: Boolean(res.shared_active_competition),
          shared_team_name: res.shared_team_name || "",
          shared_competition_title: res.shared_competition_title || "",
        });
        setDmMessages(res.messages || []);
      }
    } catch (err) {
      // Ignore transient polling errors
    }
  }, []);

  // Initial load + handle initialChatTarget
  React.useEffect(() => {
    const init = async () => {
      const conv = await loadConversations();
      if (initialChatTarget) {
        if (initialChatTarget.type === "dm" && initialChatTarget.userId) {
          setTab("dm");
          setSelectedPartnerId(initialChatTarget.userId);
          setMobileShowingRoom(true);
          await loadActiveMessages("dm", null, initialChatTarget.userId);
        } else if (initialChatTarget.type === "team" && initialChatTarget.teamId) {
          setTab("team");
          setSelectedTeamId(initialChatTarget.teamId);
          setMobileShowingRoom(true);
          await loadActiveMessages("team", initialChatTarget.teamId, null);
        }
        if (onClearChatTarget) onClearChatTarget();
        if (onRefreshStats) onRefreshStats();
      } else if (conv) {
        if (conv.team_rooms?.length > 0 && !selectedTeamId) {
          setSelectedTeamId(conv.team_rooms[0].team_id);
        }
        if (conv.direct_threads?.length > 0 && !selectedPartnerId) {
          setSelectedPartnerId(conv.direct_threads[0].user_id);
        }
      }
    };
    init();
  }, [initialChatTarget]);

  // Load messages whenever active selection changes
  React.useEffect(() => {
    if (tab === "team" && selectedTeamId) {
      loadActiveMessages("team", selectedTeamId, null);
    } else if (tab === "dm" && selectedPartnerId) {
      loadActiveMessages("dm", null, selectedPartnerId).then(() => {
        loadConversations();
        if (onRefreshStats) onRefreshStats();
      });
    }
  }, [tab, selectedTeamId, selectedPartnerId, loadActiveMessages, loadConversations]);

  // Auto-polling every 3 seconds when chat room is open (for real-time Laptop <-> HP sync)
  React.useEffect(() => {
    const timer = setInterval(async () => {
      await loadConversations();
      await loadActiveMessages(tab, selectedTeamId, selectedPartnerId);
      if (onRefreshStats) onRefreshStats();
    }, 3000);
    return () => clearInterval(timer);
  }, [tab, selectedTeamId, selectedPartnerId, loadConversations, loadActiveMessages]);

  React.useEffect(() => {
    const el = messagesContainerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [teamMessages.length, dmMessages.length, tab, selectedTeamId, selectedPartnerId]);

  const handleSelectTeam = (teamId) => {
    setSelectedTeamId(teamId);
    setMobileShowingRoom(true);
  };

  const handleSelectPartner = (userId) => {
    setSelectedPartnerId(userId);
    setMobileShowingRoom(true);
  };

  const handleSend = async (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;

    setSending(true);
    try {
      if (tab === "team") {
        if (!selectedTeamId) return;
        await api.sendTeamMessage({
          team_id: selectedTeamId,
          message: text,
          attachment_label: attachmentLabel.trim(),
        });
        setAttachmentLabel("");
        setShowAttachmentInput(false);
        await loadActiveMessages("team", selectedTeamId, null);
      } else {
        if (!selectedPartnerId) return;
        await api.sendDirectMessage({
          receiver_id: selectedPartnerId,
          message: text,
        });
        await loadActiveMessages("dm", null, selectedPartnerId);
      }
      setDraft("");
      await loadConversations();
      if (onRefreshStats) onRefreshStats();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setSending(false);
    }
  };

  const filteredTeams = (conversations.team_rooms || []).filter((r) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return `${r.team_name} ${r.competition_title} ${r.competition_category}`.toLowerCase().includes(q);
  });

  const filteredDms = (conversations.direct_threads || []).filter((d) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return `${d.name} ${d.study_program} ${d.faculty}`.toLowerCase().includes(q);
  });

  const currentMessages = tab === "team" ? teamMessages : dmMessages;
  const hasSelection = tab === "team" ? Boolean(selectedTeamId) : Boolean(selectedPartnerId);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-[#0F172A]">Ruang Diskusi Tim &amp; Chat Mahasiswa</h2>
        </div>
      </div>

      {/* Main Split Container */}
      <div className="glass-card rounded-3xl overflow-hidden border border-slate-200/90 flex flex-col md:flex-row h-[calc(100dvh-260px)] lg:h-[calc(100dvh-225px)] min-h-[420px] sm:min-h-[500px]">
        {/* Left Sidebar Thread List (hidden on mobile when room is open) */}
        <div
          className={`${
            mobileShowingRoom ? "hidden md:flex" : "flex"
          } w-full md:w-80 lg:w-96 flex-col border-b md:border-b-0 md:border-r border-slate-200/90 bg-white/75 shrink-0 h-full`}
        >
          {/* Tabs */}
          <div className="p-3 border-b border-slate-200/80 space-y-2.5">
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setTab("team");
                  setMobileShowingRoom(false);
                }}
                className={`py-2 px-2.5 rounded-lg text-xs font-bold transition-all ${
                  tab === "team" ? "bg-[#0F172A] text-white shadow-sm" : "text-slate-600"
                }`}
              >
                Diskusi Tim ({conversations.team_rooms?.length || 0})
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab("dm");
                  setMobileShowingRoom(false);
                }}
                className={`py-2 px-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                  tab === "dm" ? "bg-[#0F172A] text-white shadow-sm" : "text-slate-600"
                }`}
              >
                <span>Pesan Pribadi</span>
                {conversations.total_unread_dm > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-[#38BDF8] text-[#0F172A]">
                    {conversations.total_unread_dm}
                  </span>
                )}
              </button>
            </div>

            <div className="relative">
              <Icon name="Search" className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={tab === "team" ? "Cari ruang diskusi tim..." : "Cari mahasiswa UTU..."}
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
              />
            </div>
          </div>

          {/* List Items */}
          <div data-lenis-prevent className="flex-1 overflow-y-auto custom-scroll p-2.5 space-y-1.5">
            {tab === "team" ? (
              filteredTeams.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  {user.role === "admin"
                    ? "Ruang diskusi tim bersifat privat untuk ketua & anggota tim mahasiswa. Gunakan tab Pesan Pribadi atau pindah ke akun Mahasiswa."
                    : "Anda belum tergabung dalam tim mana pun. Buka menu Team Matchmaking untuk bergabung atau membuat tim."}
                </div>
              ) : (
                filteredTeams.map((room) => {
                  const active = room.team_id === selectedTeamId;
                  return (
                    <button
                      key={room.team_id}
                      type="button"
                      onClick={() => handleSelectTeam(room.team_id)}
                      className={`w-full text-left p-3 rounded-2xl border transition-all ${
                        active
                          ? "bg-sky-50/90 border-[#38BDF8] shadow-sm"
                          : "bg-white border-slate-200/70 hover:border-sky-200"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="px-2 py-0.5 rounded-md bg-[#1E3A8A]/10 text-[#1E3A8A] text-[10px] font-bold">
                          {room.competition_category} • {room.member_count} Anggota
                        </span>
                        <span className="text-[10px] text-slate-400">{formatChatTime(room.last_time)}</span>
                      </div>
                      <p className="text-sm font-extrabold text-[#0F172A] truncate">{room.team_name}</p>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                        {room.last_message
                          ? `${room.last_sender}: ${room.last_message}`
                          : room.competition_title}
                      </p>
                    </button>
                  );
                })
              )
            ) : (
              filteredDms.map((thread) => {
                const active = thread.user_id === selectedPartnerId;
                return (
                  <button
                    key={thread.user_id}
                    type="button"
                    onClick={() => handleSelectPartner(thread.user_id)}
                    className={`w-full text-left p-3 rounded-2xl border flex items-start gap-3 transition-all ${
                      active
                        ? "bg-sky-50/90 border-[#38BDF8] shadow-sm"
                        : "bg-white border-slate-200/70 hover:border-sky-200"
                    }`}
                  >
                    <div
                      className="w-10 h-10 rounded-xl text-white text-xs font-bold flex items-center justify-center shrink-0"
                      style={{ backgroundColor: thread.avatar_color }}
                    >
                      {getInitials(thread.name)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <p className="text-xs font-extrabold text-[#0F172A] truncate">{thread.name}</p>
                        {thread.unread_count > 0 ? (
                          <span className="px-2 py-0.5 rounded-full bg-[#38BDF8] text-[#0F172A] text-[10px] font-extrabold shrink-0">
                            {thread.unread_count}
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-400 shrink-0">
                            {formatChatTime(thread.last_time)}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] font-semibold text-[#0284C7] truncate">
                        {thread.study_program}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                        {thread.last_message || "Mulai percakapan lintas prodi..."}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Chat Room Panel */}
        <div
          className={`${
            mobileShowingRoom ? "flex" : "hidden md:flex"
          } flex-1 flex-col bg-[#F8FAFC]/70 h-full min-w-0`}
        >
          {!hasSelection ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2">
              <div className="w-14 h-14 rounded-2xl bg-sky-100 text-[#0284C7] flex items-center justify-center">
                <Icon name="MessageSquare" className="w-7 h-7" />
              </div>
              <h3 className="text-base font-extrabold text-[#0F172A]">Pilih Ruang Obrolan</h3>
              <p className="text-xs text-slate-500 max-w-sm">
                Pilih salah satu ruang diskusi tim atau percakapan pribadi mahasiswa UTU di sebelah kiri untuk mulai berkolaborasi.
              </p>
            </div>
          ) : (
            <>
              {/* Chat Header */}
              <div className="px-3.5 sm:px-4 py-3 bg-white border-b border-slate-200/80 flex flex-col md:flex-row md:items-center justify-between gap-2.5">
                <div className="md:hidden flex items-center justify-between pb-2 border-b border-slate-100">
                  <button
                    type="button"
                    onClick={() => setMobileShowingRoom(false)}
                    className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1.5 text-xs font-bold"
                  >
                    <Icon name="ArrowLeft" className="w-3.5 h-3.5" />
                    <span>Kembali ke Daftar</span>
                  </button>
                </div>

                <div className="flex items-start sm:items-center gap-2.5 min-w-0 w-full">
                  {tab === "team" && activeTeamInfo ? (
                    <div className="min-w-0 w-full space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-extrabold text-[#0F172A] leading-snug">
                          {activeTeamInfo.team_name}
                        </h3>
                        {activeTeamInfo.is_competition_active !== false ? (
                          <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-300 text-[10px] font-bold shrink-0 inline-flex items-center gap-1">
                            <Icon name="Trophy" className="w-3 h-3 text-amber-600 shrink-0" />
                            <span>Mode Perlombaan Berlangsung</span>
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-bold shrink-0 inline-flex items-center gap-1">
                            <Icon name="MessageSquare" className="w-3 h-3 text-slate-500 shrink-0" />
                            <span>Mode Obrolan Biasa (Pasca-Lomba)</span>
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 leading-snug break-words">{activeTeamInfo.title}</p>
                    </div>
                  ) : (
                    activePartner && (
                      <div className="flex items-start sm:items-center gap-2.5 min-w-0 w-full">
                        <div
                          className="w-9 h-9 rounded-xl text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 sm:mt-0"
                          style={{ backgroundColor: activePartner.avatar_color }}
                        >
                          {getInitials(activePartner.name)}
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <h3 className="text-sm font-extrabold text-[#0F172A] leading-snug">
                              {activePartner.name}
                            </h3>
                            {activePartner.is_utu_verified && <VerifiedBadge compact={true} />}
                            {dmMeta.shared_active_competition ? (
                              <span
                                title={`Rekan satu tim aktif: ${dmMeta.shared_team_name} (${dmMeta.shared_competition_title})`}
                                className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-300 text-[10px] font-bold shrink-0 inline-flex items-center gap-1"
                              >
                                <Icon name="Trophy" className="w-3 h-3 text-amber-600 shrink-0" />
                                <span>Mode Perlombaan Aktif</span>
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200 text-[10px] font-bold shrink-0 inline-flex items-center gap-1">
                                <Icon name="MessageSquare" className="w-3 h-3 text-sky-600 shrink-0" />
                                <span>Mode Obrolan Biasa</span>
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#0284C7] font-semibold leading-snug break-words">
                            {activePartner.study_program} • {activePartner.faculty}
                          </p>
                        </div>
                      </div>
                    )
                  )}
                </div>
              </div>

              {/* Messages Feed */}
              <div
                ref={messagesContainerRef}
                data-lenis-prevent
                className="flex-1 overflow-y-auto custom-scroll p-4 space-y-3"
              >
                {currentMessages.length === 0 ? (
                  <div className="py-12 text-center text-xs text-slate-500">
                    Belum ada pesan di ruang ini. Mulai obrolan pertama Anda sekarang!
                  </div>
                ) : (
                  currentMessages.map((msg) => {
                    const isMine = msg.sender_id === user.id;
                    return (
                      <div
                        key={msg.id}
                        className={`flex ${isMine ? "justify-end" : "justify-start"}`}
                      >
                        <div
                          className={`max-w-[85%] sm:max-w-[72%] rounded-2xl px-4 py-2.5 shadow-sm ${
                            isMine
                              ? "bg-gradient-to-br from-[#0F172A] to-[#1E3A8A] text-white rounded-br-sm"
                              : "bg-white border border-slate-200 text-[#0F172A] rounded-bl-sm"
                          }`}
                        >
                          {!isMine && (
                            <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                              <span className="text-[11px] font-extrabold text-[#1E3A8A]">
                                {msg.sender_name}
                              </span>
                              <span className="text-[10px] font-semibold text-[#0284C7]">
                                • {msg.sender_program}
                              </span>
                              {msg.role_in_team && (
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[9px] font-bold">
                                  {msg.role_in_team}
                                </span>
                              )}
                            </div>
                          )}

                          {msg.attachment_label && (
                            <div
                              className={`mb-1.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                                isMine
                                  ? "bg-white/15 text-[#38BDF8]"
                                  : "bg-sky-50 text-[#0369A1] border border-sky-200"
                              }`}
                            >
                              <Icon name="Paperclip" className="w-3 h-3" />
                              <span>{msg.attachment_label}</span>
                            </div>
                          )}

                          <p className="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap">
                            {msg.message}
                          </p>

                          <div
                            className={`mt-1 text-[10px] flex items-center justify-end gap-1 ${
                              isMine ? "text-sky-200/90" : "text-slate-400"
                            }`}
                          >
                            <span>{formatChatTime(msg.created_at)}</span>
                            {isMine && tab === "dm" && (
                              <span>{msg.is_read ? "• Dibaca" : "• Terkirim"}</span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Message Composer (Touch-friendly) */}
              <form
                onSubmit={handleSend}
                className="p-3 sm:p-4 bg-white border-t border-slate-200/90 space-y-2"
              >
                {tab === "team" && showAttachmentInput && (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={attachmentLabel}
                      onChange={(e) => setAttachmentLabel(e.target.value)}
                      placeholder="Label berkas/dokumen (cth: Proposal_PKM_Final.pdf)"
                      className="flex-1 px-3 py-2 rounded-xl border border-sky-200 bg-sky-50/40 text-xs focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setShowAttachmentInput(false);
                        setAttachmentLabel("");
                      }}
                      className="p-2 text-slate-400 hover:text-slate-700"
                    >
                      <Icon name="X" className="w-4 h-4" />
                    </button>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  {tab === "team" && (
                    <button
                      type="button"
                      onClick={() => setShowAttachmentInput((v) => !v)}
                      title="Sematkan label berkas dokumen"
                      className={`min-h-[44px] px-3 rounded-xl border flex items-center justify-center transition-colors ${
                        showAttachmentInput
                          ? "bg-sky-50 border-[#38BDF8] text-[#0284C7]"
                          : "border-slate-200 text-slate-500 hover:text-[#0284C7]"
                      }`}
                    >
                      <Icon name="Paperclip" className="w-4 h-4" />
                    </button>
                  )}

                  <input
                    type="text"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={
                      tab === "team"
                        ? "Tulis pesan koordinasi untuk seluruh anggota tim..."
                        : "Tulis pesan pribadi lintas program studi..."
                    }
                    className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 bg-[#F8FAFC] text-sm focus:outline-none focus:ring-2 focus:ring-[#38BDF8] focus:bg-white"
                  />

                  <button
                    type="submit"
                    disabled={sending || !draft.trim()}
                    className="min-h-[44px] px-4 sm:px-5 rounded-xl bg-gradient-to-r from-[#0F172A] to-[#1E3A8A] hover:opacity-95 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 shrink-0 disabled:opacity-40 transition-all"
                  >
                    <Icon name="Send" className="w-4 h-4 text-[#38BDF8]" />
                    <span className="hidden sm:inline">Kirim</span>
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
