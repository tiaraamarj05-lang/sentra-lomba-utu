window.UTU = window.UTU || {};

function App() {
  const {
    api,
    Icon,
    AuthScreen,
    LandingPage,
    Layout,
    ToastContainer,
    DashboardPage,
    CompetitionsPage,
    Templates,
    SkpiNonLombaPage,
    NetworkPage,
    MatchmakingPage,
    ChatHubPage,
    PortfolioPage,
    AdminPanelPage,
  } = window.UTU;

  const [booting, setBooting] = React.useState(true);
  const [user, setUser] = React.useState(null);
  const [demoAccounts, setDemoAccounts] = React.useState([]);
  const [adminDemoEnabled, setAdminDemoEnabled] = React.useState(true);
  const [activePage, setActivePage] = React.useState("dashboard");
  const [authModalMode, setAuthModalMode] = React.useState(null); // null | 'login' | 'register'

  const [stats, setStats] = React.useState(null);
  const [facultyDistribution, setFacultyDistribution] = React.useState([]);
  const [competitions, setCompetitions] = React.useState([]);
  const [allCompetitions, setAllCompetitions] = React.useState([]);
  const [teams, setTeams] = React.useState([]);
  const [invitations, setInvitations] = React.useState({ received: [], sent: [] });

  const [preselectedComp, setPreselectedComp] = React.useState(null);
  const [initialChatTarget, setInitialChatTarget] = React.useState(null);
  const [applyModalTeam, setApplyModalTeam] = React.useState(null);
  const [applyForm, setApplyForm] = React.useState({ proposed_role: "", message: "" });
  const [applying, setApplying] = React.useState(false);

  const [toasts, setToasts] = React.useState([]);

  const showToast = React.useCallback((message, type = "success") => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const dismissToast = (id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const refreshStatsOnly = React.useCallback(async () => {
    try {
      const dashData = await api.getDashboard();
      setStats(dashData.stats);
      setFacultyDistribution(dashData.faculty_distribution || []);
    } catch (err) {}
  }, []);

  const refreshData = React.useCallback(async () => {
    try {
      const [dashData, compData, allCompData, teamData, invData] = await Promise.all([
        api.getDashboard(),
        api.getCompetitions({ approval_status: "approved" }),
        api.getCompetitions({ approval_status: "all" }),
        api.getTeams(),
        api.getInvitations().catch(() => ({ received: [], sent: [] })),
      ]);
      setStats(dashData.stats);
      setFacultyDistribution(dashData.faculty_distribution || []);
      setCompetitions(compData.competitions || []);
      setAllCompetitions(allCompData.competitions || []);
      setTeams(teamData.teams || []);
      setInvitations(invData || { received: [], sent: [] });
    } catch (err) {
      showToast(err.message, "error");
    }
  }, [showToast]);

  React.useEffect(() => {
    const boot = async () => {
      try {
        const demos = await api.getDemoAccounts();
        setDemoAccounts(demos.accounts || []);
        setAdminDemoEnabled(demos.admin_demo_enabled !== false);
        if (api.getToken()) {
          const meData = await api.me();
          setUser(meData.user);
          await refreshData();
        }
      } catch (e) {
        api.setToken("");
      } finally {
        setBooting(false);
      }
    };
    boot();
  }, [refreshData]);

  // Initialize Lenis smooth scrolling synced with GSAP + ScrollTrigger
  React.useEffect(() => {
    if (window.gsap && window.ScrollTrigger) {
      window.gsap.registerPlugin(window.ScrollTrigger);
    }
    if (!window.Lenis) return undefined;

    const lenis = new window.Lenis({
      duration: 1.05,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      touchMultiplier: 1.4,
    });
    window.UTU.lenis = lenis;

    if (window.ScrollTrigger) {
      lenis.on("scroll", (e) => {
        window.ScrollTrigger.update();
        const bar = document.getElementById("utu-scroll-progress");
        if (bar) {
          const p = typeof e.progress === "number" ? Math.min(1, Math.max(0, e.progress)) : 0;
          bar.style.transform = `scaleX(${p})`;
        }
      });
    } else {
      lenis.on("scroll", (e) => {
        const bar = document.getElementById("utu-scroll-progress");
        if (bar) {
          const p = typeof e.progress === "number" ? Math.min(1, Math.max(0, e.progress)) : 0;
          bar.style.transform = `scaleX(${p})`;
        }
      });
    }

    let rafId = null;
    const onTick = (time) => {
      lenis.raf(time * 1000);
    };
    if (window.gsap && window.gsap.ticker) {
      window.gsap.ticker.add(onTick);
      window.gsap.ticker.lagSmoothing(0);
    } else {
      const raf = (time) => {
        lenis.raf(time);
        rafId = requestAnimationFrame(raf);
      };
      rafId = requestAnimationFrame(raf);
    }

    return () => {
      if (window.gsap && window.gsap.ticker) {
        window.gsap.ticker.remove(onTick);
      }
      if (rafId) cancelAnimationFrame(rafId);
      lenis.destroy();
      window.UTU.lenis = null;
    };
  }, []);

  React.useEffect(() => {
    if (window.UTU.lenis) {
      window.UTU.lenis.scrollTo(0, { immediate: true });
    }
    const bar = document.getElementById("utu-scroll-progress");
    if (bar) bar.style.transform = "scaleX(0)";
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;

    if (!window.gsap) return undefined;
    const prefersReduced =
      window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return undefined;

    const timer = setTimeout(() => {
      try {
        if (window.ScrollTrigger) {
          window.ScrollTrigger.getAll().forEach((st) => st.kill());
        }
        const heroes = document.querySelectorAll(".glass-hero");
        if (heroes.length) {
          window.gsap.fromTo(
            heroes,
            { opacity: 0, y: 16 },
            {
              opacity: 1,
              y: 0,
              duration: 0.5,
              ease: "power3.out",
              clearProps: "transform",
              overwrite: true,
            }
          );
        }
        const cards = document.querySelectorAll(".glass-card");
        if (cards.length && window.ScrollTrigger) {
          window.ScrollTrigger.batch(cards, {
            start: "top 94%",
            once: true,
            onEnter: (batch) => {
              window.gsap.fromTo(
                batch,
                { opacity: 0, y: 18 },
                {
                  opacity: 1,
                  y: 0,
                  duration: 0.42,
                  stagger: 0.045,
                  ease: "power2.out",
                  clearProps: "transform",
                  overwrite: true,
                }
              );
            },
          });
          window.ScrollTrigger.refresh();
        }
      } catch (e) {}
    }, 50);

    return () => clearTimeout(timer);
  }, [activePage, authModalMode, user && user.id, booting]);

  const handleAuthSuccess = async (loggedUser) => {
    setUser(loggedUser);
    setActivePage("dashboard");
    await refreshData();
  };

  const handleSwitchDemoUser = async (accountId) => {
    try {
      const data = await api.login({ demo_user_id: accountId });
      api.setToken(data.token);
      setUser(data.user);
      setActivePage("dashboard");
      await refreshData();
      showToast(`Berpindah peran ke ${data.user.name}`, "success");
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch (e) {}
    api.setToken("");
    setUser(null);
    setActivePage("dashboard");
  };

  const handleResetDemo = async () => {
    try {
      await api.resetDemo();
      const loginRes = await api.login({
        identifier: "admin@utu.ac.id",
        password: "BiroUTU#2026",
      });
      api.setToken(loginRes.token);
      setUser(loginRes.user);
      setActivePage("dashboard");
      await refreshData();
      showToast("Database berhasil direset ke kondisi awal UTU!", "success");
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const handleToggleBookmark = async (compId) => {
    try {
      const res = await api.toggleBookmark(compId);
      await refreshData();
      showToast(
        res.bookmarked ? "Lomba disimpan ke Bookmark & Deadline Tracker!" : "Lomba dihapus dari Bookmark.",
        "success"
      );
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const handleOpenApplyModal = (team) => {
    setApplyModalTeam(team);
    setApplyForm({
      proposed_role: team.needed_skills?.[0] || "Anggota Tim",
      message: `Halo ${team.leader.name}, saya ${user.name} dari Prodi ${user.study_program} (${user.faculty}). Saya berminat bergabung sebagai ${team.needed_skills?.[0] || "anggota"} pada tim ${team.team_name}.`,
    });
  };

  const handleSubmitApplication = async (e) => {
    e.preventDefault();
    if (!applyModalTeam) return;
    setApplying(true);
    try {
      const res = await api.applyToTeam(applyModalTeam.id, applyForm);
      showToast(res.message, "success");
      setApplyModalTeam(null);
      await refreshData();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setApplying(false);
    }
  };

  const handleStartTeamForCompetition = (comp) => {
    setPreselectedComp(comp);
    setActivePage("matchmaking");
  };

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC]">
        <div className="text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[#1E3A8A] text-[#38BDF8] flex items-center justify-center mx-auto animate-pulse">
            <Icon name="GraduationCap" className="w-6 h-6" />
          </div>
          <p className="text-sm font-bold text-[#0F172A]">Memuat Sentra Lomba UTU...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        {authModalMode ? (
          <AuthScreen
            initialMode={authModalMode}
            onClose={() => setAuthModalMode(null)}
            demoAccounts={adminDemoEnabled ? demoAccounts : demoAccounts.filter((a) => a.role !== "admin")}
            onAuthSuccess={(u) => {
              setAuthModalMode(null);
              handleAuthSuccess(u);
            }}
            showToast={showToast}
          />
        ) : (
          <LandingPage
            onOpenLogin={() => setAuthModalMode("login")}
            onOpenRegister={() => setAuthModalMode("register")}
            defaultStudent={demoAccounts.find((a) => a.role === "student")}
            defaultAdmin={adminDemoEnabled ? demoAccounts.find((a) => a.role === "admin") : null}
            onQuickStudentDemo={handleSwitchDemoUser}
          />
        )}
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const pendingCompetitions = allCompetitions.filter((c) => c.approval_status === "pending");

  return (
    <>
      <Layout
        user={user}
        activePage={activePage}
        setActivePage={setActivePage}
        stats={stats}
        demoAccounts={demoAccounts}
        onSwitchDemoUser={handleSwitchDemoUser}
        onLogout={handleLogout}
      >
        {activePage === "dashboard" && (
          <DashboardPage
            user={user}
            stats={stats}
            facultyDistribution={facultyDistribution}
            competitions={competitions}
            teams={teams}
            onNavigate={setActivePage}
            onOpenApplyTeam={handleOpenApplyModal}
          />
        )}

        {activePage === "competitions" && (
          <CompetitionsPage
            user={user}
            competitions={competitions}
            pendingCompetitions={pendingCompetitions}
            teams={teams}
            bookmarkedOnlyMode={false}
            onToggleBookmark={handleToggleBookmark}
            onRefreshAll={refreshData}
            onStartTeamForCompetition={handleStartTeamForCompetition}
            showToast={showToast}
          />
        )}

        {activePage === "bookmarks" && (
          <CompetitionsPage
            user={user}
            competitions={competitions}
            pendingCompetitions={pendingCompetitions}
            teams={teams}
            bookmarkedOnlyMode={true}
            onToggleBookmark={handleToggleBookmark}
            onRefreshAll={refreshData}
            onStartTeamForCompetition={handleStartTeamForCompetition}
            showToast={showToast}
          />
        )}

        {activePage === "templates" && (
          <Templates
            currentUser={user}
            onNavigate={setActivePage}
          />
        )}

        {activePage === "skpi" && (
          <SkpiNonLombaPage
            user={user}
            showToast={showToast}
          />
        )}

        {activePage === "network" && user.role === "student" && (
          <NetworkPage
            user={user}
            teams={teams}
            onOpenDirectChat={(userId) => {
              setInitialChatTarget({ type: "dm", userId });
              setActivePage("chat");
            }}
            onNavigate={setActivePage}
            onRefreshAll={refreshData}
            showToast={showToast}
          />
        )}

        {activePage === "matchmaking" && (
          <MatchmakingPage
            user={user}
            teams={teams}
            competitions={competitions}
            invitations={invitations}
            preselectedCompetition={preselectedComp}
            onClearPreselectedCompetition={() => setPreselectedComp(null)}
            onOpenApplyModal={handleOpenApplyModal}
            onOpenDirectChat={(userId) => {
              setInitialChatTarget({ type: "dm", userId });
              setActivePage("chat");
            }}
            onOpenTeamChat={(teamId) => {
              setInitialChatTarget({ type: "team", teamId });
              setActivePage("chat");
            }}
            onRefreshAll={refreshData}
            showToast={showToast}
          />
        )}

        {activePage === "chat" && (
          <ChatHubPage
            user={user}
            initialChatTarget={initialChatTarget}
            onClearChatTarget={() => setInitialChatTarget(null)}
            onRefreshStats={refreshStatsOnly}
            showToast={showToast}
          />
        )}

        {activePage === "portfolio" && user.role === "student" && (
          <PortfolioPage
            user={user}
            onUserUpdated={async (updatedUser) => {
              setUser(updatedUser);
              await refreshData();
            }}
            onLogout={handleLogout}
            showToast={showToast}
          />
        )}

        {activePage === "admin" && user.role === "admin" && (
          <AdminPanelPage
            mode="monitoring"
            pendingCompetitions={pendingCompetitions}
            allCompetitions={allCompetitions}
            onRefreshAll={refreshData}
            showToast={showToast}
          />
        )}

        {activePage === "simkatmawa" && user.role === "admin" && (
          <AdminPanelPage
            mode="simkatmawa"
            pendingCompetitions={pendingCompetitions}
            allCompetitions={allCompetitions}
            onRefreshAll={refreshData}
            showToast={showToast}
          />
        )}
      </Layout>

      {/* Global Apply to Team Modal */}
      {applyModalTeam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <form
            onSubmit={handleSubmitApplication}
            className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="px-2.5 py-0.5 rounded-full bg-sky-50 text-[#0369A1] text-[11px] font-bold">
                  {applyModalTeam.team_name} • {applyModalTeam.viewer_match?.match_score ?? 80}% Cocok
                </span>
                <h3 className="text-lg font-extrabold text-[#0F172A] mt-1">Ajukan Gabung Tim</h3>
                <p className="text-xs text-slate-500">{applyModalTeam.competition_title}</p>
              </div>
              <button
                type="button"
                onClick={() => setApplyModalTeam(null)}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-500"
              >
                <Icon name="X" className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Peran / Keahlian yang Anda Ajukan *
              </label>
              <input
                type="text"
                required
                value={applyForm.proposed_role}
                onChange={(e) => setApplyForm({ ...applyForm, proposed_role: e.target.value })}
                placeholder="cth: UI/UX Designer / Web Developer"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Pesan Singkat untuk Ketua Tim ({applyModalTeam.leader.name}) *
              </label>
              <textarea
                rows={3}
                required
                value={applyForm.message}
                onChange={(e) => setApplyForm({ ...applyForm, message: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setApplyModalTeam(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={applying}
                className="px-5 py-2 rounded-xl bg-[#1E3A8A] hover:bg-[#0F172A] text-white text-xs font-bold disabled:opacity-60"
              >
                {applying ? "Mengirim..." : "Kirim Lamaran Tim"}
              </button>
            </div>
          </form>
        </div>
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(<App />);
