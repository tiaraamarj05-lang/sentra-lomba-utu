import inspect
import io
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from db import init_db
from server import SentraHandler, get_lan_ipv4_addresses, run_server


class _MockSocket:
    def __init__(self, raw_request: bytes):
        self._rfile = io.BytesIO(raw_request)
        self._wfile = io.BytesIO()

    def makefile(self, mode, *args, **kwargs):
        if "r" in mode:
            return self._rfile
        return self._wfile

    def sendall(self, data: bytes):
        self._wfile.write(data)

    def close(self):
        pass


class _DummyServer:
    server_name = "0.0.0.0"
    server_port = 8000


def call_handler(path, method="GET", data=None, token=None):
    body_bytes = json.dumps(data).encode("utf-8") if data is not None else b""
    headers = [
        f"{method} {path} HTTP/1.1",
        "Host: 127.0.0.1:8000",
        "Content-Type: application/json",
        f"Content-Length: {len(body_bytes)}",
    ]
    if token:
        headers.append(f"X-Auth-Token: {token}")
    raw_req = ("\r\n".join(headers) + "\r\n\r\n").encode("utf-8") + body_bytes

    sock = _MockSocket(raw_req)
    SentraHandler.log_message = lambda self, fmt, *args: None
    SentraHandler(sock, ("127.0.0.1", 50000), _DummyServer())

    raw_resp = sock._wfile.getvalue()
    head, _, body = raw_resp.partition(b"\r\n\r\n")
    head_lines = head.decode("utf-8", errors="replace").split("\r\n")
    status_code = int(head_lines[0].split(" ")[1])
    resp_headers = {}
    for line in head_lines[1:]:
        if ":" in line:
            k, v = line.split(":", 1)
            resp_headers[k.strip().lower()] = v.strip()

    ct = resp_headers.get("content-type", "")
    if "application/json" in ct:
        return status_code, json.loads(body.decode("utf-8"))
    return status_code, body.decode("utf-8", errors="replace")


def main():
    init_db(force_reset=True)

    # 0. Multi-device LAN binding & offline vendor assets check
    sig = inspect.signature(run_server)
    assert sig.parameters["host"].default == "0.0.0.0", "Server must default to 0.0.0.0"
    assert isinstance(get_lan_ipv4_addresses(), list)

    st, html = call_handler("/")
    assert st == 200 and "Sentra Lomba" in html, f"index.html failed: {st}"
    assert "/vendor/react.production.min.js" in html
    assert "/vendor/tailwindcss.js" in html
    assert "https://" not in html, "index.html must not depend on external HTTPS CDN links!"

    for vpath in [
        "/vendor/react.production.min.js",
        "/vendor/react-dom.production.min.js",
        "/vendor/babel.min.js",
        "/vendor/tailwindcss.js",
        "/vendor/lucide.min.js",
        "/vendor/gsap.min.js",
        "/vendor/ScrollTrigger.min.js",
        "/vendor/lenis.min.js",
        "/vendor/motion.min.js",
    ]:
        vst, vbody = call_handler(vpath)
        assert vst == 200 and len(vbody) > 5000, f"Vendor asset missing/empty: {vpath}"

    # 1. Static frontend JSX/JS check
    for fpath in [
        "/src/constants.js",
        "/src/api.js",
        "/src/components/AuthModal.jsx",
        "/src/components/LandingPage.jsx",
        "/src/components/Layout.jsx",
        "/src/pages/Dashboard.jsx",
        "/src/pages/Competitions.jsx",
        "/src/pages/Templates.jsx",
        "/src/pages/Network.jsx",
        "/src/pages/Matchmaking.jsx",
        "/src/pages/ChatHub.jsx",
        "/src/pages/Portfolio.jsx",
        "/src/pages/AdminPanel.jsx",
        "/src/App.jsx",
    ]:
        fst, fbody = call_handler(fpath)
        assert fst == 200 and len(fbody) > 200, f"Static file failed: {fpath}"

    # 2. Demo accounts check
    st, demos = call_handler("/api/demo-accounts")
    accounts = demos["accounts"]
    students = [a for a in accounts if a["role"] == "student"]
    admins = [a for a in accounts if a["role"] == "admin"]
    assert len(students) >= 6
    assert len(admins) == 1
    assert all(len(a["nim"]) == 13 and a["nim"].isdigit() for a in students), "Seeded student NIMs must be 13 digits"

    # 3. 1-click student login (Farhan)
    farhan = next(a for a in students if "farhan" in a["email"])
    aisyah = next(a for a in students if "aisyah" in a["email"])
    naufal = next(a for a in students if "naufal" in a["email"])
    st, login_res = call_handler("/api/auth/login", "POST", {"demo_user_id": farhan["id"]})
    assert st == 200
    student_token = login_res["token"]
    assert login_res["user"]["is_utu_verified"] is True

    # 4. Dashboard & Competitions check
    st, dash = call_handler("/api/dashboard", token=student_token)
    assert st == 200
    assert dash["stats"]["active_competitions"] >= 8
    assert dash["stats"]["urgent_competitions"] >= 2
    assert dash["stats"]["open_teams"] >= 4
    assert dash["stats"]["unread_dm_count"] >= 1
    assert dash["stats"]["pending_invitations_count"] >= 1

    st, comps_res = call_handler("/api/competitions", token=student_token)
    comps = comps_res["competitions"]
    assert len(comps) >= 8
    urgencies = {c["urgency"] for c in comps}
    assert {"critical", "warning", "safe"}.issubset(urgencies)

    # 5. Bookmark toggle persistence
    target_comp_id = comps[-1]["id"]
    was_bookmarked = comps[-1]["is_bookmarked"]
    st, bm = call_handler("/api/bookmarks/toggle", "POST", {"competition_id": target_comp_id}, token=student_token)
    assert bm["bookmarked"] is (not was_bookmarked)

    # 6. Student submits new competition -> pending (proof_url required for student)
    st, bad_sub = call_handler(
        "/api/competitions",
        "POST",
        {
            "title": "Lomba Inovasi Energi Pesisir 2026",
            "organizer": "Kementerian ESDM",
            "category": "PKM",
            "level": "Nasional",
            "deadline": "2026-12-20",
            "description": "Kompetisi riset energi terbarukan gelombang laut.",
        },
        token=student_token,
    )
    assert st == 400 and "bukti" in bad_sub["error"], "Student submission without proof_url should return 400"

    st, sub_comp = call_handler(
        "/api/competitions",
        "POST",
        {
            "title": "Lomba Inovasi Energi Pesisir 2026",
            "organizer": "Kementerian ESDM",
            "category": "PKM",
            "level": "Nasional",
            "deadline": "2026-12-20",
            "description": "Kompetisi riset energi terbarukan gelombang laut.",
            "proof_url": "https://esdm.go.id/lomba-pesisir-2026.pdf",
            "main_theme": "Energi Bersih Pesisir",
            "sub_themes": "Gelombang Laut, Panel Surya Terapung",
            "participant_rules": "Mahasiswa aktif S1/D4, 2-4 orang per tim",
            "registration_timeline": "1-20 Des 2026",
            "location": "Jakarta & Daring",
            "registration_fee": "Gratis",
            "available_categories": "PKM-RE, PKM-KC",
            "event_mode": "Hybrid",
            "proposal_template_url": "/templates/template_proposal_pkm_utu.docx",
            "booklet_url": "/templates/panduan_administrasi_simkatmawa_utu.pdf",
        },
        token=student_token,
    )
    assert st == 201 and sub_comp["competition"]["approval_status"] == "pending"
    assert sub_comp["competition"]["proof_url"] == "https://esdm.go.id/lomba-pesisir-2026.pdf"
    assert sub_comp["competition"]["main_theme"] == "Energi Bersih Pesisir"
    assert sub_comp["competition"]["event_mode"] == "Hybrid"
    assert sub_comp["competition"]["booklet_url"] == "/templates/panduan_administrasi_simkatmawa_utu.pdf"
    new_comp_id = sub_comp["competition"]["id"]

    # 7. Admin 1-click demo login + official credentials login
    st, admin_demo_login = call_handler("/api/auth/login", "POST", {"demo_user_id": admins[0]["id"]})
    assert st == 200 and admin_demo_login["user"]["role"] == "admin"
    st, admin_login = call_handler(
        "/api/auth/login",
        "POST",
        {"identifier": "admin@utu.ac.id", "password": "BiroUTU#2026"},
    )
    assert st == 200
    assert admin_login["user"]["role"] == "admin"
    assert admin_login["user"]["name"] == "Admin Tim Prestasi dan Kemahasiswaan"
    admin_token = admin_login["token"]
    st, ver = call_handler(
        f"/api/competitions/{new_comp_id}/verify",
        "PATCH",
        {"approval_status": "approved"},
        token=admin_token,
    )
    assert st == 200 and ver["competition"]["approval_status"] == "approved"

    # Farhan should now have contributor badge
    st, farhan_me = call_handler("/api/auth/me", token=student_token)
    assert farhan_me["user"]["is_competition_contributor"] is True
    assert farhan_me["user"]["approved_submissions_count"] >= 1

    # 7.1. Admin blocked from chat endpoints (privacy policy)
    st, admin_chat = call_handler("/api/chat/conversations", token=admin_token)
    assert st == 403 and "khusus untuk akun Mahasiswa" in admin_chat["error"]

    # 7.2. Templates management test (GET & POST & DELETE)
    st, tpls = call_handler("/api/templates", token=student_token)
    assert st == 200 and len(tpls["templates"]) >= 4

    st, add_tpl = call_handler(
        "/api/templates",
        "POST",
        {
            "title": "Template Formulir Biodata Tim UTU 2026",
            "category": "Panduan Lomba",
            "description": "Formulir biodata anggota tim resmi.",
            "file_format": "DOCX",
            "download_url": "/templates/panduan_administrasi_simkatmawa_utu.pdf",
        },
        token=admin_token,
    )
    assert st == 201
    new_tpl_id = add_tpl["template"]["id"]

    st, edit_tpl = call_handler(
        f"/api/templates/{new_tpl_id}",
        "PUT",
        {
            "title": "Template Formulir Biodata Tim UTU 2026 (Revisi)",
            "file_format": "PDF",
            "description": "Formulir biodata anggota tim resmi versi terbaru.",
        },
        token=admin_token,
    )
    assert st == 200
    assert edit_tpl["template"]["title"] == "Template Formulir Biodata Tim UTU 2026 (Revisi)"
    assert edit_tpl["template"]["file_format"] == "PDF"

    st, del_tpl = call_handler(f"/api/templates/{new_tpl_id}", "DELETE", token=admin_token)
    assert st == 200 and del_tpl["ok"] is True

    # 8. UTU NIM 13-digit validation on register
    for bad_nim in ["12345", "2405903010", "24059030109999", "24059030400AB"]:
        st, bad_reg = call_handler(
            "/api/auth/register",
            "POST",
            {
                "name": "Uji NIM Invalid",
                "nim": bad_nim,
                "email": "invalid@mhs.utu.ac.id",
                "password": "password123",
            },
        )
        assert st == 400 and "13 digit" in bad_reg["error"], f"Bad NIM {bad_nim} should fail with 400"

    # Valid registration with 13-digit NIM & @mhs.utu.ac.id
    st, reg = call_handler(
        "/api/auth/register",
        "POST",
        {
            "name": "Cut Intan Keumala",
            "nim": "2405903010015",
            "email": "intan.sipil@mhs.utu.ac.id",
            "password": "password123",
            "faculty": "Fakultas Teknik",
            "study_program": "Teknik Sipil",
            "semester": 4,
            "skills": ["UI/UX Design", "Public Speaking"],
            "competition_interests": ["GEMASTIK"],
        },
    )
    assert st == 201 and reg["user"]["is_utu_verified"] is True
    intan_token = reg["token"]

    st, prof = call_handler(
        "/api/students/me",
        "PUT",
        {"skills": ["UI/UX Design", "Public Speaking", "Video Editing"], "open_to_team": True},
        token=intan_token,
    )
    assert st == 200 and "Video Editing" in prof["user"]["skills"]

    st, teams_for_intan = call_handler("/api/teams", token=intan_token)
    farhan_team = next(t for t in teams_for_intan["teams"] if t["leader_id"] == farhan["id"])
    assert farhan_team["viewer_match"]["match_score"] > 50

    # Intan (not yet member) tries accessing Farhan's team chat -> 403 Forbidden
    st, forbidden_chat = call_handler(f"/api/chat/team/{farhan_team['id']}", token=intan_token)
    assert st == 403, f"Non-member should be blocked from team chat, got {st}"

    # Intan applies -> Farhan accepts -> Intan gains access to team chat!
    st, apply_res = call_handler(
        f"/api/teams/{farhan_team['id']}/apply",
        "POST",
        {"proposed_role": "UI/UX & Video Demo", "message": "Siap kolaborasi lintas prodi!"},
        token=intan_token,
    )
    assert st == 201

    st, teams_for_farhan = call_handler("/api/teams", token=student_token)
    farhan_view = next(t for t in teams_for_farhan["teams"] if t["id"] == farhan_team["id"])
    intan_app = next(a for a in farhan_view["applications"] if a["applicant_id"] == reg["user"]["id"])
    old_count = farhan_view["current_members_count"]

    st, acc_res = call_handler(
        f"/api/applications/{intan_app['id']}/respond",
        "POST",
        {"decision": "accepted"},
        token=student_token,
    )
    assert st == 200 and acc_res["decision"] == "accepted"

    st, teams_after = call_handler("/api/teams", token=student_token)
    farhan_after = next(t for t in teams_after["teams"] if t["id"] == farhan_team["id"])
    assert farhan_after["current_members_count"] == old_count + 1
    assert farhan_after["is_cross_prodi_team"] is True

    # 9. Smart candidate recommender for team
    st, cand_res = call_handler(
        f"/api/students?open_to_team=true&for_team_id={farhan_team['id']}",
        token=student_token,
    )
    assert len(cand_res["students"]) >= 6
    assert cand_res["students"][0]["match_info"]["match_score"] >= cand_res["students"][-1]["match_info"]["match_score"]

    # 10. Direct Message (DM) & Team Discussion Chat tests
    st, conv = call_handler("/api/chat/conversations", token=student_token)
    assert st == 200 and conv["total_unread_dm"] >= 1
    assert len(conv["team_rooms"]) >= 1

    # Farhan reads DM from Aisyah -> marks unread as read
    st, dm_aisyah = call_handler(f"/api/chat/direct/{aisyah['id']}", token=student_token)
    assert st == 200 and len(dm_aisyah["messages"]) >= 1

    # Intan sends DM to Farhan
    st, send_dm = call_handler(
        "/api/chat/direct",
        "POST",
        {"receiver_id": farhan["id"], "message": "Halo Farhan, saya sudah diterima di tim!"},
        token=intan_token,
    )
    assert st == 201

    st, conv_after = call_handler("/api/chat/conversations", token=student_token)
    intan_thread = next(t for t in conv_after["direct_threads"] if t["user_id"] == reg["user"]["id"])
    assert intan_thread["unread_count"] == 1

    # Intan now can read and post in Farhan's Team Discussion room
    st, tchat = call_handler(f"/api/chat/team/{farhan_team['id']}", token=intan_token)
    assert st == 200 and len(tchat["messages"]) >= 1
    st, send_tchat = call_handler(
        "/api/chat/team",
        "POST",
        {
            "team_id": farhan_team["id"],
            "message": "Wireframe halaman pelaporan banjir sudah saya perbarui.",
            "attachment_label": "Wireframe_Sipil_TI.fig",
        },
        token=intan_token,
    )
    assert st == 201 and send_tchat["message_item"]["attachment_label"] == "Wireframe_Sipil_TI.fig"

    # 11. Direct Invite flow (Naufal invites Intan to NutriCoast Digital UTU -> Intan accepts)
    st, naufal_login = call_handler("/api/auth/login", "POST", {"demo_user_id": naufal["id"]})
    naufal_token = naufal_login["token"]
    st, teams_naufal = call_handler("/api/teams", token=naufal_token)
    naufal_team = next(t for t in teams_naufal["teams"] if t["leader_id"] == naufal["id"])

    st, inv_send = call_handler(
        "/api/teams/invite",
        "POST",
        {
            "team_id": naufal_team["id"],
            "invitee_id": reg["user"]["id"],
            "message": "Intan, yuk bantu desain UX video edukasi LIDM kami!",
        },
        token=naufal_token,
    )
    assert st == 201
    inv_id = inv_send["id"]

    st, intan_invs = call_handler("/api/invitations", token=intan_token)
    assert any(i["id"] == inv_id and i["status"] == "pending" for i in intan_invs["received"])

    st, inv_acc = call_handler(
        f"/api/invitations/{inv_id}/respond",
        "POST",
        {"decision": "accepted"},
        token=intan_token,
    )
    assert st == 200 and inv_acc["decision"] == "accepted"

    # Intan should now be able to access NutriCoast team chat!
    st, tchat_naufal = call_handler(f"/api/chat/team/{naufal_team['id']}", token=intan_token)
    assert st == 200

    # 12. SIMKATMAWA Achievement & Certificate update + Team Finalization + Admin CSV export
    st, fin_res = call_handler(f"/api/teams/{farhan_team['id']}/finalize", "POST", token=student_token)
    assert st == 200 and fin_res["team"]["is_finalized"] is True

    st, ach_res = call_handler(
        f"/api/teams/{farhan_team['id']}/achievement",
        "PUT",
        {
            "competition_status": "Meraih Prestasi",
            "achievement_title": "Juara 1 Nasional Divisi UX GEMASTIK XIX",
            "achievement_level": "Nasional",
            "event_organizer": "BPTI Kemendikbudristek",
            "event_start_date": "2026-09-14",
            "event_end_date": "2026-09-17",
            "advisor_name": "Akhyar, S.Kom., M.Cs.",
            "mentor_nidn": "0014088902",
            "certificate_url": "https://utu.ac.id/sertifikat/juara1-gemastik-2026",
            "assignment_letter_url": "https://utu.ac.id/surat-tugas/gemastik-2026.pdf",
            "documentation_photo_url": "https://utu.ac.id/dokumentasi/gemastik-2026.jpg",
        },
        token=student_token,
    )
    assert st == 200 and ach_res["team"]["competition_status"] == "Meraih Prestasi"
    assert ach_res["team"]["docs_complete_count"] == 3
    assert ach_res["team"]["simkatmawa_status"] == "pending_verification"

    # Admin Biro requests revision then validates SIMKATMAWA
    st, rev_res = call_handler(
        f"/api/teams/{farhan_team['id']}/simkatmawa",
        "PATCH",
        {"simkatmawa_status": "needs_revision", "biro_notes": "Perjelas scan surat tugas."},
        token=admin_token,
    )
    assert st == 200 and rev_res["team"]["simkatmawa_status"] == "needs_revision"
    st, val_res = call_handler(
        f"/api/teams/{farhan_team['id']}/simkatmawa",
        "PATCH",
        {"simkatmawa_status": "verified", "biro_notes": "Berkas lengkap tervalidasi."},
        token=admin_token,
    )
    assert st == 200 and val_res["team"]["simkatmawa_status"] == "verified"

    st, sim = call_handler("/api/admin/simkatmawa", token=admin_token)
    assert st == 200 and sim["summary"]["total_teams"] >= 5 and sim["summary"]["achievements_count"] >= 1
    assert sim["summary"]["juara_1_count"] >= 2 and sim["summary"]["verified_count"] >= 2

    st, csv_text = call_handler(f"/api/admin/export-simkatmawa?token={admin_token}")
    assert st == 200
    for col in [
        "Tahun",
        "Nama Lomba",
        "Tingkat",
        "Penyelenggara",
        "Tanggal Pelaksanaan",
        "Capaian Juara",
        "Jenis Kepesertaan (Individu/Tim)",
        "Daftar NIM & Nama Mahasiswa",
        "Program Studi",
        "Dosen Pembimbing",
        "NIDN Pembimbing",
        "Status Kelengkapan Berkas",
        "Status Validasi SIMKATMAWA",
    ]:
        assert col in csv_text, f"Missing CSV column: {col}"
    assert "Juara 1 Nasional Divisi UX GEMASTIK XIX" in csv_text
    assert "0014088902" in csv_text
    assert "Tervalidasi SIMKATMAWA" in csv_text

    # Filtered CSV export check (e.g. team_tab=winners & faculty=Fakultas Ekonomi)
    st, filtered_csv = call_handler(
        f"/api/admin/export-simkatmawa?token={admin_token}&team_tab=winners&faculty=Fakultas%20Ekonomi"
    )
    assert st == 200
    assert "Juara 1 & Best Prototype Expo P2MW Aceh 2026" in filtered_csv
    assert "KKP Blue Economy Hackathon" not in filtered_csv

    # Excel (.xls) formatted export check
    st, excel_html = call_handler(f"/api/admin/export-simkatmawa?token={admin_token}&format=excel")
    assert st == 200
    assert "REKAPITULASI PRESTASI MAHASISWA" in excel_html
    assert "<table>" in excel_html and "Juara 1 Nasional Divisi UX GEMASTIK XIX" in excel_html

    # Admin Monitoring: Create temp team -> Edit via PUT /api/admin/teams/<id> -> Delete via DELETE /api/admin/teams/<id>
    st, temp_team_res = call_handler(
        "/api/teams",
        "POST",
        {
            "competition_id": new_comp_id,
            "team_name": "Tim Uji Admin Edit",
            "title": "Uji Edit dan Hapus Admin",
            "description": "Tim sementara untuk pengujian edit dan hapus admin.",
            "needed_roles": ["Backend"],
            "max_members": 3,
        },
        token=student_token,
    )
    assert st == 201
    temp_team_id = temp_team_res["team"]["id"]

    st, edit_team_res = call_handler(
        f"/api/admin/teams/{temp_team_id}",
        "PUT",
        {
            "team_name": "Tim Uji Admin Diedit",
            "max_members": 4,
            "advisor_name": "Dr. Admin Uji, M.T.",
            "mentor_nidn": "0011223344",
            "is_finalized": True,
        },
        token=admin_token,
    )
    assert st == 200
    assert edit_team_res["team"]["team_name"] == "Tim Uji Admin Diedit"
    assert edit_team_res["team"]["max_members"] == 4
    assert edit_team_res["team"]["is_finalized"] == 1

    st, del_team_res = call_handler(f"/api/admin/teams/{temp_team_id}", "DELETE", token=admin_token)
    assert st == 200 and del_team_res["ok"] is True

    st, missing_team_res = call_handler(
        f"/api/admin/teams/{temp_team_id}",
        "PUT",
        {"team_name": "Harusnya 404"},
        token=admin_token,
    )
    assert st == 404

    # 13. LinkedIn-style Student Connections (Mutualan) & Network Search test
    st, conn_list = call_handler("/api/connections", token=student_token)
    assert st == 200 and conn_list["stats"]["connected_count"] >= 2
    assert conn_list["stats"]["pending_received_count"] >= 1

    # Intan sends connection request to Farhan -> Farhan accepts -> mutual!
    st, req_conn = call_handler(
        "/api/connections/request",
        "POST",
        {"recipient_id": farhan["id"], "note": "Halo Farhan, mari mutualan!"},
        token=intan_token,
    )
    assert st == 201 and req_conn["status"] == "pending_sent"
    new_conn_id = req_conn["connection_id"]

    st, acc_conn = call_handler(
        f"/api/connections/{new_conn_id}/respond",
        "POST",
        {"decision": "accepted"},
        token=student_token,
    )
    assert st == 200 and acc_conn["decision"] == "accepted"

    st, stu_list = call_handler("/api/students?interest=GEMASTIK", token=intan_token)
    assert st == 200
    farhan_profile = next(s for s in stu_list["students"] if s["id"] == farhan["id"])
    assert farhan_profile["connection_status"] == "connected"
    assert farhan_profile["connections_count"] >= 3

    # Remove connection
    st, del_conn = call_handler(f"/api/connections/{new_conn_id}", "DELETE", token=intan_token)
    assert st == 200 and del_conn["ok"] is True

    # 13.5 Admin Biro Student Account Control (GET /api/admin/users & DELETE /api/admin/users/<id>)
    st, stu_denied = call_handler("/api/admin/users", token=student_token)
    assert st == 403
    st, admin_users_res = call_handler("/api/admin/users", token=admin_token)
    assert st == 200
    assert any(u["id"] == reg["user"]["id"] for u in admin_users_res["users"])
    assert all(u["email"] != "admin@utu.ac.id" for u in admin_users_res["users"])

    # 13.6 Forgot Password + Student Account Settings + Admin Edit & Reset Student Password
    reg_email = reg["user"]["email"]
    reg_nim = reg["user"]["nim"]
    reg_id = reg["user"]["id"]

    st, fp_bad = call_handler(
        "/api/auth/forgot-password",
        "POST",
        {"email": reg_email, "nim": "0000000000000", "new_password": "newpass123"},
    )
    assert st == 404
    st, fp_admin = call_handler(
        "/api/auth/forgot-password",
        "POST",
        {"email": "admin@utu.ac.id", "nim": "ADMIN-BAKM-UTU", "new_password": "newpass123"},
    )
    assert st == 403
    st, fp_ok = call_handler(
        "/api/auth/forgot-password",
        "POST",
        {"email": reg_email, "nim": reg_nim, "new_password": "newpass123"},
    )
    assert st == 200 and fp_ok["ok"] is True

    st, reg_login_1 = call_handler("/api/auth/login", "POST", {"identifier": reg_email, "password": "newpass123"})
    assert st == 200
    reg_token = reg_login_1["token"]

    st, acc_bad = call_handler(
        "/api/students/account",
        "PUT",
        {"email": reg_email, "current_password": "wrongpassword", "new_password": "updatedpass123"},
        token=reg_token,
    )
    assert st == 400
    st, acc_ok = call_handler(
        "/api/students/account",
        "PUT",
        {"email": reg_email, "current_password": "newpass123", "new_password": "updatedpass123"},
        token=reg_token,
    )
    assert st == 200
    st, reg_login_2 = call_handler("/api/auth/login", "POST", {"identifier": reg_email, "password": "updatedpass123"})
    assert st == 200

    st, adm_edit_stu = call_handler(
        f"/api/admin/users/{reg_id}",
        "PUT",
        {
            "name": "Mahasiswa Diedit Admin",
            "semester": 6,
            "new_password": "adminreset123",
        },
        token=admin_token,
    )
    assert st == 200 and adm_edit_stu["user"]["name"] == "Mahasiswa Diedit Admin"
    st, reg_login_3 = call_handler("/api/auth/login", "POST", {"identifier": reg_email, "password": "adminreset123"})
    assert st == 200

    st, del_denied = call_handler(f"/api/admin/users/{reg['user']['id']}", "DELETE", token=student_token)
    assert st == 403
    st, del_admin_denied = call_handler(f"/api/admin/users/{admins[0]['id']}", "DELETE", token=admin_token)
    assert st == 403
    st, del_student_ok = call_handler(f"/api/admin/users/{reg['user']['id']}", "DELETE", token=admin_token)
    assert st == 200 and del_student_ok["ok"] is True

    # Verify teams & competitions remain intact after student deletion
    st, teams_intact = call_handler("/api/teams", token=student_token)
    assert st == 200 and any(t["id"] == farhan_team["id"] for t in teams_intact["teams"])

    # 13.8 Extended National/Regional/General Competitions & SKPI Non-Lomba checks
    st, all_comps_res = call_handler("/api/competitions", token=student_token)
    assert st == 200
    comp_titles = {c["title"] for c in all_comps_res["competitions"]}
    for required_title in [
        "Pekan Ilmiah Mahasiswa Nasional (PIMNAS)",
        "PKM Kewirausahaan (PKM-K)",
        "PKM Riset Eksakta (PKM-RE)",
        "PKM Riset Sosial Humaniora (PKM-RSH)",
        "PKM Pengabdian Masyarakat (PKM-PM)",
        "PKM Penerapan Ilmu Pengetahuan dan Teknologi (PKM-PI)",
        "PKM Karsa Cipta (PKM-KC)",
        "PKM Karya Inovatif (PKM-KI)",
        "PKM Video Gagasan Konstruktif (PKM-VGK)",
        "PKM Gagasan Futuristik Tertulis (PKM-GFT)",
        "PKM Artikel Ilmiah (PKM-AI)",
        "Pemilihan Mahasiswa Berprestasi (PILMAPRES) RISTEKDIKTI",
        "Kompetisi Debat Mahasiswa Indonesia (KDMI)",
        "National University Debating Championship (NUDC)",
        "Olimpiade Nasional Matematika dan Ilmu Pengetahuan Alam (KN-MIPA)",
        "Kontes Robot Indonesia (KRI) — Tingkat Wilayah & Nasional",
        "Kompetisi Bangunan Gedung Indonesia (KBGI)",
        "Kompetisi Jembatan Indonesia (KJI)",
        "Kontes Mobil Hemat Energi (KMHE)",
        "Kontes Kapal Cepat Tak Berawak Nasional (KKCTBN)",
        "Kompetisi Mahasiswa Nasional Bidang Ilmu Bisnis, Manajemen, dan Keuangan (KMBK)",
        "Program Pembinaan Mahasiswa Wirausaha (P2MW) Tingkat Nasional",
        "Program Inovasi Wirausaha Digital Mahasiswa (IWDM)",
        "Talenta Inovasi Indonesia",
        "Pekan Seni Mahasiswa Nasional (PEKSIMINAS) & Daerah (PEKSIMIDA)",
        "Pekan Olahraga Mahasiswa Nasional (POMNAS) & Daerah (POMDA)",
        "Paduan Suara Mahasiswa Nasional",
        "Musabaqah Tilawatil Qur’an Mahasiswa Tingkat Nasional (MTQMN)",
        "ABDIDAYA ORMAWA",
        "Program Penguatan Kapasitas Organisasi Kemahasiswaan (PPK ORMAWA)",
        "Lomba Karya Tulis Ilmiah (LKTI) & Inovasi (Umum / Kampus / Eksternal)",
        "Kompetisi Kewirausahaan & Business Plan (Umum / Eksternal)",
        "Lomba Poster Ilmiah & Kampanye Kreatif (Tingkat Kampus hingga Internasional)",
        "Lomba Berhitung Cepat & Matematika Terapan",
        "Kompetisi Mandiri (Perguruan Tinggi & Lembaga Eksternal Lainnya)",
    ]:
        assert required_title in comp_titles, f"Missing competition: {required_title}"

    # SKPI Non-Lomba workflow
    st, skpi_list = call_handler("/api/skpi-activities", token=student_token)
    assert st == 200 and skpi_list["summary"]["total_points"] >= 35
    st, skpi_new = call_handler(
        "/api/skpi-activities",
        "POST",
        {
            "title": "Ketua Panitia Kuliah Umum Agro-Marine UTU",
            "category": "Kepanitiaan & Event",
            "role_position": "Ketua Panitia",
            "level": "Universitas",
            "organizer": "Universitas Teuku Umar",
            "activity_date": "2026-12-01",
            "description": "Mengelola kegiatan kuliah umum lintas fakultas.",
        },
        token=student_token,
    )
    assert st == 201 and skpi_new["activity"]["status"] == "pending"
    skpi_id = skpi_new["activity"]["id"]

    st, skpi_val = call_handler(
        f"/api/skpi-activities/{skpi_id}/verify",
        "PATCH",
        {"status": "verified", "admin_notes": "SK Panitia valid.", "skpi_points": 20},
        token=admin_token,
    )
    assert st == 200 and skpi_val["activity"]["status"] == "verified" and skpi_val["activity"]["skpi_points"] == 20

    st, skpi_del = call_handler(f"/api/skpi-activities/{skpi_id}", "DELETE", token=admin_token)
    assert st == 200 and skpi_del["ok"] is True

    # 13.9 Notifications, Audit Logs, Upload Validation & Auto-Synced SIMKATMAWA -> SKPI
    st, bad_upload = call_handler(
        "/api/skpi-activities",
        "POST",
        {
            "title": "Uji File Tidak Valid",
            "category": "Kepanitiaan & Event",
            "proof_url": "data:text/plain;base64,SGVsbG8=",
        },
        token=student_token,
    )
    assert st == 400

    st, skpi_after_simkat = call_handler("/api/skpi-activities", token=student_token)
    assert st == 200
    assert any("Juara 1 Nasional Divisi UX GEMASTIK XIX" in a["title"] for a in skpi_after_simkat["activities"])

    st, stu_notif = call_handler("/api/notifications", token=student_token)
    assert st == 200 and "notifications" in stu_notif
    st, adm_notif = call_handler("/api/notifications", token=admin_token)
    assert st == 200 and "notifications" in adm_notif

    st, audit_denied = call_handler("/api/admin/audit-logs", token=student_token)
    assert st == 403
    st, audit_ok = call_handler("/api/admin/audit-logs", token=admin_token)
    assert st == 200 and len(audit_ok["logs"]) >= 1

    # 14. Reset demo DB restricted to Admin Biro only
    st, unauth_reset = call_handler("/api/demo/reset", "POST")
    assert st == 401
    st, student_reset = call_handler("/api/demo/reset", "POST", token=student_token)
    assert st == 403
    st, reset_res = call_handler("/api/demo/reset", "POST", token=admin_token)
    assert st == 200 and reset_res["ok"] is True

    print("ALL 14 ENHANCED E2E CHECKS PASSED SUCCESSFULLY!")


if __name__ == "__main__":
    main()
