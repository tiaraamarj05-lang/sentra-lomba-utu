window.UTU = window.UTU || {};

window.UTU.ToastContainer = ({ toasts, onDismiss }) => {
  const { Icon } = window.UTU;
  if (!toasts.length) return null;

  return (
    <div className="fixed bottom-20 lg:bottom-4 right-0 sm:right-4 z-50 flex flex-col gap-2 max-w-sm w-full px-4 sm:px-0 pointer-events-none">
      {toasts.map((t) => {
        const isErr = t.type === "error";
        const isWarn = t.type === "warning";
        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-3 p-3.5 rounded-2xl shadow-lg border backdrop-blur-md transition-all ${
              isErr
                ? "bg-rose-50/95 border-rose-200 text-rose-900"
                : isWarn
                ? "bg-amber-50/95 border-amber-200 text-amber-900"
                : "bg-white/95 border-sky-200 text-[#0F172A]"
            }`}
          >
            <div
              className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${
                isErr
                  ? "bg-rose-100 text-rose-600"
                  : isWarn
                  ? "bg-amber-100 text-amber-700"
                  : "bg-sky-100 text-[#0284C7]"
              }`}
            >
              <Icon name={isErr ? "AlertCircle" : isWarn ? "Clock" : "CheckCircle2"} className="w-4 h-4" />
            </div>
            <p className="text-xs sm:text-sm font-medium flex-1 leading-snug pt-0.5">{t.message}</p>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              className="text-slate-400 hover:text-slate-700 p-0.5"
            >
              <Icon name="X" className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};

window.UTU.Layout = ({
  user,
  activePage,
  setActivePage,
  stats,
  demoAccounts,
  onSwitchDemoUser,
  onLogout,
  children,
}) => {
  const { Icon, VerifiedBadge, getInitials, api } = window.UTU;
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const [profileDropdownOpen, setProfileDropdownOpen] = React.useState(false);
  const [notifOpen, setNotifOpen] = React.useState(false);
  const [notifications, setNotifications] = React.useState([]);
  const [showScrollTop, setShowScrollTop] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    const loadNotif = async () => {
      if (!user || !api?.getNotifications) return;
      try {
        const res = await api.getNotifications();
        if (!cancelled) setNotifications(res.notifications || []);
      } catch (e) {}
    };
    loadNotif();
    return () => {
      cancelled = true;
    };
  }, [user && user.id, activePage]);

  React.useEffect(() => {
    const onScroll = () => {
      setShowScrollTop((window.scrollY || document.documentElement.scrollTop || 0) > 360);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const handleScrollTop = () => {
    if (window.UTU.lenis) {
      window.UTU.lenis.scrollTo(0, { duration: 0.85 });
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const isAdmin = user && user.role === "admin";

  // Menu items mapped with clear Lucide icons
  const studentNavItems = [
    {
      id: "dashboard",
      label: "Beranda",
      icon: "Home",
    },
    {
      id: "competitions",
      label: "Direktori Lomba",
      icon: "Trophy",
      badge: stats?.urgent_competitions > 0 ? stats.urgent_competitions : null,
      badgeColor: "bg-rose-500 text-white",
    },
    {
      id: "bookmarks",
      label: "Bookmark & Deadline",
      icon: "Bookmark",
      badge: stats?.my_bookmarks > 0 ? stats.my_bookmarks : null,
      badgeColor: "bg-sky-500 text-white",
    },
    {
      id: "matchmaking",
      label: "Team Matchmaking",
      icon: "Users",
      badge: stats?.pending_invitations_count > 0 ? stats.pending_invitations_count : null,
      badgeColor: "bg-emerald-500 text-white",
    },
    {
      id: "network",
      label: "Jaringan & Talenta",
      icon: "UserPlus",
      badge: stats?.pending_connections_count > 0 ? stats.pending_connections_count : null,
      badgeColor: "bg-sky-500 text-white",
    },
    {
      id: "chat",
      label: "Ruang Diskusi & Chat",
      icon: "MessageSquare",
      badge: stats?.unread_dm_count > 0 ? stats.unread_dm_count : null,
      badgeColor: "bg-amber-500 text-white",
    },
    {
      id: "templates",
      label: "Pusat Unduhan Template",
      icon: "FileText",
    },
    {
      id: "skpi",
      label: "Aktivitas & Poin SKPI",
      icon: "Award",
    },
    {
      id: "portfolio",
      label: "Profil & Lencana",
      icon: "UserCheck",
    },
  ];

  const adminNavItems = [
    {
      id: "dashboard",
      label: "Dashboard Admin",
      icon: "LayoutDashboard",
    },
    {
      id: "competitions",
      label: "Kelola & Kurasi Lomba",
      icon: "CheckCircle",
      badge: stats?.pending_verifications > 0 ? stats.pending_verifications : null,
      badgeColor: "bg-amber-500 text-white",
    },
    {
      id: "admin",
      label: "Monitoring Tim & Pendaftar",
      icon: "Users",
      badge: stats?.open_teams > 0 ? stats.open_teams : null,
      badgeColor: "bg-sky-500 text-white",
    },
    {
      id: "templates",
      label: "Kelola Template Dokumen",
      icon: "FileText",
    },
    {
      id: "skpi",
      label: "Validasi Poin SKPI",
      icon: "Award",
    },
    {
      id: "simkatmawa",
      label: "Rekap SIMKATMAWA",
      icon: "BarChart",
    },
  ];

  const navItems = isAdmin ? adminNavItems : studentNavItems;

  const studentDefault = demoAccounts.find((a) => a.role === "student");
  const adminAccount = demoAccounts.find((a) => a.role === "admin");

  const handleNav = (id) => {
    setActivePage(id);
    setMobileMenuOpen(false);
    if (window.UTU.lenis) {
      window.UTU.lenis.scrollTo(0, { immediate: true });
    }
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  };

  return (
    <div className="min-h-screen app-ambient-bg flex flex-col pt-16 lg:pt-20">
      {/* Top Navigation Bar (Fixed at top across all devices) */}
      <header className="fixed top-0 inset-x-0 z-40 bg-[#0F172A] text-white border-b border-slate-800 shadow-xl">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 lg:h-20 flex items-center justify-between gap-2 sm:gap-4">
          
          {/* SECTION 1 (KIRI): Logo UTU Asli + Judul Aplikasi */}
          <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
            <button
              type="button"
              onClick={() => handleNav("dashboard")}
              className="flex items-center gap-2.5 sm:gap-3 text-left focus:outline-none group min-w-0"
            >
              <div className="w-9 h-9 sm:w-10 sm:h-10 lg:w-11 lg:h-11 rounded-xl lg:rounded-2xl bg-white p-1 sm:p-1.5 flex items-center justify-center shadow-md shadow-sky-500/20 border border-white/40 shrink-0 group-hover:scale-105 transition-transform">
                <img
                  src="/assets/Logo_Universitas_Teuku_Umar.png"
                  alt="Logo Universitas Teuku Umar"
                  className="w-full h-full object-contain"
                  onError={(e) => {
                    e.target.style.display = 'none';
                    e.target.parentElement.innerHTML = '<span class="text-sky-950 font-black text-xs">UTU</span>';
                  }}
                />
              </div>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-extrabold tracking-tight text-white leading-tight truncate">
                  Sentra Lomba &amp; Kolaborasi
                </div>
                <p className="text-[10px] sm:text-[11px] text-slate-400 font-medium leading-tight mt-0.5 truncate">
                  Universitas Teuku Umar
                </p>
              </div>
            </button>
          </div>

          {/* SECTION 2 (TENGAH): Deretan Menu Ikon Terpusat & Seimbang (Laptop/Desktop >=1024px) */}
          <nav className="hidden lg:flex items-center justify-center gap-1.5 xl:gap-2 flex-1 max-w-3xl px-2">
            {navItems.map((item) => {
              const active = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  title={item.label}
                  className={`relative flex flex-col items-center justify-center transition-all duration-200 group ${
                    active
                      ? "px-3.5 py-1.5 rounded-2xl bg-gradient-to-b from-sky-500/25 to-sky-600/10 border border-sky-400/40 text-white shadow-inner"
                      : "w-11 h-11 rounded-2xl text-slate-400 hover:text-white hover:bg-slate-800/80 border border-transparent"
                  }`}
                >
                  {/* Icon */}
                  <div className="relative">
                    <Icon
                      name={item.icon}
                      className={`transition-transform duration-200 ${
                        active ? "w-5 h-5 text-sky-400 scale-105" : "w-5 h-5 group-hover:scale-110"
                      }`}
                    />
                    {/* Badge Notifikasi */}
                    {item.badge && (
                      <span
                        className={`absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-black flex items-center justify-center shadow-md ${
                          item.badgeColor || "bg-sky-500 text-white"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </div>

                  {/* Label Text: Hanya muncul pada tab AKTIF di bawah ikon */}
                  {active && (
                    <span className="text-[10px] font-bold text-sky-200 tracking-tight whitespace-nowrap mt-0.5 animate-fade-in">
                      {item.label}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* SECTION 3 (KANAN): Notifikasi & Kartu Profil Pengguna */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Lonceng Notifikasi Terpusat */}
            <div className="relative">
              <button
                type="button"
                title="Pusat Notifikasi"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setProfileDropdownOpen(false);
                }}
                className="relative p-2.5 rounded-2xl bg-slate-800/90 hover:bg-slate-800 border border-slate-700 text-slate-200 hover:text-white transition-all shadow-sm"
              >
                <Icon name="Bell" className="w-4 h-4" />
                {notifications.length > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-black flex items-center justify-center shadow">
                    {notifications.length}
                  </span>
                )}
              </button>

              {notifOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setNotifOpen(false)} />
                  <div className="fixed inset-x-3 top-[4.25rem] sm:inset-x-auto sm:top-auto sm:absolute sm:right-0 sm:mt-2 sm:w-80 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl p-3 z-20 text-slate-100 animate-fade-in">
                    <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-800">
                      <span className="text-xs font-extrabold text-white flex items-center gap-1.5">
                        <Icon name="Bell" className="w-3.5 h-3.5 text-sky-400" />
                        Pusat Notifikasi ({notifications.length})
                      </span>
                    </div>
                    {notifications.length === 0 ? (
                      <p className="text-xs text-slate-400 py-4 text-center">
                        Tidak ada notifikasi baru saat ini.
                      </p>
                    ) : (
                      <div className="space-y-1.5 max-h-72 overflow-y-auto custom-scroll">
                        {notifications.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              setNotifOpen(false);
                              if (n.page) setActivePage(n.page);
                            }}
                            className="w-full text-left p-2.5 rounded-xl bg-slate-800/70 hover:bg-slate-800 border border-slate-700/70 transition-colors"
                          >
                            <p className="text-xs font-bold text-white leading-snug">{n.title}</p>
                            <p className="text-[11px] text-slate-300 mt-0.5 leading-snug">{n.detail}</p>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Profil Dropdown Trigger */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileDropdownOpen((v) => !v)}
                className="flex items-center gap-2 p-1.5 pr-3 rounded-2xl bg-slate-800/90 hover:bg-slate-800 border border-slate-700 text-xs text-white transition-all shadow-sm group"
              >
                <div
                  className="w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs text-white shadow-sm shrink-0"
                  style={{ backgroundColor: user.avatar_color || "#0284C7" }}
                >
                  {isAdmin ? "ADM" : getInitials(user.name)}
                </div>
                <div className="text-left hidden sm:block max-w-[125px]">
                  <div className="font-bold truncate text-[11px] leading-tight text-white group-hover:text-sky-300">
                    {user.name}
                  </div>
                  <div className="text-[10px] text-slate-400 truncate leading-tight mt-0.5">
                    {isAdmin ? "Admin Akademik & Kemahasiswaan" : user.study_program}
                  </div>
                </div>
                <Icon name="ChevronDown" className="w-3.5 h-3.5 text-slate-400 group-hover:text-white" />
              </button>

              {/* Profile Dropdown Menu with Role Switcher inside */}
              {profileDropdownOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setProfileDropdownOpen(false)} />
                  <div className="fixed inset-x-3 top-[4.25rem] sm:inset-x-auto sm:top-auto sm:absolute sm:right-0 sm:mt-2 sm:w-80 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl p-3 z-20 text-slate-100 animate-fade-in">
                    
                    {/* Header info akun */}
                    <div className="p-2.5 rounded-xl bg-slate-800/60 border border-slate-700/60 mb-3 flex items-center gap-3">
                      <div
                        className="w-10 h-10 rounded-xl text-white text-xs font-bold flex items-center justify-center shrink-0 shadow-md"
                        style={{ backgroundColor: user.avatar_color || "#0284C7" }}
                      >
                        {isAdmin ? "ADM" : getInitials(user.name)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="text-xs font-bold text-white truncate">{user.name}</p>
                          {user.is_utu_verified && <VerifiedBadge compact={true} />}
                        </div>
                        <p className="text-[11px] text-slate-400 truncate">
                          {isAdmin ? "Akademik dan Kemahasiswaan UTU" : `${user.study_program} (NIM: ${user.nim})`}
                        </p>
                      </div>
                    </div>

                    {/* Action: Keluar / Logout */}
                    <div className="pt-2 border-t border-slate-800 flex flex-col gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setProfileDropdownOpen(false);
                          onLogout();
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-rose-400 hover:bg-rose-500/10 flex items-center gap-2 transition-colors"
                      >
                        <Icon name="LogOut" className="w-3.5 h-3.5" />
                        <span>Keluar / Logout</span>
                      </button>
                    </div>

                  </div>
                </>
              )}
            </div>

            {/* Mobile & iPad Hamburger Trigger */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden p-2 rounded-xl bg-slate-800 text-slate-200 border border-slate-700"
              aria-label="Toggle navigation"
            >
              <Icon name={mobileMenuOpen ? "X" : "Menu"} className="w-5 h-5" />
            </button>

          </div>
        </div>

        {/* Mobile & iPad Navigation Drawer (<1024px) */}
        {mobileMenuOpen && (() => {
          const M = window.UTU.motion || { div: "div", button: "button" };
          return (
          <M.div
            data-lenis-prevent
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="lg:hidden bg-slate-900 border-t border-slate-800 px-4 py-3 space-y-1 max-h-[75vh] overflow-y-auto"
          >
            {navItems.map((item, idx) => {
              const active = activePage === item.id;
              return (
                <M.button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  initial={{ opacity: 0, x: -10, y: -6 }}
                  animate={{ opacity: 1, x: 0, y: 0 }}
                  transition={{ duration: 0.22, delay: idx * 0.045, ease: "easeOut" }}
                  whileTap={{ scale: 0.98 }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-colors ${
                    active
                      ? "bg-sky-600 text-white font-bold"
                      : "text-slate-300 hover:bg-slate-800"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon name={item.icon} className="w-4 h-4 text-sky-400" />
                    <span>{item.label}</span>
                  </span>
                  {item.badge && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-sky-300">
                      {item.badge}
                    </span>
                  )}
                </M.button>
              );
            })}

            <M.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, delay: navItems.length * 0.045, ease: "easeOut" }}
              className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-end gap-2"
            >
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onLogout();
                }}
                className="text-xs font-semibold text-rose-400 flex items-center gap-1.5 ml-auto"
              >
                <Icon name="LogOut" className="w-3.5 h-3.5" />
                Keluar / Logout
              </button>
            </M.div>
          </M.div>
          );
        })()}
        {/* Thin Scroll Progress Bar */}
        <div className="h-[2.5px] w-full bg-slate-800/80 overflow-hidden">
          <div
            id="utu-scroll-progress"
            className="h-full w-full bg-gradient-to-r from-sky-400 via-indigo-400 to-amber-400 origin-left"
            style={{ transform: "scaleX(0)" }}
          />
        </div>
      </header>

      {/* Main Content Body */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-3.5 sm:p-6 lg:p-8 pb-24 lg:pb-8">
        {children}
      </main>

      {/* Smooth Back-to-Top Floating Button */}
      {showScrollTop && (
        <button
          type="button"
          onClick={handleScrollTop}
          aria-label="Kembali ke atas"
          className="fixed bottom-20 lg:bottom-6 right-4 z-30 p-2.5 sm:px-3.5 sm:py-2.5 rounded-2xl bg-[#0F172A]/90 hover:bg-[#1E3A8A] text-white border border-sky-400/30 shadow-xl backdrop-blur-md flex items-center gap-1.5 text-xs font-bold transition-all hover:-translate-y-0.5 no-print"
        >
          <Icon name="ArrowUp" className="w-4 h-4 text-[#38BDF8]" />
          <span className="hidden sm:inline">Ke Atas</span>
        </button>
      )}

      {/* Mobile & iPad Bottom Tab Bar (<1024px) */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#0F172A]/95 backdrop-blur-md border-t border-slate-800 px-1 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))] no-print">
        <div className="max-w-xl mx-auto grid grid-cols-5 gap-1">
          {(isAdmin
            ? navItems.slice(0, 5)
            : [
                navItems[0], // Beranda
                navItems[1], // Lomba
                navItems[3], // Matchmaking
                navItems[4], // Jaringan
                navItems[5], // Chat
              ]
          ).map((item) => {
            const active = activePage === item.id;
            const shortLabel =
              item.id === "dashboard"
                ? "Beranda"
                : item.id === "competitions"
                ? isAdmin
                  ? "Kurasi"
                  : "Lomba"
                : item.id === "matchmaking"
                ? "Tim"
                : item.id === "network"
                ? "Jaringan"
                : item.id === "chat"
                ? "Chat"
                : item.id === "admin"
                ? "Monitoring"
                : item.id === "templates"
                ? "Template"
                : "SIMKATMAWA";
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`relative flex flex-col items-center justify-center py-1 rounded-xl transition-colors ${
                  active ? "text-sky-400 bg-sky-500/15" : "text-slate-400 hover:text-white"
                }`}
              >
                <div className="relative">
                  <Icon name={item.icon} className="w-5 h-5" />
                  {item.badge && (
                    <span
                      className={`absolute -top-1.5 -right-2 min-w-[15px] h-3.5 px-1 rounded-full text-[9px] font-black flex items-center justify-center ${
                        item.badgeColor || "bg-sky-500 text-white"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </div>
                <span className="text-[10px] font-bold mt-0.5 truncate max-w-full px-0.5">
                  {shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white py-4 pb-20 lg:pb-4 text-center text-xs text-slate-500">
        <p>&copy; 2026 Akademik dan Kemahasiswaan UTU &bull; Universitas Teuku Umar</p>
      </footer>

    </div>
  );
};
