window.UTU = window.UTU || {};

const TOKEN_KEY = "sentra_utu_token";

window.UTU.api = {
  getToken() {
    return localStorage.getItem(TOKEN_KEY) || "";
  },
  setToken(token) {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  },
  async request(path, options = {}) {
    const token = this.getToken();
    const headers = {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    };
    if (token) {
      headers["X-Auth-Token"] = token;
    }

    const res = await fetch(path, {
      ...options,
      headers,
    });

    const contentType = res.headers.get("Content-Type") || "";
    if (contentType.includes("application/json")) {
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Terjadi kesalahan pada server.");
      }
      return data;
    }

    if (!res.ok) {
      throw new Error("Gagal memproses permintaan.");
    }
    return res;
  },
  getDemoAccounts() {
    return this.request("/api/demo-accounts");
  },
  login(payload) {
    return this.request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  register(payload) {
    return this.request("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  me() {
    return this.request("/api/auth/me");
  },
  logout() {
    return this.request("/api/auth/logout", { method: "POST" });
  },
  forgotPassword(payload) {
    return this.request("/api/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  updateAccountSettings(payload) {
    return this.request("/api/students/account", {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },
  updateAdminUser(userId, payload) {
    return this.request(`/api/admin/users/${userId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },
  getDashboard() {
    return this.request("/api/dashboard");
  },
  getCompetitions(params = {}) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") qs.set(k, v);
    });
    return this.request(`/api/competitions?${qs.toString()}`);
  },
  createCompetition(payload) {
    return this.request("/api/competitions", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  verifyCompetition(id, approval_status) {
    return this.request(`/api/competitions/${id}/verify`, {
      method: "PATCH",
      body: JSON.stringify({ approval_status }),
    });
  },
  toggleBookmark(competition_id) {
    return this.request("/api/bookmarks/toggle", {
      method: "POST",
      body: JSON.stringify({ competition_id }),
    });
  },
  getStudents(params = {}) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") qs.set(k, v);
    });
    return this.request(`/api/students?${qs.toString()}`);
  },
  updateProfile(payload) {
    return this.request("/api/students/me", {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },
  getTeams() {
    return this.request("/api/teams");
  },
  createTeam(payload) {
    return this.request("/api/teams", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  applyToTeam(teamId, payload) {
    return this.request(`/api/teams/${teamId}/apply`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  respondToApplication(appId, decision) {
    return this.request(`/api/applications/${appId}/respond`, {
      method: "POST",
      body: JSON.stringify({ decision }),
    });
  },
  getInvitations() {
    return this.request("/api/invitations");
  },
  inviteToTeam(payload) {
    return this.request("/api/teams/invite", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  respondToInvitation(invId, decision) {
    return this.request(`/api/invitations/${invId}/respond`, {
      method: "POST",
      body: JSON.stringify({ decision }),
    });
  },
  updateTeamAchievement(teamId, payload) {
    return this.request(`/api/teams/${teamId}/achievement`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },
  getChatConversations() {
    return this.request("/api/chat/conversations");
  },
  getDirectMessages(userId) {
    return this.request(`/api/chat/direct/${userId}`);
  },
  sendDirectMessage(payload) {
    return this.request("/api/chat/direct", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  getTeamMessages(teamId) {
    return this.request(`/api/chat/team/${teamId}`);
  },
  sendTeamMessage(payload) {
    return this.request("/api/chat/team", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  getAdminSimkatmawa() {
    return this.request("/api/admin/simkatmawa");
  },
  getAdminUsers() {
    return this.request("/api/admin/users");
  },
  deleteAdminUser(userId) {
    return this.request(`/api/admin/users/${userId}`, { method: "DELETE" });
  },
  validateTeamSimkatmawa(teamId, payload) {
    return this.request(`/api/teams/${teamId}/simkatmawa`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },
  updateAdminTeam(teamId, payload) {
    return this.request(`/api/admin/teams/${teamId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },
  deleteAdminTeam(teamId) {
    return this.request(`/api/admin/teams/${teamId}`, {
      method: "DELETE",
    });
  },
  async exportSimkatmawaCsv(filters = {}) {
    const token = this.getToken();
    const exportFormat = filters.format === "excel" ? "excel" : "csv";
    const qs = new URLSearchParams({ token, format: exportFormat });
    Object.entries(filters).forEach(([k, v]) => {
      if (k !== "format" && v !== undefined && v !== null && v !== "" && v !== "Semua") {
        qs.set(k, v);
      }
    });
    const url = `/api/admin/export-simkatmawa?${qs.toString()}`;
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error("Gagal mengekspor data SIMKATMAWA.");
    }
    const blob = await res.blob();
    const downloadUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = downloadUrl;
    const ext = exportFormat === "excel" ? "xls" : "csv";
    a.download = `rekap-simkatmawa-utu-${new Date().toISOString().slice(0, 10)}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(downloadUrl);
  },
  finalizeTeam(teamId) {
    return this.request(`/api/teams/${teamId}/finalize`, {
      method: "POST",
    });
  },
  getTemplates(category = "Semua") {
    const qs = category && category !== "Semua" ? `?category=${encodeURIComponent(category)}` : "";
    return this.request(`/api/templates${qs}`);
  },
  createTemplate(payload) {
    return this.request("/api/templates", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  updateTemplate(id, payload) {
    return this.request(`/api/templates/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },
  deleteTemplate(id) {
    return this.request(`/api/templates/${id}`, {
      method: "DELETE",
    });
  },
  getSkpiActivities() {
    return this.request("/api/skpi-activities");
  },
  getNotifications() {
    return this.request("/api/notifications");
  },
  getAdminAuditLogs() {
    return this.request("/api/admin/audit-logs");
  },
  createSkpiActivity(payload) {
    return this.request("/api/skpi-activities", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  verifySkpiActivity(id, payload) {
    return this.request(`/api/skpi-activities/${id}/verify`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },
  deleteSkpiActivity(id) {
    return this.request(`/api/skpi-activities/${id}`, {
      method: "DELETE",
    });
  },
  getConnections() {
    return this.request("/api/connections");
  },
  requestConnection(recipient_id, note = "") {
    return this.request("/api/connections/request", {
      method: "POST",
      body: JSON.stringify({ recipient_id, note }),
    });
  },
  respondConnection(connId, decision) {
    return this.request(`/api/connections/${connId}/respond`, {
      method: "POST",
      body: JSON.stringify({ decision }),
    });
  },
  removeConnection(connId) {
    return this.request(`/api/connections/${connId}`, {
      method: "DELETE",
    });
  },
  resetDemo() {
    return this.request("/api/demo/reset", { method: "POST" });
  },
};
