window.UTU = window.UTU || {};

window.UTU.CompetitionsPage = ({
  user,
  competitions,
  pendingCompetitions,
  teams,
  bookmarkedOnlyMode = false,
  onToggleBookmark,
  onRefreshAll,
  onStartTeamForCompetition,
  showToast,
}) => {
  const { Icon, COMPETITION_CATEGORIES, COMPETITION_LEVELS, getUrgencyStyle, formatDateID, api } =
    window.UTU;

  const [search, setSearch] = React.useState("");
  const [category, setCategory] = React.useState("Semua");
  const [level, setLevel] = React.useState("Semua");
  const [regStatus, setRegStatus] = React.useState("Semua");
  const [urgencyFilter, setUrgencyFilter] = React.useState("Semua");
  const [selectedComp, setSelectedComp] = React.useState(null);
  const [showSubmitModal, setShowSubmitModal] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [showMobileFilters, setShowMobileFilters] = React.useState(false);
  const [visibleCount, setVisibleCount] = React.useState(9);

  React.useEffect(() => {
    setVisibleCount(9);
  }, [search, category, level, regStatus, urgencyFilter, bookmarkedOnlyMode]);
  const activeFilterCount =
    (category !== "Semua" ? 1 : 0) +
    (level !== "Semua" ? 1 : 0) +
    (regStatus !== "Semua" ? 1 : 0) +
    (urgencyFilter !== "Semua" ? 1 : 0);

  const defaultDeadline = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
  const defaultFormState = {
    title: "",
    organizer: "",
    category: "PKM",
    level: "Nasional",
    deadline: defaultDeadline,
    prize: "",
    guide_url: "",
    proof_url: "",
    description: "",
    main_theme: "",
    sub_themes: "",
    participant_rules: "",
    registration_timeline: "",
    location: "",
    registration_fee: "Gratis",
    available_categories: "",
    event_mode: "Online",
    proposal_template_url: "",
    booklet_url: "",
  };
  const [form, setForm] = React.useState(defaultFormState);

  const filtered = competitions
    .filter((c) => {
      if (bookmarkedOnlyMode && !c.is_bookmarked) return false;
      if (category !== "Semua" && c.category !== category) return false;
      if (level !== "Semua" && c.level !== level) return false;
      if (regStatus !== "Semua" && c.registration_status !== regStatus) return false;
      if (urgencyFilter !== "Semua" && c.urgency !== urgencyFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const hay = `${c.title} ${c.organizer} ${c.category} ${c.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => a.days_left - b.days_left);

  const myPendingSubmissions = pendingCompetitions.filter((p) => p.submitted_by === user.id);

  const handleSubmitCompetition = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.createCompetition(form);
      showToast(res.message, "success");
      setShowSubmitModal(false);
      setForm(defaultFormState);
      await onRefreshAll();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Action */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-[#0F172A]">
            {bookmarkedOnlyMode
              ? "Bookmark & Pelacak Tenggat Lomba"
              : "Direktori Agregator Lomba Mahasiswa"}
          </h2>
          <p className="hidden sm:block text-xs sm:text-sm text-slate-500 mt-0.5">
            {bookmarkedOnlyMode
              ? "Pantau lomba tersimpan Anda berdasarkan urutan hitungan mundur hari paling mendesak."
              : "Temukan kompetisi tingkat regional, nasional, hingga internasional yang terverifikasi Admin Akademik & Kemahasiswaan UTU."}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowSubmitModal(true)}
          className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#0F172A] to-[#1E3A8A] hover:opacity-95 text-white font-bold text-sm shadow-sm flex items-center justify-center gap-2 shrink-0 transition-all"
        >
          <Icon name="PlusCircle" className="w-4 h-4 text-[#38BDF8]" />
          {user.role === "admin" ? "Tambah Info Lomba" : "Ajukan Info Lomba"}
        </button>
      </div>

      {/* Mobile Compact Search + Filter Toggle */}
      <div className="sm:hidden glass-card rounded-2xl p-2.5 flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Icon name="Search" className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari lomba..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
          />
        </div>
        <button
          type="button"
          onClick={() => setShowMobileFilters((v) => !v)}
          className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 shrink-0 transition-colors ${
            showMobileFilters || activeFilterCount > 0
              ? "bg-[#1E3A8A] text-white border-[#1E3A8A]"
              : "bg-white text-slate-700 border-slate-200"
          }`}
        >
          <Icon name="SlidersHorizontal" className="w-3.5 h-3.5" />
          <span>Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}</span>
        </button>
      </div>

      {/* Interactive Deadline Filter & Legend Strip (Collapsible on Mobile) */}
      <div className={`${showMobileFilters ? "block" : "hidden sm:flex"} glass-card rounded-2xl p-3.5 space-y-2.5 sm:space-y-0 sm:flex-wrap sm:items-center sm:justify-between gap-3`}>
        <div className="flex items-center justify-between gap-2 sm:hidden">
          <span className="text-xs font-semibold text-slate-500">Indikator &amp; Filter Tenggat:</span>
          <p className="text-xs font-bold text-[#1E3A8A]">
            Menampilkan {filtered.length} lomba
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-2 text-[11px] sm:text-xs font-semibold">
          <span className="hidden sm:inline text-slate-500 mr-1">Indikator &amp; Filter Tenggat:</span>
          <button
            type="button"
            onClick={() => setUrgencyFilter((v) => (v === "critical" ? "Semua" : "critical"))}
            className={`inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full border transition-all cursor-pointer ${
              urgencyFilter === "critical"
                ? "bg-rose-600 text-white border-rose-600 shadow-sm sm:scale-[1.02]"
                : "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100"
            }`}
          >
            <Icon name="AlertTriangle" className={`w-3.5 h-3.5 shrink-0 ${urgencyFilter === "critical" ? "text-white" : "text-rose-600"}`} />
            <span>Mendesak: &lt; 3 Hari</span>
          </button>
          <button
            type="button"
            onClick={() => setUrgencyFilter((v) => (v === "warning" ? "Semua" : "warning"))}
            className={`inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full border transition-all cursor-pointer ${
              urgencyFilter === "warning"
                ? "bg-amber-500 text-white border-amber-500 shadow-sm sm:scale-[1.02]"
                : "bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100"
            }`}
          >
            <Icon name="Hourglass" className={`w-3.5 h-3.5 shrink-0 ${urgencyFilter === "warning" ? "text-white" : "text-amber-600"}`} />
            <span>Segera Tutup: 3–7 Hari</span>
          </button>
          <button
            type="button"
            onClick={() => setUrgencyFilter((v) => (v === "safe" ? "Semua" : "safe"))}
            className={`col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full border transition-all cursor-pointer ${
              urgencyFilter === "safe"
                ? "bg-emerald-600 text-white border-emerald-600 shadow-sm sm:scale-[1.02]"
                : "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
            }`}
          >
            <Icon name="CalendarCheck" className={`w-3.5 h-3.5 shrink-0 ${urgencyFilter === "safe" ? "text-white" : "text-emerald-600"}`} />
            <span>Masih Dibuka: &gt; 7 Hari</span>
          </button>
          {urgencyFilter !== "Semua" && (
            <button
              type="button"
              onClick={() => setUrgencyFilter("Semua")}
              className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition-colors"
            >
              <Icon name="X" className="w-3 h-3" />
              Semua
            </button>
          )}
        </div>
        <p className="hidden sm:block text-xs font-bold text-[#1E3A8A]">
          Menampilkan {filtered.length} lomba
        </p>
      </div>

      {/* Smart Filter Bar (Collapsible on Mobile) */}
      <div className={`${showMobileFilters ? "grid" : "hidden sm:grid"} glass-card rounded-2xl p-3.5 sm:p-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 sm:gap-3`}>
        <div className="hidden sm:block lg:col-span-2 relative">
          <Icon name="Search" className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari judul lomba, penyelenggara, atau kata kunci..."
            className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
        >
          <option value="Semua">Semua Kategori</option>
          {COMPETITION_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
        <select
          value={level}
          onChange={(e) => setLevel(e.target.value)}
          className="px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
        >
          <option value="Semua">Semua Tingkat</option>
          {COMPETITION_LEVELS.map((lvl) => (
            <option key={lvl} value={lvl}>
              Tingkat {lvl}
            </option>
          ))}
        </select>
        <select
          value={regStatus}
          onChange={(e) => setRegStatus(e.target.value)}
          className="px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
        >
          <option value="Semua">Semua Status</option>
          <option value="Dibuka">Dibuka</option>
          <option value="Segera Tutup">Segera Tutup</option>
          <option value="Coming Soon">Coming Soon</option>
          <option value="Ditutup">Ditutup</option>
        </select>
      </div>

      {/* Student's own pending submissions banner */}
      {!bookmarkedOnlyMode && myPendingSubmissions.length > 0 && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50/80 p-4 space-y-2">
          <div className="flex items-center gap-2 text-amber-900 font-bold text-sm">
            <Icon name="Hourglass" className="w-4 h-4 text-amber-600" />
            Pengajuan Info Lomba Anda ({myPendingSubmissions.length} Menunggu Verifikasi Admin Akademik &amp; Kemahasiswaan UTU)
          </div>
          <div className="flex flex-wrap gap-2">
            {myPendingSubmissions.map((item) => (
              <span
                key={item.id}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white border border-amber-200 text-xs font-semibold text-amber-900"
              >
                <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                {item.title} ({item.level})
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Competitions Grid */}
      {filtered.length === 0 ? (
        <div className="glass-card rounded-3xl p-12 text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-sky-50 text-[#0284C7] flex items-center justify-center mx-auto">
            <Icon name={bookmarkedOnlyMode ? "Bookmark" : "SearchX"} className="w-7 h-7" />
          </div>
          <h3 className="text-base font-bold text-[#0F172A]">
            {bookmarkedOnlyMode
              ? "Belum Ada Lomba di Daftar Bookmark Anda"
              : "Tidak Ada Lomba yang Sesuai Filter"}
          </h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            {bookmarkedOnlyMode
              ? "Klik ikon bookmark pada kartu lomba di Direktori Lomba untuk melacak tenggat waktunya di sini."
              : "Coba ubah kata kunci pencarian atau reset pilihan filter kategori dan tingkat."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.slice(0, visibleCount).map((comp) => {
            const uStyle = getUrgencyStyle(comp.urgency);
            const relatedTeamsCount = teams.filter((t) => t.competition_id === comp.id).length;
            const isUtuAwards = (comp.title || "").toLowerCase().includes("utu awards");
            const M = window.UTU.motion || { div: "div" };
            const catBannerMap = {
              PKM: "from-emerald-700 to-teal-600",
              GEMASTIK: "from-[#0F172A] to-[#0284C7]",
              Hackathon: "from-slate-800 to-sky-700",
              LIDM: "from-cyan-700 to-teal-600",
              "KMI Expo": "from-amber-700 to-orange-600",
              "Business Plan": "from-amber-600 to-yellow-600",
              "Data Science": "from-sky-800 to-cyan-600",
              "Karya Tulis Ilmiah": "from-teal-800 to-emerald-600",
              "Desain UI/UX": "from-rose-700 to-amber-600",
            };
            const bannerGrad = isUtuAwards
              ? "from-amber-500 via-yellow-500 to-amber-600"
              : catBannerMap[comp.category] || "from-[#1E3A8A] via-blue-700 to-[#0284C7]";

            return (
              <M.div
                key={comp.id}
                whileHover={{ y: -4 }}
                transition={{ duration: 0.2 }}
                className={
                  isUtuAwards
                    ? "utu-shimmer rounded-3xl flex flex-col justify-between bg-gradient-to-br from-[#09090B] via-[#18181B] to-[#1C1917] text-amber-50 border-2 border-amber-400/75 shadow-xl shadow-amber-500/15 hover:border-amber-300 transition-colors relative overflow-hidden"
                    : "glass-card rounded-3xl flex flex-col justify-between hover:border-[#38BDF8] hover:shadow-lg transition-colors overflow-hidden"
                }
              >
                {/* Category Gradient Top Banner */}
                <div className={`h-2 w-full bg-gradient-to-r ${bannerGrad}`} />
                <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between">
                <div>
                  {/* Top Badges + Bookmark */}
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="flex flex-wrap gap-1.5">
                      {isUtuAwards && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-gradient-to-r from-amber-400 to-yellow-500 text-slate-950 text-[11px] font-black shadow-sm">
                          <Icon name="Crown" className="w-3 h-3" />
                          Agenda Tahunan UTU
                        </span>
                      )}
                      <span
                        className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold ${
                          isUtuAwards
                            ? "bg-amber-400/15 text-amber-300 border border-amber-400/30"
                            : "bg-[#1E3A8A]/10 text-[#1E3A8A]"
                        }`}
                      >
                        {comp.category}
                      </span>
                      {comp.level && comp.level !== "Belum Ditentukan" && (
                        <span
                          className={`px-2.5 py-0.5 rounded-lg text-[11px] font-semibold ${
                            isUtuAwards
                              ? "bg-white/10 text-amber-100 border border-amber-400/20"
                              : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {comp.level}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleBookmark(comp.id)}
                      title={comp.is_bookmarked ? "Hapus dari Bookmark" : "Simpan ke Bookmark"}
                      className={`p-2 rounded-xl border transition-colors ${
                        isUtuAwards
                          ? comp.is_bookmarked
                            ? "bg-amber-400/25 border-amber-400 text-amber-300"
                            : "bg-white/5 border-amber-400/30 text-amber-200/70 hover:text-amber-300 hover:border-amber-300"
                          : comp.is_bookmarked
                          ? "bg-sky-50 border-[#38BDF8] text-[#0284C7]"
                          : "bg-white border-slate-200 text-slate-400 hover:text-[#0284C7] hover:border-[#38BDF8]"
                      }`}
                    >
                      <Icon
                        name="Bookmark"
                        className={`w-4 h-4 ${comp.is_bookmarked ? "fill-current" : ""}`}
                      />
                    </button>
                  </div>

                  {/* Title & Organizer */}
                  <h3
                    className={`text-base font-extrabold leading-snug line-clamp-2 ${
                      isUtuAwards ? "text-amber-300" : "text-[#0F172A]"
                    }`}
                  >
                    {comp.title}
                  </h3>
                  <p
                    className={`text-xs font-medium mt-1 flex items-center gap-1 ${
                      isUtuAwards ? "text-amber-200/90" : "text-[#0284C7]"
                    }`}
                  >
                    <Icon name="Building2" className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{comp.organizer}</span>
                  </p>
                  <p
                    className={`hidden sm:line-clamp-3 text-xs mt-2.5 leading-relaxed ${
                      isUtuAwards ? "text-stone-300" : "text-slate-600"
                    }`}
                  >
                    {comp.description}
                  </p>
                </div>

                <div
                  className={`mt-4 pt-3.5 border-t space-y-3 ${
                    isUtuAwards ? "border-amber-400/25" : "border-slate-100"
                  }`}
                >
                  {/* Countdown & Status */}
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border ${uStyle.badge}`}
                    >
                      <Icon name={uStyle.icon} className="w-3.5 h-3.5" />
                      {comp.countdown_label}
                    </span>
                    <span
                      className={`text-[11px] font-medium ${
                        isUtuAwards ? "text-amber-200/80" : "text-slate-500"
                      }`}
                    >
                      {comp.registration_status === "Coming Soon"
                        ? `Target: ${formatDateID(comp.deadline)}`
                        : `Tutup: ${formatDateID(comp.deadline)}`}
                    </span>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedComp(comp)}
                      className={
                        isUtuAwards
                          ? "flex-1 py-2 px-3 rounded-xl border border-amber-400/40 bg-white/5 hover:bg-amber-400/15 text-amber-200 text-xs font-bold transition-colors"
                          : "flex-1 py-2 px-3 rounded-xl border border-slate-200 hover:border-[#38BDF8] hover:bg-sky-50/50 text-[#0F172A] text-xs font-bold transition-colors"
                      }
                    >
                      Detail Lomba
                    </button>
                    {user.role === "student" && (
                      <button
                        type="button"
                        onClick={() => onStartTeamForCompetition(comp)}
                        className={
                          isUtuAwards
                            ? "flex-1 py-2 px-3 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 hover:from-amber-300 hover:to-yellow-400 text-slate-950 text-xs font-extrabold transition-colors shadow-sm"
                            : "flex-1 py-2 px-3 rounded-xl bg-[#1E3A8A] hover:bg-[#0F172A] text-white text-xs font-bold transition-colors"
                        }
                      >
                        + Buat Tim
                      </button>
                    )}
                  </div>
                </div>
                </div>
              </M.div>
            );
          })}
        </div>
      )}

      {filtered.length > visibleCount && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={() => setVisibleCount((prev) => prev + 9)}
            className="px-5 py-2.5 rounded-2xl bg-white hover:bg-sky-50 text-[#0F172A] border border-slate-200 hover:border-sky-300 text-xs sm:text-sm font-bold shadow-sm transition-all flex items-center gap-2"
          >
            <Icon name="ChevronDown" className="w-4 h-4 text-[#0284C7]" />
            Tampilkan Lebih Banyak (Sisa {filtered.length - visibleCount} Lomba)
          </button>
        </div>
      )}

      {/* Detail Competition Modal */}
      {selectedComp && (() => {
        const M = window.UTU.motion || { div: "div" };
        return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-sm">
          <M.div
            data-lenis-prevent
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto custom-scroll p-6 sm:p-7 shadow-2xl space-y-5"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap gap-2 mb-2">
                  <span className="px-2.5 py-0.5 rounded-lg bg-[#1E3A8A] text-white text-xs font-bold">
                    {selectedComp.category}
                  </span>
                  {selectedComp.level && selectedComp.level !== "Belum Ditentukan" && (
                    <span className="px-2.5 py-0.5 rounded-lg bg-sky-50 text-[#0369A1] text-xs font-bold">
                      Tingkat {selectedComp.level}
                    </span>
                  )}
                  <span className="px-2.5 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-bold">
                    Sifat: {selectedComp.event_mode || "Online"}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-lg text-xs font-bold border ${
                      getUrgencyStyle(selectedComp.urgency).badge
                    }`}
                  >
                    {selectedComp.countdown_label}
                  </span>
                </div>
                <h3 className="text-xl font-extrabold text-[#0F172A]">{selectedComp.title}</h3>
                <p className="text-sm font-medium text-[#0284C7] mt-1">
                  Penyelenggara: {selectedComp.organizer}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedComp(null)}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-500"
              >
                <Icon name="X" className="w-5 h-5" />
              </button>
            </div>

            {/* Ringkasan Metadata Utama Lomba */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200/80 text-xs">
              <div>
                <p className="text-slate-500 font-semibold">Batas Akhir Pendaftaran</p>
                <p className="text-sm font-bold text-[#0F172A] mt-0.5">
                  {formatDateID(selectedComp.deadline)}
                </p>
              </div>
              <div>
                <p className="text-slate-500 font-semibold">Biaya Pendaftaran</p>
                <p className="text-sm font-bold text-emerald-700 mt-0.5">
                  {selectedComp.registration_fee || "Gratis"}
                </p>
              </div>
              <div>
                <p className="text-slate-500 font-semibold">Lokasi Pelaksanaan</p>
                <p className="text-sm font-bold text-[#0F172A] mt-0.5">
                  {selectedComp.location || "Daring / Mengikuti Panduan Penyelenggara"}
                </p>
              </div>
              <div>
                <p className="text-slate-500 font-semibold">Reward &amp; Fasilitas</p>
                <p className="text-sm font-bold text-[#0F172A] mt-0.5">{selectedComp.prize}</p>
              </div>
            </div>

            {/* Deskripsi Lomba */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                Deskripsi Lomba
              </h4>
              <p className="text-sm text-slate-700 leading-relaxed">{selectedComp.description}</p>
            </div>

            {/* Tema Utama, Sub Tema & Kategori Tersedia */}
            {(selectedComp.main_theme || selectedComp.sub_themes || selectedComp.available_categories) && (
              <div className="p-4 rounded-2xl bg-sky-50/60 border border-sky-200/80 space-y-2.5 text-xs">
                {selectedComp.main_theme && (
                  <div>
                    <p className="font-bold text-[#1E3A8A] uppercase tracking-wider text-[11px]">Tema Utama</p>
                    <p className="text-sm font-bold text-[#0F172A] mt-0.5">{selectedComp.main_theme}</p>
                  </div>
                )}
                {selectedComp.sub_themes && (
                  <div>
                    <p className="font-bold text-slate-600 uppercase tracking-wider text-[11px]">Sub Tema</p>
                    <p className="text-slate-700 mt-0.5 leading-relaxed">{selectedComp.sub_themes}</p>
                  </div>
                )}
                {selectedComp.available_categories && (
                  <div>
                    <p className="font-bold text-slate-600 uppercase tracking-wider text-[11px]">
                      Kategori / Divisi yang Tersedia
                    </p>
                    <p className="text-slate-700 mt-0.5 leading-relaxed">{selectedComp.available_categories}</p>
                  </div>
                )}
              </div>
            )}

            {/* Ketentuan Peserta & Timeline */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-2xl bg-white border border-slate-200 space-y-1">
                <p className="font-bold text-[#0F172A] flex items-center gap-1.5">
                  <Icon name="Users" className="w-3.5 h-3.5 text-[#0284C7]" />
                  Ketentuan Peserta
                </p>
                <p className="text-slate-600 leading-relaxed">
                  {selectedComp.participant_rules ||
                    "Mahasiswa aktif S1/D4 terdaftar di PDDikti sesuai ketentuan masing-masing penyelenggara."}
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-white border border-slate-200 space-y-1">
                <p className="font-bold text-[#0F172A] flex items-center gap-1.5">
                  <Icon name="Calendar" className="w-3.5 h-3.5 text-[#0284C7]" />
                  Timeline Pendaftaran &amp; Pelaksanaan
                </p>
                <p className="text-slate-600 leading-relaxed">
                  {selectedComp.registration_timeline ||
                    `Batas pendaftaran hingga ${formatDateID(selectedComp.deadline)}.`}
                </p>
              </div>
            </div>

            {/* Berkas & Tautan Resmi Perlombaan */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Berkas &amp; Tautan Resmi Lomba
              </h4>
              <div className="flex flex-wrap gap-2">
                {selectedComp.proposal_template_url && (
                  <a
                    href={selectedComp.proposal_template_url}
                    target="_blank"
                    rel="noreferrer"
                    download
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-sky-50 text-[#1E3A8A] border border-sky-200 text-xs font-bold transition-colors"
                  >
                    <Icon name="FileText" className="w-3.5 h-3.5 text-[#0284C7]" />
                    Template Proposal Pengajuan
                  </a>
                )}
                {selectedComp.booklet_url && (
                  <a
                    href={selectedComp.booklet_url}
                    target="_blank"
                    rel="noreferrer"
                    download
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-amber-50 text-amber-800 border border-amber-200 text-xs font-bold transition-colors"
                  >
                    <Icon name="BookOpen" className="w-3.5 h-3.5 text-amber-600" />
                    Booklet / Juknis Lomba
                  </a>
                )}
                {selectedComp.guide_url && (
                  <a
                    href={selectedComp.guide_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#1E3A8A] hover:bg-[#0F172A] text-white text-xs font-bold transition-colors"
                  >
                    <Icon name="ExternalLink" className="w-3.5 h-3.5 text-[#38BDF8]" />
                    Link Resmi Penyelenggara
                  </a>
                )}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => onToggleBookmark(selectedComp.id)}
                className="px-4 py-2 rounded-xl border border-slate-200 hover:border-[#38BDF8] text-xs font-bold text-[#0F172A] flex items-center gap-2"
              >
                <Icon name="Bookmark" className="w-4 h-4 text-[#0284C7]" />
                {selectedComp.is_bookmarked ? "Tersimpan di Bookmark" : "Simpan ke Bookmark"}
              </button>

              {user.role === "student" && (
                <button
                  type="button"
                  onClick={() => {
                    const c = selectedComp;
                    setSelectedComp(null);
                    onStartTeamForCompetition(c);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-[#1E3A8A] hover:bg-[#0F172A] text-white text-xs font-bold flex items-center gap-2"
                >
                  <Icon name="Users" className="w-4 h-4 text-[#38BDF8]" />
                  Buka Rekrutmen Tim untuk Lomba Ini
                </button>
              )}
            </div>
          </M.div>
        </div>
        );
      })()}

      {/* Submit New Competition Modal */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <form
            onSubmit={handleSubmitCompetition}
            data-lenis-prevent
            className="bg-white rounded-3xl max-w-xl w-full max-h-[90vh] overflow-y-auto custom-scroll p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-extrabold text-[#0F172A]">Ajukan Informasi Lomba Baru</h3>
                <p className="text-xs text-slate-500">
                  {user.role === "admin"
                    ? "Sebagai Admin Akademik & Kemahasiswaan UTU, info lomba langsung tayang di direktori."
                    : "Pengajuan berstatus 'Menunggu Verifikasi Admin' sebelum tayang publik."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-500"
              >
                <Icon name="X" className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nama / Judul Lomba *</label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="cth: Lomba Karya Tulis Ilmiah Nasional Maritim 2026"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Penyelenggara *</label>
                <input
                  type="text"
                  required
                  value={form.organizer}
                  onChange={(e) => setForm({ ...form, organizer: e.target.value })}
                  placeholder="cth: Puspresnas / Universitas Syiah Kuala"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Batas Pendaftaran *</label>
                <input
                  type="date"
                  required
                  value={form.deadline}
                  onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Kategori Lomba</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                >
                  {COMPETITION_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tingkat</label>
                <select
                  value={form.level}
                  onChange={(e) => setForm({ ...form, level: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                >
                  {COMPETITION_LEVELS.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Reward &amp; Fasilitas</label>
                <input
                  type="text"
                  value={form.prize}
                  onChange={(e) => setForm({ ...form, prize: e.target.value })}
                  placeholder="cth: Total Hadiah Rp 15.000.000 + Sertifikat"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Link Resmi / Web Lomba</label>
                <input
                  type="url"
                  value={form.guide_url}
                  onChange={(e) => setForm({ ...form, guide_url: e.target.value })}
                  placeholder="https://..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Sifat Kegiatan</label>
                <select
                  value={form.event_mode}
                  onChange={(e) => setForm({ ...form, event_mode: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                >
                  {["Online", "Offline", "Hybrid"].map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Biaya Pendaftaran</label>
                <input
                  type="text"
                  value={form.registration_fee}
                  onChange={(e) => setForm({ ...form, registration_fee: e.target.value })}
                  placeholder="cth: Gratis / Rp 50.000"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Lokasi</label>
                <input
                  type="text"
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  placeholder="cth: Daring / Jakarta"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tema Utama</label>
                <input
                  type="text"
                  value={form.main_theme}
                  onChange={(e) => setForm({ ...form, main_theme: e.target.value })}
                  placeholder="Tema utama perlombaan"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Sub Tema / Topik</label>
                <input
                  type="text"
                  value={form.sub_themes}
                  onChange={(e) => setForm({ ...form, sub_themes: e.target.value })}
                  placeholder="cth: Smart City, Green Tech, Agrotech"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Kategori / Divisi Tersedia</label>
                <input
                  type="text"
                  value={form.available_categories}
                  onChange={(e) => setForm({ ...form, available_categories: e.target.value })}
                  placeholder="cth: UI/UX, KTI, Business Plan"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ketentuan Peserta</label>
                <input
                  type="text"
                  value={form.participant_rules}
                  onChange={(e) => setForm({ ...form, participant_rules: e.target.value })}
                  placeholder="cth: Mahasiswa aktif S1, 2–3 orang/tim"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Timeline Pendaftaran &amp; Pelaksanaan</label>
                <input
                  type="text"
                  value={form.registration_timeline}
                  onChange={(e) => setForm({ ...form, registration_timeline: e.target.value })}
                  placeholder="cth: Daftar 1-15 Des • Final 20 Des 2026"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Link / Berkas Template Proposal</label>
                <input
                  type="text"
                  value={form.proposal_template_url}
                  onChange={(e) => setForm({ ...form, proposal_template_url: e.target.value })}
                  placeholder="/templates/template_proposal_pkm_utu.docx atau URL"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Link / Berkas Booklet Perlombaan</label>
              <input
                type="text"
                value={form.booklet_url}
                onChange={(e) => setForm({ ...form, booklet_url: e.target.value })}
                placeholder="https://... (PDF Booklet / Juknis)"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <div className="space-y-2.5 p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
              <label className="block text-xs font-bold text-slate-700">
                Bukti Info Lomba (Poster / Juknis PDF / Link Web) {user.role === "student" ? "*" : "(Opsional)"}
              </label>

              {/* Opsi 1: Unggah File Langsung */}
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-sky-50 text-[#0369A1] border border-sky-200 text-xs font-bold cursor-pointer shadow-sm transition-colors">
                  <Icon name="Upload" className="w-3.5 h-3.5" />
                  <span>Unggah Gambar / PDF (Maks 2 MB)</span>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      try {
                        const dataUrl = await window.UTU.readAndCompressFile(file, 2);
                        setForm((prev) => ({ ...prev, proof_url: dataUrl }));
                        showToast(`Berkas "${file.name}" berhasil dimuat!`, "success");
                      } catch (err) {
                        showToast(err.message, "error");
                      }
                    }}
                  />
                </label>
                {form.proof_url && form.proof_url.startsWith("data:") && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
                    <Icon name="CheckCircle2" className="w-3.5 h-3.5" />
                    Berkas siap dikirim
                    <button
                      type="button"
                      onClick={() => setForm((prev) => ({ ...prev, proof_url: "" }))}
                      className="text-rose-600 hover:text-rose-800 ml-1"
                    >
                      ×
                    </button>
                  </span>
                )}
              </div>

              {/* Opsi 2: Tempel Tautan URL */}
              <input
                type="text"
                required={user.role === "student"}
                value={form.proof_url.startsWith("data:") ? "" : form.proof_url}
                disabled={form.proof_url.startsWith("data:")}
                onChange={(e) => setForm({ ...form, proof_url: e.target.value })}
                placeholder={
                  form.proof_url.startsWith("data:")
                    ? "Menggunakan file yang diunggah di atas"
                    : "Atau tempel tautan URL: https://drive.google.com/..."
                }
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#38BDF8] disabled:bg-slate-100 disabled:text-slate-500"
              />
              <p className="text-[11px] text-slate-400">
                Mahasiswa yang info lombanya disetujui Admin otomatis mendapatkan lencana <strong>Kontributor Info Lomba</strong>.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Deskripsi &amp; Syarat *</label>
              <textarea
                rows={3}
                required
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Jelaskan tema lomba, ketentuan anggota tim, dan informasi penting lainnya..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
              />
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 rounded-xl bg-[#1E3A8A] hover:bg-[#0F172A] text-white text-xs font-bold disabled:opacity-60"
              >
                {submitting ? "Mengirim..." : "Kirim Info Lomba"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
