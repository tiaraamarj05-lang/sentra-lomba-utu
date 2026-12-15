import csv
import html
import io
import json
import mimetypes
mimetypes.add_type("application/vnd.openxmlformats-officedocument.wordprocessingml.document", ".docx")
mimetypes.add_type("application/pdf", ".pdf")
import os
import re
import secrets
import socket
import sys
import threading
import time
from datetime import datetime, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any, Dict, List, Optional
from urllib.parse import parse_qs, urlparse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from db import IS_POSTGRES, get_connection, hash_password, init_db
from matchmaking import compute_deadline_meta, compute_match_score

FRONTEND_DIR = os.path.abspath(
    os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "frontend")
)
ROOT_DIR = os.path.abspath(
    os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
)

AVATAR_COLORS = [
    "#1E3A8A",
    "#0284C7",
    "#0F766E",
    "#0369A1",
    "#1D4ED8",
    "#0EA5E9",
    "#0F172A",
]

ENABLE_ADMIN_DEMO = os.environ.get("ENABLE_ADMIN_DEMO", "true").strip().lower() == "true"

_RATE_LIMIT_LOCK = threading.Lock()
_RATE_LIMIT_BUCKETS: Dict[str, List[float]] = {}


def _check_rate_limit(key: str, max_calls: int = 20, window_sec: int = 60) -> bool:
    now = time.time()
    with _RATE_LIMIT_LOCK:
        bucket = [t for t in _RATE_LIMIT_BUCKETS.get(key, []) if now - t < window_sec]
        if len(bucket) >= max_calls:
            _RATE_LIMIT_BUCKETS[key] = bucket
            return False
        bucket.append(now)
        _RATE_LIMIT_BUCKETS[key] = bucket
        return True


def _validate_proof_url(val: str) -> Optional[str]:
    v = (val or "").strip()
    if not v:
        return None
    if v.startswith("data:"):
        if len(v) > 3_200_000:
            return "Ukuran berkas unggahan terlalu besar (maksimal ~2 MB)."
        allowed_prefixes = (
            "data:image/jpeg;base64,",
            "data:image/jpg;base64,",
            "data:image/png;base64,",
            "data:image/webp;base64,",
            "data:application/pdf;base64,",
        )
        if not v.startswith(allowed_prefixes):
            return "Format berkas harus berupa gambar (JPG, PNG, WEBP) atau PDF."
        return None
    if v.startswith("http://") or v.startswith("https://") or v.startswith("/templates/"):
        return None
    return "Tautan berkas harus berupa URL http/https atau unggahan file langsung."


def log_audit(
    conn: Any,
    actor: Optional[Dict[str, Any]],
    action: str,
    target_type: str = "",
    target_id: Optional[int] = None,
    details: str = "",
) -> None:
    try:
        conn.execute(
            """
            INSERT INTO audit_logs (actor_id, actor_name, action, target_type, target_id, details, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                actor["id"] if actor else None,
                actor["name"] if actor else "Sistem",
                action,
                target_type,
                target_id,
                details,
                datetime.now().isoformat(timespec="seconds"),
            ),
        )
    except Exception:
        pass

VALID_COMPETITION_STATUSES = (
    "Proses Seleksi",
    "Terdaftar Lomba",
    "Lolos Finalis",
    "Meraih Prestasi",
)


def is_utu_verified_email(email: str) -> bool:
    em = (email or "").strip().lower()
    return em.endswith("@utu.ac.id") or em.endswith("@mhs.utu.ac.id")


def get_lan_ipv4_addresses() -> List[str]:
    ips: List[str] = []
    # Probe default outbound interface without sending network packets
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.settimeout(0.2)
        s.connect(("10.255.255.255", 1))
        ip = s.getsockname()[0]
        s.close()
        if ip and not ip.startswith("127.") and not ip.startswith("169.254."):
            ips.append(ip)
    except Exception:
        pass

    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ip = info[4][0]
            if (
                ip
                and not ip.startswith("127.")
                and not ip.startswith("169.254.")
                and ip not in ips
            ):
                ips.append(ip)
    except Exception:
        pass
    return ips


def parse_json_field(val: Any, default: Any) -> Any:
    if val is None:
        return default
    if isinstance(val, (list, dict)):
        return val
    try:
        return json.loads(val)
    except Exception:
        return default


def serialize_user(row: Any, conn: Optional[Any] = None) -> Dict[str, Any]:
    approved_sub_count = 0
    competition_history: List[Dict[str, Any]] = []
    if conn and row:
        try:
            approved_sub_count = conn.execute(
                "SELECT COUNT(*) FROM competitions WHERE submitted_by = ? AND approval_status = 'approved'",
                (row["id"],),
            ).fetchone()[0]
        except Exception:
            approved_sub_count = 0

        if row["role"] == "student":
            try:
                ch_rows = conn.execute(
                    """
                    SELECT t.id AS team_id, t.team_name, t.title AS team_title, t.competition_status,
                           t.achievement_title, t.advisor_name, t.certificate_url,
                           c.title AS competition_title, c.category AS competition_category,
                           c.level AS competition_level, c.deadline AS competition_deadline,
                           tm.role_in_team, tm.joined_at
                    FROM team_members tm
                    JOIN teams t ON t.id = tm.team_id
                    JOIN competitions c ON c.id = t.competition_id
                    WHERE tm.user_id = ?
                    ORDER BY t.id DESC
                    """,
                    (row["id"],),
                ).fetchall()
                for cr in ch_rows:
                    competition_history.append(
                        {
                            "team_id": cr["team_id"],
                            "team_name": cr["team_name"],
                            "team_title": cr["team_title"],
                            "role_in_team": cr["role_in_team"],
                            "competition_title": cr["competition_title"],
                            "competition_category": cr["competition_category"],
                            "competition_level": cr["competition_level"],
                            "competition_deadline": cr["competition_deadline"],
                            "competition_status": cr["competition_status"] or "Proses Seleksi",
                            "achievement_title": cr["achievement_title"] or "",
                            "advisor_name": cr["advisor_name"] or "",
                            "certificate_url": cr["certificate_url"] or "",
                            "joined_at": cr["joined_at"],
                        }
                    )
            except Exception:
                competition_history = []

    return {
        "id": row["id"],
        "name": row["name"],
        "nim": row["nim"],
        "email": row["email"],
        "is_utu_verified": is_utu_verified_email(row["email"]),
        "role": row["role"],
        "faculty": row["faculty"],
        "study_program": row["study_program"],
        "semester": row["semester"],
        "bio": row["bio"],
        "skills": parse_json_field(row["skills"], []),
        "competition_interests": parse_json_field(row["competition_interests"], []),
        "portfolio_links": parse_json_field(row["portfolio_links"], {}),
        "projects": parse_json_field(row["projects"], []),
        "competition_history": competition_history,
        "open_to_team": bool(row["open_to_team"]),
        "avatar_color": row["avatar_color"],
        "created_at": row["created_at"],
        "approved_submissions_count": approved_sub_count,
        "is_competition_contributor": approved_sub_count > 0,
    }


def serialize_competition(
    row: Any, bookmarked_ids: Optional[set] = None, submitter_map: Optional[dict] = None
) -> Dict[str, Any]:
    deadline_meta = compute_deadline_meta(row["deadline"])
    reg_status = row["registration_status"]
    if reg_status == "Coming Soon":
        deadline_meta = {
            "days_left": deadline_meta["days_left"],
            "urgency": "coming_soon",
            "label": "Coming Soon • Agenda 2027",
        }
    elif deadline_meta["days_left"] < 0:
        reg_status = "Ditutup"
    elif deadline_meta["days_left"] <= 7 and reg_status == "Dibuka":
        reg_status = "Segera Tutup"

    submitter_info = None
    if submitter_map and row["submitted_by"] in submitter_map:
        submitter_info = submitter_map[row["submitted_by"]]

    def _col(name: str, default: str = "") -> str:
        try:
            return row[name] or default
        except Exception:
            return default

    proof_url = _col("proof_url")

    return {
        "id": row["id"],
        "title": row["title"],
        "organizer": row["organizer"],
        "category": row["category"],
        "level": row["level"],
        "deadline": row["deadline"],
        "registration_status": reg_status,
        "approval_status": row["approval_status"],
        "description": row["description"],
        "prize": row["prize"],
        "guide_url": row["guide_url"],
        "proof_url": proof_url,
        "main_theme": _col("main_theme"),
        "sub_themes": _col("sub_themes"),
        "participant_rules": _col("participant_rules"),
        "registration_timeline": _col("registration_timeline"),
        "location": _col("location"),
        "registration_fee": _col("registration_fee", "Gratis"),
        "available_categories": _col("available_categories", row["category"]),
        "event_mode": _col("event_mode", "Online"),
        "proposal_template_url": _col("proposal_template_url"),
        "booklet_url": _col("booklet_url"),
        "submitted_by": row["submitted_by"],
        "submitter": submitter_info,
        "created_at": row["created_at"],
        "days_left": deadline_meta["days_left"],
        "urgency": deadline_meta["urgency"],
        "countdown_label": deadline_meta["label"],
        "is_bookmarked": bool(bookmarked_ids and row["id"] in bookmarked_ids),
    }


def fetch_teams_enriched(conn: Any, viewer: Optional[Dict[str, Any]] = None) -> List[Dict[str, Any]]:
    cur = conn.cursor()
    team_rows = cur.execute(
        """
        SELECT t.*, c.title AS comp_title, c.category AS comp_category,
               c.level AS comp_level, c.organizer AS comp_organizer, c.deadline AS comp_deadline,
               u.name AS leader_name, u.nim AS leader_nim, u.email AS leader_email,
               u.faculty AS leader_faculty, u.study_program AS leader_program,
               u.avatar_color AS leader_avatar_color
        FROM teams t
        JOIN competitions c ON c.id = t.competition_id
        JOIN users u ON u.id = t.leader_id
        ORDER BY t.id DESC
        """
    ).fetchall()

    member_rows = cur.execute(
        """
        SELECT tm.team_id, tm.role_in_team, tm.joined_at,
               u.id AS user_id, u.name, u.nim, u.email, u.faculty, u.study_program,
               u.semester, u.skills, u.avatar_color
        FROM team_members tm
        JOIN users u ON u.id = tm.user_id
        ORDER BY tm.id ASC
        """
    ).fetchall()

    members_by_team: Dict[int, List[Dict[str, Any]]] = {}
    for mr in member_rows:
        members_by_team.setdefault(mr["team_id"], []).append(
            {
                "user_id": mr["user_id"],
                "name": mr["name"],
                "nim": mr["nim"],
                "email": mr["email"],
                "is_utu_verified": is_utu_verified_email(mr["email"]),
                "faculty": mr["faculty"],
                "study_program": mr["study_program"],
                "semester": mr["semester"],
                "role_in_team": mr["role_in_team"],
                "skills": parse_json_field(mr["skills"], []),
                "avatar_color": mr["avatar_color"],
                "joined_at": mr["joined_at"],
            }
        )

    app_rows = cur.execute(
        """
        SELECT ta.*, u.name AS applicant_name, u.nim AS applicant_nim, u.email AS applicant_email,
               u.faculty AS applicant_faculty, u.study_program AS applicant_program,
               u.semester AS applicant_semester, u.skills AS applicant_skills,
               u.competition_interests AS applicant_interests,
               u.bio AS applicant_bio, u.avatar_color AS applicant_avatar_color
        FROM team_applications ta
        JOIN users u ON u.id = ta.applicant_id
        ORDER BY ta.id DESC
        """
    ).fetchall()

    apps_by_team: Dict[int, List[Dict[str, Any]]] = {}
    for ar in app_rows:
        apps_by_team.setdefault(ar["team_id"], []).append(
            {
                "id": ar["id"],
                "team_id": ar["team_id"],
                "applicant_id": ar["applicant_id"],
                "applicant_name": ar["applicant_name"],
                "applicant_nim": ar["applicant_nim"],
                "is_utu_verified": is_utu_verified_email(ar["applicant_email"]),
                "applicant_faculty": ar["applicant_faculty"],
                "applicant_program": ar["applicant_program"],
                "applicant_semester": ar["applicant_semester"],
                "applicant_skills": parse_json_field(ar["applicant_skills"], []),
                "applicant_interests": parse_json_field(ar["applicant_interests"], []),
                "applicant_bio": ar["applicant_bio"],
                "applicant_avatar_color": ar["applicant_avatar_color"],
                "proposed_role": ar["proposed_role"],
                "message": ar["message"],
                "status": ar["status"],
                "created_at": ar["created_at"],
                "reviewed_at": ar["reviewed_at"],
            }
        )

    enriched: List[Dict[str, Any]] = []
    for tr in team_rows:
        tid = tr["id"]
        members = members_by_team.get(tid, [])
        member_progs = list(dict.fromkeys([m["study_program"] for m in members]))
        member_facs = list(dict.fromkeys([m["faculty"] for m in members]))
        needed_skills = parse_json_field(tr["needed_skills"], [])
        target_faculties = parse_json_field(tr["target_faculties"], [])
        target_programs = parse_json_field(tr["target_programs"], [])
        deadline_meta = compute_deadline_meta(tr["comp_deadline"])

        raw_apps = apps_by_team.get(tid, [])
        team_obj_for_score = {
            "needed_skills": needed_skills,
            "competition_category": tr["comp_category"],
            "target_faculties": target_faculties,
            "target_programs": target_programs,
        }

        for app in raw_apps:
            app_student = {
                "skills": app["applicant_skills"],
                "competition_interests": app["applicant_interests"],
                "faculty": app["applicant_faculty"],
                "study_program": app["applicant_program"],
            }
            app["match_info"] = compute_match_score(
                app_student, team_obj_for_score, member_progs, member_facs
            )

        viewer_match = None
        viewer_application = None
        is_member = False
        if viewer and viewer["role"] == "student":
            is_member = any(m["user_id"] == viewer["id"] for m in members)
            viewer_match = compute_match_score(
                viewer, team_obj_for_score, member_progs, member_facs
            )
            for app in raw_apps:
                if app["applicant_id"] == viewer["id"]:
                    viewer_application = app
                    break

        is_leader = bool(viewer and viewer["id"] == tr["leader_id"])
        visible_apps = raw_apps if (is_leader or (viewer and viewer["role"] == "admin")) else []

        computed_status = tr["status"]
        if len(members) >= tr["max_members"] and computed_status == "open":
            computed_status = "full"

        is_finalized = False
        try:
            is_finalized = bool(tr["is_finalized"])
        except Exception:
            is_finalized = False

        simkat_status = tr["simkatmawa_status"] if "simkatmawa_status" in tr.keys() and tr["simkatmawa_status"] else "pending_verification"
        cert_url = tr["certificate_url"] or ""
        assign_url = tr["assignment_letter_url"] if "assignment_letter_url" in tr.keys() and tr["assignment_letter_url"] else ""
        doc_photo_url = tr["documentation_photo_url"] if "documentation_photo_url" in tr.keys() and tr["documentation_photo_url"] else ""
        docs_count = sum(1 for d in (cert_url, assign_url, doc_photo_url) if d.strip())

        enriched.append(
            {
                "id": tid,
                "competition_id": tr["competition_id"],
                "competition_title": tr["comp_title"],
                "competition_category": tr["comp_category"],
                "competition_level": tr["comp_level"],
                "competition_organizer": tr["comp_organizer"] or "",
                "competition_deadline": tr["comp_deadline"],
                "competition_countdown": deadline_meta,
                "leader_id": tr["leader_id"],
                "leader": {
                    "id": tr["leader_id"],
                    "name": tr["leader_name"],
                    "nim": tr["leader_nim"],
                    "is_utu_verified": is_utu_verified_email(tr["leader_email"]),
                    "faculty": tr["leader_faculty"],
                    "study_program": tr["leader_program"],
                    "avatar_color": tr["leader_avatar_color"],
                },
                "team_name": tr["team_name"],
                "title": tr["title"],
                "description": tr["description"],
                "max_members": tr["max_members"],
                "current_members_count": len(members),
                "needed_skills": needed_skills,
                "target_faculties": target_faculties,
                "target_programs": target_programs,
                "status": computed_status,
                "is_finalized": is_finalized,
                "competition_status": tr["competition_status"] or "Proses Seleksi",
                "achievement_title": tr["achievement_title"] or "",
                "advisor_name": tr["advisor_name"] or "",
                "mentor_nidn": (tr["mentor_nidn"] if "mentor_nidn" in tr.keys() else "") or "",
                "achievement_level": (tr["achievement_level"] if "achievement_level" in tr.keys() and tr["achievement_level"] else tr["comp_level"]) or "",
                "event_organizer": (tr["event_organizer"] if "event_organizer" in tr.keys() and tr["event_organizer"] else tr["comp_organizer"]) or "",
                "event_start_date": (tr["event_start_date"] if "event_start_date" in tr.keys() else "") or "",
                "event_end_date": (tr["event_end_date"] if "event_end_date" in tr.keys() else "") or "",
                "certificate_url": cert_url,
                "assignment_letter_url": assign_url,
                "documentation_photo_url": doc_photo_url,
                "docs_complete_count": docs_count,
                "simkatmawa_status": simkat_status,
                "biro_notes": (tr["biro_notes"] if "biro_notes" in tr.keys() else "") or "",
                "members": members,
                "distinct_programs": member_progs,
                "distinct_faculties": member_facs,
                "is_cross_prodi_team": len(member_progs) > 1,
                "is_cross_faculty_team": len(member_facs) > 1,
                "applications": visible_apps,
                "pending_applications_count": sum(1 for a in raw_apps if a["status"] == "pending"),
                "is_leader": is_leader,
                "is_member": is_member,
                "viewer_match": viewer_match,
                "viewer_application": viewer_application,
                "created_at": tr["created_at"],
            }
        )

    return enriched


def _is_team_member_or_leader(conn: Any, team_id: int, user_id: int) -> Optional[Any]:
    team = conn.execute("SELECT * FROM teams WHERE id = ?", (team_id,)).fetchone()
    if not team:
        return None
    if team["leader_id"] == user_id:
        return team
    member = conn.execute(
        "SELECT 1 FROM team_members WHERE team_id = ? AND user_id = ?",
        (team_id, user_id),
    ).fetchone()
    return team if member else False


class SentraHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, format: str, *args: Any) -> None:
        sys.stdout.write(f"[SentraUTU] {self.address_string()} - {format % args}\n")

    def _send_cors_headers(self) -> None:
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Auth-Token")

    def _send_json(self, status_code: int, payload: Any) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status_code)
        self._send_cors_headers()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_json_body(self) -> Dict[str, Any]:
        length = int(self.headers.get("Content-Length", "0") or "0")
        if length <= 0:
            return {}
        raw = self.rfile.read(length).decode("utf-8")
        try:
            return json.loads(raw)
        except json.JSONDecodeError:
            return {}

    def _get_current_user(self, conn: Any, query_params: Optional[dict] = None) -> Optional[Dict[str, Any]]:
        token = self.headers.get("X-Auth-Token")
        if not token and query_params:
            token = (query_params.get("token") or [None])[0]
        if not token:
            return None
        row = conn.execute(
            """
            SELECT u.*, s.expires_at FROM sessions s
            JOIN users u ON u.id = s.user_id
            WHERE s.token = ?
            """,
            (token,),
        ).fetchone()
        if not row:
            return None
        exp = row["expires_at"] if "expires_at" in row.keys() else ""
        if exp:
            try:
                if datetime.fromisoformat(exp) < datetime.now():
                    conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
                    conn.commit()
                    return None
            except ValueError:
                pass
        return serialize_user(row, conn)

    def _create_session(self, conn: Any, user_id: int) -> str:
        token = secrets.token_hex(24)
        now = datetime.now()
        expires_at = (now + timedelta(days=7)).isoformat(timespec="seconds")
        conn.execute(
            "INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
            (token, user_id, now.isoformat(timespec="seconds"), expires_at),
        )
        conn.commit()
        return token

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self._send_cors_headers()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path
        qs = parse_qs(parsed.query)

        if path.startswith("/api/"):
            self._handle_api_get(path, qs)
            return
        self._serve_static(path)

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        self._handle_api_post(parsed.path, parse_qs(parsed.query))

    def do_PUT(self) -> None:
        parsed = urlparse(self.path)
        self._handle_api_put(parsed.path, parse_qs(parsed.query))

    def do_PATCH(self) -> None:
        parsed = urlparse(self.path)
        self._handle_api_patch(parsed.path, parse_qs(parsed.query))

    def do_DELETE(self) -> None:
        parsed = urlparse(self.path)
        self._handle_api_delete(parsed.path, parse_qs(parsed.query))

    def _serve_static(self, path: str) -> None:
        rel = path.lstrip("/")
        if not rel or rel == "/":
            rel = "index.html"

        # Check in FRONTEND_DIR first, and if in /assets/, also check ROOT_DIR/assets
        safe_path = os.path.normpath(os.path.join(FRONTEND_DIR, rel))
        if not safe_path.startswith(FRONTEND_DIR) or not os.path.isfile(safe_path):
            if rel.startswith("assets/") or rel.startswith("assets\\"):
                root_asset = os.path.normpath(os.path.join(ROOT_DIR, rel))
                if root_asset.startswith(ROOT_DIR) and os.path.isfile(root_asset):
                    safe_path = root_asset
                else:
                    safe_path = os.path.join(FRONTEND_DIR, "index.html")
            else:
                safe_path = os.path.join(FRONTEND_DIR, "index.html")

        if not os.path.isfile(safe_path):
            self._send_json(404, {"error": "Berkas frontend tidak ditemukan."})
            return

        if safe_path.endswith(".jsx"):
            mime_type = "text/babel; charset=utf-8"
        elif safe_path.endswith(".js"):
            mime_type = "application/javascript; charset=utf-8"
        else:
            mime_type, _ = mimetypes.guess_type(safe_path)
            if not mime_type:
                mime_type = "application/octet-stream"
            elif mime_type.startswith("text/") or mime_type == "application/javascript":
                mime_type = f"{mime_type}; charset=utf-8"

        with open(safe_path, "rb") as f:
            content = f.read()

        self.send_response(200)
        self._send_cors_headers()
        self.send_header("Content-Type", mime_type)
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(content)

    def _handle_api_get(self, path: str, qs: dict) -> None:
        conn = get_connection()
        try:
            user = self._get_current_user(conn, qs)

            if path == "/api/health":
                self._send_json(200, {"status": "ok", "app": "Sentra Lomba & Kolaborasi Mahasiswa UTU"})
                return

            if path == "/api/demo-accounts":
                rows = conn.execute(
                    "SELECT id, name, nim, email, role, faculty, study_program, semester, skills, avatar_color FROM users ORDER BY role DESC, id ASC"
                ).fetchall()
                accounts = [
                    {
                        "id": r["id"],
                        "name": r["name"],
                        "nim": r["nim"],
                        "email": r["email"],
                        "is_utu_verified": is_utu_verified_email(r["email"]),
                        "role": r["role"],
                        "faculty": r["faculty"],
                        "study_program": r["study_program"],
                        "semester": r["semester"],
                        "skills": parse_json_field(r["skills"], []),
                        "avatar_color": r["avatar_color"],
                    }
                    for r in rows
                ]
                self._send_json(200, {"accounts": accounts, "admin_demo_enabled": ENABLE_ADMIN_DEMO})
                return

            if path == "/api/auth/me":
                if not user:
                    self._send_json(401, {"error": "Sesi tidak ditemukan. Silakan masuk kembali."})
                    return
                self._send_json(200, {"user": user})
                return

            if path == "/api/dashboard":
                comp_rows = conn.execute("SELECT * FROM competitions").fetchall()
                approved_comps = [c for c in comp_rows if c["approval_status"] == "approved"]
                pending_comps = [c for c in comp_rows if c["approval_status"] == "pending"]

                active_comps = []
                urgent_comps = []
                for c in approved_comps:
                    meta = compute_deadline_meta(c["deadline"])
                    if meta["days_left"] >= 0:
                        active_comps.append(c)
                        if meta["days_left"] <= 7:
                            urgent_comps.append(c)

                teams = fetch_teams_enriched(conn, user)
                open_teams = [t for t in teams if t["status"] == "open"]
                cross_prodi_teams = [t for t in teams if t["is_cross_prodi_team"]]

                student_rows = conn.execute("SELECT * FROM users WHERE role = 'student'").fetchall()
                open_students = [s for s in student_rows if s["open_to_team"] == 1]

                faculty_counts: Dict[str, int] = {}
                for s in student_rows:
                    faculty_counts[s["faculty"]] = faculty_counts.get(s["faculty"], 0) + 1

                my_bookmarks_count = 0
                unread_dm_count = 0
                pending_invitations_count = 0
                pending_connections_count = 0
                my_connections_count = 0
                if user:
                    my_bookmarks_count = conn.execute(
                        "SELECT COUNT(*) FROM bookmarks WHERE user_id = ?", (user["id"],)
                    ).fetchone()[0]
                    unread_dm_count = conn.execute(
                        "SELECT COUNT(*) FROM direct_messages WHERE receiver_id = ? AND is_read = 0",
                        (user["id"],),
                    ).fetchone()[0]
                    pending_invitations_count = conn.execute(
                        "SELECT COUNT(*) FROM team_invitations WHERE invitee_id = ? AND status = 'pending'",
                        (user["id"],),
                    ).fetchone()[0]
                    pending_connections_count = conn.execute(
                        "SELECT COUNT(*) FROM student_connections WHERE recipient_id = ? AND status = 'pending'",
                        (user["id"],),
                    ).fetchone()[0]
                    my_connections_count = conn.execute(
                        "SELECT COUNT(*) FROM student_connections WHERE (requester_id = ? OR recipient_id = ?) AND status = 'accepted'",
                        (user["id"], user["id"]),
                    ).fetchone()[0]

                self._send_json(
                    200,
                    {
                        "stats": {
                            "active_competitions": len(active_comps),
                            "urgent_competitions": len(urgent_comps),
                            "pending_verifications": len(pending_comps),
                            "open_teams": len(open_teams),
                            "total_teams": len(teams),
                            "cross_prodi_teams": len(cross_prodi_teams),
                            "open_to_team_students": len(open_students),
                            "total_students": len(student_rows),
                            "my_bookmarks": my_bookmarks_count,
                            "unread_dm_count": unread_dm_count,
                            "pending_invitations_count": pending_invitations_count,
                            "pending_connections_count": pending_connections_count,
                            "my_connections_count": my_connections_count,
                        },
                        "faculty_distribution": [
                            {"faculty": k, "count": v}
                            for k, v in sorted(faculty_counts.items(), key=lambda x: -x[1])
                        ],
                    },
                )
                return

            if path == "/api/templates":
                category = (qs.get("category") or ["Semua"])[0]
                rows = conn.execute("SELECT * FROM document_templates ORDER BY id ASC").fetchall()
                templates = []
                for r in rows:
                    if category != "Semua" and r["category"] != category:
                        continue
                    templates.append(
                        {
                            "id": r["id"],
                            "title": r["title"],
                            "category": r["category"],
                            "description": r["description"],
                            "file_format": r["file_format"],
                            "download_url": r["download_url"],
                            "updated_at": r["updated_at"],
                        }
                    )
                self._send_json(200, {"templates": templates})
                return

            if path == "/api/competitions":
                search = (qs.get("search") or [""])[0].strip().lower()
                category = (qs.get("category") or ["Semua"])[0]
                level = (qs.get("level") or ["Semua"])[0]
                reg_status = (qs.get("status") or ["Semua"])[0]
                approval = (qs.get("approval_status") or ["approved"])[0]
                bookmarked_only = (qs.get("bookmarked_only") or ["false"])[0].lower() == "true"

                bookmarked_ids = set()
                if user:
                    b_rows = conn.execute(
                        "SELECT competition_id FROM bookmarks WHERE user_id = ?", (user["id"],)
                    ).fetchall()
                    bookmarked_ids = {r["competition_id"] for r in b_rows}

                u_rows = conn.execute("SELECT id, name, faculty, study_program FROM users").fetchall()
                submitter_map = {
                    u["id"]: {
                        "name": u["name"],
                        "faculty": u["faculty"],
                        "study_program": u["study_program"],
                    }
                    for u in u_rows
                }

                rows = conn.execute("SELECT * FROM competitions ORDER BY deadline ASC, id DESC").fetchall()
                items = []
                for r in rows:
                    item = serialize_competition(r, bookmarked_ids, submitter_map)
                    if approval != "all" and item["approval_status"] != approval:
                        continue
                    if search:
                        hay = f"{item['title']} {item['organizer']} {item['category']} {item['description']}".lower()
                        if search not in hay:
                            continue
                    if category != "Semua" and item["category"] != category:
                        continue
                    if level != "Semua" and item["level"] != level:
                        continue
                    if reg_status != "Semua" and item["registration_status"] != reg_status:
                        continue
                    if bookmarked_only and not item["is_bookmarked"]:
                        continue
                    items.append(item)

                self._send_json(200, {"competitions": items})
                return

            if path == "/api/students":
                open_only = (qs.get("open_to_team") or ["false"])[0].lower() == "true"
                faculty = (qs.get("faculty") or ["Semua"])[0]
                interest = (qs.get("interest") or ["Semua"])[0]
                search = (qs.get("search") or [""])[0].strip().lower()
                for_team_id = (qs.get("for_team_id") or [None])[0]

                team_context = None
                if for_team_id and str(for_team_id).isdigit():
                    all_teams = fetch_teams_enriched(conn, user)
                    team_context = next((t for t in all_teams if t["id"] == int(for_team_id)), None)

                # Build connections graph for counts, mutuals, and status
                conn_rows = conn.execute("SELECT * FROM student_connections").fetchall()
                accepted_neighbors: Dict[int, set] = {}
                viewer_conn_map: Dict[int, Dict[str, Any]] = {}
                for cr in conn_rows:
                    u1, u2, cst = cr["requester_id"], cr["recipient_id"], cr["status"]
                    if cst == "accepted":
                        accepted_neighbors.setdefault(u1, set()).add(u2)
                        accepted_neighbors.setdefault(u2, set()).add(u1)
                    if user:
                        if u1 == user["id"]:
                            viewer_conn_map[u2] = {
                                "connection_id": cr["id"],
                                "status": "connected" if cst == "accepted" else ("pending_sent" if cst == "pending" else "none"),
                            }
                        elif u2 == user["id"]:
                            viewer_conn_map[u1] = {
                                "connection_id": cr["id"],
                                "status": "connected" if cst == "accepted" else ("pending_received" if cst == "pending" else "none"),
                            }

                viewer_neighbors = accepted_neighbors.get(user["id"], set()) if user else set()

                # Active teams map per student
                tm_rows = conn.execute(
                    """
                    SELECT tm.user_id, tm.role_in_team, t.id AS team_id, t.team_name, c.title AS competition_title
                    FROM team_members tm
                    JOIN teams t ON t.id = tm.team_id
                    JOIN competitions c ON c.id = t.competition_id
                    """
                ).fetchall()
                teams_by_user: Dict[int, List[Dict[str, Any]]] = {}
                for tmr in tm_rows:
                    teams_by_user.setdefault(tmr["user_id"], []).append(
                        {
                            "team_id": tmr["team_id"],
                            "team_name": tmr["team_name"],
                            "competition_title": tmr["competition_title"],
                            "role_in_team": tmr["role_in_team"],
                        }
                    )

                rows = conn.execute(
                    "SELECT * FROM users WHERE role = 'student' ORDER BY open_to_team DESC, id ASC"
                ).fetchall()
                students = []
                for r in rows:
                    s = serialize_user(r, conn)
                    if open_only and not s["open_to_team"]:
                        continue
                    if faculty != "Semua" and s["faculty"] != faculty:
                        continue
                    if interest != "Semua" and interest not in s["competition_interests"]:
                        continue
                    if search:
                        hay = f"{s['name']} {s['nim']} {s['study_program']} {s['faculty']} {' '.join(s['skills'])} {' '.join(s['competition_interests'])} {s['bio']}".lower()
                        if search not in hay:
                            continue

                    if team_context:
                        member_progs = [m["study_program"] for m in team_context["members"]]
                        member_facs = [m["faculty"] for m in team_context["members"]]
                        s["match_info"] = compute_match_score(s, team_context, member_progs, member_facs)
                        s["already_in_team"] = any(m["user_id"] == s["id"] for m in team_context["members"])
                    else:
                        s["match_info"] = None
                        s["already_in_team"] = False

                    s_neighbors = accepted_neighbors.get(s["id"], set())
                    vc = viewer_conn_map.get(s["id"], {"connection_id": None, "status": "none"})
                    s["connection_status"] = vc["status"]
                    s["connection_id"] = vc["connection_id"]
                    s["connections_count"] = len(s_neighbors)
                    s["mutual_connections_count"] = len(viewer_neighbors & s_neighbors) if (user and user["id"] != s["id"]) else 0
                    s["active_teams"] = teams_by_user.get(s["id"], [])

                    students.append(s)

                if team_context:
                    students.sort(key=lambda x: -(x["match_info"]["match_score"] if x["match_info"] else 0))

                self._send_json(200, {"students": students})
                return

            if path == "/api/connections":
                if not user:
                    self._send_json(401, {"error": "Silakan masuk terlebih dahulu."})
                    return

                conn_rows = conn.execute(
                    """
                    SELECT * FROM student_connections
                    WHERE requester_id = ? OR recipient_id = ?
                    ORDER BY id DESC
                    """,
                    (user["id"], user["id"]),
                ).fetchall()

                all_students_rows = conn.execute("SELECT * FROM users WHERE role = 'student'").fetchall()
                user_map = {r["id"]: serialize_user(r, conn) for r in all_students_rows}

                # Compute accepted neighbors for mutual counts
                all_acc = conn.execute("SELECT requester_id, recipient_id FROM student_connections WHERE status = 'accepted'").fetchall()
                neighbors: Dict[int, set] = {}
                for ar in all_acc:
                    neighbors.setdefault(ar["requester_id"], set()).add(ar["recipient_id"])
                    neighbors.setdefault(ar["recipient_id"], set()).add(ar["requester_id"])
                my_neighbors = neighbors.get(user["id"], set())

                accepted = []
                pending_received = []
                pending_sent = []
                for cr in conn_rows:
                    other_id = cr["recipient_id"] if cr["requester_id"] == user["id"] else cr["requester_id"]
                    other_user = user_map.get(other_id)
                    if not other_user:
                        continue
                    other_neighbors = neighbors.get(other_id, set())
                    item = {
                        "connection_id": cr["id"],
                        "status": cr["status"],
                        "note": cr["note"],
                        "created_at": cr["created_at"],
                        "updated_at": cr["updated_at"],
                        "user": {
                            **other_user,
                            "connections_count": len(other_neighbors),
                            "mutual_connections_count": len(my_neighbors & other_neighbors),
                        },
                    }
                    if cr["status"] == "accepted":
                        accepted.append(item)
                    elif cr["status"] == "pending":
                        if cr["recipient_id"] == user["id"]:
                            pending_received.append(item)
                        else:
                            pending_sent.append(item)

                self._send_json(
                    200,
                    {
                        "accepted": accepted,
                        "pending_received": pending_received,
                        "pending_sent": pending_sent,
                        "stats": {
                            "connected_count": len(accepted),
                            "pending_received_count": len(pending_received),
                            "pending_sent_count": len(pending_sent),
                        },
                    },
                )
                return

            if path == "/api/teams":
                teams = fetch_teams_enriched(conn, user)
                self._send_json(200, {"teams": teams})
                return

            if path == "/api/invitations":
                if not user:
                    self._send_json(401, {"error": "Silakan masuk terlebih dahulu."})
                    return
                rows = conn.execute(
                    """
                    SELECT ti.*, t.team_name, t.title AS team_title, t.max_members, t.status AS team_status,
                           c.title AS competition_title, c.category AS competition_category,
                           inviter.name AS inviter_name, inviter.study_program AS inviter_program,
                           inviter.faculty AS inviter_faculty, inviter.avatar_color AS inviter_avatar_color,
                           invitee.name AS invitee_name, invitee.study_program AS invitee_program,
                           (SELECT COUNT(*) FROM team_members tm WHERE tm.team_id = t.id) AS current_members_count
                    FROM team_invitations ti
                    JOIN teams t ON t.id = ti.team_id
                    JOIN competitions c ON c.id = t.competition_id
                    JOIN users inviter ON inviter.id = ti.inviter_id
                    JOIN users invitee ON invitee.id = ti.invitee_id
                    WHERE ti.invitee_id = ? OR ti.inviter_id = ?
                    ORDER BY ti.id DESC
                    """,
                    (user["id"], user["id"]),
                ).fetchall()

                received = []
                sent = []
                for r in rows:
                    item = {
                        "id": r["id"],
                        "team_id": r["team_id"],
                        "team_name": r["team_name"],
                        "team_title": r["team_title"],
                        "team_status": r["team_status"],
                        "max_members": r["max_members"],
                        "current_members_count": r["current_members_count"],
                        "competition_title": r["competition_title"],
                        "competition_category": r["competition_category"],
                        "inviter_id": r["inviter_id"],
                        "inviter_name": r["inviter_name"],
                        "inviter_program": r["inviter_program"],
                        "inviter_faculty": r["inviter_faculty"],
                        "inviter_avatar_color": r["inviter_avatar_color"],
                        "invitee_id": r["invitee_id"],
                        "invitee_name": r["invitee_name"],
                        "invitee_program": r["invitee_program"],
                        "message": r["message"],
                        "status": r["status"],
                        "created_at": r["created_at"],
                    }
                    if r["invitee_id"] == user["id"]:
                        received.append(item)
                    if r["inviter_id"] == user["id"]:
                        sent.append(item)

                self._send_json(200, {"received": received, "sent": sent})
                return

            if path.startswith("/api/chat/"):
                if not user:
                    self._send_json(401, {"error": "Silakan masuk terlebih dahulu."})
                    return
                if user["role"] == "admin":
                    self._send_json(403, {"error": "Akses fitur obrolan & ruang diskusi khusus untuk akun Mahasiswa demi menjaga privasi komunikasi tim."})
                    return

            if path == "/api/chat/conversations":
                if not user:
                    self._send_json(401, {"error": "Silakan masuk terlebih dahulu."})
                    return

                # Other students (and any partner who chatted with user)
                other_rows = conn.execute(
                    "SELECT * FROM users WHERE id != ? AND role = 'student' ORDER BY name ASC",
                    (user["id"],),
                ).fetchall()

                dm_threads = []
                total_unread_dm = 0
                for o in other_rows:
                    last_row = conn.execute(
                        """
                        SELECT message, created_at, sender_id FROM direct_messages
                        WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)
                        ORDER BY id DESC LIMIT 1
                        """,
                        (user["id"], o["id"], o["id"], user["id"]),
                    ).fetchone()
                    unread_count = conn.execute(
                        """
                        SELECT COUNT(*) FROM direct_messages
                        WHERE sender_id = ? AND receiver_id = ? AND is_read = 0
                        """,
                        (o["id"], user["id"]),
                    ).fetchone()[0]
                    total_unread_dm += unread_count
                    dm_threads.append(
                        {
                            "user_id": o["id"],
                            "name": o["name"],
                            "nim": o["nim"],
                            "email": o["email"],
                            "is_utu_verified": is_utu_verified_email(o["email"]),
                            "faculty": o["faculty"],
                            "study_program": o["study_program"],
                            "avatar_color": o["avatar_color"],
                            "skills": parse_json_field(o["skills"], []),
                            "last_message": last_row["message"] if last_row else "",
                            "last_time": last_row["created_at"] if last_row else "",
                            "last_sender_id": last_row["sender_id"] if last_row else None,
                            "unread_count": unread_count,
                        }
                    )

                dm_threads.sort(
                    key=lambda x: (
                        0 if x["unread_count"] > 0 else 1,
                        0 if x["last_time"] else 1,
                        x["last_time"] or "",
                    ),
                    reverse=False,
                )
                # Put threads with latest timestamps on top among contacted ones
                contacted = [t for t in dm_threads if t["last_time"]]
                contacted.sort(key=lambda x: (x["unread_count"] > 0, x["last_time"]), reverse=True)
                uncontacted = [t for t in dm_threads if not t["last_time"]]
                dm_threads = contacted + uncontacted

                # Team rooms strictly for teams where user is leader or official member
                team_rows = conn.execute(
                    """
                    SELECT DISTINCT t.id, t.team_name, t.title, t.leader_id,
                           c.title AS competition_title, c.category AS competition_category,
                           (SELECT COUNT(*) FROM team_members tm2 WHERE tm2.team_id = t.id) AS member_count
                    FROM teams t
                    JOIN competitions c ON c.id = t.competition_id
                    LEFT JOIN team_members tm ON tm.team_id = t.id AND tm.user_id = ?
                    WHERE t.leader_id = ? OR tm.user_id = ?
                    ORDER BY t.id DESC
                    """,
                    (user["id"], user["id"], user["id"]),
                ).fetchall()

                team_rooms = []
                for tr in team_rows:
                    last_tmsg = conn.execute(
                        """
                        SELECT tm.message, tm.created_at, u.name AS sender_name
                        FROM team_messages tm
                        JOIN users u ON u.id = tm.sender_id
                        WHERE tm.team_id = ?
                        ORDER BY tm.id DESC LIMIT 1
                        """,
                        (tr["id"],),
                    ).fetchone()
                    team_rooms.append(
                        {
                            "team_id": tr["id"],
                            "team_name": tr["team_name"],
                            "title": tr["title"],
                            "competition_title": tr["competition_title"],
                            "competition_category": tr["competition_category"],
                            "member_count": tr["member_count"],
                            "last_message": last_tmsg["message"] if last_tmsg else "",
                            "last_sender": last_tmsg["sender_name"] if last_tmsg else "",
                            "last_time": last_tmsg["created_at"] if last_tmsg else "",
                        }
                    )

                self._send_json(
                    200,
                    {
                        "direct_threads": dm_threads,
                        "team_rooms": team_rooms,
                        "total_unread_dm": total_unread_dm,
                    },
                )
                return

            if path.startswith("/api/chat/direct/"):
                if not user:
                    self._send_json(401, {"error": "Silakan masuk terlebih dahulu."})
                    return
                parts = path.strip("/").split("/")
                if len(parts) != 4 or not parts[3].isdigit():
                    self._send_json(400, {"error": "ID pengguna tidak valid."})
                    return
                partner_id = int(parts[3])
                partner_row = conn.execute("SELECT * FROM users WHERE id = ?", (partner_id,)).fetchone()
                if not partner_row:
                    self._send_json(404, {"error": "Pengguna tidak ditemukan."})
                    return

                # Mark incoming unread messages as read
                conn.execute(
                    """
                    UPDATE direct_messages SET is_read = 1
                    WHERE sender_id = ? AND receiver_id = ? AND is_read = 0
                    """,
                    (partner_id, user["id"]),
                )
                conn.commit()

                msg_rows = conn.execute(
                    """
                    SELECT dm.*, u.name AS sender_name, u.study_program AS sender_program,
                           u.avatar_color AS sender_avatar_color
                    FROM direct_messages dm
                    JOIN users u ON u.id = dm.sender_id
                    WHERE (dm.sender_id = ? AND dm.receiver_id = ?)
                       OR (dm.sender_id = ? AND dm.receiver_id = ?)
                    ORDER BY dm.id ASC
                    """,
                    (user["id"], partner_id, partner_id, user["id"]),
                ).fetchall()

                messages = [
                    {
                        "id": m["id"],
                        "sender_id": m["sender_id"],
                        "receiver_id": m["receiver_id"],
                        "sender_name": m["sender_name"],
                        "sender_program": m["sender_program"],
                        "sender_avatar_color": m["sender_avatar_color"],
                        "message": m["message"],
                        "is_read": bool(m["is_read"]),
                        "created_at": m["created_at"],
                    }
                    for m in msg_rows
                ]
                # Check if viewer & partner share an active competition team
                shared_rows = conn.execute(
                    """
                    SELECT t.team_name, t.competition_status, c.title AS competition_title, c.deadline AS competition_deadline
                    FROM teams t
                    JOIN competitions c ON c.id = t.competition_id
                    JOIN team_members m1 ON m1.team_id = t.id AND m1.user_id = ?
                    JOIN team_members m2 ON m2.team_id = t.id AND m2.user_id = ?
                    ORDER BY t.id DESC
                    """,
                    (user["id"], partner_id),
                ).fetchall()
                shared_active = False
                shared_team_name = ""
                shared_comp_title = ""
                for sr in shared_rows:
                    dl_days = compute_deadline_meta(sr["competition_deadline"])["days_left"]
                    if dl_days >= 0 and (sr["competition_status"] or "") != "Meraih Prestasi":
                        shared_active = True
                        shared_team_name = sr["team_name"]
                        shared_comp_title = sr["competition_title"]
                        break

                self._send_json(
                    200,
                    {
                        "partner": serialize_user(partner_row, conn),
                        "messages": messages,
                        "shared_active_competition": shared_active,
                        "shared_team_name": shared_team_name,
                        "shared_competition_title": shared_comp_title,
                    },
                )
                return

            if path.startswith("/api/chat/team/"):
                if not user:
                    self._send_json(401, {"error": "Silakan masuk terlebih dahulu."})
                    return
                parts = path.strip("/").split("/")
                if len(parts) != 4 or not parts[3].isdigit():
                    self._send_json(400, {"error": "ID tim tidak valid."})
                    return
                team_id = int(parts[3])
                team_check = _is_team_member_or_leader(conn, team_id, user["id"])
                if team_check is None:
                    self._send_json(404, {"error": "Tim tidak ditemukan."})
                    return
                if team_check is False:
                    self._send_json(403, {"error": "Akses ruang diskusi khusus untuk ketua dan anggota resmi tim."})
                    return

                msg_rows = conn.execute(
                    """
                    SELECT tm.*, u.name AS sender_name, u.study_program AS sender_program,
                           u.faculty AS sender_faculty, u.email AS sender_email,
                           u.avatar_color AS sender_avatar_color,
                           COALESCE(mem.role_in_team, 'Ketua Tim') AS role_in_team
                    FROM team_messages tm
                    JOIN users u ON u.id = tm.sender_id
                    LEFT JOIN team_members mem ON mem.team_id = tm.team_id AND mem.user_id = tm.sender_id
                    WHERE tm.team_id = ?
                    ORDER BY tm.id ASC
                    """,
                    (team_id,),
                ).fetchall()

                messages = [
                    {
                        "id": m["id"],
                        "team_id": m["team_id"],
                        "sender_id": m["sender_id"],
                        "sender_name": m["sender_name"],
                        "sender_program": m["sender_program"],
                        "sender_faculty": m["sender_faculty"],
                        "is_utu_verified": is_utu_verified_email(m["sender_email"]),
                        "sender_avatar_color": m["sender_avatar_color"],
                        "role_in_team": m["role_in_team"],
                        "message": m["message"],
                        "attachment_label": m["attachment_label"],
                        "created_at": m["created_at"],
                    }
                    for m in msg_rows
                ]
                comp_row = conn.execute(
                    "SELECT title, deadline FROM competitions WHERE id = ?",
                    (team_check["competition_id"],),
                ).fetchone()
                comp_deadline = comp_row["deadline"] if comp_row else ""
                comp_title = comp_row["title"] if comp_row else ""
                days_left = compute_deadline_meta(comp_deadline)["days_left"] if comp_deadline else 0
                is_comp_active = days_left >= 0 and (team_check["competition_status"] or "") != "Meraih Prestasi"

                self._send_json(
                    200,
                    {
                        "team": {
                            "id": team_check["id"],
                            "team_name": team_check["team_name"],
                            "title": team_check["title"],
                            "competition_title": comp_title,
                            "competition_deadline": comp_deadline,
                            "competition_status": team_check["competition_status"] or "Proses Seleksi",
                            "is_competition_active": is_comp_active,
                        },
                        "messages": messages,
                    },
                )
                return

            if path == "/api/admin/users":
                if not user or user["role"] != "admin":
                    self._send_json(403, {"error": "Akses khusus Admin Akademik dan Kemahasiswaan UTU."})
                    return
                rows = conn.execute(
                    """
                    SELECT id, name, nim, email, faculty, study_program, semester, avatar_color, created_at
                    FROM users
                    WHERE role = 'student'
                    ORDER BY created_at DESC, id DESC
                    """
                ).fetchall()
                students_list = []
                for r in rows:
                    uid = r["id"]
                    teams_count_row = conn.execute(
                        """
                        SELECT COUNT(DISTINCT tid) AS cnt FROM (
                            SELECT id AS tid FROM teams WHERE leader_id = ?
                            UNION
                            SELECT team_id AS tid FROM team_members WHERE user_id = ?
                        ) t_all
                        """,
                        (uid, uid),
                    ).fetchone()
                    comps_count_row = conn.execute(
                        """
                        SELECT COUNT(DISTINCT cid) AS cnt FROM (
                            SELECT competition_id AS cid FROM teams WHERE leader_id = ?
                            UNION
                            SELECT t.competition_id AS cid
                            FROM team_members tm
                            JOIN teams t ON t.id = tm.team_id
                            WHERE tm.user_id = ?
                        ) c_all
                        """,
                        (uid, uid),
                    ).fetchone()
                    students_list.append(
                        {
                            "id": uid,
                            "name": r["name"],
                            "nim": r["nim"],
                            "email": r["email"],
                            "faculty": r["faculty"],
                            "study_program": r["study_program"],
                            "semester": r["semester"],
                            "avatar_color": r["avatar_color"],
                            "created_at": r["created_at"],
                            "teams_count": teams_count_row["cnt"] if teams_count_row else 0,
                            "competitions_count": comps_count_row["cnt"] if comps_count_row else 0,
                        }
                    )
                self._send_json(200, {"users": students_list})
                return

            if path == "/api/admin/simkatmawa":
                if not user or user["role"] != "admin":
                    self._send_json(403, {"error": "Akses khusus Admin Akademik dan Kemahasiswaan UTU."})
                    return
                teams = fetch_teams_enriched(conn, user)
                summary = {
                    "total_teams": len(teams),
                    "cross_prodi_teams": sum(1 for t in teams if t["is_cross_prodi_team"]),
                    "cross_faculty_teams": sum(1 for t in teams if t["is_cross_faculty_team"]),
                    "total_participants": sum(t["current_members_count"] for t in teams),
                    "achievements_count": sum(
                        1 for t in teams if t["competition_status"] in ("Lolos Finalis", "Meraih Prestasi")
                    ),
                    "winners_count": sum(
                        1 for t in teams if t["competition_status"] == "Meraih Prestasi"
                    ),
                    "finalized_participants_count": sum(
                        1 for t in teams if t["is_finalized"] and t["competition_status"] != "Meraih Prestasi"
                    ),
                    "candidates_count": sum(
                        1 for t in teams if not t["is_finalized"] and t["competition_status"] != "Meraih Prestasi"
                    ),
                    "verified_count": sum(1 for t in teams if t["simkatmawa_status"] == "verified"),
                    "needs_revision_count": sum(1 for t in teams if t["simkatmawa_status"] == "needs_revision"),
                    "pending_verification_count": sum(
                        1 for t in teams if t["simkatmawa_status"] == "pending_verification" and t["competition_status"] in ("Lolos Finalis", "Meraih Prestasi")
                    ),
                    "juara_1_count": sum(
                        1 for t in teams if "juara 1" in (t["achievement_title"] or "").lower()
                    ),
                    "juara_2_count": sum(
                        1 for t in teams if "juara 2" in (t["achievement_title"] or "").lower()
                    ),
                    "juara_3_count": sum(
                        1 for t in teams if "juara 3" in (t["achievement_title"] or "").lower()
                    ),
                    "finalis_harapan_count": sum(
                        1
                        for t in teams
                        if t["competition_status"] in ("Lolos Finalis", "Meraih Prestasi")
                        and not any(
                            k in (t["achievement_title"] or "").lower()
                            for k in ("juara 1", "juara 2", "juara 3")
                        )
                    ),
                }
                self._send_json(200, {"summary": summary, "teams": teams})
                return

            if path == "/api/admin/export-simkatmawa":
                if not user or user["role"] != "admin":
                    self._send_json(403, {"error": "Akses ekspor khusus Admin Akademik & Kemahasiswaan UTU."})
                    return
                teams = fetch_teams_enriched(conn, user)

                f_tab = (qs.get("team_tab") or ["all"])[0]
                f_year = (qs.get("year") or ["Semua"])[0]
                f_month = (qs.get("month") or ["Semua"])[0]
                f_day = (qs.get("day") or ["Semua"])[0]
                f_category = (qs.get("category") or ["Semua"])[0]
                f_level = (qs.get("level") or ["Semua"])[0]
                f_simkat_status = (qs.get("simkatmawa_status") or ["Semua"])[0]
                f_faculty = (qs.get("faculty") or ["Semua"])[0]
                f_program = (qs.get("program") or ["Semua"])[0]
                f_search = (qs.get("search") or [""])[0].strip().lower()

                filtered_export = []
                for t in teams:
                    if f_tab == "winners" and t["competition_status"] != "Meraih Prestasi":
                        continue
                    if f_tab == "finalized" and (not t["is_finalized"] or t["competition_status"] == "Meraih Prestasi"):
                        continue
                    if f_tab == "candidates" and (t["is_finalized"] or t["competition_status"] == "Meraih Prestasi"):
                        continue
                    if f_tab == "all_active" and t["competition_status"] == "Meraih Prestasi":
                        continue

                    dl = (t.get("event_start_date") or t.get("competition_deadline") or "")[:10]
                    dl_parts = dl.split("-") if len(dl) == 10 else ["", "", ""]
                    if f_year != "Semua" and dl_parts[0] != f_year:
                        continue
                    if f_month != "Semua" and dl_parts[1] != f_month.zfill(2):
                        continue
                    if f_day != "Semua" and dl_parts[2] != f_day.zfill(2):
                        continue

                    if f_category != "Semua" and t["competition_category"] != f_category:
                        continue
                    if f_level != "Semua" and (t.get("achievement_level") or t.get("competition_level")) != f_level:
                        continue
                    if f_simkat_status != "Semua" and t.get("simkatmawa_status") != f_simkat_status:
                        continue
                    if f_faculty != "Semua":
                        fac_match = (t["leader"]["faculty"] == f_faculty) or any(
                            m["faculty"] == f_faculty for m in t["members"]
                        )
                        if not fac_match:
                            continue
                    if f_program != "Semua":
                        prog_match = (t["leader"]["study_program"] == f_program) or any(
                            m["study_program"] == f_program for m in t["members"]
                        )
                        if not prog_match:
                            continue
                    if f_search:
                        hay = f"{t['team_name']} {t['competition_title']} {t['leader']['name']} {t['achievement_title']} {t.get('event_organizer','')} {' '.join(t['distinct_programs'])} {' '.join(t['distinct_faculties'])}".lower()
                        if f_search not in hay:
                            continue
                    filtered_export.append(t)

                export_format = (qs.get("format", ["csv"])[0] or "csv").strip().lower()

                def _clean_cell(val: Any) -> str:
                    if val is None:
                        return "-"
                    s = re.sub(r"[\r\n]+", " ", str(val)).strip()
                    return s if s else "-"

                headers = [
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
                ]
                rows_data = []
                simkat_map = {
                    "verified": "Tervalidasi SIMKATMAWA",
                    "needs_revision": "Perlu Revisi Berkas",
                    "pending_verification": "Menunggu Verifikasi Admin",
                }
                for t in filtered_export:
                    tahun_str = (t.get("event_start_date") or t.get("competition_deadline") or "-")[:4]
                    tingkat_str = t.get("achievement_level") or t.get("competition_level") or "-"
                    penyelenggara_str = t.get("event_organizer") or t.get("competition_organizer") or "-"
                    if t.get("event_start_date") and t.get("event_end_date"):
                        tgl_str = f"{t['event_start_date']} s.d. {t['event_end_date']}"
                    else:
                        tgl_str = t.get("event_start_date") or t.get("competition_deadline") or "-"
                    jenis_str = "Individu" if t["current_members_count"] <= 1 else f"Tim ({t['current_members_count']} orang)"
                    mhs_str = "; ".join([f"{m['nim']} - {m['name']}" for m in t["members"]])
                    prodi_str = ", ".join(t["distinct_programs"])
                    docs_cnt = t.get("docs_complete_count", 0)
                    docs_label = f"{docs_cnt}/3 Berkas Lengkap"
                    simkat_label = simkat_map.get(t.get("simkatmawa_status"), "Menunggu Verifikasi Admin")
                    rows_data.append(
                        [
                            _clean_cell(tahun_str),
                            _clean_cell(t["competition_title"]),
                            _clean_cell(tingkat_str),
                            _clean_cell(penyelenggara_str),
                            _clean_cell(tgl_str),
                            _clean_cell(t["achievement_title"] or t["competition_status"]),
                            _clean_cell(jenis_str),
                            _clean_cell(mhs_str),
                            _clean_cell(prodi_str),
                            _clean_cell(t["advisor_name"] or "-"),
                            _clean_cell(t.get("mentor_nidn") or "-"),
                            _clean_cell(docs_label),
                            _clean_cell(simkat_label),
                        ]
                    )

                if export_format == "excel":
                    generated_at = datetime.now().strftime("%d-%m-%Y %H:%M")
                    html_parts = [
                        "<!DOCTYPE html>",
                        '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">',
                        "<head>",
                        '<meta http-equiv="Content-Type" content="text/html; charset=utf-8">',
                        "<style>",
                        "body { font-family: Calibri, Arial, sans-serif; font-size: 11pt; color: #0F172A; }",
                        "table { border-collapse: collapse; width: 100%; }",
                        "th, td { border: 1px solid #CBD5E1; padding: 6px 8px; vertical-align: top; text-align: left; }",
                        "th { background-color: #0F172A; color: #FFFFFF; font-weight: bold; white-space: nowrap; }",
                        "tr:nth-child(even) td { background-color: #F8FAFC; }",
                        ".text-cell { mso-number-format: '\\@'; }",
                        ".title-row td { border: none; font-size: 14pt; font-weight: bold; color: #0F172A; padding: 4px 0; }",
                        ".subtitle-row td { border: none; font-size: 10pt; color: #475569; padding: 0 0 10px 0; }",
                        "</style>",
                        "</head>",
                        "<body>",
                        "<table>",
                        f'<tr class="title-row"><td colspan="{len(headers)}">REKAPITULASI PRESTASI MAHASISWA &amp; SIMKATMAWA — UNIVERSITAS TEUKU UMAR</td></tr>',
                        f'<tr class="subtitle-row"><td colspan="{len(headers)}">Diunduh pada: {html.escape(generated_at)} WIB &bull; Total Data: {len(rows_data)} Tim/Peserta</td></tr>',
                        "<tr>" + "".join(f"<th>{html.escape(h)}</th>" for h in headers) + "</tr>",
                    ]
                    for r in rows_data:
                        cells_html = []
                        for idx, cell in enumerate(r):
                            cls = ' class="text-cell"' if idx in (0, 7, 10) else ""
                            cells_html.append(f"<td{cls}>{html.escape(cell)}</td>")
                        html_parts.append("<tr>" + "".join(cells_html) + "</tr>")
                    html_parts.extend(["</table>", "</body>", "</html>"])
                    excel_bytes = "\n".join(html_parts).encode("utf-8")
                    filename = f"rekap-simkatmawa-utu-{datetime.now().strftime('%Y%m%d')}.xls"
                    self.send_response(200)
                    self._send_cors_headers()
                    self.send_header("Content-Type", "application/vnd.ms-excel; charset=utf-8")
                    self.send_header("Content-Disposition", f'attachment; filename="{filename}"')
                    self.send_header("Content-Length", str(len(excel_bytes)))
                    self.end_headers()
                    self.wfile.write(excel_bytes)
                    return

                output = io.StringIO()
                output.write("\ufeff")  # UTF-8 BOM for Microsoft Excel
                writer = csv.writer(output, lineterminator="\r\n")
                writer.writerow(headers)
                for r in rows_data:
                    writer.writerow(r)

                csv_bytes = output.getvalue().encode("utf-8")
                filename = f"rekap-simkatmawa-utu-{datetime.now().strftime('%Y%m%d')}.csv"
                self.send_response(200)
                self._send_cors_headers()
                self.send_header("Content-Type", "text/csv; charset=utf-8")
                self.send_header("Content-Disposition", f'attachment; filename="{filename}"')
                self.send_header("Content-Length", str(len(csv_bytes)))
                self.end_headers()
                self.wfile.write(csv_bytes)
                return

            if path == "/api/notifications":
                if not user:
                    self._send_json(401, {"error": "Silakan masuk terlebih dahulu."})
                    return
                notifications: List[Dict[str, Any]] = []
                if user["role"] == "admin":
                    pend_comp = conn.execute("SELECT COUNT(*) FROM competitions WHERE approval_status = 'pending'").fetchone()[0]
                    pend_simkat = conn.execute("SELECT COUNT(*) FROM teams WHERE competition_status = 'Meraih Prestasi' AND simkatmawa_status = 'pending_verification'").fetchone()[0]
                    pend_skpi = conn.execute("SELECT COUNT(*) FROM skpi_activities WHERE status = 'pending'").fetchone()[0]
                    if pend_comp > 0:
                        notifications.append({
                            "id": "adm-comp",
                            "title": f"{pend_comp} Pengajuan Lomba Baru",
                            "detail": "Menunggu kurasi & persetujuan Admin.",
                            "page": "admin",
                            "tone": "amber",
                        })
                    if pend_simkat > 0:
                        notifications.append({
                            "id": "adm-simkat",
                            "title": f"{pend_simkat} Berkas SIMKATMAWA",
                            "detail": "Prestasi tim menunggu validasi berkas.",
                            "page": "simkatmawa",
                            "tone": "sky",
                        })
                    if pend_skpi > 0:
                        notifications.append({
                            "id": "adm-skpi",
                            "title": f"{pend_skpi} Pengajuan Poin SKPI",
                            "detail": "Aktivitas mahasiswa menunggu verifikasi.",
                            "page": "skpi",
                            "tone": "emerald",
                        })
                else:
                    inv_cnt = conn.execute("SELECT COUNT(*) FROM team_invitations WHERE invitee_id = ? AND status = 'pending'", (user["id"],)).fetchone()[0]
                    if inv_cnt > 0:
                        notifications.append({
                            "id": "stu-inv",
                            "title": f"{inv_cnt} Undangan Tim Baru",
                            "detail": "Anda diundang bergabung ke tim kompetisi.",
                            "page": "matchmaking",
                            "tone": "sky",
                        })
                    conn_cnt = conn.execute("SELECT COUNT(*) FROM student_connections WHERE recipient_id = ? AND status = 'pending'", (user["id"],)).fetchone()[0]
                    if conn_cnt > 0:
                        notifications.append({
                            "id": "stu-conn",
                            "title": f"{conn_cnt} Permintaan Mutualan",
                            "detail": "Mahasiswa lain ingin terhubung dengan Anda.",
                            "page": "network",
                            "tone": "emerald",
                        })
                    rev_teams = conn.execute(
                        "SELECT id, team_name, biro_notes FROM teams WHERE leader_id = ? AND simkatmawa_status = 'needs_revision'",
                        (user["id"],),
                    ).fetchall()
                    for rt in rev_teams:
                        notifications.append({
                            "id": f"stu-rev-team-{rt['id']}",
                            "title": f"Revisi Berkas SIMKATMAWA: {rt['team_name']}",
                            "detail": rt["biro_notes"] or "Admin meminta perbaikan berkas tim.",
                            "page": "matchmaking",
                            "tone": "rose",
                        })
                    rev_skpi = conn.execute(
                        "SELECT id, title, admin_notes FROM skpi_activities WHERE user_id = ? AND status = 'needs_revision'",
                        (user["id"],),
                    ).fetchall()
                    for rs in rev_skpi:
                        notifications.append({
                            "id": f"stu-rev-skpi-{rs['id']}",
                            "title": f"Revisi Poin SKPI: {rs['title']}",
                            "detail": rs["admin_notes"] or "Lengkapi bukti aktivitas SKPI Anda.",
                            "page": "skpi",
                            "tone": "amber",
                        })
                self._send_json(200, {"notifications": notifications, "unread_count": len(notifications)})
                return

            if path == "/api/admin/audit-logs":
                if not user or user["role"] != "admin":
                    self._send_json(403, {"error": "Hanya Admin yang dapat mengakses log audit sistem."})
                    return
                rows = conn.execute(
                    "SELECT * FROM audit_logs ORDER BY id DESC LIMIT 40"
                ).fetchall()
                self._send_json(200, {"logs": [dict(r) for r in rows]})
                return

            if path == "/api/skpi-activities":
                if user["role"] == "admin":
                    rows = conn.execute(
                        """
                        SELECT s.*, u.name AS student_name, u.nim AS student_nim,
                               u.faculty AS student_faculty, u.study_program AS student_program
                        FROM skpi_activities s
                        JOIN users u ON u.id = s.user_id
                        ORDER BY s.id DESC
                        """
                    ).fetchall()
                else:
                    rows = conn.execute(
                        """
                        SELECT s.*, u.name AS student_name, u.nim AS student_nim,
                               u.faculty AS student_faculty, u.study_program AS student_program
                        FROM skpi_activities s
                        JOIN users u ON u.id = s.user_id
                        WHERE s.user_id = ?
                        ORDER BY s.id DESC
                        """,
                        (user["id"],),
                    ).fetchall()
                items = [dict(r) for r in rows]
                verified_items = [x for x in items if x["status"] == "verified"]
                pending_count = sum(1 for x in items if x["status"] == "pending")
                revision_count = sum(1 for x in items if x["status"] == "needs_revision")
                summary_payload = {
                    "verified_count": len(verified_items),
                    "pending_count": pending_count,
                    "revision_count": revision_count,
                    "total_count": len(items),
                }
                if user["role"] == "admin":
                    summary_payload["total_students"] = len({x["user_id"] for x in items})
                else:
                    summary_payload["total_points"] = sum(int(x.get("skpi_points") or 0) for x in verified_items)
                self._send_json(
                    200,
                    {
                        "activities": items,
                        "summary": summary_payload,
                    },
                )
                return

            self._send_json(404, {"error": "Endpoint tidak ditemukan."})
        finally:
            conn.close()

    def _handle_api_post(self, path: str, qs: dict) -> None:
        conn = get_connection()
        try:
            body = self._read_json_body()
            user = self._get_current_user(conn, qs)

            if path == "/api/auth/login":
                client_ip = self.client_address[0] if self.client_address else "local"
                if not _check_rate_limit(f"login:{client_ip}", max_calls=25, window_sec=60):
                    self._send_json(429, {"error": "Terlalu banyak percobaan masuk. Silakan tunggu 1 menit."})
                    return
                demo_user_id = body.get("demo_user_id")
                if demo_user_id is not None:
                    row = conn.execute("SELECT * FROM users WHERE id = ?", (demo_user_id,)).fetchone()
                    if not row:
                        self._send_json(404, {"error": "Akun demo tidak ditemukan."})
                        return
                    if row["role"] == "admin" and not ENABLE_ADMIN_DEMO:
                        self._send_json(403, {"error": "Login Demo Admin dinonaktifkan pada mode publik."})
                        return
                    token = self._create_session(conn, row["id"])
                    self._send_json(200, {"token": token, "user": serialize_user(row)})
                    return

                identifier = (body.get("identifier") or "").strip().lower()
                password = body.get("password") or ""
                if not identifier or not password:
                    self._send_json(400, {"error": "Email/NIM dan kata sandi wajib diisi."})
                    return

                row = conn.execute(
                    "SELECT * FROM users WHERE LOWER(email) = ? OR LOWER(nim) = ?",
                    (identifier, identifier),
                ).fetchone()
                if not row or row["password_hash"] != hash_password(password):
                    self._send_json(401, {"error": "Email/NIM atau kata sandi tidak sesuai."})
                    return

                token = self._create_session(conn, row["id"])
                self._send_json(200, {"token": token, "user": serialize_user(row)})
                return

            if path == "/api/auth/forgot-password":
                client_ip = self.client_address[0] if self.client_address else "local"
                if not _check_rate_limit(f"forgot:{client_ip}", max_calls=15, window_sec=60):
                    self._send_json(429, {"error": "Terlalu banyak permintaan reset sandi. Tunggu 1 menit."})
                    return
                email = (body.get("email") or "").strip().lower()
                nim = (body.get("nim") or "").strip()
                new_password = body.get("new_password") or ""
                if not email or not nim or not new_password:
                    self._send_json(400, {"error": "Email, NIM, dan kata sandi baru wajib diisi."})
                    return
                if len(new_password) < 6:
                    self._send_json(400, {"error": "Kata sandi baru minimal 6 karakter."})
                    return
                row = conn.execute(
                    "SELECT * FROM users WHERE LOWER(email) = ? AND LOWER(nim) = ?",
                    (email, nim.lower()),
                ).fetchone()
                if not row:
                    self._send_json(404, {"error": "Kombinasi Email dan NIM tidak cocok atau tidak terdaftar."})
                    return
                if row["role"] == "admin":
                    self._send_json(403, {"error": "Reset kata sandi akun Admin tidak tersedia melalui form publik."})
                    return
                conn.execute(
                    "UPDATE users SET password_hash = ? WHERE id = ?",
                    (hash_password(new_password), row["id"]),
                )
                conn.commit()
                self._send_json(
                    200,
                    {
                        "ok": True,
                        "message": "Kata sandi berhasil direset! Silakan masuk dengan kata sandi baru Anda.",
                    },
                )
                return

            if path == "/api/auth/register":
                name = (body.get("name") or "").strip()
                nim = (body.get("nim") or "").strip()
                email = (body.get("email") or "").strip().lower()
                password = body.get("password") or "utu2026"
                faculty = (body.get("faculty") or "Fakultas Teknik").strip()
                study_program = (body.get("study_program") or "Teknologi Informasi").strip()
                semester = int(body.get("semester") or 1)
                skills = body.get("skills") or ["Penulis KTI"]
                interests = body.get("competition_interests") or ["PKM"]
                bio = (
                    body.get("bio")
                    or f"Mahasiswa {study_program} Universitas Teuku Umar yang siap berkolaborasi dalam tim kompetisi."
                ).strip()

                if not name or not nim or not email:
                    self._send_json(400, {"error": "Nama lengkap, NIM, dan email wajib diisi."})
                    return

                if not re.fullmatch(r"\d{13}", nim):
                    self._send_json(
                        400,
                        {
                            "error": "Format NIM standar UTU tidak valid. NIM harus terdiri dari tepat 13 digit angka (contoh: 2405903040042)."
                        },
                    )
                    return

                if "@" not in email or "." not in email.split("@")[-1]:
                    self._send_json(400, {"error": "Format alamat email tidak valid."})
                    return

                existing = conn.execute(
                    "SELECT id FROM users WHERE LOWER(email) = ? OR LOWER(nim) = ?",
                    (email, nim.lower()),
                ).fetchone()
                if existing:
                    self._send_json(409, {"error": "NIM atau email sudah terdaftar di sistem."})
                    return

                color = AVATAR_COLORS[len(name) % len(AVATAR_COLORS)]
                cur = conn.cursor()
                cur.execute(
                    """
                    INSERT INTO users (
                        name, nim, email, password_hash, role, faculty, study_program, semester,
                        bio, skills, competition_interests, portfolio_links, projects,
                        open_to_team, avatar_color, created_at
                    ) VALUES (?, ?, ?, ?, 'student', ?, ?, ?, ?, ?, ?, '{}', '[]', 1, ?, ?)
                    """,
                    (
                        name,
                        nim,
                        email,
                        hash_password(password),
                        faculty,
                        study_program,
                        semester,
                        bio,
                        json.dumps(skills),
                        json.dumps(interests),
                        color,
                        datetime.now().isoformat(timespec="seconds"),
                    ),
                )
                uid = cur.lastrowid
                conn.commit()
                row = conn.execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone()
                token = self._create_session(conn, uid)
                self._send_json(201, {"token": token, "user": serialize_user(row)})
                return

            if path == "/api/auth/logout":
                token = self.headers.get("X-Auth-Token")
                if token:
                    conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
                    conn.commit()
                self._send_json(200, {"ok": True})
                return

            if not user:
                self._send_json(401, {"error": "Silakan masuk terlebih dahulu untuk melakukan aksi ini."})
                return

            if path == "/api/demo/reset":
                if user["role"] != "admin":
                    self._send_json(403, {"error": "Hanya Admin Akademik & Kemahasiswaan UTU yang dapat mereset database."})
                    return
                conn.close()
                init_db(force_reset=True)
                self._send_json(200, {"ok": True, "message": "Data database berhasil direset ke kondisi awal UTU."})
                return

            if path == "/api/competitions":
                title = (body.get("title") or "").strip()
                organizer = (body.get("organizer") or "").strip()
                category = (body.get("category") or "PKM").strip()
                level = (body.get("level") or "Nasional").strip()
                deadline = (body.get("deadline") or "").strip()
                description = (body.get("description") or "").strip()
                prize = (body.get("prize") or "Sertifikat & Dana Pembinaan").strip()
                guide_url = (body.get("guide_url") or "https://utu.ac.id").strip()
                proof_url = (body.get("proof_url") or "").strip()
                main_theme = (body.get("main_theme") or "").strip()
                sub_themes = (body.get("sub_themes") or "").strip()
                participant_rules = (body.get("participant_rules") or "").strip()
                registration_timeline = (body.get("registration_timeline") or "").strip()
                location = (body.get("location") or "").strip()
                registration_fee = (body.get("registration_fee") or "Gratis").strip()
                available_categories = (body.get("available_categories") or category).strip()
                event_mode = (body.get("event_mode") or "Online").strip()
                if event_mode not in ("Online", "Offline", "Hybrid"):
                    event_mode = "Online"
                proposal_template_url = (body.get("proposal_template_url") or "").strip()
                booklet_url = (body.get("booklet_url") or "").strip()

                if not title or not organizer or not deadline or not description:
                    self._send_json(400, {"error": "Judul lomba, penyelenggara, batas waktu, dan deskripsi wajib diisi."})
                    return

                if user["role"] == "student" and not proof_url:
                    self._send_json(400, {"error": "Tautan bukti info lomba (poster/website resmi/juknis) wajib disertakan untuk verifikasi Admin."})
                    return

                deadline_meta = compute_deadline_meta(deadline)
                if deadline_meta["days_left"] < 0:
                    reg_status = "Ditutup"
                elif deadline_meta["days_left"] <= 7:
                    reg_status = "Segera Tutup"
                else:
                    reg_status = "Dibuka"

                approval_status = "approved" if user["role"] == "admin" else "pending"
                cur = conn.cursor()
                cur.execute(
                    """
                    INSERT INTO competitions (
                        title, organizer, category, level, deadline, registration_status,
                        approval_status, description, prize, guide_url, proof_url,
                        main_theme, sub_themes, participant_rules, registration_timeline,
                        location, registration_fee, available_categories, event_mode,
                        proposal_template_url, booklet_url, submitted_by, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        title,
                        organizer,
                        category,
                        level,
                        deadline,
                        reg_status,
                        approval_status,
                        description,
                        prize,
                        guide_url,
                        proof_url,
                        main_theme,
                        sub_themes,
                        participant_rules,
                        registration_timeline,
                        location,
                        registration_fee,
                        available_categories,
                        event_mode,
                        proposal_template_url,
                        booklet_url,
                        user["id"],
                        datetime.now().isoformat(timespec="seconds"),
                    ),
                )
                cid = cur.lastrowid
                conn.commit()
                row = conn.execute("SELECT * FROM competitions WHERE id = ?", (cid,)).fetchone()
                self._send_json(
                    201,
                    {
                        "competition": serialize_competition(row),
                        "message": "Lomba resmi langsung ditayangkan."
                        if approval_status == "approved"
                        else "Pengajuan info lomba terkirim beserta bukti tautan dan berstatus Menunggu Verifikasi Admin.",
                    },
                )
                return

            if path == "/api/bookmarks/toggle":
                comp_id = body.get("competition_id")
                if not comp_id:
                    self._send_json(400, {"error": "ID lomba wajib disertakan."})
                    return
                exists = conn.execute(
                    "SELECT 1 FROM bookmarks WHERE user_id = ? AND competition_id = ?",
                    (user["id"], comp_id),
                ).fetchone()
                if exists:
                    conn.execute(
                        "DELETE FROM bookmarks WHERE user_id = ? AND competition_id = ?",
                        (user["id"], comp_id),
                    )
                    bookmarked = False
                else:
                    conn.execute(
                        "INSERT INTO bookmarks (user_id, competition_id, created_at) VALUES (?, ?, ?)",
                        (user["id"], comp_id, datetime.now().isoformat(timespec="seconds")),
                    )
                    bookmarked = True
                conn.commit()
                self._send_json(200, {"bookmarked": bookmarked, "competition_id": comp_id})
                return

            if path == "/api/teams":
                comp_id = body.get("competition_id")
                team_name = (body.get("team_name") or "").strip()
                title = (body.get("title") or "").strip()
                description = (body.get("description") or "").strip()
                max_members = max(2, min(8, int(body.get("max_members") or 4)))
                needed_skills = body.get("needed_skills") or []
                target_faculties = body.get("target_faculties") or []
                target_programs = body.get("target_programs") or []
                leader_role = (body.get("leader_role") or "Ketua Tim").strip()

                if not comp_id or not team_name or not title or not description:
                    self._send_json(400, {"error": "Lomba, nama tim, judul rekrutmen, dan deskripsi wajib diisi."})
                    return

                now_iso = datetime.now().isoformat(timespec="seconds")
                cur = conn.cursor()
                cur.execute(
                    """
                    INSERT INTO teams (
                        competition_id, leader_id, team_name, title, description, max_members,
                        needed_skills, target_faculties, target_programs, status,
                        competition_status, achievement_title, advisor_name, certificate_url, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', 'Proses Seleksi', '', '', '', ?)
                    """,
                    (
                        comp_id,
                        user["id"],
                        team_name,
                        title,
                        description,
                        max_members,
                        json.dumps(needed_skills),
                        json.dumps(target_faculties),
                        json.dumps(target_programs),
                        now_iso,
                    ),
                )
                tid = cur.lastrowid
                cur.execute(
                    "INSERT INTO team_members (team_id, user_id, role_in_team, joined_at) VALUES (?, ?, ?, ?)",
                    (tid, user["id"], leader_role, now_iso),
                )
                conn.commit()
                teams = fetch_teams_enriched(conn, user)
                created = next((t for t in teams if t["id"] == tid), None)
                self._send_json(201, {"team": created, "message": "Postingan rekrutmen tim berhasil diterbitkan!"})
                return

            if path == "/api/teams/invite":
                team_id = body.get("team_id")
                invitee_id = body.get("invitee_id")
                message = (body.get("message") or "").strip()
                if not team_id or not invitee_id:
                    self._send_json(400, {"error": "Tim dan kandidat mahasiswa wajib dipilih."})
                    return
                team_id = int(team_id)
                invitee_id = int(invitee_id)

                team_check = _is_team_member_or_leader(conn, team_id, user["id"])
                if team_check is None:
                    self._send_json(404, {"error": "Tim tidak ditemukan."})
                    return
                if team_check is False:
                    self._send_json(403, {"error": "Hanya ketua atau anggota tim yang dapat mengirim undangan."})
                    return
                if invitee_id == user["id"]:
                    self._send_json(400, {"error": "Tidak dapat mengundang diri sendiri."})
                    return

                member_count = conn.execute(
                    "SELECT COUNT(*) FROM team_members WHERE team_id = ?", (team_id,)
                ).fetchone()[0]
                if member_count >= team_check["max_members"] or team_check["status"] != "open":
                    self._send_json(400, {"error": "Kuota tim sudah penuh atau rekrutmen tidak terbuka."})
                    return

                already_member = conn.execute(
                    "SELECT 1 FROM team_members WHERE team_id = ? AND user_id = ?",
                    (team_id, invitee_id),
                ).fetchone()
                if already_member:
                    self._send_json(400, {"error": "Mahasiswa tersebut sudah tergabung di tim ini."})
                    return

                dup_inv = conn.execute(
                    """
                    SELECT 1 FROM team_invitations
                    WHERE team_id = ? AND invitee_id = ? AND status = 'pending'
                    """,
                    (team_id, invitee_id),
                ).fetchone()
                if dup_inv:
                    self._send_json(409, {"error": "Undangan untuk mahasiswa ini ke tim tersebut masih menunggu respon."})
                    return

                invitee_row = conn.execute("SELECT name FROM users WHERE id = ?", (invitee_id,)).fetchone()
                if not invitee_row:
                    self._send_json(404, {"error": "Mahasiswa tujuan tidak ditemukan."})
                    return

                if not message:
                    message = f"Halo {invitee_row['name']}, tim {team_check['team_name']} mengundang Anda untuk berkolaborasi lintas program studi!"

                cur = conn.cursor()
                cur.execute(
                    """
                    INSERT INTO team_invitations (team_id, inviter_id, invitee_id, message, status, created_at)
                    VALUES (?, ?, ?, ?, 'pending', ?)
                    """,
                    (team_id, user["id"], invitee_id, message, datetime.now().isoformat(timespec="seconds")),
                )
                inv_id = cur.lastrowid
                conn.commit()
                self._send_json(
                    201,
                    {
                        "id": inv_id,
                        "message": f"Undangan kolaborasi berhasil dikirim kepada {invitee_row['name']}!",
                    },
                )
                return

            if path.startswith("/api/invitations/") and path.endswith("/respond"):
                parts = path.strip("/").split("/")
                if len(parts) != 4 or not parts[2].isdigit():
                    self._send_json(400, {"error": "ID undangan tidak valid."})
                    return
                inv_id = int(parts[2])
                decision = (body.get("decision") or "").strip().lower()
                if decision not in ("accepted", "rejected"):
                    self._send_json(400, {"error": "Keputusan harus 'accepted' atau 'rejected'."})
                    return

                inv = conn.execute("SELECT * FROM team_invitations WHERE id = ?", (inv_id,)).fetchone()
                if not inv:
                    self._send_json(404, {"error": "Undangan tidak ditemukan."})
                    return
                if inv["invitee_id"] != user["id"]:
                    self._send_json(403, {"error": "Anda tidak berhak merespon undangan ini."})
                    return
                if inv["status"] != "pending":
                    self._send_json(400, {"error": "Undangan ini sudah diproses sebelumnya."})
                    return

                now_iso = datetime.now().isoformat(timespec="seconds")
                if decision == "accepted":
                    team_row = conn.execute("SELECT * FROM teams WHERE id = ?", (inv["team_id"],)).fetchone()
                    if not team_row:
                        self._send_json(404, {"error": "Tim sudah tidak tersedia."})
                        return
                    member_count = conn.execute(
                        "SELECT COUNT(*) FROM team_members WHERE team_id = ?", (team_row["id"],)
                    ).fetchone()[0]
                    if member_count >= team_row["max_members"]:
                        self._send_json(400, {"error": "Maaf, kuota anggota tim sudah penuh."})
                        return

                    already = conn.execute(
                        "SELECT 1 FROM team_members WHERE team_id = ? AND user_id = ?",
                        (team_row["id"], user["id"]),
                    ).fetchone()
                    if not already:
                        conn.execute(
                            """
                            INSERT INTO team_members (team_id, user_id, role_in_team, joined_at)
                            VALUES (?, ?, ?, ?)
                            """,
                            (team_row["id"], user["id"], "Anggota Kolaborasi", now_iso),
                        )
                    new_count = conn.execute(
                        "SELECT COUNT(*) FROM team_members WHERE team_id = ?", (team_row["id"],)
                    ).fetchone()[0]
                    if new_count >= team_row["max_members"]:
                        conn.execute("UPDATE teams SET status = 'full' WHERE id = ?", (team_row["id"],))

                conn.execute(
                    "UPDATE team_invitations SET status = ? WHERE id = ?",
                    (decision, inv_id),
                )
                conn.commit()
                msg = (
                    "Undangan diterima! Anda resmi bergabung dalam tim dan dapat membuka Ruang Diskusi Tim."
                    if decision == "accepted"
                    else "Undangan tim telah ditolak."
                )
                self._send_json(200, {"ok": True, "decision": decision, "message": msg})
                return

            if path.startswith("/api/chat/"):
                if user["role"] == "admin":
                    self._send_json(403, {"error": "Akses fitur obrolan & ruang diskusi khusus untuk akun Mahasiswa demi menjaga privasi komunikasi tim."})
                    return

            if path == "/api/chat/direct":
                receiver_id = body.get("receiver_id")
                message = (body.get("message") or "").strip()
                if not receiver_id or not message:
                    self._send_json(400, {"error": "Penerima dan isi pesan wajib diisi."})
                    return
                receiver_id = int(receiver_id)
                if receiver_id == user["id"]:
                    self._send_json(400, {"error": "Tidak dapat mengirim pesan ke akun sendiri."})
                    return
                receiver_row = conn.execute("SELECT id FROM users WHERE id = ?", (receiver_id,)).fetchone()
                if not receiver_row:
                    self._send_json(404, {"error": "Penerima tidak ditemukan."})
                    return

                now_iso = datetime.now().isoformat(timespec="seconds")
                cur = conn.cursor()
                cur.execute(
                    """
                    INSERT INTO direct_messages (sender_id, receiver_id, message, is_read, created_at)
                    VALUES (?, ?, ?, 0, ?)
                    """,
                    (user["id"], receiver_id, message, now_iso),
                )
                mid = cur.lastrowid
                conn.commit()
                self._send_json(
                    201,
                    {
                        "message_item": {
                            "id": mid,
                            "sender_id": user["id"],
                            "receiver_id": receiver_id,
                            "sender_name": user["name"],
                            "sender_program": user["study_program"],
                            "sender_avatar_color": user["avatar_color"],
                            "message": message,
                            "is_read": False,
                            "created_at": now_iso,
                        }
                    },
                )
                return

            if path == "/api/chat/team":
                team_id = body.get("team_id")
                message = (body.get("message") or "").strip()
                attachment_label = (body.get("attachment_label") or "").strip()
                if not team_id or not message:
                    self._send_json(400, {"error": "Tim dan isi pesan diskusi wajib diisi."})
                    return
                team_id = int(team_id)
                team_check = _is_team_member_or_leader(conn, team_id, user["id"])
                if team_check is None:
                    self._send_json(404, {"error": "Tim tidak ditemukan."})
                    return
                if team_check is False:
                    self._send_json(403, {"error": "Hanya ketua dan anggota resmi tim yang dapat mengirim pesan di ruang diskusi ini."})
                    return

                now_iso = datetime.now().isoformat(timespec="seconds")
                cur = conn.cursor()
                cur.execute(
                    """
                    INSERT INTO team_messages (team_id, sender_id, message, attachment_label, created_at)
                    VALUES (?, ?, ?, ?, ?)
                    """,
                    (team_id, user["id"], message, attachment_label, now_iso),
                )
                mid = cur.lastrowid
                conn.commit()
                self._send_json(
                    201,
                    {
                        "message_item": {
                            "id": mid,
                            "team_id": team_id,
                            "sender_id": user["id"],
                            "sender_name": user["name"],
                            "sender_program": user["study_program"],
                            "sender_faculty": user["faculty"],
                            "is_utu_verified": user["is_utu_verified"],
                            "sender_avatar_color": user["avatar_color"],
                            "message": message,
                            "attachment_label": attachment_label,
                            "created_at": now_iso,
                        }
                    },
                )
                return

            if path.startswith("/api/teams/") and path.endswith("/apply"):
                parts = path.strip("/").split("/")
                if len(parts) != 4 or not parts[2].isdigit():
                    self._send_json(400, {"error": "ID tim tidak valid."})
                    return
                team_id = int(parts[2])
                if user["role"] != "student":
                    self._send_json(403, {"error": "Hanya mahasiswa aktif yang dapat melamar bergabung ke tim."})
                    return

                team = conn.execute("SELECT * FROM teams WHERE id = ?", (team_id,)).fetchone()
                if not team:
                    self._send_json(404, {"error": "Tim tidak ditemukan."})
                    return
                if team["leader_id"] == user["id"]:
                    self._send_json(400, {"error": "Anda adalah ketua tim ini."})
                    return

                already_member = conn.execute(
                    "SELECT 1 FROM team_members WHERE team_id = ? AND user_id = ?",
                    (team_id, user["id"]),
                ).fetchone()
                if already_member:
                    self._send_json(400, {"error": "Anda sudah menjadi anggota tim ini."})
                    return

                member_count = conn.execute(
                    "SELECT COUNT(*) FROM team_members WHERE team_id = ?", (team_id,)
                ).fetchone()[0]
                if member_count >= team["max_members"] or team["status"] != "open":
                    self._send_json(400, {"error": "Kuota tim sudah penuh atau rekrutmen ditutup."})
                    return

                existing_app = conn.execute(
                    "SELECT * FROM team_applications WHERE team_id = ? AND applicant_id = ?",
                    (team_id, user["id"]),
                ).fetchone()
                if existing_app:
                    self._send_json(409, {"error": "Anda sudah mengajukan lamaran ke tim ini."})
                    return

                proposed_role = (body.get("proposed_role") or "Anggota Tim").strip()
                message = (body.get("message") or "Saya siap berkontribusi lintas prodi dalam tim ini.").strip()
                conn.execute(
                    """
                    INSERT INTO team_applications (team_id, applicant_id, proposed_role, message, status, created_at)
                    VALUES (?, ?, ?, ?, 'pending', ?)
                    """,
                    (team_id, user["id"], proposed_role, message, datetime.now().isoformat(timespec="seconds")),
                )
                conn.commit()
                self._send_json(201, {"ok": True, "message": "Lamaran gabung tim berhasil dikirim ke Ketua Tim!"})
                return

            if path.startswith("/api/applications/") and path.endswith("/respond"):
                parts = path.strip("/").split("/")
                if len(parts) != 4 or not parts[2].isdigit():
                    self._send_json(400, {"error": "ID lamaran tidak valid."})
                    return
                app_id = int(parts[2])
                decision = (body.get("decision") or "").strip().lower()
                if decision not in ("accepted", "rejected"):
                    self._send_json(400, {"error": "Keputusan harus 'accepted' atau 'rejected'."})
                    return

                app_row = conn.execute("SELECT * FROM team_applications WHERE id = ?", (app_id,)).fetchone()
                if not app_row:
                    self._send_json(404, {"error": "Lamaran tidak ditemukan."})
                    return

                team_row = conn.execute("SELECT * FROM teams WHERE id = ?", (app_row["team_id"],)).fetchone()
                if not team_row:
                    self._send_json(404, {"error": "Tim tidak ditemukan."})
                    return

                if team_row["leader_id"] != user["id"] and user["role"] != "admin":
                    self._send_json(403, {"error": "Hanya Ketua Tim yang dapat memproses lamaran ini."})
                    return

                now_iso = datetime.now().isoformat(timespec="seconds")
                if decision == "accepted":
                    member_count = conn.execute(
                        "SELECT COUNT(*) FROM team_members WHERE team_id = ?", (team_row["id"],)
                    ).fetchone()[0]
                    if member_count >= team_row["max_members"]:
                        self._send_json(400, {"error": "Kuota anggota tim sudah penuh."})
                        return

                    already = conn.execute(
                        "SELECT 1 FROM team_members WHERE team_id = ? AND user_id = ?",
                        (team_row["id"], app_row["applicant_id"]),
                    ).fetchone()
                    if not already:
                        conn.execute(
                            "INSERT INTO team_members (team_id, user_id, role_in_team, joined_at) VALUES (?, ?, ?, ?)",
                            (team_row["id"], app_row["applicant_id"], app_row["proposed_role"], now_iso),
                        )

                    new_count = conn.execute(
                        "SELECT COUNT(*) FROM team_members WHERE team_id = ?", (team_row["id"],)
                    ).fetchone()[0]
                    if new_count >= team_row["max_members"]:
                        conn.execute("UPDATE teams SET status = 'full' WHERE id = ?", (team_row["id"],))

                conn.execute(
                    "UPDATE team_applications SET status = ?, reviewed_at = ? WHERE id = ?",
                    (decision, now_iso, app_id),
                )
                conn.commit()
                msg = (
                    "Pelamar diterima dan resmi bergabung ke dalam tim!"
                    if decision == "accepted"
                    else "Lamaran pelamar telah ditolak."
                )
                self._send_json(200, {"ok": True, "decision": decision, "message": msg})
                return

            if path == "/api/connections/request":
                if user["role"] != "student":
                    self._send_json(403, {"error": "Fitur koneksi jaringan khusus untuk Mahasiswa UTU."})
                    return
                recipient_id = body.get("recipient_id")
                note = (body.get("note") or "").strip()
                if not recipient_id:
                    self._send_json(400, {"error": "ID mahasiswa tujuan wajib disertakan."})
                    return
                recipient_id = int(recipient_id)
                if recipient_id == user["id"]:
                    self._send_json(400, {"error": "Tidak dapat terhubung dengan akun sendiri."})
                    return
                rec_row = conn.execute(
                    "SELECT id, name FROM users WHERE id = ? AND role = 'student'",
                    (recipient_id,),
                ).fetchone()
                if not rec_row:
                    self._send_json(404, {"error": "Profil mahasiswa tidak ditemukan."})
                    return

                existing = conn.execute(
                    """
                    SELECT * FROM student_connections
                    WHERE (requester_id = ? AND recipient_id = ?)
                       OR (requester_id = ? AND recipient_id = ?)
                    """,
                    (user["id"], recipient_id, recipient_id, user["id"]),
                ).fetchone()

                now_iso = datetime.now().isoformat(timespec="seconds")
                if existing:
                    if existing["status"] == "accepted":
                        self._send_json(409, {"error": f"Anda sudah terhubung (mutual) dengan {rec_row['name']}."})
                        return
                    if existing["status"] == "pending":
                        if existing["requester_id"] == recipient_id:
                            # Reverse pending exists -> auto accept!
                            conn.execute(
                                "UPDATE student_connections SET status = 'accepted', updated_at = ? WHERE id = ?",
                                (now_iso, existing["id"]),
                            )
                            conn.commit()
                            self._send_json(
                                200,
                                {
                                    "connection_id": existing["id"],
                                    "status": "connected",
                                    "message": f"Anda sekarang saling terhubung (mutual) dengan {rec_row['name']}!",
                                },
                            )
                            return
                        self._send_json(409, {"error": f"Permintaan koneksi ke {rec_row['name']} sudah dikirim sebelumnya."})
                        return
                    # If rejected previously, allow re-requesting
                    conn.execute(
                        """
                        UPDATE student_connections
                        SET requester_id = ?, recipient_id = ?, status = 'pending', note = ?, created_at = ?, updated_at = NULL
                        WHERE id = ?
                        """,
                        (user["id"], recipient_id, note, now_iso, existing["id"]),
                    )
                    conn.commit()
                    self._send_json(
                        201,
                        {
                            "connection_id": existing["id"],
                            "status": "pending_sent",
                            "message": f"Permintaan koneksi berhasil dikirim kepada {rec_row['name']}!",
                        },
                    )
                    return

                cur = conn.cursor()
                cur.execute(
                    """
                    INSERT INTO student_connections (requester_id, recipient_id, status, note, created_at)
                    VALUES (?, ?, 'pending', ?, ?)
                    """,
                    (user["id"], recipient_id, note, now_iso),
                )
                cid = cur.lastrowid
                conn.commit()
                self._send_json(
                    201,
                    {
                        "connection_id": cid,
                        "status": "pending_sent",
                        "message": f"Permintaan koneksi berhasil dikirim kepada {rec_row['name']}!",
                    },
                )
                return

            if path.startswith("/api/connections/") and path.endswith("/respond"):
                parts = path.strip("/").split("/")
                if len(parts) != 4 or not parts[2].isdigit():
                    self._send_json(400, {"error": "ID koneksi tidak valid."})
                    return
                conn_id = int(parts[2])
                decision = (body.get("decision") or "").strip().lower()
                if decision not in ("accepted", "rejected"):
                    self._send_json(400, {"error": "Keputusan harus 'accepted' atau 'rejected'."})
                    return

                crow = conn.execute("SELECT * FROM student_connections WHERE id = ?", (conn_id,)).fetchone()
                if not crow:
                    self._send_json(404, {"error": "Permintaan koneksi tidak ditemukan."})
                    return
                if crow["recipient_id"] != user["id"]:
                    self._send_json(403, {"error": "Anda tidak berhak memproses permintaan koneksi ini."})
                    return
                if crow["status"] != "pending":
                    self._send_json(400, {"error": "Permintaan koneksi ini sudah diproses."})
                    return

                now_iso = datetime.now().isoformat(timespec="seconds")
                conn.execute(
                    "UPDATE student_connections SET status = ?, updated_at = ? WHERE id = ?",
                    (decision, now_iso, conn_id),
                )
                conn.commit()
                msg = (
                    "Koneksi diterima! Anda sekarang saling terhubung (mutual)."
                    if decision == "accepted"
                    else "Permintaan koneksi ditolak."
                )
                self._send_json(200, {"ok": True, "decision": decision, "message": msg})
                return

            if path == "/api/templates":
                if user["role"] != "admin":
                    self._send_json(403, {"error": "Hanya Admin Akademik & Kemahasiswaan UTU yang dapat menambah template dokumen."})
                    return
                title = (body.get("title") or "").strip()
                category = (body.get("category") or "Template Proposal").strip()
                description = (body.get("description") or "").strip()
                file_format = (body.get("file_format") or "DOCX").strip().upper()
                download_url = (body.get("download_url") or "/templates/template_proposal_pkm_utu.docx").strip()

                if not title or not description:
                    self._send_json(400, {"error": "Judul dan deskripsi template wajib diisi."})
                    return

                now_iso = datetime.now().isoformat(timespec="seconds")
                cur = conn.cursor()
                cur.execute(
                    """
                    INSERT INTO document_templates (title, category, description, file_format, download_url, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (title, category, description, file_format, download_url, now_iso),
                )
                tid = cur.lastrowid
                conn.commit()
                row = conn.execute("SELECT * FROM document_templates WHERE id = ?", (tid,)).fetchone()
                self._send_json(201, {"template": dict(row), "message": "Template dokumen berhasil ditambahkan!"})
                return

            if path.startswith("/api/teams/") and path.endswith("/finalize"):
                parts = path.strip("/").split("/")
                if len(parts) != 4 or not parts[2].isdigit():
                    self._send_json(400, {"error": "ID tim tidak valid."})
                    return
                team_id = int(parts[2])
                team_row = conn.execute("SELECT * FROM teams WHERE id = ?", (team_id,)).fetchone()
                if not team_row:
                    self._send_json(404, {"error": "Tim tidak ditemukan."})
                    return
                if team_row["leader_id"] != user["id"] and user["role"] != "admin":
                    self._send_json(403, {"error": "Hanya Ketua Tim atau Admin Akademik & Kemahasiswaan yang dapat memfinalisasi pendaftaran tim."})
                    return

                conn.execute(
                    "UPDATE teams SET is_finalized = 1 WHERE id = ?",
                    (team_id,),
                )
                conn.commit()
                teams = fetch_teams_enriched(conn, user)
                updated_team = next((t for t in teams if t["id"] == team_id), None)
                self._send_json(
                    200,
                    {
                        "team": updated_team,
                        "message": "Pendaftaran tim berhasil difinalisasi! Tim tercatat resmi sebagai pendaftar perlombaan di Admin Akademik & Kemahasiswaan UTU.",
                    },
                )
                return

            if path == "/api/notifications":
                if not user:
                    self._send_json(401, {"error": "Silakan masuk terlebih dahulu."})
                    return
                notifications: List[Dict[str, Any]] = []
                if user["role"] == "admin":
                    pend_comp = conn.execute("SELECT COUNT(*) FROM competitions WHERE approval_status = 'pending'").fetchone()[0]
                    pend_simkat = conn.execute("SELECT COUNT(*) FROM teams WHERE competition_status = 'Meraih Prestasi' AND simkatmawa_status = 'pending_verification'").fetchone()[0]
                    pend_skpi = conn.execute("SELECT COUNT(*) FROM skpi_activities WHERE status = 'pending'").fetchone()[0]
                    if pend_comp > 0:
                        notifications.append({
                            "id": "adm-comp",
                            "title": f"{pend_comp} Pengajuan Lomba Baru",
                            "detail": "Menunggu kurasi & persetujuan Admin.",
                            "page": "admin",
                            "tone": "amber",
                        })
                    if pend_simkat > 0:
                        notifications.append({
                            "id": "adm-simkat",
                            "title": f"{pend_simkat} Berkas SIMKATMAWA",
                            "detail": "Prestasi tim menunggu validasi berkas.",
                            "page": "simkatmawa",
                            "tone": "sky",
                        })
                    if pend_skpi > 0:
                        notifications.append({
                            "id": "adm-skpi",
                            "title": f"{pend_skpi} Pengajuan Poin SKPI",
                            "detail": "Aktivitas mahasiswa menunggu verifikasi.",
                            "page": "skpi",
                            "tone": "emerald",
                        })
                else:
                    inv_cnt = conn.execute("SELECT COUNT(*) FROM team_invitations WHERE invitee_id = ? AND status = 'pending'", (user["id"],)).fetchone()[0]
                    if inv_cnt > 0:
                        notifications.append({
                            "id": "stu-inv",
                            "title": f"{inv_cnt} Undangan Tim Baru",
                            "detail": "Anda diundang bergabung ke tim kompetisi.",
                            "page": "matchmaking",
                            "tone": "sky",
                        })
                    conn_cnt = conn.execute("SELECT COUNT(*) FROM student_connections WHERE recipient_id = ? AND status = 'pending'", (user["id"],)).fetchone()[0]
                    if conn_cnt > 0:
                        notifications.append({
                            "id": "stu-conn",
                            "title": f"{conn_cnt} Permintaan Mutualan",
                            "detail": "Mahasiswa lain ingin terhubung dengan Anda.",
                            "page": "network",
                            "tone": "emerald",
                        })
                    rev_teams = conn.execute(
                        "SELECT id, team_name, biro_notes FROM teams WHERE leader_id = ? AND simkatmawa_status = 'needs_revision'",
                        (user["id"],),
                    ).fetchall()
                    for rt in rev_teams:
                        notifications.append({
                            "id": f"stu-rev-team-{rt['id']}",
                            "title": f"Revisi Berkas SIMKATMAWA: {rt['team_name']}",
                            "detail": rt["biro_notes"] or "Admin meminta perbaikan berkas tim.",
                            "page": "matchmaking",
                            "tone": "rose",
                        })
                    rev_skpi = conn.execute(
                        "SELECT id, title, admin_notes FROM skpi_activities WHERE user_id = ? AND status = 'needs_revision'",
                        (user["id"],),
                    ).fetchall()
                    for rs in rev_skpi:
                        notifications.append({
                            "id": f"stu-rev-skpi-{rs['id']}",
                            "title": f"Revisi Poin SKPI: {rs['title']}",
                            "detail": rs["admin_notes"] or "Lengkapi bukti aktivitas SKPI Anda.",
                            "page": "skpi",
                            "tone": "amber",
                        })
                self._send_json(200, {"notifications": notifications, "unread_count": len(notifications)})
                return

            if path == "/api/admin/audit-logs":
                if not user or user["role"] != "admin":
                    self._send_json(403, {"error": "Hanya Admin yang dapat mengakses log audit sistem."})
                    return
                rows = conn.execute(
                    "SELECT * FROM audit_logs ORDER BY id DESC LIMIT 40"
                ).fetchall()
                self._send_json(200, {"logs": [dict(r) for r in rows]})
                return

            if path == "/api/skpi-activities":
                if user["role"] != "student":
                    self._send_json(403, {"error": "Hanya mahasiswa yang dapat mengajukan aktivitas poin SKPI."})
                    return
                title = (body.get("title") or "").strip()
                category = (body.get("category") or "Organisasi & Kepemimpinan").strip()
                role_position = (body.get("role_position") or "Peserta Aktif").strip()
                level = (body.get("level") or "Universitas").strip()
                organizer = (body.get("organizer") or "").strip()
                activity_date = (body.get("activity_date") or "").strip()
                proof_url = (body.get("proof_url") or "").strip()
                description = (body.get("description") or "").strip()

                proof_err = _validate_proof_url(proof_url)
                if proof_err:
                    self._send_json(400, {"error": proof_err})
                    return

                if not title:
                    self._send_json(400, {"error": "Nama aktivitas SKPI wajib diisi."})
                    return

                level_points = {
                    "Jurusan / Prodi": 5,
                    "Fakultas": 10,
                    "Universitas": 15,
                    "Regional / Provinsi": 20,
                    "Nasional": 25,
                    "Internasional": 35,
                }
                try:
                    skpi_points = int(body.get("skpi_points") or level_points.get(level, 10))
                except (TypeError, ValueError):
                    skpi_points = level_points.get(level, 10)
                if skpi_points < 1 or skpi_points > 100:
                    skpi_points = 10

                now_iso = datetime.now().isoformat(timespec="seconds")
                cur = conn.cursor()
                cur.execute(
                    """
                    INSERT INTO skpi_activities (
                        user_id, title, category, role_position, level, organizer,
                        activity_date, skpi_points, proof_url, description,
                        status, admin_notes, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', '', ?)
                    """,
                    (
                        user["id"], title, category, role_position, level, organizer,
                        activity_date, skpi_points, proof_url, description, now_iso,
                    ),
                )
                aid = cur.lastrowid
                conn.commit()
                row = conn.execute(
                    """
                    SELECT s.*, u.name AS student_name, u.nim AS student_nim,
                           u.faculty AS student_faculty, u.study_program AS student_program
                    FROM skpi_activities s
                    JOIN users u ON u.id = s.user_id
                    WHERE s.id = ?
                    """,
                    (aid,),
                ).fetchone()
                self._send_json(201, {"activity": dict(row), "message": "Aktivitas SKPI berhasil diajukan untuk verifikasi Admin!"})
                return

            self._send_json(404, {"error": "Endpoint POST tidak ditemukan."})
        finally:
            conn.close()

    def _handle_api_put(self, path: str, qs: dict) -> None:
        conn = get_connection()
        try:
            user = self._get_current_user(conn, qs)
            if not user:
                self._send_json(401, {"error": "Silakan masuk terlebih dahulu."})
                return

            if path == "/api/students/me":
                body = self._read_json_body()
                name = (body.get("name") or user["name"]).strip()
                nim = (body.get("nim") if body.get("nim") is not None else user["nim"]).strip()
                if not nim:
                    self._send_json(400, {"error": "NIM tidak boleh kosong."})
                    return
                if user["role"] == "student" and not re.fullmatch(r"\d{13}", nim):
                    self._send_json(400, {"error": "Format NIM tidak valid. NIM mahasiswa harus berupa tepat 13 digit angka."})
                    return
                if nim.lower() != (user["nim"] or "").lower():
                    dup_nim = conn.execute(
                        "SELECT id FROM users WHERE LOWER(nim) = ? AND id != ?",
                        (nim.lower(), user["id"]),
                    ).fetchone()
                    if dup_nim:
                        self._send_json(409, {"error": "NIM tersebut sudah digunakan oleh akun mahasiswa lain."})
                        return

                faculty = (body.get("faculty") or user["faculty"]).strip()
                study_program = (body.get("study_program") or user["study_program"]).strip()
                semester = int(body.get("semester") or user["semester"])
                bio = (body.get("bio") if body.get("bio") is not None else user["bio"]).strip()
                skills = body.get("skills") if body.get("skills") is not None else user["skills"]
                interests = (
                    body.get("competition_interests")
                    if body.get("competition_interests") is not None
                    else user["competition_interests"]
                )
                portfolio_links = (
                    body.get("portfolio_links")
                    if body.get("portfolio_links") is not None
                    else user["portfolio_links"]
                )
                projects = body.get("projects") if body.get("projects") is not None else user["projects"]
                open_to_team = (
                    1
                    if (body.get("open_to_team") if body.get("open_to_team") is not None else user["open_to_team"])
                    else 0
                )

                conn.execute(
                    """
                    UPDATE users
                    SET name = ?, nim = ?, faculty = ?, study_program = ?, semester = ?, bio = ?,
                        skills = ?, competition_interests = ?, portfolio_links = ?, projects = ?,
                        open_to_team = ?
                    WHERE id = ?
                    """,
                    (
                        name,
                        nim,
                        faculty,
                        study_program,
                        semester,
                        bio,
                        json.dumps(skills),
                        json.dumps(interests),
                        json.dumps(portfolio_links),
                        json.dumps(projects),
                        open_to_team,
                        user["id"],
                    ),
                )
                conn.commit()
                updated = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()
                self._send_json(200, {"user": serialize_user(updated, conn), "message": "Profil portofolio berhasil diperbarui!"})
                return

            if path.startswith("/api/teams/") and path.endswith("/achievement"):
                parts = path.strip("/").split("/")
                if len(parts) != 4 or not parts[2].isdigit():
                    self._send_json(400, {"error": "ID tim tidak valid."})
                    return
                team_id = int(parts[2])
                team_row = conn.execute("SELECT * FROM teams WHERE id = ?", (team_id,)).fetchone()
                if not team_row:
                    self._send_json(404, {"error": "Tim tidak ditemukan."})
                    return
                if team_row["leader_id"] != user["id"] and user["role"] != "admin":
                    self._send_json(403, {"error": "Hanya Ketua Tim atau Admin yang dapat memperbarui capaian prestasi."})
                    return

                body = self._read_json_body()
                comp_status = (body.get("competition_status") or team_row["competition_status"]).strip()
                if comp_status not in VALID_COMPETITION_STATUSES:
                    self._send_json(400, {"error": "Status lomba tidak valid."})
                    return
                achievement_title = (body.get("achievement_title") or "").strip()
                advisor_name = (body.get("advisor_name") or "").strip()
                mentor_nidn = (body.get("mentor_nidn") or "").strip()
                achievement_level = (body.get("achievement_level") or "").strip()
                if achievement_level and achievement_level not in ("Internasional", "Nasional", "Regional", "Provinsi"):
                    self._send_json(400, {"error": "Tingkat prestasi tidak valid."})
                    return
                event_organizer = (body.get("event_organizer") or "").strip()
                event_start_date = (body.get("event_start_date") or "").strip()
                event_end_date = (body.get("event_end_date") or "").strip()
                certificate_url = (body.get("certificate_url") or "").strip()
                assignment_letter_url = (body.get("assignment_letter_url") or "").strip()
                documentation_photo_url = (body.get("documentation_photo_url") or "").strip()

                next_simkat_status = "pending_verification"
                if user["role"] == "admin" and body.get("simkatmawa_status") in ("pending_verification", "needs_revision", "verified"):
                    next_simkat_status = body["simkatmawa_status"]

                if comp_status == "Meraih Prestasi":
                    conn.execute(
                        """
                        UPDATE teams
                        SET competition_status = ?, achievement_title = ?, advisor_name = ?, mentor_nidn = ?,
                            achievement_level = ?, event_organizer = ?, event_start_date = ?, event_end_date = ?,
                            certificate_url = ?, assignment_letter_url = ?, documentation_photo_url = ?,
                            simkatmawa_status = ?, biro_notes = '', is_finalized = 1, status = 'closed'
                        WHERE id = ?
                        """,
                        (
                            comp_status, achievement_title, advisor_name, mentor_nidn,
                            achievement_level, event_organizer, event_start_date, event_end_date,
                            certificate_url, assignment_letter_url, documentation_photo_url,
                            next_simkat_status, team_id,
                        ),
                    )
                else:
                    conn.execute(
                        """
                        UPDATE teams
                        SET competition_status = ?, achievement_title = ?, advisor_name = ?, mentor_nidn = ?,
                            achievement_level = ?, event_organizer = ?, event_start_date = ?, event_end_date = ?,
                            certificate_url = ?, assignment_letter_url = ?, documentation_photo_url = ?,
                            simkatmawa_status = ?, biro_notes = ''
                        WHERE id = ?
                        """,
                        (
                            comp_status, achievement_title, advisor_name, mentor_nidn,
                            achievement_level, event_organizer, event_start_date, event_end_date,
                            certificate_url, assignment_letter_url, documentation_photo_url,
                            next_simkat_status, team_id,
                        ),
                    )
                conn.commit()
                teams = fetch_teams_enriched(conn, user)
                updated_team = next((t for t in teams if t["id"] == team_id), None)
                self._send_json(
                    200,
                    {
                        "team": updated_team,
                        "message": "Instrumen & 3 berkas bukti SIMKATMAWA berhasil disimpan!",
                    },
                )
                return

            if path.startswith("/api/admin/teams/"):
                if user["role"] != "admin":
                    self._send_json(403, {"error": "Hanya Admin Tim Prestasi dan Kemahasiswaan yang dapat mengedit data tim."})
                    return
                parts = path.strip("/").split("/")
                if len(parts) != 4 or not parts[3].isdigit():
                    self._send_json(400, {"error": "ID tim tidak valid."})
                    return
                team_id = int(parts[3])
                body = self._read_json_body()
                team_row = conn.execute("SELECT * FROM teams WHERE id = ?", (team_id,)).fetchone()
                if not team_row:
                    self._send_json(404, {"error": "Tim tidak ditemukan."})
                    return
                team_name = (body.get("team_name") if body.get("team_name") is not None else team_row["team_name"]).strip()
                title = (body.get("title") if body.get("title") is not None else team_row["title"]).strip()
                description = (body.get("description") if body.get("description") is not None else team_row["description"]).strip()
                if not team_name:
                    self._send_json(400, {"error": "Nama tim wajib diisi."})
                    return

                try:
                    max_members = int(body.get("max_members", team_row["max_members"]))
                except (TypeError, ValueError):
                    max_members = team_row["max_members"]
                if max_members < 1 or max_members > 20:
                    self._send_json(400, {"error": "Kuota anggota harus antara 1 sampai 20 orang."})
                    return

                status = (body.get("status") or team_row["status"]).strip()
                if status not in ("open", "closed"):
                    status = team_row["status"]
                is_finalized = 1 if body.get("is_finalized", team_row["is_finalized"]) else 0

                comp_status = (body.get("competition_status") or team_row["competition_status"]).strip()
                if comp_status not in VALID_COMPETITION_STATUSES:
                    self._send_json(400, {"error": "Status lomba tidak valid."})
                    return

                achievement_title = (body.get("achievement_title") if body.get("achievement_title") is not None else (team_row["achievement_title"] or "")).strip()
                achievement_level = (body.get("achievement_level") if body.get("achievement_level") is not None else (team_row["achievement_level"] or "")).strip()
                if achievement_level and achievement_level not in ("Internasional", "Nasional", "Regional", "Provinsi"):
                    self._send_json(400, {"error": "Tingkat prestasi tidak valid."})
                    return
                event_organizer = (body.get("event_organizer") if body.get("event_organizer") is not None else (team_row["event_organizer"] or "")).strip()
                event_start_date = (body.get("event_start_date") if body.get("event_start_date") is not None else (team_row["event_start_date"] or "")).strip()
                event_end_date = (body.get("event_end_date") if body.get("event_end_date") is not None else (team_row["event_end_date"] or "")).strip()
                advisor_name = (body.get("advisor_name") if body.get("advisor_name") is not None else (team_row["advisor_name"] or "")).strip()
                mentor_nidn = (body.get("mentor_nidn") if body.get("mentor_nidn") is not None else (team_row["mentor_nidn"] or "")).strip()
                simkat_status = (body.get("simkatmawa_status") or team_row["simkatmawa_status"] or "pending_verification").strip()
                if simkat_status not in ("pending_verification", "needs_revision", "verified"):
                    simkat_status = team_row["simkatmawa_status"] or "pending_verification"

                conn.execute(
                    """
                    UPDATE teams
                    SET team_name = ?, title = ?, description = ?, max_members = ?,
                        status = ?, is_finalized = ?, competition_status = ?,
                        achievement_title = ?, achievement_level = ?, event_organizer = ?,
                        event_start_date = ?, event_end_date = ?, advisor_name = ?,
                        mentor_nidn = ?, simkatmawa_status = ?
                    WHERE id = ?
                    """,
                    (
                        team_name, title, description, max_members,
                        status, is_finalized, comp_status,
                        achievement_title, achievement_level, event_organizer,
                        event_start_date, event_end_date, advisor_name,
                        mentor_nidn, simkat_status, team_id,
                    ),
                )
                log_audit(conn, user, "edit_team", "team", team_id, f"Edit tim {team_name}")
                conn.commit()
                teams = fetch_teams_enriched(conn, user)
                updated_team = next((t for t in teams if t["id"] == team_id), None)
                self._send_json(200, {"team": updated_team, "message": "Data tim & peserta berhasil diperbarui."})
                return

            if path.startswith("/api/templates/"):
                if user["role"] != "admin":
                    self._send_json(403, {"error": "Hanya Admin Tim Prestasi dan Kemahasiswaan yang dapat mengedit template dokumen."})
                    return
                parts = path.strip("/").split("/")
                if len(parts) != 3 or not parts[2].isdigit():
                    self._send_json(400, {"error": "ID template tidak valid."})
                    return
                template_id = int(parts[2])
                body = self._read_json_body()
                row = conn.execute("SELECT * FROM document_templates WHERE id = ?", (template_id,)).fetchone()
                if not row:
                    self._send_json(404, {"error": "Template dokumen tidak ditemukan."})
                    return

                title = (body.get("title") if body.get("title") is not None else row["title"]).strip()
                category = (body.get("category") or row["category"]).strip()
                if category not in ("Template Proposal", "Surat Pengantar", "Lembar Pengesahan", "Panduan Lomba"):
                    category = row["category"]
                description = (body.get("description") if body.get("description") is not None else row["description"]).strip()
                file_format = (body.get("file_format") or row["file_format"]).strip().upper()
                download_url = (body.get("download_url") if body.get("download_url") is not None else row["download_url"]).strip()

                if not title or not description:
                    self._send_json(400, {"error": "Judul dan deskripsi template wajib diisi."})
                    return

                now_iso = datetime.now().isoformat(timespec="seconds")
                conn.execute(
                    """
                    UPDATE document_templates
                    SET title = ?, category = ?, description = ?, file_format = ?, download_url = ?, updated_at = ?
                    WHERE id = ?
                    """,
                    (title, category, description, file_format, download_url, now_iso, template_id),
                )
                conn.commit()
                updated = conn.execute("SELECT * FROM document_templates WHERE id = ?", (template_id,)).fetchone()
                self._send_json(200, {"template": dict(updated), "message": "Template dokumen berhasil diperbarui!"})
                return

            if path == "/api/students/account":
                body = self._read_json_body()
                user_row = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()
                if not user_row:
                    self._send_json(404, {"error": "Akun tidak ditemukan."})
                    return
                new_email = (body.get("email") if body.get("email") is not None else user_row["email"]).strip().lower()
                if not new_email or "@" not in new_email:
                    self._send_json(400, {"error": "Format email tidak valid."})
                    return
                if new_email != (user_row["email"] or "").lower():
                    dup_em = conn.execute(
                        "SELECT id FROM users WHERE LOWER(email) = ? AND id != ?",
                        (new_email, user["id"]),
                    ).fetchone()
                    if dup_em:
                        self._send_json(409, {"error": "Email tersebut sudah digunakan oleh akun lain."})
                        return

                current_password = body.get("current_password") or ""
                new_password = body.get("new_password") or ""
                next_hash = user_row["password_hash"]
                if new_password:
                    if not current_password or hash_password(current_password) != user_row["password_hash"]:
                        self._send_json(400, {"error": "Kata sandi saat ini tidak sesuai."})
                        return
                    if len(new_password) < 6:
                        self._send_json(400, {"error": "Kata sandi baru minimal 6 karakter."})
                        return
                    next_hash = hash_password(new_password)

                conn.execute(
                    "UPDATE users SET email = ?, password_hash = ? WHERE id = ?",
                    (new_email, next_hash, user["id"]),
                )
                conn.commit()
                updated = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()
                self._send_json(
                    200,
                    {
                        "user": serialize_user(updated, conn),
                        "message": "Pengaturan akun & keamanan berhasil diperbarui!",
                    },
                )
                return

            if path.startswith("/api/admin/users/"):
                if user["role"] != "admin":
                    self._send_json(403, {"error": "Hanya Admin Tim Prestasi dan Kemahasiswaan yang dapat mengedit akun mahasiswa."})
                    return
                parts = path.strip("/").split("/")
                if len(parts) != 4 or not parts[3].isdigit():
                    self._send_json(400, {"error": "ID pengguna tidak valid."})
                    return
                target_id = int(parts[3])
                body = self._read_json_body()
                target = conn.execute("SELECT * FROM users WHERE id = ?", (target_id,)).fetchone()
                if not target:
                    self._send_json(404, {"error": "Akun mahasiswa tidak ditemukan."})
                    return
                if target["role"] == "admin":
                    self._send_json(403, {"error": "Akun Admin dilindungi dan tidak dapat diubah melalui menu ini."})
                    return

                name = (body.get("name") if body.get("name") is not None else target["name"]).strip()
                nim = (body.get("nim") if body.get("nim") is not None else target["nim"]).strip()
                email = (body.get("email") if body.get("email") is not None else target["email"]).strip().lower()
                faculty = (body.get("faculty") if body.get("faculty") is not None else target["faculty"]).strip()
                study_program = (body.get("study_program") if body.get("study_program") is not None else target["study_program"]).strip()
                try:
                    semester = int(body.get("semester", target["semester"]))
                except (TypeError, ValueError):
                    semester = target["semester"]

                if not name or not nim or not email:
                    self._send_json(400, {"error": "Nama, NIM, dan email wajib diisi."})
                    return
                if not re.fullmatch(r"\d{13}", nim):
                    self._send_json(400, {"error": "Format NIM tidak valid. NIM mahasiswa harus 13 digit angka."})
                    return
                dup = conn.execute(
                    "SELECT id FROM users WHERE (LOWER(email) = ? OR LOWER(nim) = ?) AND id != ?",
                    (email, nim.lower(), target_id),
                ).fetchone()
                if dup:
                    self._send_json(409, {"error": "Email atau NIM sudah digunakan oleh akun lain."})
                    return

                new_password = (body.get("new_password") or "").strip()
                next_hash = target["password_hash"]
                if new_password:
                    if len(new_password) < 6:
                        self._send_json(400, {"error": "Kata sandi baru minimal 6 karakter."})
                        return
                    next_hash = hash_password(new_password)

                conn.execute(
                    """
                    UPDATE users
                    SET name = ?, nim = ?, email = ?, faculty = ?, study_program = ?, semester = ?, password_hash = ?
                    WHERE id = ?
                    """,
                    (name, nim, email, faculty, study_program, semester, next_hash, target_id),
                )
                log_audit(conn, user, "edit_user", "user", target_id, f"Edit akun {name} ({nim})")
                conn.commit()
                updated = conn.execute("SELECT * FROM users WHERE id = ?", (target_id,)).fetchone()
                msg = (
                    f"Data akun & kata sandi baru untuk {name} berhasil disimpan."
                    if new_password
                    else f"Data akun {name} berhasil diperbarui."
                )
                self._send_json(200, {"user": serialize_user(updated), "message": msg})
                return

            self._send_json(404, {"error": "Endpoint PUT tidak ditemukan."})
        finally:
            conn.close()

    def _handle_api_patch(self, path: str, qs: dict) -> None:
        conn = get_connection()
        try:
            user = self._get_current_user(conn, qs)
            if not user:
                self._send_json(401, {"error": "Silakan masuk terlebih dahulu."})
                return

            if path.startswith("/api/competitions/") and path.endswith("/verify"):
                if user["role"] != "admin":
                    self._send_json(403, {"error": "Hanya Admin Akademik dan Kemahasiswaan UTU yang dapat memverifikasi lomba."})
                    return

                parts = path.strip("/").split("/")
                if len(parts) != 4 or not parts[2].isdigit():
                    self._send_json(400, {"error": "ID lomba tidak valid."})
                    return
                comp_id = int(parts[2])
                body = self._read_json_body()
                status = (body.get("approval_status") or "").strip().lower()
                if status not in ("approved", "rejected"):
                    self._send_json(400, {"error": "Status verifikasi harus 'approved' atau 'rejected'."})
                    return

                row = conn.execute("SELECT * FROM competitions WHERE id = ?", (comp_id,)).fetchone()
                if not row:
                    self._send_json(404, {"error": "Lomba tidak ditemukan."})
                    return

                conn.execute(
                    "UPDATE competitions SET approval_status = ? WHERE id = ?",
                    (status, comp_id),
                )
                conn.commit()
                updated = conn.execute("SELECT * FROM competitions WHERE id = ?", (comp_id,)).fetchone()
                msg = (
                    "Info lomba disetujui dan langsung tayang di direktori mahasiswa!"
                    if status == "approved"
                    else "Pengajuan info lomba ditolak."
                )
                self._send_json(200, {"competition": serialize_competition(updated), "message": msg})
                return

            if path.startswith("/api/teams/") and path.endswith("/simkatmawa"):
                if user["role"] != "admin":
                    self._send_json(403, {"error": "Hanya Admin Akademik & Kemahasiswaan UTU yang dapat memvalidasi berkas SIMKATMAWA."})
                    return
                parts = path.strip("/").split("/")
                if len(parts) != 4 or not parts[2].isdigit():
                    self._send_json(400, {"error": "ID tim tidak valid."})
                    return
                team_id = int(parts[2])
                team_row = conn.execute("SELECT id FROM teams WHERE id = ?", (team_id,)).fetchone()
                if not team_row:
                    self._send_json(404, {"error": "Tim tidak ditemukan."})
                    return
                body = self._read_json_body()
                s_status = (body.get("simkatmawa_status") or "").strip()
                if s_status not in ("pending_verification", "needs_revision", "verified"):
                    self._send_json(400, {"error": "Status validasi SIMKATMAWA tidak valid."})
                    return
                biro_notes = (body.get("biro_notes") or "").strip()
                conn.execute(
                    "UPDATE teams SET simkatmawa_status = ?, biro_notes = ? WHERE id = ?",
                    (s_status, biro_notes, team_id),
                )
                # Auto-sync verified achievement team to SKPI activities for all team members
                teams_all = fetch_teams_enriched(conn, user)
                target_team = next((t for t in teams_all if t["id"] == team_id), None)
                if s_status == "verified" and target_team and target_team["competition_status"] == "Meraih Prestasi":
                    lvl = target_team.get("achievement_level") or target_team.get("competition_level") or "Nasional"
                    pts_map = {"Internasional": 35, "Nasional": 25, "Regional": 20, "Provinsi": 20}
                    skpi_pts = pts_map.get(lvl, 20)
                    skpi_title = f"{target_team['achievement_title'] or 'Prestasi Lomba'} — {target_team['competition_title']}"
                    skpi_org = target_team.get("event_organizer") or target_team.get("competition_organizer") or "Penyelenggara Resmi"
                    skpi_date = target_team.get("event_start_date") or target_team.get("competition_deadline") or ""
                    now_iso = datetime.now().isoformat(timespec="seconds")
                    for mem in target_team.get("members", []):
                        uid = mem["user_id"]
                        exists_skpi = conn.execute(
                            "SELECT id FROM skpi_activities WHERE user_id = ? AND title = ?",
                            (uid, skpi_title),
                        ).fetchone()
                        if not exists_skpi:
                            conn.execute(
                                """
                                INSERT INTO skpi_activities (
                                    user_id, title, category, role_position, level, organizer,
                                    activity_date, skpi_points, proof_url, description,
                                    status, admin_notes, created_at
                                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'verified', ?, ?)
                                """,
                                (
                                    uid,
                                    skpi_title,
                                    "Lomba Akademik & Ilmiah (PKM, PIMNAS, LKTI, Debat)",
                                    f"{mem.get('role_in_team', 'Anggota Tim')} ({target_team['team_name']})",
                                    lvl,
                                    skpi_org,
                                    skpi_date,
                                    skpi_pts,
                                    target_team.get("certificate_url") or "",
                                    f"Tersinkron otomatis dari validasi SIMKATMAWA Tim {target_team['team_name']}.",
                                    "Tervalidasi otomatis melalui SIMKATMAWA.",
                                    now_iso,
                                ),
                            )
                log_audit(
                    conn,
                    user,
                    "validate_simkatmawa",
                    "team",
                    team_id,
                    f"Status={s_status}" + (f" ({biro_notes})" if biro_notes else ""),
                )
                conn.commit()
                teams = fetch_teams_enriched(conn, user)
                updated_team = next((t for t in teams if t["id"] == team_id), None)
                msg = (
                    "Berkas tim tervalidasi siap lapor SIMKATMAWA!"
                    if s_status == "verified"
                    else "Permintaan revisi berkas telah dikirim ke mahasiswa."
                    if s_status == "needs_revision"
                    else "Status validasi dikembalikan ke menunggu verifikasi."
                )
                self._send_json(200, {"team": updated_team, "message": msg})
                return

            if path.startswith("/api/skpi-activities/") and path.endswith("/verify"):
                if user["role"] != "admin":
                    self._send_json(403, {"error": "Hanya Admin Tim Prestasi dan Kemahasiswaan yang dapat memvalidasi poin SKPI."})
                    return
                parts = path.strip("/").split("/")
                if len(parts) != 4 or not parts[2].isdigit():
                    self._send_json(400, {"error": "ID aktivitas SKPI tidak valid."})
                    return
                act_id = int(parts[2])
                body = self._read_json_body()
                row = conn.execute("SELECT * FROM skpi_activities WHERE id = ?", (act_id,)).fetchone()
                if not row:
                    self._send_json(404, {"error": "Aktivitas SKPI tidak ditemukan."})
                    return
                next_status = (body.get("status") or "").strip().lower()
                if next_status not in ("verified", "needs_revision", "pending"):
                    self._send_json(400, {"error": "Status validasi SKPI tidak valid."})
                    return
                admin_notes = (body.get("admin_notes") or "").strip()
                try:
                    skpi_points = int(body.get("skpi_points", row["skpi_points"]))
                except (TypeError, ValueError):
                    skpi_points = row["skpi_points"]
                conn.execute(
                    "UPDATE skpi_activities SET status = ?, skpi_points = ?, admin_notes = ? WHERE id = ?",
                    (next_status, skpi_points, admin_notes, act_id),
                )
                log_audit(conn, user, "verify_skpi", "skpi_activity", act_id, f"{row['title']} -> {next_status} ({skpi_points} poin)")
                conn.commit()
                updated = conn.execute(
                    """
                    SELECT s.*, u.name AS student_name, u.nim AS student_nim,
                           u.faculty AS student_faculty, u.study_program AS student_program
                    FROM skpi_activities s
                    JOIN users u ON u.id = s.user_id
                    WHERE s.id = ?
                    """,
                    (act_id,),
                ).fetchone()
                msg = (
                    "Aktivitas & poin SKPI mahasiswa tervalidasi!"
                    if next_status == "verified"
                    else "Permintaan revisi aktivitas SKPI telah dikirim."
                )
                self._send_json(200, {"activity": dict(updated), "message": msg})
                return

            self._send_json(404, {"error": "Endpoint PATCH tidak ditemukan."})
        finally:
            conn.close()

    def _handle_api_delete(self, path: str, qs: dict) -> None:
        conn = get_connection()
        try:
            user = self._get_current_user(conn, qs)
            if not user:
                self._send_json(401, {"error": "Silakan masuk terlebih dahulu."})
                return

            if path.startswith("/api/connections/"):
                parts = path.strip("/").split("/")
                if len(parts) != 3 or not parts[2].isdigit():
                    self._send_json(400, {"error": "ID koneksi tidak valid."})
                    return
                conn_id = int(parts[2])
                crow = conn.execute("SELECT * FROM student_connections WHERE id = ?", (conn_id,)).fetchone()
                if not crow:
                    self._send_json(404, {"error": "Koneksi tidak ditemukan."})
                    return
                if crow["requester_id"] != user["id"] and crow["recipient_id"] != user["id"]:
                    self._send_json(403, {"error": "Anda tidak berhak menghapus koneksi ini."})
                    return
                conn.execute("DELETE FROM student_connections WHERE id = ?", (conn_id,))
                conn.commit()
                self._send_json(200, {"ok": True, "message": "Koneksi / permintaan berhasil dihapus."})
                return

            if path.startswith("/api/templates/"):
                if user["role"] != "admin":
                    self._send_json(403, {"error": "Hanya Admin Akademik & Kemahasiswaan UTU yang dapat menghapus template dokumen."})
                    return
                parts = path.strip("/").split("/")
                if len(parts) != 3 or not parts[2].isdigit():
                    self._send_json(400, {"error": "ID template tidak valid."})
                    return
                template_id = int(parts[2])
                row = conn.execute("SELECT * FROM document_templates WHERE id = ?", (template_id,)).fetchone()
                if not row:
                    self._send_json(404, {"error": "Template dokumen tidak ditemukan."})
                    return
                conn.execute("DELETE FROM document_templates WHERE id = ?", (template_id,))
                conn.commit()
                self._send_json(200, {"ok": True, "message": "Template dokumen berhasil dihapus."})
                return

            if path.startswith("/api/admin/users/"):
                if user["role"] != "admin":
                    self._send_json(403, {"error": "Hanya Admin Akademik & Kemahasiswaan UTU yang dapat menghapus akun mahasiswa."})
                    return
                parts = path.strip("/").split("/")
                if len(parts) != 4 or not parts[3].isdigit():
                    self._send_json(400, {"error": "ID pengguna tidak valid."})
                    return
                target_id = int(parts[3])
                target = conn.execute("SELECT id, name, nim, role FROM users WHERE id = ?", (target_id,)).fetchone()
                if not target:
                    self._send_json(404, {"error": "Akun mahasiswa tidak ditemukan."})
                    return
                if target["role"] == "admin":
                    self._send_json(403, {"error": "Akun Admin Akademik & Kemahasiswaan UTU dilindungi dan tidak dapat dihapus."})
                    return

                # Clean up teams led by this user first (and their child rows) for SQLite & PostgreSQL integrity
                led_teams = conn.execute("SELECT id FROM teams WHERE leader_id = ?", (target_id,)).fetchall()
                for lt in led_teams:
                    tid = lt["id"]
                    conn.execute("DELETE FROM team_messages WHERE team_id = ?", (tid,))
                    conn.execute("DELETE FROM team_applications WHERE team_id = ?", (tid,))
                    conn.execute("DELETE FROM team_invitations WHERE team_id = ?", (tid,))
                    conn.execute("DELETE FROM team_members WHERE team_id = ?", (tid,))
                    conn.execute("DELETE FROM teams WHERE id = ?", (tid,))

                conn.execute("DELETE FROM bookmarks WHERE user_id = ?", (target_id,))
                conn.execute("DELETE FROM team_members WHERE user_id = ?", (target_id,))
                conn.execute("DELETE FROM team_applications WHERE applicant_id = ?", (target_id,))
                conn.execute("DELETE FROM team_invitations WHERE inviter_id = ? OR invitee_id = ?", (target_id, target_id))
                conn.execute("DELETE FROM student_connections WHERE requester_id = ? OR recipient_id = ?", (target_id, target_id))
                conn.execute("DELETE FROM direct_messages WHERE sender_id = ? OR receiver_id = ?", (target_id, target_id))
                conn.execute("DELETE FROM team_messages WHERE sender_id = ?", (target_id,))
                conn.execute("DELETE FROM sessions WHERE user_id = ?", (target_id,))
                conn.execute("UPDATE competitions SET submitted_by = NULL WHERE submitted_by = ?", (target_id,))
                conn.execute("DELETE FROM users WHERE id = ?", (target_id,))
                log_audit(conn, user, "delete_user", "user", target_id, f"Hapus akun {target['name']} ({target['nim']})")
                conn.commit()
                self._send_json(200, {"ok": True, "message": f"Akun {target['name']} ({target['nim']}) berhasil dihapus."})
                return

            if path.startswith("/api/admin/teams/"):
                if user["role"] != "admin":
                    self._send_json(403, {"error": "Hanya Admin Tim Prestasi dan Kemahasiswaan yang dapat menghapus data tim."})
                    return
                parts = path.strip("/").split("/")
                if len(parts) != 4 or not parts[3].isdigit():
                    self._send_json(400, {"error": "ID tim tidak valid."})
                    return
                team_id = int(parts[3])
                team_row = conn.execute("SELECT id, team_name FROM teams WHERE id = ?", (team_id,)).fetchone()
                if not team_row:
                    self._send_json(404, {"error": "Tim tidak ditemukan."})
                    return
                conn.execute("DELETE FROM team_messages WHERE team_id = ?", (team_id,))
                conn.execute("DELETE FROM team_applications WHERE team_id = ?", (team_id,))
                conn.execute("DELETE FROM team_invitations WHERE team_id = ?", (team_id,))
                conn.execute("DELETE FROM team_members WHERE team_id = ?", (team_id,))
                conn.execute("DELETE FROM teams WHERE id = ?", (team_id,))
                log_audit(conn, user, "delete_team", "team", team_id, f"Hapus tim {team_row['team_name']}")
                conn.commit()
                self._send_json(200, {"ok": True, "message": f"Tim {team_row['team_name']} berhasil dihapus."})
                return

            if path.startswith("/api/skpi-activities/"):
                parts = path.strip("/").split("/")
                if len(parts) != 3 or not parts[2].isdigit():
                    self._send_json(400, {"error": "ID aktivitas SKPI tidak valid."})
                    return
                act_id = int(parts[2])
                row = conn.execute("SELECT * FROM skpi_activities WHERE id = ?", (act_id,)).fetchone()
                if not row:
                    self._send_json(404, {"error": "Aktivitas SKPI tidak ditemukan."})
                    return
                if user["role"] != "admin" and row["user_id"] != user["id"]:
                    self._send_json(403, {"error": "Anda tidak memiliki izin menghapus aktivitas ini."})
                    return
                conn.execute("DELETE FROM skpi_activities WHERE id = ?", (act_id,))
                conn.commit()
                self._send_json(200, {"ok": True, "message": "Aktivitas SKPI berhasil dihapus."})
                return

            self._send_json(404, {"error": "Endpoint DELETE tidak ditemukan."})
        finally:
            conn.close()


def run_server(host: str = "0.0.0.0", port: int = 8000) -> None:
    init_db(force_reset=False)
    server = ThreadingHTTPServer((host, port), SentraHandler)
    lan_ips = get_lan_ipv4_addresses()

    print("=" * 68)
    print("  SENTRA LOMBA & KOLABORASI MAHASISWA UTU")
    print(f"  [Database]              : {'PostgreSQL (Cloud)' if IS_POSTGRES else 'SQLite3 (Offline Lokal)'}")
    print("=" * 68)
    print(f"  [Laptop/PC Ini]         : http://127.0.0.1:{port}")
    if lan_ips:
        for ip in lan_ips:
            print(f"  [HP / Tablet / iPad WiFi]: http://{ip}:{port}")
    else:
        print(f"  [HP / Tablet / iPad WiFi]: http://<IPv4-Laptop>:{port}")
    print("  Pastikan HP/Tablet dan Laptop terhubung ke Wi-Fi/Hotspot yang sama.")
    print("  Tekan Ctrl+C untuk menghentikan server.")
    print("=" * 68)

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServer dihentikan.")
        server.server_close()


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8000"))
    run_server(host="0.0.0.0", port=port)
