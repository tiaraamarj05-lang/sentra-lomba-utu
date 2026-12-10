window.UTU = window.UTU || {};

window.UTU.FACULTIES = {
  "Fakultas Teknik": [
    "Teknologi Informasi",
    "Teknik Sipil",
    "Teknik Mesin",
    "Teknik Industri",
  ],
  "Fakultas Pertanian": [
    "Agribisnis",
    "Agroteknologi",
    "Teknologi Hasil Pertanian",
  ],
  "Fakultas Perikanan dan Ilmu Kelautan": [
    "Akuakultur",
    "Sumberdaya Akuatik",
    "Perikanan Tangkap",
    "Ilmu Kelautan",
  ],
  "Fakultas Ekonomi": [
    "Ekonomi Pembangunan",
    "Manajemen",
    "Akuntansi",
  ],
  "Fakultas Kesehatan Masyarakat": [
    "Ilmu Kesehatan Masyarakat",
    "Gizi",
  ],
  "Fakultas Ilmu Sosial dan Ilmu Politik": [
    "Ilmu Administrasi Negara",
    "Ilmu Komunikasi",
    "Sosiologi",
    "Ilmu Hukum",
  ],
};

window.UTU.COMPETITION_CATEGORIES = [
  "PKM",
  "PIMNAS & PILMAPRES",
  "GEMASTIK",
  "KMI Expo",
  "LIDM",
  "Hackathon",
  "Data Science",
  "Debat (KDMI/NUDC)",
  "Sains & Teknologi",
  "Karya Tulis Ilmiah",
  "Business Plan",
  "Desain UI/UX",
  "Poster & Umum",
  "Seni, Olahraga & Keagamaan",
  "Ormawa & Pengabdian",
];

window.UTU.COMPETITION_LEVELS = ["Regional", "Nasional", "Internasional"];

window.UTU.TEAM_COMPETITION_STATUSES = [
  "Proses Seleksi",
  "Terdaftar Lomba",
  "Lolos Finalis",
  "Meraih Prestasi",
];

window.UTU.isUtuEmail = (email) => {
  const em = (email || "").trim().toLowerCase();
  return em.endsWith("@utu.ac.id") || em.endsWith("@mhs.utu.ac.id");
};

window.UTU.formatChatTime = (isoStr) => {
  if (!isoStr) return "";
  try {
    const d = new Date(isoStr);
    const now = new Date();
    const sameDay = d.toDateString() === now.toDateString();
    const hm = d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
    if (sameDay) return hm;
    const dm = d.toLocaleDateString("id-ID", { day: "numeric", month: "short" });
    return `${dm}, ${hm}`;
  } catch (e) {
    return "";
  }
};

window.UTU.SKILL_SUGGESTIONS = [
  "Web Developer",
  "UI/UX Design",
  "React & Tailwind",
  "Backend API",
  "Data Science",
  "Python Analytics",
  "Penulis KTI",
  "Public Speaking",
  "Business Analyst",
  "Pitch Deck",
  "Financial Modeling",
  "Video Editing",
  "Content Strategy",
  "Copywriting",
  "IoT Prototyping",
  "Marine GIS",
  "Riset Pasar Agro",
  "Manajemen Proyek",
];

window.UTU.getInitials = (name) => {
  if (!name) return "U";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

window.UTU.getUrgencyStyle = (urgency) => {
  switch (urgency) {
    case "critical":
      return {
        badge: "bg-rose-50 text-rose-700 border-rose-200",
        dot: "bg-rose-500",
        text: "text-rose-600",
        icon: "AlertTriangle",
      };
    case "warning":
      return {
        badge: "bg-amber-50 text-amber-800 border-amber-300",
        dot: "bg-amber-500",
        text: "text-amber-700",
        icon: "Hourglass",
      };
    case "safe":
      return {
        badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
        dot: "bg-emerald-500",
        text: "text-emerald-700",
        icon: "CalendarCheck",
      };
    case "coming_soon":
      return {
        badge: "bg-amber-400/20 text-amber-300 border-amber-400/50",
        dot: "bg-amber-400",
        text: "text-amber-400",
        icon: "Sparkles",
      };
    default:
      return {
        badge: "bg-slate-100 text-slate-600 border-slate-200",
        dot: "bg-slate-400",
        text: "text-slate-500",
        icon: "Clock",
      };
  }
};

window.UTU.formatDateID = (dateStr) => {
  if (!dateStr) return "-";
  try {
    const d = new Date(dateStr + "T00:00:00");
    return d.toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch (e) {
    return dateStr;
  }
};

const _iconHtmlCache = {};

window.UTU.Icon = ({ name, className = "w-4 h-4", strokeWidth = 2 }) => {
  const lucideObj = window.lucide || {};
  const icons = lucideObj.icons || {};
  const rawName = (name || "").trim();
  const pascalName = rawName
    ? rawName
        .split(/[-_\s]+/)
        .filter(Boolean)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join("")
    : "";
  const camelName = rawName ? rawName.charAt(0).toLowerCase() + rawName.slice(1) : "";
  const kebabName = rawName
    ? rawName.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase()
    : "";
  const iconDef =
    icons[rawName] ||
    icons[pascalName] ||
    icons[camelName] ||
    icons[kebabName] ||
    lucideObj[rawName] ||
    lucideObj[pascalName];

  const getSvgInnerHtml = () => {
    if (!iconDef) return null;
    const cacheKey = pascalName || rawName;
    if (_iconHtmlCache[cacheKey] !== undefined) return _iconHtmlCache[cacheKey];

    try {
      if (window.lucide && typeof window.lucide.createElement === "function") {
        const el = window.lucide.createElement(iconDef);
        if (el && typeof el.innerHTML === "string" && el.innerHTML.trim().length > 0) {
          _iconHtmlCache[cacheKey] = el.innerHTML;
          return el.innerHTML;
        }
      }
    } catch (e) {
      // Fallback to structural parsing below
    }

    try {
      let children = [];
      if (Array.isArray(iconDef)) {
        if (iconDef[0] === "svg" && Array.isArray(iconDef[2])) {
          children = iconDef[2];
        } else if (Array.isArray(iconDef[0])) {
          children = iconDef;
        }
      }
      if (children.length > 0) {
        const html = children
          .filter((c) => Array.isArray(c) && typeof c[0] === "string")
          .map(([tag, attrs]) => {
            const attrStr = Object.entries(attrs || {})
              .map(([k, v]) => `${k}="${String(v).replace(/"/g, "&quot;")}"`)
              .join(" ");
            return `<${tag} ${attrStr} />`;
          })
          .join("");
        _iconHtmlCache[cacheKey] = html;
        return html;
      }
    } catch (e) {
      return null;
    }
    return null;
  };

  const innerHtml = getSvgInnerHtml();

  if (!innerHtml) {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="8" />
        <path d="M12 8v4l2.5 2.5" />
      </svg>
    );
  }

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: innerHtml }}
    />
  );
};

window.UTU.VerifiedBadge = ({ compact = false }) => {
  const { Icon } = window.UTU;
  return (
    <span
      title="Akun Email Resmi Universitas Teuku Umar (@utu.ac.id / @mhs.utu.ac.id)"
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-100/90 text-[#0369A1] border border-sky-200 text-[10px] font-bold shrink-0"
    >
      <Icon name="BadgeCheck" className="w-3 h-3 text-[#0284C7]" />
      {!compact && <span>Terverifikasi Kampus</span>}
    </span>
  );
};

window.UTU.readAndCompressFile = (file, maxSizeMB = 2) => {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error("Tidak ada berkas yang dipilih."));
      return;
    }
    const maxBytes = maxSizeMB * 1024 * 1024;
    const isImage = file.type && file.type.startsWith("image/");
    const isPdf = file.type === "application/pdf" || (file.name || "").toLowerCase().endsWith(".pdf");

    if (!isImage && !isPdf) {
      reject(new Error("Format berkas harus berupa gambar (.jpg, .png, .webp) atau dokumen PDF."));
      return;
    }
    if (file.size > maxBytes * (isImage ? 2.5 : 1)) {
      reject(new Error(`Ukuran berkas terlalu besar. Maksimal ${maxSizeMB} MB.`));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca berkas."));
    reader.onload = () => {
      const dataUrl = reader.result;
      if (!isImage) {
        resolve(dataUrl);
        return;
      }
      // Compress image lightly via Canvas so it fits cleanly in DB
      const img = new Image();
      img.onerror = () => resolve(dataUrl);
      img.onload = () => {
        try {
          const maxDim = 1280;
          let w = img.width;
          let h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w > h) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            } else {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, w, h);
          const compressed = canvas.toDataURL("image/jpeg", 0.78);
          resolve(compressed.length < dataUrl.length ? compressed : dataUrl);
        } catch (err) {
          resolve(dataUrl);
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
};

// Safe Motion (Framer Motion UMD) helper with plain element fallback
window.UTU.motion = (window.Motion && window.Motion.motion) || {
  div: "div",
  button: "button",
  span: "span",
};
