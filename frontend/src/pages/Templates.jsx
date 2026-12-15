window.UTU = window.UTU || {};

window.UTU.Templates = function Templates({ currentUser, onNavigate }) {
  const Icon = window.UTU.Icon;
  const [templates, setTemplates] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState("");
  const [success, setSuccess] = React.useState("");
  const [selectedCategory, setSelectedCategory] = React.useState("Semua");
  const [showAddModal, setShowAddModal] = React.useState(false);
  const [editingTemplate, setEditingTemplate] = React.useState(null);
  const [templateToDelete, setTemplateToDelete] = React.useState(null);

  // Form add / edit template (admin)
  const [newTitle, setNewTitle] = React.useState("");
  const [newCategory, setNewCategory] = React.useState("Template Proposal");
  const [newDescription, setNewDescription] = React.useState("");
  const [newFileFormat, setNewFileFormat] = React.useState("DOCX");
  const [newDownloadUrl, setNewDownloadUrl] = React.useState("/templates/template_proposal_pkm_utu.docx");
  const [submitting, setSubmitting] = React.useState(false);

  const categories = [
    "Semua",
    "Template Proposal",
    "Surat Pengantar",
    "Lembar Pengesahan",
    "Panduan Lomba",
  ];

  const loadTemplates = async () => {
    try {
      setLoading(true);
      setError("");
      const res = await window.UTU.api.getTemplates(selectedCategory);
      setTemplates(res.templates || []);
    } catch (err) {
      setError(err.message || "Gagal memuat daftar template dokumen.");
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => {
    loadTemplates();
  }, [selectedCategory]);

  const openCreateModal = () => {
    setEditingTemplate(null);
    setNewTitle("");
    setNewCategory("Template Proposal");
    setNewDescription("");
    setNewFileFormat("DOCX");
    setNewDownloadUrl("/templates/template_proposal_pkm_utu.docx");
    setShowAddModal(true);
  };

  const openEditModal = (tpl) => {
    setEditingTemplate(tpl);
    setNewTitle(tpl.title || "");
    setNewCategory(tpl.category || "Template Proposal");
    setNewDescription(tpl.description || "");
    setNewFileFormat(tpl.file_format || "DOCX");
    setNewDownloadUrl(tpl.download_url || "/templates/template_proposal_pkm_utu.docx");
    setShowAddModal(true);
  };

  const handleSaveTemplate = async (e) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      setError("");
      const payload = {
        title: newTitle,
        category: newCategory,
        description: newDescription,
        file_format: newFileFormat,
        download_url: newDownloadUrl,
      };
      if (editingTemplate) {
        await window.UTU.api.updateTemplate(editingTemplate.id, payload);
        setSuccess("Template dokumen berhasil diperbarui!");
      } else {
        await window.UTU.api.createTemplate(payload);
        setSuccess("Template dokumen berhasil ditambahkan!");
      }
      setShowAddModal(false);
      setEditingTemplate(null);
      setNewTitle("");
      setNewDescription("");
      loadTemplates();
      setTimeout(() => setSuccess(""), 4000);
    } catch (err) {
      setError(err.message || "Gagal menyimpan template.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteTemplate = async () => {
    if (!templateToDelete) return;
    try {
      await window.UTU.api.deleteTemplate(templateToDelete.id);
      setSuccess("Template berhasil dihapus.");
      setTemplateToDelete(null);
      loadTemplates();
      setTimeout(() => setSuccess(""), 4000);
    } catch (err) {
      setError(err.message || "Gagal menghapus template.");
    }
  };

  const isAdmin = currentUser && currentUser.role === "admin";

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-sky-950 to-indigo-950 rounded-3xl p-6 sm:p-8 text-white border border-sky-500/20 shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-80 h-80 bg-sky-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-500/20 text-sky-300 text-xs font-semibold mb-3 border border-sky-400/30">
              <Icon name="file-text" className="w-3.5 h-3.5" />
              Pusat Berkas & Dokumen Resmi UTU
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              Pusat Unduhan Template Dokumen
            </h1>
            <p className="text-slate-300 text-xs sm:text-sm mt-1 max-w-2xl leading-relaxed">
              Unduh format dokumen standar kosong (Proposal PKM, Surat Pengantar Dekan, Lembar Pengesahan Pembimbing, dan Panduan SIMKATMAWA) untuk disesuaikan secara mandiri oleh mahasiswa Universitas Teuku Umar.
            </p>
          </div>

          {isAdmin && (
            <button
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 hover:from-sky-400 hover:to-indigo-500 text-white font-bold text-xs shadow-lg shadow-sky-500/20 transition-all self-start md:self-auto"
            >
              <Icon name="plus" className="w-4 h-4" />
              Tambah Template Baru
            </button>
          )}
        </div>
      </div>

      {/* Notifications */}
      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
          <Icon name="alert-circle" className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs flex items-center gap-2">
          <Icon name="check-circle-2" className="w-4 h-4 flex-shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* Filter Kategori */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setSelectedCategory(cat)}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 ${
              selectedCategory === cat
                ? "bg-sky-600 text-white shadow-md shadow-sky-500/20"
                : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
            }`}
          >
            {cat === "Semua" && <Icon name="layers" className="w-3.5 h-3.5" />}
            {cat === "Template Proposal" && <Icon name="file-text" className="w-3.5 h-3.5" />}
            {cat === "Surat Pengantar" && <Icon name="mail" className="w-3.5 h-3.5" />}
            {cat === "Lembar Pengesahan" && <Icon name="check-square" className="w-3.5 h-3.5" />}
            {cat === "Panduan Lomba" && <Icon name="book-open" className="w-3.5 h-3.5" />}
            {cat}
          </button>
        ))}
      </div>

      {/* Grid Templates */}
      {loading ? (
        <div className="bg-white rounded-3xl p-12 text-center border border-slate-200 shadow-sm text-slate-500 text-xs">
          <div className="inline-block animate-spin w-6 h-6 border-2 border-sky-600 border-t-transparent rounded-full mb-2"></div>
          <p>Memuat berkas template...</p>
        </div>
      ) : templates.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 text-center border border-slate-200 shadow-sm text-slate-500">
          <Icon name="file-question" className="w-10 h-10 text-slate-400 mx-auto mb-2" />
          <h3 className="text-sm font-bold text-slate-700">Tidak ada template dokumen</h3>
          <p className="text-xs text-slate-400 mt-1">Belum ada dokumen yang tersedia untuk kategori ini.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {templates.map((tpl) => (
            <div
              key={tpl.id}
              className="bg-white rounded-2xl p-5 border border-slate-200 hover:border-sky-300 shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div className="flex items-center gap-2">
                    <span className="w-8 h-8 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center font-bold text-xs border border-sky-100">
                      {tpl.file_format}
                    </span>
                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                      {tpl.category}
                    </span>
                  </div>
                  {isAdmin && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(tpl)}
                        className="text-slate-400 hover:text-sky-600 p-1 rounded-lg transition-colors"
                        title="Edit template"
                      >
                        <Icon name="pencil" className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setTemplateToDelete(tpl)}
                        className="text-slate-400 hover:text-rose-600 p-1 rounded-lg transition-colors"
                        title="Hapus template"
                      >
                        <Icon name="trash-2" className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>

                <h3 className="text-sm font-bold text-slate-900 group-hover:text-sky-600 transition-colors">
                  {tpl.title}
                </h3>
                <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                  {tpl.description}
                </p>
              </div>

              <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-[11px] text-slate-400">
                  Format: <strong className="text-slate-600">{tpl.file_format}</strong> &bull; Siap diedit
                </span>
                <a
                  href={tpl.download_url}
                  download
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 font-bold text-xs border border-sky-200 transition-all shadow-sm"
                >
                  <Icon name="download" className="w-3.5 h-3.5" />
                  Unduh Berkas
                </a>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Panduan Penggunaan Mandiri */}
      <div className="bg-sky-50/70 border border-sky-100 rounded-3xl p-5 sm:p-6 text-slate-700">
        <h4 className="text-xs font-bold text-sky-900 uppercase tracking-wider mb-2 flex items-center gap-2">
          <Icon name="info" className="w-4 h-4 text-sky-600" />
          Petunjuk Pengajuan Dokumen Lomba di Akademik dan Kemahasiswaan UTU
        </h4>
        <ul className="text-xs text-slate-600 space-y-1.5 list-disc list-inside">
          <li>Unduh template yang sesuai dengan kebutuhan kompetisi Anda.</li>
          <li>Isi bagian rincian tim, anggota lintas prodi, dosen pembimbing, dan judul karya ilmiah/kompetisi Anda.</li>
          <li>Bawa berkas yang telah ditandatangani Ketua Tim dan Dosen Pembimbing ke Akademik dan Kemahasiswaan UTU untuk mendapatkan cap dan pengesahan resmi Dekan/Wakil Rektor.</li>
        </ul>
      </div>

      {/* Modal Tambah / Edit Template (Admin) */}
      {showAddModal && (
        <div
          data-lenis-prevent
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in overflow-y-auto"
        >
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Icon name={editingTemplate ? "pencil" : "file-plus"} className="w-5 h-5 text-sky-600" />
                {editingTemplate ? "Edit Template Dokumen Admin" : "Tambah Template Dokumen Admin"}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowAddModal(false);
                  setEditingTemplate(null);
                }}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <Icon name="x" className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTemplate} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Judul Dokumen Template</label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Contoh: Template Form Pendaftaran Hackathon UTU 2026"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-sky-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Kategori</label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-sky-500 focus:outline-none bg-white"
                  >
                    <option value="Template Proposal">Template Proposal</option>
                    <option value="Surat Pengantar">Surat Pengantar</option>
                    <option value="Lembar Pengesahan">Lembar Pengesahan</option>
                    <option value="Panduan Lomba">Panduan Lomba</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Format Berkas</label>
                  <select
                    value={newFileFormat}
                    onChange={(e) => setNewFileFormat(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-sky-500 focus:outline-none bg-white"
                  >
                    <option value="DOCX">DOCX (Word)</option>
                    <option value="PDF">PDF (Dokumen)</option>
                    <option value="ZIP">ZIP (Paket Panduan)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Deskripsi & Petunjuk Pengisian</label>
                <textarea
                  required
                  rows={3}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Format dokumen standar untuk diisi mahasiswa..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-sky-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Tautan Unduhan (Lokal / URL)</label>
                <input
                  type="text"
                  required
                  value={newDownloadUrl}
                  onChange={(e) => setNewDownloadUrl(e.target.value)}
                  placeholder="/templates/nama_file.docx atau URL berkas"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-sky-500 focus:outline-none"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Dapat mengarah ke file statis folder <code>/templates/...</code> agar dapat diunduh secara offline.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-xs font-semibold rounded-xl text-slate-600 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-xs font-bold rounded-xl bg-sky-600 hover:bg-sky-500 text-white shadow-md shadow-sky-500/20"
                >
                  {submitting ? "Menyimpan..." : "Simpan Template"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Template (Kustom) */}
      {templateToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-rose-200 space-y-4">
            <h3 className="text-base font-extrabold text-slate-900">Hapus Template Dokumen?</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Template <strong className="text-slate-900">{templateToDelete.title}</strong> akan dihapus permanen dari daftar unduhan.
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setTemplateToDelete(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleDeleteTemplate}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm"
              >
                Ya, Hapus Template
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
