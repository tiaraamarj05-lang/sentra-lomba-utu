import hashlib
import json
import os
import re
import sqlite3
import ssl
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import parse_qs, unquote, urlparse

DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "sentra_utu.db")
DATABASE_URL = os.environ.get("DATABASE_URL", "").strip()
IS_POSTGRES = bool(DATABASE_URL)

if IS_POSTGRES:
    import pg8000.dbapi as pg_dbapi  # type: ignore


class _DictRow(dict):
    """Row wrapper supporting both dict['col'] and tuple[index] access like sqlite3.Row."""

    def __init__(self, columns: List[str], values: Tuple[Any, ...]):
        super().__init__(zip(columns, values))
        self._values = values

    def __getitem__(self, key: Any) -> Any:
        if isinstance(key, int):
            return self._values[key]
        return super().__getitem__(key)


def _qmark_to_format(sql: str) -> str:
    """Convert SQLite '?' placeholders to PostgreSQL '%s' outside string literals."""
    out: List[str] = []
    in_quote = False
    i = 0
    while i < len(sql):
        ch = sql[i]
        if ch == "'":
            if in_quote and i + 1 < len(sql) and sql[i + 1] == "'":
                out.append("''")
                i += 2
                continue
            in_quote = not in_quote
            out.append(ch)
        elif ch == "?" and not in_quote:
            out.append("%s")
        else:
            out.append(ch)
        i += 1
    return "".join(out)


class _PgCursor:
    def __init__(self, raw_cur: Any):
        self._cur = raw_cur
        self.lastrowid: Optional[int] = None
        self._rows: List[_DictRow] = []

    def execute(self, sql: str, params: Tuple[Any, ...] = ()) -> "_PgCursor":
        cleaned = sql.strip()
        if not cleaned or cleaned.upper().startswith("PRAGMA"):
            self._rows = []
            return self

        pg_sql = _qmark_to_format(cleaned)
        # Escape literal '%' when params are passed to pg8000 format style
        m_ins = re.match(r"^\s*INSERT\s+INTO\s+([A-Za-z0-9_]+)\b", pg_sql, re.IGNORECASE)
        wants_id = bool(
            m_ins
            and m_ins.group(1).lower() not in ("bookmarks", "sessions")
            and "RETURNING" not in pg_sql.upper()
        )
        if wants_id:
            pg_sql = pg_sql.rstrip(";") + " RETURNING id"

        self._cur.execute(pg_sql, params or ())
        if wants_id:
            row = self._cur.fetchone()
            self.lastrowid = row[0] if row else None
            self._rows = []
        elif self._cur.description:
            cols = [d[0] for d in self._cur.description]
            raw_rows = self._cur.fetchall()
            self._rows = [_DictRow(cols, tuple(r)) for r in raw_rows]
        else:
            self._rows = []
        return self

    def executescript(self, script: str) -> None:
        pg_script = script.replace("INTEGER PRIMARY KEY AUTOINCREMENT", "SERIAL PRIMARY KEY")
        pg_script = re.sub(
            r"DROP\s+TABLE\s+IF\s+EXISTS\s+([A-Za-z0-9_]+)",
            r"DROP TABLE IF EXISTS \1 CASCADE",
            pg_script,
            flags=re.IGNORECASE,
        )
        for stmt in pg_script.split(";"):
            s = stmt.strip()
            if not s or s.upper().startswith("PRAGMA"):
                continue
            self._cur.execute(s)

    def fetchone(self) -> Optional[_DictRow]:
        return self._rows[0] if self._rows else None

    def fetchall(self) -> List[_DictRow]:
        return self._rows


class _PgConnection:
    def __init__(self, raw_conn: Any):
        self._conn = raw_conn

    def cursor(self) -> _PgCursor:
        return _PgCursor(self._conn.cursor())

    def execute(self, sql: str, params: Tuple[Any, ...] = ()) -> _PgCursor:
        cur = self.cursor()
        cur.execute(sql, params)
        return cur

    def commit(self) -> None:
        self._conn.commit()

    def close(self) -> None:
        self._conn.close()


def hash_password(password: str) -> str:
    return hashlib.sha256(password.encode("utf-8")).hexdigest()


def get_connection() -> Any:
    if IS_POSTGRES:
        parsed = urlparse(DATABASE_URL)
        qs = parse_qs(parsed.query)
        ssl_mode = (qs.get("sslmode") or [""])[0].lower()
        use_ssl = ssl_mode in ("require", "verify-ca", "verify-full") or (
            parsed.hostname not in (None, "localhost", "127.0.0.1")
        )
        ssl_ctx = ssl.create_default_context() if use_ssl else None
        raw_conn = pg_dbapi.connect(
            user=unquote(parsed.username or "postgres"),
            password=unquote(parsed.password or ""),
            host=parsed.hostname or "localhost",
            port=parsed.port or 5432,
            database=(parsed.path or "/postgres").lstrip("/"),
            ssl_context=ssl_ctx,
        )
        return _PgConnection(raw_conn)

    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def _ensure_team_columns(cur: Any) -> None:
    new_team_cols = [
        ("competition_status", "TEXT NOT NULL DEFAULT 'Proses Seleksi'"),
        ("achievement_title", "TEXT NOT NULL DEFAULT ''"),
        ("advisor_name", "TEXT NOT NULL DEFAULT ''"),
        ("certificate_url", "TEXT NOT NULL DEFAULT ''"),
        ("is_finalized", "INTEGER NOT NULL DEFAULT 0"),
        ("achievement_level", "TEXT NOT NULL DEFAULT ''"),
        ("event_organizer", "TEXT NOT NULL DEFAULT ''"),
        ("event_start_date", "TEXT NOT NULL DEFAULT ''"),
        ("event_end_date", "TEXT NOT NULL DEFAULT ''"),
        ("mentor_nidn", "TEXT NOT NULL DEFAULT ''"),
        ("assignment_letter_url", "TEXT NOT NULL DEFAULT ''"),
        ("documentation_photo_url", "TEXT NOT NULL DEFAULT ''"),
        ("simkatmawa_status", "TEXT NOT NULL DEFAULT 'pending_verification'"),
        ("biro_notes", "TEXT NOT NULL DEFAULT ''"),
    ]
    new_comp_cols = [
        ("proof_url", "TEXT NOT NULL DEFAULT ''"),
        ("main_theme", "TEXT NOT NULL DEFAULT ''"),
        ("sub_themes", "TEXT NOT NULL DEFAULT ''"),
        ("participant_rules", "TEXT NOT NULL DEFAULT ''"),
        ("registration_timeline", "TEXT NOT NULL DEFAULT ''"),
        ("location", "TEXT NOT NULL DEFAULT ''"),
        ("registration_fee", "TEXT NOT NULL DEFAULT ''"),
        ("available_categories", "TEXT NOT NULL DEFAULT ''"),
        ("event_mode", "TEXT NOT NULL DEFAULT 'Online'"),
        ("proposal_template_url", "TEXT NOT NULL DEFAULT ''"),
        ("booklet_url", "TEXT NOT NULL DEFAULT ''"),
    ]
    if IS_POSTGRES:
        for col_name, col_def in new_team_cols:
            cur.execute(f"ALTER TABLE teams ADD COLUMN IF NOT EXISTS {col_name} {col_def}")
        for col_name, col_def in new_comp_cols:
            cur.execute(f"ALTER TABLE competitions ADD COLUMN IF NOT EXISTS {col_name} {col_def}")
        cur.execute("ALTER TABLE sessions ADD COLUMN IF NOT EXISTS expires_at TEXT NOT NULL DEFAULT ''")
        return

    cols = {r["name"] for r in cur.execute("PRAGMA table_info(teams)").fetchall()}
    for col_name, col_def in new_team_cols:
        if col_name not in cols:
            cur.execute(f"ALTER TABLE teams ADD COLUMN {col_name} {col_def}")

    comp_cols = {r["name"] for r in cur.execute("PRAGMA table_info(competitions)").fetchall()}
    for col_name, col_def in new_comp_cols:
        if col_name not in comp_cols:
            cur.execute(f"ALTER TABLE competitions ADD COLUMN {col_name} {col_def}")

    sess_cols = {r["name"] for r in cur.execute("PRAGMA table_info(sessions)").fetchall()}
    if "expires_at" not in sess_cols:
        cur.execute("ALTER TABLE sessions ADD COLUMN expires_at TEXT NOT NULL DEFAULT ''")

    comp_sql_row = cur.execute(
        "SELECT sql FROM sqlite_master WHERE type='table' AND name='competitions'"
    ).fetchone()
    if comp_sql_row and (
        "Coming Soon" not in (comp_sql_row["sql"] or "")
        or "Belum Ditentukan" not in (comp_sql_row["sql"] or "")
    ):
        cur.executescript(
            """
            PRAGMA foreign_keys = OFF;
            CREATE TABLE competitions_new (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                organizer TEXT NOT NULL,
                category TEXT NOT NULL,
                level TEXT NOT NULL CHECK(level IN ('Regional', 'Nasional', 'Internasional', 'Belum Ditentukan')),
                deadline TEXT NOT NULL,
                registration_status TEXT NOT NULL CHECK(registration_status IN ('Dibuka', 'Segera Tutup', 'Ditutup', 'Coming Soon')),
                approval_status TEXT NOT NULL CHECK(approval_status IN ('approved', 'pending', 'rejected')),
                description TEXT NOT NULL,
                prize TEXT NOT NULL DEFAULT '',
                guide_url TEXT NOT NULL DEFAULT '',
                proof_url TEXT NOT NULL DEFAULT '',
                submitted_by INTEGER,
                created_at TEXT NOT NULL,
                FOREIGN KEY (submitted_by) REFERENCES users(id) ON DELETE SET NULL
            );
            INSERT INTO competitions_new (
                id, title, organizer, category, level, deadline, registration_status,
                approval_status, description, prize, guide_url, proof_url, submitted_by, created_at
            )
            SELECT id, title, organizer, category, level, deadline, registration_status,
                approval_status, description, prize, guide_url, proof_url, submitted_by, created_at
            FROM competitions;
            DROP TABLE competitions;
            ALTER TABLE competitions_new RENAME TO competitions;
            PRAGMA foreign_keys = ON;
            """
        )


def init_db(force_reset: bool = False) -> None:
    conn = get_connection()
    cur = conn.cursor()

    if force_reset:
        cur.executescript(
            """
            PRAGMA foreign_keys = OFF;
            DROP TABLE IF EXISTS document_templates;
            DROP TABLE IF EXISTS student_connections;
            DROP TABLE IF EXISTS team_messages;
            DROP TABLE IF EXISTS direct_messages;
            DROP TABLE IF EXISTS team_invitations;
            DROP TABLE IF EXISTS team_applications;
            DROP TABLE IF EXISTS team_members;
            DROP TABLE IF EXISTS teams;
            DROP TABLE IF EXISTS bookmarks;
            DROP TABLE IF EXISTS competitions;
            DROP TABLE IF EXISTS sessions;
            DROP TABLE IF EXISTS users;
            PRAGMA foreign_keys = ON;
            """
        )

    cur.executescript(
        """
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            nim TEXT UNIQUE NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL CHECK(role IN ('student', 'admin')),
            faculty TEXT NOT NULL,
            study_program TEXT NOT NULL,
            semester INTEGER NOT NULL DEFAULT 1,
            bio TEXT NOT NULL DEFAULT '',
            skills TEXT NOT NULL DEFAULT '[]',
            competition_interests TEXT NOT NULL DEFAULT '[]',
            portfolio_links TEXT NOT NULL DEFAULT '{}',
            projects TEXT NOT NULL DEFAULT '[]',
            open_to_team INTEGER NOT NULL DEFAULT 1,
            avatar_color TEXT NOT NULL DEFAULT '#1E3A8A',
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS sessions (
            token TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS competitions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            organizer TEXT NOT NULL,
            category TEXT NOT NULL,
            level TEXT NOT NULL CHECK(level IN ('Regional', 'Nasional', 'Internasional', 'Belum Ditentukan')),
            deadline TEXT NOT NULL,
            registration_status TEXT NOT NULL CHECK(registration_status IN ('Dibuka', 'Segera Tutup', 'Ditutup', 'Coming Soon')),
            approval_status TEXT NOT NULL CHECK(approval_status IN ('approved', 'pending', 'rejected')),
            description TEXT NOT NULL,
            prize TEXT NOT NULL DEFAULT '',
            guide_url TEXT NOT NULL DEFAULT '',
            proof_url TEXT NOT NULL DEFAULT '',
            main_theme TEXT NOT NULL DEFAULT '',
            sub_themes TEXT NOT NULL DEFAULT '',
            participant_rules TEXT NOT NULL DEFAULT '',
            registration_timeline TEXT NOT NULL DEFAULT '',
            location TEXT NOT NULL DEFAULT '',
            registration_fee TEXT NOT NULL DEFAULT '',
            available_categories TEXT NOT NULL DEFAULT '',
            event_mode TEXT NOT NULL DEFAULT 'Online',
            proposal_template_url TEXT NOT NULL DEFAULT '',
            booklet_url TEXT NOT NULL DEFAULT '',
            submitted_by INTEGER,
            created_at TEXT NOT NULL,
            FOREIGN KEY (submitted_by) REFERENCES users(id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS bookmarks (
            user_id INTEGER NOT NULL,
            competition_id INTEGER NOT NULL,
            created_at TEXT NOT NULL,
            PRIMARY KEY (user_id, competition_id),
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (competition_id) REFERENCES competitions(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS teams (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            competition_id INTEGER NOT NULL,
            leader_id INTEGER NOT NULL,
            team_name TEXT NOT NULL,
            title TEXT NOT NULL,
            description TEXT NOT NULL,
            max_members INTEGER NOT NULL DEFAULT 4,
            needed_skills TEXT NOT NULL DEFAULT '[]',
            target_faculties TEXT NOT NULL DEFAULT '[]',
            target_programs TEXT NOT NULL DEFAULT '[]',
            status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'full', 'closed')),
            competition_status TEXT NOT NULL DEFAULT 'Proses Seleksi',
            achievement_title TEXT NOT NULL DEFAULT '',
            advisor_name TEXT NOT NULL DEFAULT '',
            certificate_url TEXT NOT NULL DEFAULT '',
            is_finalized INTEGER NOT NULL DEFAULT 0,
            achievement_level TEXT NOT NULL DEFAULT '',
            event_organizer TEXT NOT NULL DEFAULT '',
            event_start_date TEXT NOT NULL DEFAULT '',
            event_end_date TEXT NOT NULL DEFAULT '',
            mentor_nidn TEXT NOT NULL DEFAULT '',
            assignment_letter_url TEXT NOT NULL DEFAULT '',
            documentation_photo_url TEXT NOT NULL DEFAULT '',
            simkatmawa_status TEXT NOT NULL DEFAULT 'pending_verification',
            biro_notes TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL,
            FOREIGN KEY (competition_id) REFERENCES competitions(id) ON DELETE CASCADE,
            FOREIGN KEY (leader_id) REFERENCES users(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS team_members (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            team_id INTEGER NOT NULL,
            user_id INTEGER NOT NULL,
            role_in_team TEXT NOT NULL DEFAULT 'Anggota',
            joined_at TEXT NOT NULL,
            UNIQUE(team_id, user_id),
            FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS team_applications (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            team_id INTEGER NOT NULL,
            applicant_id INTEGER NOT NULL,
            proposed_role TEXT NOT NULL DEFAULT 'Anggota Tim',
            message TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'accepted', 'rejected')),
            created_at TEXT NOT NULL,
            reviewed_at TEXT,
            UNIQUE(team_id, applicant_id),
            FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
            FOREIGN KEY (applicant_id) REFERENCES users(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS team_invitations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            team_id INTEGER NOT NULL,
            inviter_id INTEGER NOT NULL,
            invitee_id INTEGER NOT NULL,
            message TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'accepted', 'rejected')),
            created_at TEXT NOT NULL,
            FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
            FOREIGN KEY (inviter_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (invitee_id) REFERENCES users(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS student_connections (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            requester_id INTEGER NOT NULL,
            recipient_id INTEGER NOT NULL,
            status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'accepted', 'rejected')),
            note TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL,
            updated_at TEXT,
            UNIQUE(requester_id, recipient_id),
            FOREIGN KEY (requester_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (recipient_id) REFERENCES users(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS direct_messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            sender_id INTEGER NOT NULL,
            receiver_id INTEGER NOT NULL,
            message TEXT NOT NULL,
            is_read INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (receiver_id) REFERENCES users(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS team_messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            team_id INTEGER NOT NULL,
            sender_id INTEGER NOT NULL,
            message TEXT NOT NULL,
            attachment_label TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL,
            FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
            FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS document_templates (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            category TEXT NOT NULL CHECK(category IN ('Template Proposal', 'Surat Pengantar', 'Lembar Pengesahan', 'Panduan Lomba')),
            description TEXT NOT NULL,
            file_format TEXT NOT NULL CHECK(file_format IN ('DOCX', 'PDF')),
            download_url TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS skpi_activities (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            title TEXT NOT NULL,
            category TEXT NOT NULL,
            role_position TEXT NOT NULL DEFAULT 'Peserta',
            level TEXT NOT NULL DEFAULT 'Universitas',
            organizer TEXT NOT NULL DEFAULT '',
            activity_date TEXT NOT NULL DEFAULT '',
            skpi_points INTEGER NOT NULL DEFAULT 10,
            proof_url TEXT NOT NULL DEFAULT '',
            description TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'verified', 'needs_revision')),
            admin_notes TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS audit_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            actor_id INTEGER,
            actor_name TEXT NOT NULL,
            action TEXT NOT NULL,
            target_type TEXT NOT NULL DEFAULT '',
            target_id INTEGER,
            details TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL
        );
        """
    )

    _ensure_team_columns(cur)

    user_count = cur.execute("SELECT COUNT(*) FROM users").fetchone()[0]
    if user_count == 0:
        seed_data(conn)
    else:
        cur.execute(
            "UPDATE users SET name = 'Admin Tim Prestasi dan Kemahasiswaan', email = 'admin@utu.ac.id', password_hash = ?, study_program = 'Tim Prestasi dan Kemahasiswaan UTU' WHERE role = 'admin'",
            (hash_password("BiroUTU#2026"),),
        )
        admin_row = cur.execute("SELECT id FROM users WHERE role = 'admin' LIMIT 1").fetchone()
        admin_id = admin_row["id"] if admin_row else None
        now_str = datetime.now().isoformat(timespec="seconds")

        cur.execute(
            "UPDATE users SET nim = '2405903040042' WHERE email = 'jordan.ti@mhs.utu.ac.id' AND nim != '2405903040042'"
        )
        cur.execute(
            "UPDATE users SET nim = '2405903040097' WHERE email = 'tiara.ti@mhs.utu.ac.id' AND nim != '2405903040097'"
        )
        for old_t, new_t in [
            ("/templates/template_proposal_pkm_utu.txt", "/templates/template_proposal_pkm_utu.docx"),
            ("/templates/surat_pengantar_dekan_lomba.txt", "/templates/surat_pengantar_dekan_lomba.docx"),
            ("/templates/lembar_pengesahan_pembimbing.txt", "/templates/lembar_pengesahan_pembimbing.docx"),
            ("/templates/panduan_administrasi_simkatmawa_utu.txt", "/templates/panduan_administrasi_simkatmawa_utu.pdf"),
        ]:
            cur.execute(
                "UPDATE document_templates SET download_url = ? WHERE download_url = ?",
                (new_t, old_t),
            )
        cur.execute(
            "UPDATE users SET nim = '2405903040023' WHERE email = 'diona.ti@mhs.utu.ac.id' AND nim != '2405903040023'"
        )
        utu_2027_desc = (
            "Agenda tahunan Universitas Teuku Umar. Kategori lomba yang tersedia: "
            "Entrepreneurial Research (Riset Kewirausahaan), Business Plan (Perencanaan Bisnis), "
            "Innovative Agro-Marine-Based Products (Produk Inovatif Berbasis Agro & Kelautan), "
            "Online Store Design (Desain Toko Online), dan Startup Business (Bisnis Rintisan / Startup)."
        )
        utu_2026_desc = (
            "Dari Universitas Teuku Umar (UTU) terdapat 9 tim yang berhasil lolos ke tahap final. "
            "Kategori lomba yang tersedia: Entrepreneurial Research (Riset Kewirausahaan), Business Plan (Perencanaan Bisnis), "
            "Innovative Agro-Marine-Based Products (Produk Inovatif Berbasis Agro & Kelautan), "
            "Online Store Design (Desain Toko Online), dan Startup Business (Bisnis Rintisan / Startup)."
        )

        # Ensure UTU Awards 2027 (Coming Soon, tanpa label Nasional/Internasional)
        old_utu = cur.execute(
            "SELECT id FROM competitions WHERE title LIKE '%UTU Awards 2026 — Ajang%' OR title LIKE '%UTU Awards 2027%'"
        ).fetchone()
        if old_utu:
            cur.execute(
                """
                UPDATE competitions
                SET title = 'UTU Awards 2027 — Coming Soon',
                    organizer = 'Universitas Teuku Umar (Agenda Tahunan UTU)',
                    level = 'Belum Ditentukan',
                    deadline = '2027-09-15',
                    registration_status = 'Coming Soon',
                    description = ?,
                    prize = 'Piala + Uang Pembinaan'
                WHERE id = ?
                """,
                (utu_2027_desc, old_utu["id"]),
            )
        else:
            cur.execute(
                """
                INSERT INTO competitions (
                    title, organizer, category, level, deadline, registration_status,
                    approval_status, description, prize, guide_url, submitted_by, created_at
                ) VALUES (?, ?, 'Business Plan', 'Belum Ditentukan', '2027-09-15', 'Coming Soon', 'approved', ?, 'Piala + Uang Pembinaan', 'https://utuawards.utu.ac.id', ?, ?)
                """,
                (
                    "UTU Awards 2027 — Coming Soon",
                    "Universitas Teuku Umar (Agenda Tahunan UTU)",
                    utu_2027_desc,
                    admin_id,
                    now_str,
                ),
            )

        # Ensure 12th International UTU Awards 2026 & Mangrovise UTU winning team
        utu2026 = cur.execute("SELECT id FROM competitions WHERE title LIKE '%12th International UTU Awards 2026%'").fetchone()
        if not utu2026:
            cur.execute(
                """
                INSERT INTO competitions (
                    title, organizer, category, level, deadline, registration_status,
                    approval_status, description, prize, guide_url, submitted_by, created_at
                ) VALUES (?, 'Universitas Teuku Umar (UTU)', 'Desain UI/UX', 'Internasional', '2026-10-15', 'Ditutup', 'approved', ?, 'Piala + Uang Pembinaan', 'https://utuawards.utu.ac.id', ?, ?)
                """,
                (
                    "12th International UTU Awards 2026",
                    utu_2026_desc,
                    admin_id,
                    now_str,
                ),
            )
            utu2026_id = cur.lastrowid
        else:
            cur.execute(
                """
                UPDATE competitions
                SET title = '12th International UTU Awards 2026',
                    description = ?,
                    prize = 'Piala + Uang Pembinaan'
                WHERE id = ?
                """,
                (utu_2026_desc, utu2026["id"]),
            )
            utu2026_id = utu2026["id"]

        if not cur.execute("SELECT 1 FROM teams WHERE team_name = 'Mangrovise UTU'").fetchone():
            pw_hash = hash_password("utu2026")
            winner_members = [
                ("Jordan Shahadad", "2405903040042", "jordan.ti@mhs.utu.ac.id", "Ketua Tim", "#0284C7"),
                ("Tiara Marjani", "2405903040097", "tiara.ti@mhs.utu.ac.id", "Anggota 1", "#0F766E"),
                ("Diona Kesuma Putri", "2405903040023", "diona.ti@mhs.utu.ac.id", "Anggota 2", "#1D4ED8"),
            ]
            w_ids = {}
            for w_name, w_nim, w_email, _, w_col in winner_members:
                existing_u = cur.execute("SELECT id FROM users WHERE email = ?", (w_email,)).fetchone()
                if existing_u:
                    w_ids[w_email] = existing_u["id"]
                else:
                    cur.execute(
                        """
                        INSERT INTO users (
                            name, nim, email, password_hash, role, faculty, study_program, semester,
                            bio, skills, competition_interests, portfolio_links, projects,
                            open_to_team, avatar_color, created_at
                        ) VALUES (?, ?, ?, ?, 'student', 'Fakultas Teknik', 'Teknologi Informasi', 5,
                            'Mahasiswa Teknologi Informasi UTU peraih prestasi 12th International UTU Awards 2026.',
                            '["UI/UX Design","Web Developer"]', '["Desain UI/UX"]', '{}', '[]', 1, ?, ?)
                        """,
                        (w_name, w_nim, w_email, pw_hash, w_col, now_str),
                    )
                    w_ids[w_email] = cur.lastrowid

            cur.execute(
                """
                INSERT INTO teams (
                    competition_id, leader_id, team_name, title, description, max_members,
                    needed_skills, target_faculties, target_programs, status,
                    competition_status, achievement_title, advisor_name, certificate_url, is_finalized, created_at
                ) VALUES (?, ?, 'Mangrovise UTU', ?, ?, 3, '["UI/UX Design","Web Developer"]', '["Fakultas Teknik"]', '["Teknologi Informasi"]', 'closed',
                    'Meraih Prestasi', 'Harapan 2 (The 5th Place) — Online Store Design (12th International UTU Awards 2026)',
                    'Rivansyah Suhendra, S.Kom., M.T.', 'https://utuawards.utu.ac.id/sertifikat/2026/mangrovise-5th-place', 1, ?)
                """,
                (
                    utu2026_id,
                    w_ids["jordan.ti@mhs.utu.ac.id"],
                    "Mangrovise: Platform Digital sebagai Sarana Promosi dan Penjualan Produk Olahan Mangrove UMKM Kuala Langsa",
                    "Karya pemenang kategori Online Store Design pada ajang 12th International UTU Awards 2026.",
                    now_str,
                ),
            )
            m_team_id = cur.lastrowid
            for _, _, w_email, w_role, _ in winner_members:
                cur.execute(
                    "INSERT INTO team_members (team_id, user_id, role_in_team, joined_at) VALUES (?, ?, ?, ?)",
                    (m_team_id, w_ids[w_email], w_role, now_str),
                )
        conn.commit()
        conn_count = cur.execute("SELECT COUNT(*) FROM student_connections").fetchone()[0]
        if conn_count == 0:
            rows = cur.execute("SELECT id, email FROM users WHERE role = 'student'").fetchall()
            uid_map = {r["email"]: r["id"] for r in rows}
            now_dt = datetime.now()
            def _mins_ago(m):
                return (now_dt - timedelta(minutes=m)).isoformat(timespec="seconds")
            pairs = [
                ("farhan.ti@utu.ac.id", "rahmat.agribisnis@utu.ac.id", "accepted", "Salam kenal Rahmat! Senang bisa terhubung untuk kolaborasi proyek teknologi pertanian UTU.", 240, 200),
                ("aisyah.kelautan@utu.ac.id", "farhan.ti@utu.ac.id", "accepted", "Halo Natasha, mari saling terhubung untuk peluang lomba Hackathon & GIS kelautan!", 180, 160),
                ("putri.manajemen@utu.ac.id", "riska.ilkom@mhs.utu.ac.id", "accepted", "Halo Riska, portofolio video kreatifmu keren sekali. Mari terhubung!", 150, 140),
                ("rahmat.agribisnis@utu.ac.id", "aisyah.kelautan@utu.ac.id", "accepted", "Mari saling terhubung lintas fakultas Pertanian & FPIK!", 120, 110),
                ("arif.industri@utu.ac.id", "farhan.ti@utu.ac.id", "pending", "Halo Natasha, saya Arif dari Teknik Industri. Tertarik mutualan & diskusi integrasi hardware IoT dengan aplikasi webmu!", 30, None),
                ("naufal.fkm@mhs.utu.ac.id", "farhan.ti@utu.ac.id", "pending", "Assalamualaikum Natasha, boleh terhubung? Tim FKM kami sedang mencari partner web developer untuk lomba edukasi gizi.", 15, None),
            ]
            for e1, e2, st_val, note_val, m_cr, m_up in pairs:
                if e1 in uid_map and e2 in uid_map:
                    cur.execute(
                        "INSERT INTO student_connections (requester_id, recipient_id, status, note, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
                        (uid_map[e1], uid_map[e2], st_val, note_val, _mins_ago(m_cr), _mins_ago(m_up) if m_up is not None else None),
                    )
            conn.commit()

        _ensure_extended_competitions(cur, admin_id, now_str)
        _ensure_skpi_seed(cur, now_str)

    conn.commit()
    conn.close()


def _ensure_extended_competitions(cur, admin_id: Optional[int], now_str: str) -> None:
    now = datetime.now()

    def days_from(d: int) -> str:
        return (now + timedelta(days=d)).strftime("%Y-%m-%d")

    extra_comps = [
        # 1. Lomba Spesifik (Nasional & Regional)
        {
            "title": "Pekan Ilmiah Mahasiswa Nasional (PIMNAS)",
            "organizer": "Balai Pengembangan Talenta Indonesia (BPTI) Kemdiktisaintek",
            "category": "PIMNAS & PILMAPRES",
            "level": "Nasional",
            "deadline": days_from(45),
            "registration_status": "Dibuka",
            "description": "Puncak kompetisi ilmiah mahasiswa nasional bagi tim peraih pendanaan PKM yang lolos penilaian kemajuan pelaksanaan (PKP2).",
            "prize": "Medali Emas/Perak/Perunggu PIMNAS + Sertifikat Nasional SIMKATMAWA",
            "guide_url": "https://pusatprestasinasional.kemdikbud.go.id",
            "main_theme": "Inovasi Riset, Karsa Cipta, dan Pengabdian Mahasiswa Indonesia",
            "sub_themes": "PKM-RE, PKM-RSH, PKM-K, PKM-PM, PKM-PI, PKM-KC, PKM-KI, PKM-VGK, PKM-GFT",
            "participant_rules": "Tim mahasiswa penerima pendanaan PKM yang dinyatakan lolos ke PIMNAS oleh Belmawa.",
            "event_mode": "Offline",
        },
        # 10 Skema PKM
        {
            "title": "PKM Kewirausahaan (PKM-K)",
            "organizer": "Belmawa Kemdiktisaintek RI",
            "category": "PKM",
            "level": "Nasional",
            "deadline": days_from(12),
            "registration_status": "Dibuka",
            "description": "Skema PKM yang berfokus pada pengembangan produk kreatif dan usaha rintisan mahasiswa berbasis komoditas lokal maupun teknologi.",
            "prize": "Dana Hibah Usaha Mahasiswa + Tiket PIMNAS",
            "guide_url": "https://simbelmawa.kemdikbud.go.id",
            "main_theme": "Kemandirian Ekonomi & Kewirausahaan Mahasiswa",
            "sub_themes": "Produk Agro-Marine, Kuliner Inovatif, Ekonomi Kreatif, Bisnis Digital",
            "participant_rules": "3-5 mahasiswa aktif S1/D4 UTU dengan 1 Dosen Pendamping ber-NIDN.",
            "event_mode": "Hybrid",
        },
        {
            "title": "PKM Riset Eksakta (PKM-RE)",
            "organizer": "Belmawa Kemdiktisaintek RI",
            "category": "PKM",
            "level": "Nasional",
            "deadline": days_from(14),
            "registration_status": "Dibuka",
            "description": "Skema penelitian bidang ilmu eksakta (teknik, pertanian, perikanan, kelautan, MIPA, kesehatan) untuk mengungkap fenomena atau inovasi ilmiah.",
            "prize": "Dana Hibah Riset + Tiket PIMNAS",
            "guide_url": "https://simbelmawa.kemdikbud.go.id",
            "main_theme": "Riset Eksakta Berdampak & Berkelanjutan",
            "sub_themes": "Bioteknologi Kelautan, Energi Terbarukan, Kesehatan Pesisir, Material Maju",
            "participant_rules": "3-5 mahasiswa aktif S1/D4 UTU dengan 1 Dosen Pendamping ber-NIDN.",
            "event_mode": "Hybrid",
        },
        {
            "title": "PKM Riset Sosial Humaniora (PKM-RSH)",
            "organizer": "Belmawa Kemdiktisaintek RI",
            "category": "PKM",
            "level": "Nasional",
            "deadline": days_from(14),
            "registration_status": "Dibuka",
            "description": "Skema penelitian bidang sosial, ekonomi, hukum, budaya, komunikasi, dan humaniora untuk memecahkan persoalan masyarakat.",
            "prize": "Dana Hibah Riset Sosial + Tiket PIMNAS",
            "guide_url": "https://simbelmawa.kemdikbud.go.id",
            "main_theme": "Ketahanan Sosial Budaya & Ekonomi Masyarakat",
            "sub_themes": "Sosial Pesisir, Hukum Adat, Ekonomi UMKM, Komunikasi Publik",
            "participant_rules": "3-5 mahasiswa aktif S1/D4 UTU dengan 1 Dosen Pendamping ber-NIDN.",
            "event_mode": "Hybrid",
        },
        {
            "title": "PKM Pengabdian Masyarakat (PKM-PM)",
            "organizer": "Belmawa Kemdiktisaintek RI",
            "category": "PKM",
            "level": "Nasional",
            "deadline": days_from(15),
            "registration_status": "Dibuka",
            "description": "Program penerapan ilmu pengetahuan dan keterampilan mahasiswa untuk membantu mitra masyarakat non-profit (desa, sekolah, komunitas).",
            "prize": "Dana Hibah Pengabdian + Tiket PIMNAS",
            "guide_url": "https://simbelmawa.kemdikbud.go.id",
            "main_theme": "Pemberdayaan Masyarakat Berbasis Ilmu Kampus",
            "sub_themes": "Literasi Digital Desa, Mitigasi Bencana, Kesehatan Masyarakat, Pendidikan",
            "participant_rules": "3-5 mahasiswa aktif S1/D4 UTU beserta surat kesediaan mitra non-profit.",
            "event_mode": "Hybrid",
        },
        {
            "title": "PKM Penerapan Ilmu Pengetahuan dan Teknologi (PKM-PI)",
            "organizer": "Belmawa Kemdiktisaintek RI",
            "category": "PKM",
            "level": "Nasional",
            "deadline": days_from(15),
            "registration_status": "Dibuka",
            "description": "Penerapan solusi IPTEK teruji bagi mitra usaha/UMKM berorientasi profit guna meningkatkan efisiensi produksi dan daya saing.",
            "prize": "Dana Hibah Penerapan IPTEK + Tiket PIMNAS",
            "guide_url": "https://simbelmawa.kemdikbud.go.id",
            "main_theme": "Hilirisasi Teknologi untuk UMKM & Industri",
            "sub_themes": "Mesin Tepat Guna, Otomasi Pengolahan Ikan/Kopi, Digitalisasi UMKM",
            "participant_rules": "3-5 mahasiswa aktif S1/D4 UTU beserta surat kesediaan mitra usaha.",
            "event_mode": "Hybrid",
        },
        {
            "title": "PKM Karsa Cipta (PKM-KC)",
            "organizer": "Belmawa Kemdiktisaintek RI",
            "category": "PKM",
            "level": "Nasional",
            "deadline": days_from(16),
            "registration_status": "Dibuka",
            "description": "Skema penciptaan prototipe sistem, perangkat keras, perangkat lunak, maupun desain konstruksi fungsional berbasis karsa dan nalar mahasiswa.",
            "prize": "Dana Hibah Prototipe + Tiket PIMNAS",
            "guide_url": "https://simbelmawa.kemdikbud.go.id",
            "main_theme": "Rekayasa Prototipe Cerdas & Inovatif",
            "sub_themes": "IoT Agro-Marine, Aplikasi AI, Alat Kesehatan, Rekayasa Sipil",
            "participant_rules": "3-5 mahasiswa aktif S1/D4 UTU dengan 1 Dosen Pendamping ber-NIDN.",
            "event_mode": "Hybrid",
        },
        {
            "title": "PKM Karya Inovatif (PKM-KI)",
            "organizer": "Belmawa Kemdiktisaintek RI",
            "category": "PKM",
            "level": "Nasional",
            "deadline": days_from(16),
            "registration_status": "Dibuka",
            "description": "Skema pengembangan karya fungsional siap pakai atau produk inovatif skala siap komersialisasi yang menjawab kebutuhan nyata industri/publik.",
            "prize": "Dana Hibah Inovasi + Tiket PIMNAS",
            "guide_url": "https://simbelmawa.kemdikbud.go.id",
            "main_theme": "Inovasi Produk Siap Terap dan Komersialisasi",
            "sub_themes": "Produk Teknologi, Material Fungsional, Sistem Digital Terapan",
            "participant_rules": "3-5 mahasiswa aktif S1/D4 UTU dengan 1 Dosen Pendamping ber-NIDN.",
            "event_mode": "Hybrid",
        },
        {
            "title": "PKM Video Gagasan Konstruktif (PKM-VGK)",
            "organizer": "Belmawa Kemdiktisaintek RI",
            "category": "PKM",
            "level": "Nasional",
            "deadline": days_from(18),
            "registration_status": "Dibuka",
            "description": "Skema penyampaian gagasan solutif atas isu SDGs atau persoalan nasional dalam format video animasi/dokumenter konstruktif.",
            "prize": "Insentif Pendanaan + Tiket PIMNAS",
            "guide_url": "https://simbelmawa.kemdikbud.go.id",
            "main_theme": "Komunikasi Visual Solusi SDGs & Bangsa",
            "sub_themes": "SDGs, Perubahan Iklim, Tata Kelola Kota, Transformasi Digital",
            "participant_rules": "3-5 mahasiswa aktif S1/D4 UTU dengan 1 Dosen Pendamping ber-NIDN.",
            "event_mode": "Online",
        },
        {
            "title": "PKM Gagasan Futuristik Tertulis (PKM-GFT)",
            "organizer": "Belmawa Kemdiktisaintek RI",
            "category": "PKM",
            "level": "Nasional",
            "deadline": days_from(18),
            "registration_status": "Dibuka",
            "description": "Skema penulisan gagasan visioner berjangka panjang untuk menjawab tantangan masa depan bangsa berbasis konsep ilmiah.",
            "prize": "Insentif Penulisan + Tiket PIMNAS",
            "guide_url": "https://simbelmawa.kemdikbud.go.id",
            "main_theme": "Konsep Visioner Indonesia Masa Depan",
            "sub_themes": "Infrastruktur Masa Depan, Energi Bersih, Kedaulatan Pangan",
            "participant_rules": "3-5 mahasiswa aktif S1/D4 UTU dengan 1 Dosen Pendamping ber-NIDN.",
            "event_mode": "Online",
        },
        {
            "title": "PKM Artikel Ilmiah (PKM-AI)",
            "organizer": "Belmawa Kemdiktisaintek RI",
            "category": "PKM",
            "level": "Nasional",
            "deadline": days_from(19),
            "registration_status": "Dibuka",
            "description": "Skema penulisan artikel ilmiah hasil kegiatan akademik/riset/pengabdian yang telah dilaksanakan mahasiswa untuk publikasi.",
            "prize": "Insentif Artikel Ilmiah + Sertifikat Nasional",
            "guide_url": "https://simbelmawa.kemdikbud.go.id",
            "main_theme": "Publikasi Karya Ilmiah Mahasiswa",
            "sub_themes": "Sains & Teknologi, Sosial Humaniora, Agro-Marine",
            "participant_rules": "3-5 mahasiswa aktif S1/D4 UTU dengan 1 Dosen Pendamping ber-NIDN.",
            "event_mode": "Online",
        },
        {
            "title": "Pemilihan Mahasiswa Berprestasi (PILMAPRES) RISTEKDIKTI",
            "organizer": "Puspresnas / BPTI Kemdiktisaintek (Tingkat Fakultas hingga Nasional)",
            "category": "PIMNAS & PILMAPRES",
            "level": "Nasional",
            "deadline": days_from(20),
            "registration_status": "Dibuka",
            "description": "Kompetisi bergengsi pemilihan mahasiswa sarjana/diploma berprestasi melalui capaian unggulan, gagasan kreatif, dan kemampuan bahasa Inggris.",
            "prize": "Penghargaan Nasional + Beasiswa & Pembinaan UTU",
            "guide_url": "https://pusatprestasinasional.kemdikbud.go.id",
            "main_theme": "Mahasiswa Unggul, Berkarakter, dan Berdaya Saing Global",
            "sub_themes": "Capaian Unggulan (CU), Gagasan Kreatif (GK), Presentasi Bahasa Inggris",
            "participant_rules": "Mahasiswa aktif UTU maksimal semester 6 (S1) dengan IPK >= 3.00; seleksi berjenjang Fakultas, Universitas, Wilayah, Nasional.",
            "event_mode": "Hybrid",
        },
        # Debat
        {
            "title": "Kompetisi Debat Mahasiswa Indonesia (KDMI)",
            "organizer": "BPTI Kemdiktisaintek RI",
            "category": "Debat (KDMI/NUDC)",
            "level": "Nasional",
            "deadline": days_from(22),
            "registration_status": "Dibuka",
            "description": "Ajang debat berbahasa Indonesia tingkat universitas, wilayah LLDIKTI, hingga nasional dengan sistem parlemen British Parliamentary.",
            "prize": "Medali & Sertifikat Puspresnas + Pembinaan UTU",
            "guide_url": "https://pusatprestasinasional.kemdikbud.go.id",
            "main_theme": "Nalar Kritis Mahasiswa untuk Kebijakan Publik",
            "sub_themes": "Kebijakan Publik, Ekonomi, Hukum, Sosial & Teknologi",
            "participant_rules": "Tim delegasi 2 pendebat + 1 adjudicator mahasiswa aktif UTU.",
            "event_mode": "Hybrid",
        },
        {
            "title": "National University Debating Championship (NUDC)",
            "organizer": "BPTI Kemdiktisaintek RI (Tingkat Universitas, Wilayah, & Nasional)",
            "category": "Debat (KDMI/NUDC)",
            "level": "Nasional",
            "deadline": days_from(24),
            "registration_status": "Dibuka",
            "description": "Kompetisi debat parlementer berbahasa Inggris paling bergengsi bagi mahasiswa Indonesia menuju World Universities Debating Championship (WUDC).",
            "prize": "Medali Nasional + Tiket Seleksi WUDC",
            "guide_url": "https://pusatprestasinasional.kemdikbud.go.id",
            "main_theme": "Global Critical Thinking & English Parliamentary Debate",
            "sub_themes": "International Relations, Economics, Environment, Human Rights",
            "participant_rules": "Tim 2 pendebat berbahasa Inggris + 1 N1 adjudicator mahasiswa aktif UTU.",
            "event_mode": "Hybrid",
        },
        # Sains, Teknologi, & Data
        {
            "title": "Olimpiade Nasional Matematika dan Ilmu Pengetahuan Alam (KN-MIPA)",
            "organizer": "BPTI Kemdiktisaintek RI",
            "category": "Sains & Teknologi",
            "level": "Nasional",
            "deadline": days_from(25),
            "registration_status": "Dibuka",
            "description": "Kompetisi sains nasional bagi mahasiswa bidang Matematika, Fisika, Kimia, dan Biologi dari tingkat universitas, wilayah, hingga nasional.",
            "prize": "Medali Emas/Perak/Perunggu Nasional + Sertifikat SIMKATMAWA",
            "guide_url": "https://pusatprestasinasional.kemdikbud.go.id",
            "main_theme": "Penguatan Sains Dasar untuk Inovasi Bangsa",
            "sub_themes": "Matematika, Fisika, Kimia, Biologi",
            "participant_rules": "Peserta individu mahasiswa aktif S1 UTU lolos seleksi internal universitas.",
            "event_mode": "Hybrid",
        },
        {
            "title": "Kontes Robot Indonesia (KRI) — Tingkat Wilayah & Nasional",
            "organizer": "BPTI Kemdiktisaintek RI",
            "category": "Sains & Teknologi",
            "level": "Nasional",
            "deadline": days_from(27),
            "registration_status": "Dibuka",
            "description": "Kompetisi rancang bangun dan rekayasa robotika tingkat wilayah dan nasional (KRAI, KRSRI, KRSBI, KRTMI, KRSTI).",
            "prize": "Piala & Penghargaan Nasional + Delegasi Kontes Robot Internasional",
            "guide_url": "https://kontesrobotindonesia.id",
            "main_theme": "Otomasi & Robotika Cerdas Mahasiswa Indonesia",
            "sub_themes": "Robot ABU, Robot SAR, Robot Sepak Bola, Robot Tematik, Robot Tari",
            "participant_rules": "Tim mahasiswa teknik/informatika UTU dengan 1 Dosen Pembimbing.",
            "event_mode": "Offline",
        },
        {
            "title": "Kompetisi Bangunan Gedung Indonesia (KBGI)",
            "organizer": "BPTI Kemdiktisaintek RI",
            "category": "Sains & Teknologi",
            "level": "Nasional",
            "deadline": days_from(28),
            "registration_status": "Dibuka",
            "description": "Kompetisi perancangan dan pengujian model bangunan gedung tahan gempa serta ramah lingkungan bagi mahasiswa teknik sipil & arsitektur.",
            "prize": "Piala & Sertifikat Nasional + Dana Pembinaan",
            "guide_url": "https://pusatprestasinasional.kemdikbud.go.id",
            "main_theme": "Konstruksi Gedung Tahan Gempa & Berkelanjutan",
            "sub_themes": "Struktur Baja, Struktur Kayu/Bambu, Struktur Beton Pracetak",
            "participant_rules": "Tim 3 mahasiswa Teknik Sipil/Arsitektur UTU + 1 Dosen Pembimbing.",
            "event_mode": "Offline",
        },
        {
            "title": "Kompetisi Jembatan Indonesia (KJI)",
            "organizer": "BPTI Kemdiktisaintek RI",
            "category": "Sains & Teknologi",
            "level": "Nasional",
            "deadline": days_from(28),
            "registration_status": "Dibuka",
            "description": "Kompetisi desain, konstruksi, dan uji beban model jembatan skala laboratorium bagi mahasiswa teknik sipil seluruh Indonesia.",
            "prize": "Piala & Sertifikat Nasional + Dana Pembinaan",
            "guide_url": "https://pusatprestasinasional.kemdikbud.go.id",
            "main_theme": "Inovasi Struktur Jembatan Kuat, Ringan, dan Estetis",
            "sub_themes": "Jembatan Rangka Baja, Jembatan Busur, Jembatan Pelengkung",
            "participant_rules": "Tim 3 mahasiswa Teknik Sipil UTU + 1 Dosen Pembimbing.",
            "event_mode": "Offline",
        },
        {
            "title": "Kontes Mobil Hemat Energi (KMHE)",
            "organizer": "BPTI Kemdiktisaintek RI",
            "category": "Sains & Teknologi",
            "level": "Nasional",
            "deadline": days_from(30),
            "registration_status": "Dibuka",
            "description": "Kompetisi rancang bangun kendaraan hemat energi kategori Prototype dan Urban Concept dengan efisiensi bahan bakar/listrik tertinggi.",
            "prize": "Piala Nasional + Tiket Shell Eco-Marathon",
            "guide_url": "https://pusatprestasinasional.kemdikbud.go.id",
            "main_theme": "Transportasi Masa Depan Hemat Energi & Ramah Lingkungan",
            "sub_themes": "Prototype Listrik, Urban Concept Motor Bakar, Etanol, Hidrogen",
            "participant_rules": "Tim mahasiswa teknik UTU (maksimal 8 anggota + 1 pengemudi).",
            "event_mode": "Offline",
        },
        {
            "title": "Kontes Kapal Cepat Tak Berawak Nasional (KKCTBN)",
            "organizer": "BPTI Kemdiktisaintek RI",
            "category": "Sains & Teknologi",
            "level": "Nasional",
            "deadline": days_from(32),
            "registration_status": "Dibuka",
            "description": "Kompetisi inovasi desain dan performa kapal cepat tak berawak otonom (ASV) dan kendali jarak jauh untuk kemaritiman Indonesia.",
            "prize": "Piala Nasional + Sertifikat SIMKATMAWA",
            "guide_url": "https://pusatprestasinasional.kemdikbud.go.id",
            "main_theme": "Teknologi Kapal Otonom untuk Kedaulatan Maritim",
            "sub_themes": "Autonomous Surface Vehicle, Electric Remote Control, Fuel Engine",
            "participant_rules": "Tim mahasiswa lintas prodi (Teknik/Kelautan/TI) UTU.",
            "event_mode": "Offline",
        },
        # Bisnis & Wirausaha
        {
            "title": "Kompetisi Mahasiswa Nasional Bidang Ilmu Bisnis, Manajemen, dan Keuangan (KMBK)",
            "organizer": "BPTI Kemdiktisaintek RI",
            "category": "Business Plan",
            "level": "Nasional",
            "deadline": days_from(23),
            "registration_status": "Dibuka",
            "description": "Kompetisi nasional analisis kasus bisnis, perencanaan keuangan, pemasaran strategis, dan riset investasi mahasiswa.",
            "prize": "Medali Nasional + Sertifikat SIMKATMAWA",
            "guide_url": "https://pusatprestasinasional.kemdikbud.go.id",
            "main_theme": "Ketahanan Bisnis & Keuangan Berkelanjutan",
            "sub_themes": "Perencanaan Bisnis, Keuangan & Perbankan, Riset Pemasaran, Manajemen Operasi",
            "participant_rules": "Tim 2-3 mahasiswa aktif UTU (dianjurkan Fakultas Ekonomi/lintas prodi).",
            "event_mode": "Hybrid",
        },
        {
            "title": "Program Pembinaan Mahasiswa Wirausaha (P2MW) Tingkat Nasional",
            "organizer": "Belmawa Kemdiktisaintek RI",
            "category": "KMI Expo",
            "level": "Nasional",
            "deadline": days_from(17),
            "registration_status": "Dibuka",
            "description": "Program bantuan modal usaha dan pendampingan bisnis mahasiswa yang telah berjalan untuk bertumbuh dan tampil di KMI Expo.",
            "prize": "Bantuan Modal Usaha s.d. Rp 20.000.000 + Tiket KMI Expo",
            "guide_url": "https://kesejahteraan.kemdikbud.go.id/p2mw",
            "main_theme": "Wirausaha Muda Kampus Berbasis Inovasi",
            "sub_themes": "Makanan & Minuman, Budidaya, Industri Kreatif, Jasa & Perdagangan, Manufaktur & Teknologi Terapan",
            "participant_rules": "Kelompok usaha mahasiswa UTU (3-5 orang) dengan usaha berjalan minimal 6 bulan.",
            "event_mode": "Hybrid",
        },
        {
            "title": "Program Inovasi Wirausaha Digital Mahasiswa (IWDM)",
            "organizer": "Belmawa Kemdiktisaintek RI",
            "category": "Business Plan",
            "level": "Nasional",
            "deadline": days_from(26),
            "registration_status": "Dibuka",
            "description": "Program akselerasi startup digital mahasiswa dengan produk berbasis aplikasi, platform SaaS, e-commerce, atau teknologi digital.",
            "prize": "Hibah Pengembangan Startup Digital + Mentoring Nasional",
            "guide_url": "https://simbelmawa.kemdikbud.go.id",
            "main_theme": "Akselerasi Startup Digital Mahasiswa Indonesia",
            "sub_themes": "AgriTech, MarineTech, EduTech, HealthTech, FinTech",
            "participant_rules": "Tim 3-5 mahasiswa aktif UTU dengan prototipe aplikasi/platform digital.",
            "event_mode": "Hybrid",
        },
        {
            "title": "Talenta Inovasi Indonesia",
            "organizer": "Kemdiktisaintek RI & LPDP",
            "category": "KMI Expo",
            "level": "Nasional",
            "deadline": days_from(35),
            "registration_status": "Dibuka",
            "description": "Program apresiasi dan pendanaan penguatan karya inovatif mahasiswa yang berpotensi menghasilkan paten, produk, atau startup.",
            "prize": "Dana Inovasi Mahasiswa + Sertifikat Nasional",
            "guide_url": "https://kemdikbud.go.id",
            "main_theme": "Hilirisasi Karya Inovatif Talenta Muda",
            "sub_themes": "Paten & Kekayaan Intelektual, Produk Inovatif, Teknologi Terapan",
            "participant_rules": "Mahasiswa aktif UTU individu atau tim dengan karya inovasi teruji.",
            "event_mode": "Online",
        },
        # Seni, Olahraga, & Keagamaan
        {
            "title": "Pekan Seni Mahasiswa Nasional (PEKSIMINAS) & Daerah (PEKSIMIDA)",
            "organizer": "BPTI & BPSMI (Tingkat Universitas, Wilayah/Provinsi, & Nasional)",
            "category": "Seni, Olahraga & Keagamaan",
            "level": "Nasional",
            "deadline": days_from(29),
            "registration_status": "Dibuka",
            "description": "Festival dan kompetisi seni mahasiswa meliputi tangkai lomba vokal, tari, teater, sastra, desain poster, komik strip, dan fotografi.",
            "prize": "Medali PEKSIMIDA/PEKSIMINAS + Sertifikat SIMKATMAWA",
            "guide_url": "https://pusatprestasinasional.kemdikbud.go.id",
            "main_theme": "Ekspresi Seni Budaya Mahasiswa Indonesia",
            "sub_themes": "Vokal Solo, Tari Garapan, Baca Puisi, Penulisan Lakon, Desain Poster, Fotografi",
            "participant_rules": "Mahasiswa aktif UTU pemenang seleksi internal/PEKSIMIDA Aceh.",
            "event_mode": "Offline",
        },
        {
            "title": "Pekan Olahraga Mahasiswa Nasional (POMNAS) & Daerah (POMDA)",
            "organizer": "BAPOMI & Kemenpora RI",
            "category": "Seni, Olahraga & Keagamaan",
            "level": "Nasional",
            "deadline": days_from(31),
            "registration_status": "Dibuka",
            "description": "Pesta olahraga mahasiswa tingkat daerah (POMDA Aceh) hingga nasional (POMNAS) pada cabang atletik, renang, bulu tangkis, pencak silat, futsal, dan catur.",
            "prize": "Medali Emas/Perak/Perunggu + Penghargaan Atlet Kampus",
            "guide_url": "https://bapomi.kemdikbud.go.id",
            "main_theme": "Sportivitas & Prestasi Olahraga Mahasiswa",
            "sub_themes": "Atletik, Pencak Silat, Bulu Tangkis, Karate, Catur, Bola Voli",
            "participant_rules": "Mahasiswa aktif UTU yang lolos seleksi atlet kontingen POMDA/POMNAS.",
            "event_mode": "Offline",
        },
        {
            "title": "Paduan Suara Mahasiswa Nasional",
            "organizer": "BPTI Kemdiktisaintek RI",
            "category": "Seni, Olahraga & Keagamaan",
            "level": "Nasional",
            "deadline": days_from(34),
            "registration_status": "Dibuka",
            "description": "Kompetisi paduan suara antar perguruan tinggi tingkat nasional membawakan lagu wajib nasional, lagu daerah Aceh/Nusantara, dan lagu pilihan.",
            "prize": "Gold/Silver Medal + Piala Nasional",
            "guide_url": "https://pusatprestasinasional.kemdikbud.go.id",
            "main_theme": "Harmoni Nusantara dari Kampus untuk Indonesia",
            "sub_themes": "Mixed Choir, Folklore, Lagu Wajib Nasional",
            "participant_rules": "Tim Paduan Suara Mahasiswa (PSM) resmi UTU.",
            "event_mode": "Offline",
        },
        {
            "title": "Musabaqah Tilawatil Qur’an Mahasiswa Tingkat Nasional (MTQMN)",
            "organizer": "BPTI Kemdiktisaintek RI",
            "category": "Seni, Olahraga & Keagamaan",
            "level": "Nasional",
            "deadline": days_from(26),
            "registration_status": "Dibuka",
            "description": "Musabaqah mahasiswa nasional bidang Tilawah, Tartil, Hifzhil Qur'an, Fahmil Qur'an, Syarhil Qur'an, Khaththil Qur'an, dan Karya Tulis Ilmiah Al-Qur'an.",
            "prize": "Trofi Juara Nasional + Sertifikat SIMKATMAWA",
            "guide_url": "https://mtqmn.kemdikbud.go.id",
            "main_theme": "Mahasiswa Qur'ani Berakhlak Mulia dan Berprestasi",
            "sub_themes": "Tilawah, Hifzhil, Fahmil, Syarhil, Kaligrafi, KTI Al-Qur'an, Desain Aplikasi Qur'an",
            "participant_rules": "Kafilah mahasiswa aktif UTU hasil seleksi MTQM tingkat universitas.",
            "event_mode": "Offline",
        },
        # Organisasi & Penghargaan Kampus
        {
            "title": "ABDIDAYA ORMAWA",
            "organizer": "Belmawa Kemdiktisaintek RI",
            "category": "Ormawa & Pengabdian",
            "level": "Nasional",
            "deadline": days_from(40),
            "registration_status": "Dibuka",
            "description": "Ajang apresiasi tertinggi tingkat nasional bagi organisasi kemahasiswaan (Ormawa), tim pelaksana, dosen pendamping, dan mitra desa terbaik hasil PPK Ormawa.",
            "prize": "Penghargaan Nasional Ormawa Terbaik + Sertifikat SIMKATMAWA",
            "guide_url": "https://php2d.kemdikbud.go.id",
            "main_theme": "Pengabdian Ormawa Berkelanjutan untuk Desa Cerdas",
            "sub_themes": "Desa Wirausaha, Desa Sehat, Desa Digital, Desa Maritim",
            "participant_rules": "Ormawa dan tim pelaksana PPK Ormawa UTU yang lolos nominasi nasional.",
            "event_mode": "Offline",
        },
        {
            "title": "Program Penguatan Kapasitas Organisasi Kemahasiswaan (PPK ORMAWA)",
            "organizer": "Belmawa Kemdiktisaintek RI",
            "category": "Ormawa & Pengabdian",
            "level": "Nasional",
            "deadline": days_from(13),
            "registration_status": "Dibuka",
            "description": "Program pendanaan pengabdian dan pemberdayaan masyarakat desa binaan yang diusulkan oleh BEM, Himpunan Mahasiswa, maupun UKM resmi UTU.",
            "prize": "Dana Hibah Pengabdian s.d. Rp 40.000.000 + Tiket ABDIDAYA ORMAWA",
            "guide_url": "https://php2d.kemdikbud.go.id",
            "main_theme": "Penguatan Kapasitas Ormawa dalam Pemberdayaan Desa",
            "sub_themes": "Sociopreneur, Tani Merdeka, Desa Maritim, Rumah Sampah Digital, Sanggar Tani",
            "participant_rules": "Tim 10-15 mahasiswa pengurus/anggota Ormawa UTU + 1 Dosen Pendamping.",
            "event_mode": "Hybrid",
        },
        # 2. Kategori Lomba Umum (Berbagai Tingkatan: Jurusan hingga Internasional)
        {
            "title": "Lomba Karya Tulis Ilmiah (LKTI) & Inovasi (Umum / Kampus / Eksternal)",
            "organizer": "Perguruan Tinggi / Lembaga Riset / Kementerian / Mandiri",
            "category": "Karya Tulis Ilmiah",
            "level": "Nasional",
            "deadline": days_from(30),
            "registration_status": "Dibuka",
            "description": "Kategori lomba umum mencakup lomba karya tulis ilmiah, lingkungan hidup, kreativitas, inovatif, pemikiran kritis, atau artikel populer dari tingkat jurusan hingga internasional.",
            "prize": "Sertifikat Juara + Uang Pembinaan + Poin SIMKATMAWA / SKPI",
            "guide_url": "https://utu.ac.id",
            "main_theme": "Karya Tulis Ilmiah, Lingkungan Hidup, dan Pemikiran Kritis Mahasiswa",
            "sub_themes": "LKTI Nasional, Esai Kritis, Artikel Populer, Inovasi Lingkungan Hidup",
            "participant_rules": "Terbuka bagi mahasiswa aktif UTU individu atau tim (2-3 orang) di berbagai tingkatan.",
            "event_mode": "Hybrid",
        },
        {
            "title": "Kompetisi Kewirausahaan & Business Plan (Umum / Eksternal)",
            "organizer": "Perguruan Tinggi / Inkubator Bisnis / Lembaga Eksternal",
            "category": "Business Plan",
            "level": "Nasional",
            "deadline": days_from(33),
            "registration_status": "Dibuka",
            "description": "Kategori lomba rencana bisnis (business plan), business case, atau kompetisi sejenis terkait kewirausahaan mahasiswa dari tingkat jurusan hingga internasional.",
            "prize": "Modal Usaha / Uang Pembinaan + Sertifikat Prestasi",
            "guide_url": "https://utu.ac.id",
            "main_theme": "Rencana Bisnis Inovatif & Kewirausahaan Berkelanjutan",
            "sub_themes": "Business Plan, Business Model Canvas, Startup Pitching",
            "participant_rules": "Mahasiswa aktif UTU individu atau tim lintas prodi.",
            "event_mode": "Hybrid",
        },
        {
            "title": "Lomba Poster Ilmiah & Kampanye Kreatif (Tingkat Kampus hingga Internasional)",
            "organizer": "Perguruan Tinggi / Instansi / Organisasi Profesi",
            "category": "Poster & Umum",
            "level": "Nasional",
            "deadline": days_from(25),
            "registration_status": "Dibuka",
            "description": "Kategori lomba desain poster ilmiah, infografis data, maupun poster kampanye sosial/kesehatan/lingkungan dari tingkat jurusan hingga internasional.",
            "prize": "Sertifikat Juara + Hadiah Apresiasi + Poin SKPI",
            "guide_url": "https://utu.ac.id",
            "main_theme": "Komunikasi Visual Kreatif & Edukasi Publik",
            "sub_themes": "Poster Ilmiah, Infografis, Poster Kampanye Lingkungan & Kesehatan",
            "participant_rules": "Terbuka bagi mahasiswa aktif UTU individu maupun berpasangan.",
            "event_mode": "Online",
        },
        {
            "title": "Lomba Berhitung Cepat & Matematika Terapan",
            "organizer": "Perguruan Tinggi / Himpunan Profesi / Lembaga Pendidikan",
            "category": "Poster & Umum",
            "level": "Regional",
            "deadline": days_from(27),
            "registration_status": "Dibuka",
            "description": "Kategori kompetisi kecepatan dan ketepatan berhitung, statistika cepat, maupun olimpiade matematika terapan mahasiswa.",
            "prize": "Piala + Sertifikat Prestasi + Uang Pembinaan",
            "guide_url": "https://utu.ac.id",
            "main_theme": "Ketangkasan Numerik & Logika Matematika Mahasiswa",
            "sub_themes": "Berhitung Cepat, Statistika Terapan, Logika Kuantitatif",
            "participant_rules": "Peserta individu mahasiswa aktif UTU semua program studi.",
            "event_mode": "Hybrid",
        },
        {
            "title": "Kompetisi Mandiri (Perguruan Tinggi & Lembaga Eksternal Lainnya)",
            "organizer": "Perguruan Tinggi / Kementerian / BUMN / Lembaga Eksternal Resmi",
            "category": "Poster & Umum",
            "level": "Internasional",
            "deadline": days_from(45),
            "registration_status": "Dibuka",
            "description": "Kategori klaim prestasi untuk lomba mandiri lain yang diselenggarakan oleh Perguruan Tinggi, lembaga pemerintah, BUMN, atau mitra internasional yang belum tercantum di kategori spesifik.",
            "prize": "Sertifikat Prestasi + Klaim Poin SIMKATMAWA / SKPI",
            "guide_url": "https://utu.ac.id",
            "main_theme": "Klaim Prestasi Lomba Mandiri Tingkat Jurusan hingga Internasional",
            "sub_themes": "Lomba Akademik, Teknologi, Sosial, Bahasa, Desain, dan Kompetisi Mandiri Lainnya",
            "participant_rules": "Mahasiswa aktif UTU dengan melampirkan bukti Sertifikat, Surat Tugas, dan Dokumentasi.",
            "event_mode": "Hybrid",
        },
    ]

    for c in extra_comps:
        exists = cur.execute("SELECT id FROM competitions WHERE title = ?", (c["title"],)).fetchone()
        if exists:
            continue
        cur.execute(
            """
            INSERT INTO competitions (
                title, organizer, category, level, deadline, registration_status,
                approval_status, description, prize, guide_url,
                main_theme, sub_themes, participant_rules, registration_timeline,
                location, registration_fee, available_categories, event_mode,
                proposal_template_url, booklet_url, submitted_by, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, 'approved', ?, ?, ?, ?, ?, ?, '', 'Menyesuaikan Penyelenggara', 'Gratis / Mengikuti Ketentuan', ?, ?, '', '', ?, ?)
            """,
            (
                c["title"],
                c["organizer"],
                c["category"],
                c["level"],
                c["deadline"],
                c["registration_status"],
                c["description"],
                c["prize"],
                c["guide_url"],
                c.get("main_theme", ""),
                c.get("sub_themes", ""),
                c.get("participant_rules", ""),
                c.get("sub_themes", ""),
                c.get("event_mode", "Hybrid"),
                admin_id,
                now_str,
            ),
        )


def _ensure_skpi_seed(cur, now_str: str) -> None:
    cnt = cur.execute("SELECT COUNT(*) FROM skpi_activities").fetchone()[0]
    if cnt > 0:
        return
    natasha = cur.execute("SELECT id FROM users WHERE email = 'farhan.ti@utu.ac.id' LIMIT 1").fetchone()
    if not natasha:
        natasha = cur.execute("SELECT id FROM users WHERE role = 'student' LIMIT 1").fetchone()
    if not natasha:
        return
    uid = natasha["id"]
    samples = [
        (
            uid,
            "Ketua Panitia Seminar Nasional Agro & Marine Industry UTU 2026",
            "Kepanitiaan & Event",
            "Ketua Panitia",
            "Universitas",
            "Universitas Teuku Umar (UTU)",
            "2026-09-18",
            20,
            "/templates/panduan_administrasi_simkatmawa_utu.pdf",
            "Mengkoordinasikan 45 panitia mahasiswa lintas fakultas dan menghadirkan 300+ peserta seminar nasional agro-marine.",
            "verified",
            "SK Panitia & daftar hadir tervalidasi Akademik dan Kemahasiswaan UTU.",
            now_str,
        ),
        (
            uid,
            "Pengurus Inti Himpunan Mahasiswa Teknologi Informasi (HIMATIF) UTU",
            "Organisasi & Kepemimpinan",
            "Sekretaris Umum",
            "Fakultas",
            "Fakultas Teknik UTU",
            "2026-05-10",
            15,
            "/templates/surat_pengantar_dekan_lomba.docx",
            "Aktif mengelola administrasi organisasi kemahasiswaan program studi Teknologi Informasi periode 2025/2026.",
            "verified",
            "SK Dekan Fakultas Teknik terverifikasi.",
            now_str,
        ),
        (
            uid,
            "Relawan Sosial & Literasi Digital Pesisir Aceh Barat",
            "Pengabdian & Relawan",
            "Relawan Aktif",
            "Regional / Provinsi",
            "Forum Relawan Mahasiswa Aceh Barat",
            "2026-11-02",
            15,
            "",
            "Pendampingan pemasaran digital produk hasil laut UMKM pesisir Meulaboh.",
            "pending",
            "",
            now_str,
        ),
    ]
    for row in samples:
        cur.execute(
            """
            INSERT INTO skpi_activities (
                user_id, title, category, role_position, level, organizer,
                activity_date, skpi_points, proof_url, description,
                status, admin_notes, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            row,
        )


def seed_data(conn: sqlite3.Connection) -> None:
    cur = conn.cursor()
    now = datetime.now()
    now_iso = now.isoformat(timespec="seconds")

    def days_from_now(days: int) -> str:
        return (now + timedelta(days=days)).strftime("%Y-%m-%d")

    def mins_ago(mins: int) -> str:
        return (now - timedelta(minutes=mins)).isoformat(timespec="seconds")

    pw_hash = hash_password("utu2026")

    users_seed = [
        {
            "name": "Natasha Kay Loovi",
            "nim": "2205903040001",
            "email": "farhan.ti@utu.ac.id",
            "role": "student",
            "faculty": "Fakultas Teknik",
            "study_program": "Teknologi Informasi",
            "semester": 6,
            "bio": "Mahasiswa Teknologi Informasi UTU yang fokus pada pengembangan web full-stack, sistem AI terapan, dan desain antarmuka produk digital berbasis riset.",
            "skills": ["Web Developer", "UI/UX Design", "React & Tailwind", "Backend API", "Data Science"],
            "competition_interests": ["GEMASTIK", "Hackathon", "PKM", "Desain UI/UX"],
            "portfolio_links": {
                "github": "https://github.com/tmfarhan-utu",
                "linkedin": "https://linkedin.com/in/tmfarhan-utu",
                "website": "https://farhan.utu-student.id"
            },
            "projects": [
                {
                    "title": "Sistem Deteksi Dini Hama Padi Berbasis Citra",
                    "role": "Full-Stack & AI Developer",
                    "year": "2025",
                    "description": "Aplikasi web untuk petani Aceh Barat mendeteksi penyakit daun padi dengan model Computer Vision ringan.",
                    "link": "https://github.com/tmfarhan-utu/padi-vision"
                },
                {
                    "title": "Dashboard Monitoring Kualitas Air Tambak Udang",
                    "role": "Frontend UI/UX Engineer",
                    "year": "2025",
                    "description": "Antarmuka visualisasi sensor IoT pH dan salinitas tambak pesisir Meulaboh.",
                    "link": "https://github.com/tmfarhan-utu/tambak-iot"
                }
            ],
            "open_to_team": 1,
            "avatar_color": "#1E3A8A"
        },
        {
            "name": "Cut Putri Nadia",
            "nim": "2305902010002",
            "email": "putri.manajemen@utu.ac.id",
            "role": "student",
            "faculty": "Fakultas Ekonomi",
            "study_program": "Manajemen",
            "semester": 5,
            "bio": "Antusias di bidang kewirausahaan digital, analisis kelayakan bisnis agro-maritim, dan penyusunan pitch deck kompetitif.",
            "skills": ["Business Analyst", "Pitch Deck", "Public Speaking", "Financial Modeling", "Digital Marketing"],
            "competition_interests": ["KMI Expo", "Business Plan", "PKM"],
            "portfolio_links": {
                "github": "",
                "linkedin": "https://linkedin.com/in/cutputrinadia",
                "website": "https://behance.net/cutputri-biz"
            },
            "projects": [
                {
                    "title": "Model Bisnis Kopi Liberika Pesisir Berkelanjutan",
                    "role": "Business Strategist & Presenter",
                    "year": "2025",
                    "description": "Juara 2 Business Plan Tingkat Provinsi Aceh dengan proyeksi kemitraan UMKM Meulaboh.",
                    "link": ""
                }
            ],
            "open_to_team": 1,
            "avatar_color": "#0284C7"
        },
        {
            "name": "Rahmat Hidayat",
            "nim": "2205901020003",
            "email": "rahmat.agribisnis@utu.ac.id",
            "role": "student",
            "faculty": "Fakultas Pertanian",
            "study_program": "Agribisnis",
            "semester": 6,
            "bio": "Peneliti muda di bidang rantai pasok pertanian presisi dan penulisan Karya Tulis Ilmiah (KTI) bertema agro-marine industry.",
            "skills": ["Penulis KTI", "Riset Pasar Agro", "Public Speaking", "Business Analyst", "Manajemen Proyek"],
            "competition_interests": ["PKM", "Karya Tulis Ilmiah", "KMI Expo"],
            "portfolio_links": {
                "github": "",
                "linkedin": "https://linkedin.com/in/rahmathidayat-utu",
                "website": ""
            },
            "projects": [
                {
                    "title": "Kajian Rantai Nilai Kakao Aceh Jaya",
                    "role": "Ketua Peneliti",
                    "year": "2025",
                    "description": "Publikasi prosiding seminar nasional pertanian berkelanjutan UTU.",
                    "link": ""
                }
            ],
            "open_to_team": 1,
            "avatar_color": "#0F766E"
        },
        {
            "name": "Siti Aisyah Meutia",
            "nim": "2305904010004",
            "email": "aisyah.kelautan@utu.ac.id",
            "role": "student",
            "faculty": "Fakultas Perikanan dan Ilmu Kelautan",
            "study_program": "Ilmu Kelautan",
            "semester": 4,
            "bio": "Fokus pada pemetaan spasial pesisir (GIS), analisis data oseanografi, dan inovasi ekonomi biru Pantai Barat Selatan Aceh.",
            "skills": ["Data Science", "Marine GIS", "Penulis KTI", "Python Analytics", "Riset Ekosistem Pesisir"],
            "competition_interests": ["Satria Data", "Hackathon", "Karya Tulis Ilmiah", "PKM"],
            "portfolio_links": {
                "github": "https://github.com/aisyah-marine",
                "linkedin": "https://linkedin.com/in/sitiaisyahmeutia",
                "website": ""
            },
            "projects": [
                {
                    "title": "Pemetaan Zona Potensi Mangrove Aceh Barat",
                    "role": "GIS & Data Analyst",
                    "year": "2025",
                    "description": "Analisis citra satelit Sentinel-2 untuk konservasi pesisir barat Aceh.",
                    "link": "https://github.com/aisyah-marine/mangrove-gis"
                }
            ],
            "open_to_team": 1,
            "avatar_color": "#0369A1"
        },
        {
            "name": "Arif Maulana",
            "nim": "2105903020005",
            "email": "arif.industri@utu.ac.id",
            "role": "student",
            "faculty": "Fakultas Teknik",
            "study_program": "Teknik Industri",
            "semester": 7,
            "bio": "Berpengalaman merancang sistem otomasi produksi, prototipe IoT, serta optimasi proses rantai pasok industri.",
            "skills": ["IoT Prototyping", "UI/UX Design", "System Modeling", "Manajemen Proyek", "CAD 3D"],
            "competition_interests": ["PKM", "GEMASTIK", "Hackathon"],
            "portfolio_links": {
                "github": "https://github.com/arifmaulana-ie",
                "linkedin": "https://linkedin.com/in/arifmaulana-utu",
                "website": ""
            },
            "projects": [
                {
                    "title": "Smart Dryer Kopi Tenaga Surya Berbasis IoT",
                    "role": "Hardware & System Designer",
                    "year": "2024",
                    "description": "Finalis PKM-KC dengan integrasi sensor suhu kelembapan otomatis.",
                    "link": ""
                }
            ],
            "open_to_team": 1,
            "avatar_color": "#1D4ED8"
        },
        {
            "name": "Riska Ramadhani",
            "nim": "2305905020006",
            "email": "riska.ilkom@mhs.utu.ac.id",
            "role": "student",
            "faculty": "Fakultas Ilmu Sosial dan Ilmu Politik",
            "study_program": "Ilmu Komunikasi",
            "semester": 5,
            "bio": "Kreator konten digital, video editor, dan komunikator publik yang terbiasa mengemas ide riset menjadi kampanye visual menarik.",
            "skills": ["Video Editing", "Public Speaking", "Content Strategy", "Copywriting", "UI/UX Design"],
            "competition_interests": ["LIDM", "KMI Expo", "Desain UI/UX"],
            "portfolio_links": {
                "github": "",
                "linkedin": "https://linkedin.com/in/riskaramadhani-utu",
                "website": "https://youtube.com/@riskacreative-utu"
            },
            "projects": [
                {
                    "title": "Film Pendek Edukasi Literasi Digital Pesisir",
                    "role": "Sutradara & Video Editor",
                    "year": "2025",
                    "description": "Karya seleksi internal LIDM kategori Video Digital Pendidikan.",
                    "link": ""
                }
            ],
            "open_to_team": 1,
            "avatar_color": "#0EA5E9"
        },
        {
            "name": "Naufal Azhari",
            "nim": "2205906010007",
            "email": "naufal.fkm@mhs.utu.ac.id",
            "role": "student",
            "faculty": "Fakultas Kesehatan Masyarakat",
            "study_program": "Ilmu Kesehatan Masyarakat",
            "semester": 6,
            "bio": "Fokus pada promosi kesehatan digital, analisis data epidemiologi, dan penulisan karya ilmiah intervensi stunting.",
            "skills": ["Penulis KTI", "Data Science", "Public Speaking", "Community Outreach", "Statistical Analysis"],
            "competition_interests": ["PKM", "LIDM", "Karya Tulis Ilmiah"],
            "portfolio_links": {
                "github": "",
                "linkedin": "https://linkedin.com/in/naufalazhari-fkm",
                "website": ""
            },
            "projects": [
                {
                    "title": "Kampanye Gizi Seimbang Berbasis Pangan Laut Lokal",
                    "role": "Inisiator & Penulis Utama",
                    "year": "2025",
                    "description": "Program pengabdian kolaboratif mahasiswa FKM di Kecamatan Johan Pahlawan.",
                    "link": ""
                }
            ],
            "open_to_team": 1,
            "avatar_color": "#0F172A"
        },
        {
            "name": "Jordan Shahadad",
            "nim": "2405903040042",
            "email": "jordan.ti@mhs.utu.ac.id",
            "role": "student",
            "faculty": "Fakultas Teknik",
            "study_program": "Teknologi Informasi",
            "semester": 5,
            "bio": "Web & UI/UX Engineer yang berfokus pada pengembangan platform digital UMKM berbasis produk pesisir.",
            "skills": ["Web Developer", "UI/UX Design", "React & Tailwind", "Digital Marketing"],
            "competition_interests": ["Desain UI/UX", "GEMASTIK", "Business Plan"],
            "portfolio_links": {"github": "https://github.com/jordanshahadad-utu"},
            "projects": [
                {
                    "title": "Mangrovise: Platform Digital Produk Olahan Mangrove UMKM Kuala Langsa",
                    "role": "Ketua Tim & Lead Designer",
                    "year": "2026",
                    "description": "Peraih Harapan 2 (The 5th Place) kategori Online Store Design pada 12th International UTU Awards 2026.",
                    "link": ""
                }
            ],
            "open_to_team": 1,
            "avatar_color": "#0284C7"
        },
        {
            "name": "Tiara Marjani",
            "nim": "2405903040097",
            "email": "tiara.ti@mhs.utu.ac.id",
            "role": "student",
            "faculty": "Fakultas Teknik",
            "study_program": "Teknologi Informasi",
            "semester": 5,
            "bio": "UI/UX Designer & Content Strategist yang antusias merancang pengalaman belanja online yang ramah UMKM.",
            "skills": ["UI/UX Design", "Content Strategy", "Copywriting", "Pitch Deck"],
            "competition_interests": ["Desain UI/UX", "KMI Expo"],
            "portfolio_links": {},
            "projects": [
                {
                    "title": "Mangrovise: Platform Digital Produk Olahan Mangrove UMKM Kuala Langsa",
                    "role": "Anggota 1 (UI/UX & Content Strategist)",
                    "year": "2026",
                    "description": "Peraih Harapan 2 (The 5th Place) kategori Online Store Design pada 12th International UTU Awards 2026.",
                    "link": ""
                }
            ],
            "open_to_team": 1,
            "avatar_color": "#0F766E"
        },
        {
            "name": "Diona Kesuma Putri",
            "nim": "2405903040023",
            "email": "diona.ti@mhs.utu.ac.id",
            "role": "student",
            "faculty": "Fakultas Teknik",
            "study_program": "Teknologi Informasi",
            "semester": 5,
            "bio": "Frontend & Digital Business Enthusiast dalam pengembangan e-commerce lokal berkelanjutan.",
            "skills": ["Web Developer", "Business Analyst", "UI/UX Design", "Public Speaking"],
            "competition_interests": ["Desain UI/UX", "Business Plan"],
            "portfolio_links": {},
            "projects": [
                {
                    "title": "Mangrovise: Platform Digital Produk Olahan Mangrove UMKM Kuala Langsa",
                    "role": "Anggota 2 (Frontend & Business Analyst)",
                    "year": "2026",
                    "description": "Peraih Harapan 2 (The 5th Place) kategori Online Store Design pada 12th International UTU Awards 2026.",
                    "link": ""
                }
            ],
            "open_to_team": 1,
            "avatar_color": "#1D4ED8"
        },
        {
            "name": "Admin Tim Prestasi dan Kemahasiswaan",
            "nim": "ADMIN-BAKM-UTU",
            "email": "admin@utu.ac.id",
            "password": "BiroUTU#2026",
            "role": "admin",
            "faculty": "Rektorat UTU",
            "study_program": "Tim Prestasi dan Kemahasiswaan UTU",
            "semester": 0,
            "bio": "Verifikator resmi informasi perlombaan mahasiswa, kurator prestasi, serta pengelola pelaporan SIMKATMAWA Universitas Teuku Umar.",
            "skills": ["Kurasi Lomba", "Verifikasi SIMKATMAWA", "Pembinaan Prestasi"],
            "competition_interests": [],
            "portfolio_links": {
                "website": "https://utu.ac.id"
            },
            "projects": [],
            "open_to_team": 0,
            "avatar_color": "#0F172A"
        }
    ]

    user_ids = {}
    for u in users_seed:
        cur.execute(
            """
            INSERT INTO users (
                name, nim, email, password_hash, role, faculty, study_program, semester,
                bio, skills, competition_interests, portfolio_links, projects,
                open_to_team, avatar_color, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                u["name"],
                u["nim"],
                u["email"],
                hash_password(u["password"]) if u.get("password") else pw_hash,
                u["role"],
                u["faculty"],
                u["study_program"],
                u["semester"],
                u["bio"],
                json.dumps(u["skills"]),
                json.dumps(u["competition_interests"]),
                json.dumps(u["portfolio_links"]),
                json.dumps(u["projects"]),
                u["open_to_team"],
                u["avatar_color"],
                now_iso,
            ),
        )
        user_ids[u["email"]] = cur.lastrowid

    competitions_seed = [
        {
            "title": "PKM 2026 (Program Kreativitas Mahasiswa) — Semua Skema",
            "organizer": "Belmawa Kemdiktisaintek RI",
            "category": "PKM",
            "level": "Nasional",
            "deadline": days_from_now(2),
            "registration_status": "Segera Tutup",
            "approval_status": "approved",
            "description": "Ajang bergengsi pendanaan proposal riset, karsa cipta, pengabdian masyarakat, dan kewirausahaan mahasiswa menuju PIMNAS. Seleksi internal UTU wajib mengunggah proposal akhir sebelum batas waktu.",
            "prize": "Dana Hibah Riset s.d. Rp 10.000.000 + Tiket PIMNAS + Sertifikat Nasional",
            "guide_url": "https://simbelmawa.kemdikbud.go.id",
            "main_theme": "Inovasi Mahasiswa Berdampak untuk Pembangunan Berkelanjutan",
            "sub_themes": "Riset Eksakta, Riset Sosial Humaniora, Karsa Cipta, Kewirausahaan, Pengabdian Masyarakat, Penerapan IPTEK",
            "participant_rules": "Mahasiswa aktif S1/D4 terdaftar di PDDikti; 1 tim terdiri dari 3–5 mahasiswa (lintas prodi/angkatan dianjurkan); didampingi 1 Dosen Pendamping ber-NIDN.",
            "registration_timeline": "Seleksi Internal UTU: s.d. H-2 Deadline • Unggah Simbelmawa: Minggu berikutnya • Pelaksanaan & Monev: Juli–Oktober 2026 • PIMNAS: November 2026",
            "location": "Daring (Simbelmawa) & Luring PIMNAS di Kampus Tuan Rumah",
            "registration_fee": "Gratis (Didanai Kemdiktisaintek & UTU)",
            "available_categories": "PKM-RE, PKM-RSH, PKM-K, PKM-PM, PKM-PI, PKM-KC, PKM-KI, PKM-VGK, PKM-GFT, PKM-AI",
            "event_mode": "Hybrid",
            "proposal_template_url": "/templates/template_proposal_pkm_utu.docx",
            "booklet_url": "/templates/panduan_administrasi_simkatmawa_utu.pdf",
            "submitted_by": user_ids["admin@utu.ac.id"]
        },
        {
            "title": "GEMASTIK XIX — Pagelaran Mahasiswa Nasional Bidang TIK",
            "organizer": "Puspresnas & Balai Pengembangan Talenta Indonesia",
            "category": "GEMASTIK",
            "level": "Nasional",
            "deadline": days_from_now(6),
            "registration_status": "Segera Tutup",
            "approval_status": "approved",
            "description": "Kompetisi TIK nasional mencakup divisi Pengembangan Perangkat Lunak, Desain Pengalaman Pengguna (UX), Kota Cerdas, Data Mining, dan Keamanan Siber.",
            "prize": "Medali Puspresnas + Sertifikat SIMKATMAWA + Pembinaan & Uang Apresiasi",
            "guide_url": "https://gemastik.kemdikbud.go.id",
            "main_theme": "Transformasi Digital Cerdas untuk Ketahanan dan Kemandirian Bangsa",
            "sub_themes": "Smart Disaster Management, Inclusive UX, Cyber Defense, Big Data & AI, Smart City",
            "participant_rules": "Mahasiswa aktif S1/Diploma UTU (maksimal 3 mahasiswa per tim dari perguruan tinggi yang sama); wajib menyertakan surat delegasi kampus.",
            "registration_timeline": "Pendaftaran Tim & Unggah Proposal: s.d. 6 Hari Lagi • Penyisihan Daring: Agustus 2026 • Final Luring: September 2026",
            "location": "Babak Penyisihan Online & Babak Final di Universitas Tuan Rumah",
            "registration_fee": "Gratis",
            "available_categories": "Pemrograman, Keamanan Siber, Penambangan Data, Desain Pengalaman Pengguna (UX), Animasi, Kota Cerdas, Karya Tulis Ilmiah TIK, Pengembangan Perangkat Lunak",
            "event_mode": "Hybrid",
            "proposal_template_url": "/templates/template_proposal_pkm_utu.docx",
            "booklet_url": "/templates/panduan_administrasi_simkatmawa_utu.pdf",
            "submitted_by": user_ids["farhan.ti@utu.ac.id"]
        },
        {
            "title": "Hackathon Nasional Blue Economy & Smart Maritime 2026",
            "organizer": "Kementerian Kelautan dan Perikanan RI",
            "category": "Hackathon",
            "level": "Nasional",
            "deadline": days_from_now(1),
            "registration_status": "Segera Tutup",
            "approval_status": "approved",
            "description": "Tantangan inovasi 48 jam membangun solusi digital sektor perikanan tangkap, budidaya pesisir cerdas, dan rantai pasok hasil laut berbasis AI & IoT.",
            "prize": "Total Hadiah Rp 75.000.000 + Inkubasi Startup Maritim + Sertifikat Nasional",
            "guide_url": "https://kkp.go.id/hackathon-blue-economy",
            "main_theme": "Ekonomi Biru Berkelanjutan Berbasis Teknologi Maritim Cerdas",
            "sub_themes": "Smart Aquaculture IoT, Traceability Hasil Laut, Mitigasi Bencana Pesisir, Pemetaan Sumber Daya Laut",
            "participant_rules": "Tim terdiri dari 2–4 mahasiswa aktif lintas jurusan (disarankan kombinasi Teknik/IT dan Kelautan/Perikanan); wajib membawa prototipe awal/wireframe.",
            "registration_timeline": "Batas Pendaftaran: Besok • Seleksi Proposal: 3 Hari pasca-tutup • Hackathon 48 Jam & Pitching: Akhir Bulan",
            "location": "Jakarta (Gedung Mina Bahari KKP) & Sesi Penyisihan Online",
            "registration_fee": "Gratis (Akomodasi Finalis Ditanggung Panitia)",
            "available_categories": "Smart Aquaculture & IoT, Digital Fisheries Supply Chain, Marine GIS & Climate Tech",
            "event_mode": "Hybrid",
            "proposal_template_url": "/templates/surat_pengantar_dekan_lomba.docx",
            "booklet_url": "/templates/panduan_administrasi_simkatmawa_utu.pdf",
            "submitted_by": user_ids["aisyah.kelautan@utu.ac.id"]
        },
        {
            "title": "KMI Expo XVII — Kewirausahaan Mahasiswa Indonesia",
            "organizer": "Direktorat Belmawa & Universitas Tuan Rumah",
            "category": "KMI Expo",
            "level": "Nasional",
            "deadline": days_from_now(14),
            "registration_status": "Dibuka",
            "approval_status": "approved",
            "description": "Pameran dan kompetisi produk bisnis mahasiswa unggulan kategori makanan-minuman, jasa, industri kreatif, budidaya, serta teknologi digital.",
            "prize": "Pendanaan P2MW s.d. Rp 20.000.000 + KMI Award",
            "guide_url": "https://kmiexpo.kemdikbud.go.id",
            "submitted_by": user_ids["putri.manajemen@utu.ac.id"]
        },
        {
            "title": "Satria Data 2026 — Statistika Ria dan Festival Sains Data",
            "organizer": "Puspresnas Kemdiktisaintek",
            "category": "Data Science",
            "level": "Nasional",
            "deadline": days_from_now(19),
            "registration_status": "Dibuka",
            "approval_status": "approved",
            "description": "Kompetisi nasional bidang statistika, Big Data Challenge, dan visualisasi data analitik untuk pemecahan isu strategis nasional.",
            "prize": "Piala Bergilir + Total Hadiah Rp 50.000.000",
            "guide_url": "https://pusatprestasinasional.kemdikbud.go.id",
            "submitted_by": user_ids["admin@utu.ac.id"]
        },
        {
            "title": "LIDM 2026 — Lomba Inovasi Digital Mahasiswa",
            "organizer": "Balai Pengembangan Talenta Indonesia (BPTI)",
            "category": "LIDM",
            "level": "Nasional",
            "deadline": days_from_now(5),
            "registration_status": "Segera Tutup",
            "approval_status": "approved",
            "description": "Kompetisi inovasi pembelajaran digital meliputi divisi Video Digital Pendidikan, Microteaching Digital, Inovasi Teknologi Digital Pendidikan, dan Poster Digital.",
            "prize": "Medali Nasional + Rekognisi SKS & SIMKATMAWA",
            "guide_url": "https://lidm.kemdikbud.go.id",
            "submitted_by": user_ids["riska.ilkom@mhs.utu.ac.id"]
        },
        {
            "title": "UTU Awards 2027 — Coming Soon",
            "organizer": "Universitas Teuku Umar (Agenda Tahunan UTU)",
            "category": "Business Plan",
            "level": "Belum Ditentukan",
            "deadline": "2027-09-15",
            "registration_status": "Coming Soon",
            "approval_status": "approved",
            "description": "Agenda tahunan Universitas Teuku Umar. Kategori lomba yang tersedia: Entrepreneurial Research (Riset Kewirausahaan), Business Plan (Perencanaan Bisnis), Innovative Agro-Marine-Based Products (Produk Inovatif Berbasis Agro & Kelautan), Online Store Design (Desain Toko Online), dan Startup Business (Bisnis Rintisan / Startup).",
            "prize": "Piala + Uang Pembinaan",
            "guide_url": "https://utuawards.utu.ac.id",
            "submitted_by": user_ids["admin@utu.ac.id"]
        },
        {
            "title": "12th International UTU Awards 2026",
            "organizer": "Universitas Teuku Umar (UTU)",
            "category": "Desain UI/UX",
            "level": "Internasional",
            "deadline": "2026-10-15",
            "registration_status": "Ditutup",
            "approval_status": "approved",
            "description": "Dari Universitas Teuku Umar (UTU) terdapat 9 tim yang berhasil lolos ke tahap final. Kategori lomba yang tersedia: Entrepreneurial Research (Riset Kewirausahaan), Business Plan (Perencanaan Bisnis), Innovative Agro-Marine-Based Products (Produk Inovatif Berbasis Agro & Kelautan), Online Store Design (Desain Toko Online), dan Startup Business (Bisnis Rintisan / Startup).",
            "prize": "Piala + Uang Pembinaan",
            "guide_url": "https://utuawards.utu.ac.id",
            "submitted_by": user_ids["admin@utu.ac.id"]
        },
        {
            "title": "Lomba KTI Nasional Agro & Marine Industry UTU 2026",
            "organizer": "Universitas Teuku Umar (LPPM & BEM UTU)",
            "category": "Karya Tulis Ilmiah",
            "level": "Nasional",
            "deadline": days_from_now(24),
            "registration_status": "Dibuka",
            "approval_status": "approved",
            "description": "Kompetisi Karya Tulis Ilmiah bertema penguatan hilirisasi komoditas agro-marine dan ketahanan pangan pesisir barat selatan Indonesia.",
            "prize": "Total Hadiah Rp 18.000.000 + Publikasi Jurnal Terindeks",
            "guide_url": "https://utu.ac.id/lkti-agromarine",
            "submitted_by": user_ids["rahmat.agribisnis@utu.ac.id"]
        },
        {
            "title": "ASEAN Youth Digital Summit — UI/UX Design Challenge",
            "organizer": "ASEAN Digital Talent Alliance",
            "category": "Desain UI/UX",
            "level": "Internasional",
            "deadline": days_from_now(31),
            "registration_status": "Dibuka",
            "approval_status": "approved",
            "description": "Kompetisi perancangan pengalaman pengguna aplikasi inklusif untuk ekonomi hijau dan adaptasi perubahan iklim di kawasan Asia Tenggara.",
            "prize": "USD 3,000 + Beasiswa Bootcamp Internasional",
            "guide_url": "https://aseanyouthdigital.org",
            "submitted_by": user_ids["admin@utu.ac.id"]
        },
        {
            "title": "Aceh Regional Business Plan & Startup Pitching 2026",
            "organizer": "HIPMI PT Aceh & Inkubator Bisnis Kampus",
            "category": "Business Plan",
            "level": "Regional",
            "deadline": days_from_now(10),
            "registration_status": "Dibuka",
            "approval_status": "approved",
            "description": "Kompetisi rencana bisnis tingkat Provinsi Aceh bagi wirausaha muda kampus dengan fokus hilirisasi produk lokal dan ekonomi kreatif.",
            "prize": "Total Modal Awal Rp 25.000.000 + Mentoring Bisnis",
            "guide_url": "https://acehstartup.id/pitching",
            "submitted_by": user_ids["putri.manajemen@utu.ac.id"]
        },
        {
            "title": "Kompetisi Inovasi Teknologi Tepat Guna Pesisir Barat-Selatan",
            "organizer": "Bappeda Aceh Barat & Forum Riset Mahasiswa",
            "category": "PKM",
            "level": "Regional",
            "deadline": days_from_now(16),
            "registration_status": "Dibuka",
            "approval_status": "pending",
            "description": "Pengajuan info lomba oleh mahasiswa: Kompetisi rancangan alat tepat guna untuk pengolahan hasil pertanian dan perikanan rakyat.",
            "prize": "Dana Prototyping Rp 12.000.000",
            "guide_url": "https://acehbaratkab.go.id/ttg2026",
            "submitted_by": user_ids["arif.industri@utu.ac.id"]
        },
        {
            "title": "Sumatra Data & AI Innovation Challenge 2026",
            "organizer": "Konsorsium Perguruan Tinggi Sumatra",
            "category": "Data Science",
            "level": "Regional",
            "deadline": days_from_now(21),
            "registration_status": "Dibuka",
            "approval_status": "pending",
            "description": "Pengajuan info lomba oleh mahasiswa: Lomba pemodelan AI untuk mitigasi bencana banjir dan ketahanan pangan pulau Sumatra.",
            "prize": "Total Hadiah Rp 15.000.000 + Sertifikat Regional",
            "guide_url": "https://sumatra-ai.org",
            "submitted_by": user_ids["aisyah.kelautan@utu.ac.id"]
        }
    ]

    comp_ids = {}
    for idx, c in enumerate(competitions_seed, start=1):
        cur.execute(
            """
            INSERT INTO competitions (
                title, organizer, category, level, deadline, registration_status,
                approval_status, description, prize, guide_url,
                main_theme, sub_themes, participant_rules, registration_timeline,
                location, registration_fee, available_categories, event_mode,
                proposal_template_url, booklet_url, submitted_by, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                c["title"],
                c["organizer"],
                c["category"],
                c["level"],
                c["deadline"],
                c["registration_status"],
                c["approval_status"],
                c["description"],
                c["prize"],
                c["guide_url"],
                c.get("main_theme", f"Inovasi & Prestasi Mahasiswa Bidang {c['category']}"),
                c.get("sub_themes", f"Pengembangan Karya {c['category']}, Teknologi Terapan, Dampak Sosial Ekonomi"),
                c.get("participant_rules", "Mahasiswa aktif S1/D4 terdaftar di PDDikti; tim terdiri dari 2–4 mahasiswa lintas prodi/fakultas dengan 1 Dosen Pendamping."),
                c.get("registration_timeline", f"Pendaftaran dibuka hingga {c['deadline']} • Penilaian Berkas & Babak Final menyusul sesuai jadwal penyelenggara."),
                c.get("location", "Daring / Kampus Penyelenggara"),
                c.get("registration_fee", "Gratis"),
                c.get("available_categories", c["category"]),
                c.get("event_mode", "Online" if c["level"] == "Internasional" else "Hybrid"),
                c.get("proposal_template_url", "/templates/template_proposal_pkm_utu.docx"),
                c.get("booklet_url", "/templates/panduan_administrasi_simkatmawa_utu.pdf"),
                c["submitted_by"],
                now_iso,
            ),
        )
        comp_ids[idx] = cur.lastrowid

    # Seed bookmarks for Farhan
    for cid in (comp_ids[1], comp_ids[2], comp_ids[3]):
        cur.execute(
            "INSERT INTO bookmarks (user_id, competition_id, created_at) VALUES (?, ?, ?)",
            (user_ids["farhan.ti@utu.ac.id"], cid, now_iso),
        )

    teams_seed = [
        {
            "competition_id": comp_ids[1],
            "leader_id": user_ids["rahmat.agribisnis@utu.ac.id"],
            "team_name": "AgriSense UTU",
            "title": "Dicari Developer Web & IoT untuk PKM-KC Sistem Irigasi Cerdas Padi Aceh Barat",
            "description": "Kami dari Prodi Agribisnis sudah menyusun latar belakang agronomi dan mitra kelompok tani di Meulaboh. Butuh rekan dari Teknik untuk merancang dasbor web dan integrasi sensor kelembapan tanah.",
            "max_members": 4,
            "needed_skills": ["Web Developer", "UI/UX Design", "IoT Prototyping", "Backend API"],
            "target_faculties": ["Fakultas Teknik", "Fakultas Pertanian"],
            "target_programs": ["Teknologi Informasi", "Teknik Industri", "Agroteknologi"],
            "competition_status": "Terdaftar Lomba",
            "achievement_title": "Proposal Lolos Review Internal Fakultas Pertanian UTU",
            "advisor_name": "Dr. Ir. Zulfikar, M.P.",
            "certificate_url": "",
            "members": [
                (user_ids["rahmat.agribisnis@utu.ac.id"], "Ketua Tim & Riset Agro"),
                (user_ids["arif.industri@utu.ac.id"], "Perancang Prototipe IoT")
            ],
            "applications": []
        },
        {
            "competition_id": comp_ids[3],
            "leader_id": user_ids["aisyah.kelautan@utu.ac.id"],
            "team_name": "BlueMarine Nexus",
            "title": "Rekrutmen Lintas Prodi: Platform Pemetaan Zona Tangkap Ikan Berkelanjutan",
            "description": "Tim Ilmu Kelautan membutuhkan talenta Web Developer, UI/UX Designer, dan Business Analyst untuk membangun prototipe aplikasi nelayan cerdas dalam waktu 48 jam Hackathon KKP.",
            "max_members": 4,
            "needed_skills": ["Web Developer", "UI/UX Design", "React & Tailwind", "Business Analyst"],
            "target_faculties": ["Fakultas Teknik", "Fakultas Ekonomi", "Fakultas Perikanan dan Ilmu Kelautan"],
            "target_programs": ["Teknologi Informasi", "Manajemen", "Ilmu Kelautan"],
            "competition_status": "Proses Seleksi",
            "achievement_title": "",
            "advisor_name": "Cut Nanda Sari, S.Pi., M.Si.",
            "mentor_nidn": "0012049001",
            "achievement_level": "Nasional",
            "event_organizer": "Kementerian Kelautan dan Perikanan (KKP) RI",
            "event_start_date": "2026-11-10",
            "event_end_date": "2026-11-12",
            "certificate_url": "",
            "assignment_letter_url": "",
            "documentation_photo_url": "",
            "simkatmawa_status": "pending_verification",
            "biro_notes": "",
            "members": [
                (user_ids["aisyah.kelautan@utu.ac.id"], "Ketua Tim & Data Oseanografi")
            ],
            "applications": []
        },
        {
            "competition_id": comp_ids[2],
            "leader_id": user_ids["farhan.ti@utu.ac.id"],
            "team_name": "Meulaboh Tech Innovators",
            "title": "GEMASTIK Divisi UX & Software: Aplikasi Tanggap Bencana Pesisir Cerdas",
            "description": "Tim Teknologi Informasi sedang membangun aplikasi peringatan dini banjir rob dan jalur evakuasi. Kami membuka rekrutmen untuk peran Business Analyst, Video Demo Pitching, dan Copywriting.",
            "max_members": 3,
            "needed_skills": ["Business Analyst", "Video Editing", "Public Speaking", "UI/UX Design"],
            "target_faculties": ["Fakultas Ekonomi", "Fakultas Ilmu Sosial dan Ilmu Politik", "Fakultas Teknik"],
            "target_programs": ["Manajemen", "Ilmu Komunikasi", "Teknik Industri"],
            "competition_status": "Lolos Finalis",
            "achievement_title": "Finalis Seleksi Regional & Delegasi Resmi UTU GEMASTIK",
            "advisor_name": "Akhyar, S.Kom., M.Cs.",
            "mentor_nidn": "0014088902",
            "achievement_level": "Nasional",
            "event_organizer": "Balai Pengembangan Talenta Indonesia (BPTI) Kemendikbudristek",
            "event_start_date": "2026-09-14",
            "event_end_date": "2026-09-17",
            "certificate_url": "https://utu.ac.id/sertifikat/delegasi-gemastik-meulaboh-tech",
            "assignment_letter_url": "https://utu.ac.id/surat-tugas/gemastik-2026-meulaboh-tech.pdf",
            "documentation_photo_url": "https://utu.ac.id/dokumentasi/gemastik-2026-delegasi.jpg",
            "simkatmawa_status": "pending_verification",
            "biro_notes": "",
            "members": [
                (user_ids["farhan.ti@utu.ac.id"], "Ketua Tim & Lead Developer")
            ],
            "applications": [
                (user_ids["putri.manajemen@utu.ac.id"], "Business & Pitch Strategist", "Halo Natasha! Saya dari Prodi Manajemen FE UTU dan siap bantu menyusun model dampak bisnis serta presentasi pitch deck untuk GEMASTIK."),
                (user_ids["riska.ilkom@mhs.utu.ac.id"], "Video Demo & UX Storytelling", "Hai tim, saya dari Ilmu Komunikasi FISIP. Terbiasa edit video demo produk dan menyusun narasi skenario pengguna yang persuasif.")
            ]
        },
        {
            "competition_id": comp_ids[4],
            "leader_id": user_ids["putri.manajemen@utu.ac.id"],
            "team_name": "Pesisir BioPack Venture",
            "title": "KMI Expo: Inovasi Kemasan Ramah Lingkungan Berbasis Limbah Cangkang Sawit & Rumput Laut",
            "description": "Usaha rintisan mahasiswa lintas fakultas yang mengolah limbah agro-maritim Aceh Barat. Membutuhkan anggota untuk penguatan web katalog, riset bahan KTI, serta konten video promosi.",
            "max_members": 4,
            "needed_skills": ["Web Developer", "Video Editing", "Penulis KTI", "Content Strategy"],
            "target_faculties": ["Fakultas Teknik", "Fakultas Pertanian", "Fakultas Ilmu Sosial dan Ilmu Politik"],
            "target_programs": ["Teknologi Informasi", "Agroteknologi", "Ilmu Komunikasi"],
            "competition_status": "Meraih Prestasi",
            "achievement_title": "Juara 1 & Best Prototype Expo P2MW Aceh 2026",
            "advisor_name": "Dr. Maulidar, S.E., M.M.",
            "mentor_nidn": "0021058304",
            "achievement_level": "Provinsi",
            "event_organizer": "LLDIKTI Wilayah XIII Aceh & Dinas Koperasi UKM",
            "event_start_date": "2026-08-20",
            "event_end_date": "2026-08-22",
            "certificate_url": "https://utu.ac.id/sertifikat/kmi-biopack-2026",
            "assignment_letter_url": "https://utu.ac.id/surat-tugas/kmi-biopack-2026.pdf",
            "documentation_photo_url": "https://utu.ac.id/dokumentasi/kmi-biopack-award.jpg",
            "simkatmawa_status": "verified",
            "biro_notes": "Seluruh 3 berkas bukti SIMKATMAWA lengkap dan tervalidasi.",
            "members": [
                (user_ids["putri.manajemen@utu.ac.id"], "CEO & Business Model"),
                (user_ids["rahmat.agribisnis@utu.ac.id"], "Rantai Pasok Bahan Baku")
            ],
            "applications": []
        },
        {
            "competition_id": comp_ids[6],
            "leader_id": user_ids["naufal.fkm@mhs.utu.ac.id"],
            "team_name": "NutriCoast Digital UTU",
            "title": "LIDM Video & Inovasi Digital: Edukasi Pencegahan Stunting Berbasis Pangan Laut Lokal",
            "description": "Tim FKM mencari kolaborator dari Ilmu Komunikasi & Teknologi Informasi untuk memproduksi media pembelajaran interaktif serta animasi edukasi gizi keluarga pesisir.",
            "max_members": 4,
            "needed_skills": ["Video Editing", "UI/UX Design", "Web Developer", "Public Speaking"],
            "target_faculties": ["Fakultas Ilmu Sosial dan Ilmu Politik", "Fakultas Teknik", "Fakultas Kesehatan Masyarakat"],
            "target_programs": ["Ilmu Komunikasi", "Teknologi Informasi", "Gizi"],
            "competition_status": "Terdaftar Lomba",
            "achievement_title": "",
            "advisor_name": "Ns. Fitriani, S.Kep., M.Kes.",
            "mentor_nidn": "0019078705",
            "achievement_level": "Nasional",
            "event_organizer": "Balai Pengembangan Talenta Indonesia (BPTI)",
            "event_start_date": "2026-10-05",
            "event_end_date": "2026-10-08",
            "certificate_url": "",
            "assignment_letter_url": "https://utu.ac.id/surat-tugas/lidm-nutricoast-2026.pdf",
            "documentation_photo_url": "",
            "simkatmawa_status": "pending_verification",
            "biro_notes": "",
            "members": [
                (user_ids["naufal.fkm@mhs.utu.ac.id"], "Ketua Tim & Materi Gizi"),
                (user_ids["riska.ilkom@mhs.utu.ac.id"], "Sutradara & Editor Video")
            ],
            "applications": []
        },
        {
            "competition_id": comp_ids[8],
            "leader_id": user_ids["jordan.ti@mhs.utu.ac.id"],
            "team_name": "Mangrovise UTU",
            "title": "Mangrovise: Platform Digital sebagai Sarana Promosi dan Penjualan Produk Olahan Mangrove UMKM Kuala Langsa",
            "description": "Karya pemenang kategori Online Store Design pada ajang 12th International UTU Awards 2026.",
            "max_members": 3,
            "needed_skills": ["UI/UX Design", "Web Developer", "Digital Marketing"],
            "target_faculties": ["Fakultas Teknik"],
            "target_programs": ["Teknologi Informasi"],
            "competition_status": "Meraih Prestasi",
            "achievement_title": "Harapan 2 (The 5th Place) — Online Store Design (12th International UTU Awards 2026)",
            "advisor_name": "Rivansyah Suhendra, S.Kom., M.T.",
            "mentor_nidn": "0018099103",
            "achievement_level": "Internasional",
            "event_organizer": "Universitas Teuku Umar (12th International UTU Awards)",
            "event_start_date": "2026-10-10",
            "event_end_date": "2026-10-12",
            "certificate_url": "https://utuawards.utu.ac.id/sertifikat/2026/mangrovise-5th-place",
            "assignment_letter_url": "https://utuawards.utu.ac.id/surat-tugas/mangrovise-2026.pdf",
            "documentation_photo_url": "https://utuawards.utu.ac.id/dokumentasi/mangrovise-podium.jpg",
            "simkatmawa_status": "verified",
            "biro_notes": "Tervalidasi siap lapor ke portal SIMKATMAWA Dikti.",
            "members": [
                (user_ids["jordan.ti@mhs.utu.ac.id"], "Ketua Tim"),
                (user_ids["tiara.ti@mhs.utu.ac.id"], "Anggota 1"),
                (user_ids["diona.ti@mhs.utu.ac.id"], "Anggota 2")
            ],
            "applications": []
        }
    ]

    team_ids = {}
    for idx, t in enumerate(teams_seed, start=1):
        cur.execute(
            """
            INSERT INTO teams (
                competition_id, leader_id, team_name, title, description, max_members,
                needed_skills, target_faculties, target_programs, status,
                competition_status, achievement_title, advisor_name, certificate_url,
                achievement_level, event_organizer, event_start_date, event_end_date,
                mentor_nidn, assignment_letter_url, documentation_photo_url,
                simkatmawa_status, biro_notes, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                t["competition_id"],
                t["leader_id"],
                t["team_name"],
                t["title"],
                t["description"],
                t["max_members"],
                json.dumps(t["needed_skills"]),
                json.dumps(t["target_faculties"]),
                json.dumps(t["target_programs"]),
                t["competition_status"],
                t["achievement_title"],
                t["advisor_name"],
                t["certificate_url"],
                t.get("achievement_level", ""),
                t.get("event_organizer", ""),
                t.get("event_start_date", ""),
                t.get("event_end_date", ""),
                t.get("mentor_nidn", ""),
                t.get("assignment_letter_url", ""),
                t.get("documentation_photo_url", ""),
                t.get("simkatmawa_status", "pending_verification"),
                t.get("biro_notes", ""),
                now_iso,
            ),
        )
        team_id = cur.lastrowid
        team_ids[t["team_name"]] = team_id

        for member_uid, member_role in t["members"]:
            cur.execute(
                """
                INSERT INTO team_members (team_id, user_id, role_in_team, joined_at)
                VALUES (?, ?, ?, ?)
                """,
                (team_id, member_uid, member_role, now_iso),
            )

        for app_uid, proposed_role, msg in t["applications"]:
            cur.execute(
                """
                INSERT INTO team_applications (team_id, applicant_id, proposed_role, message, status, created_at)
                VALUES (?, ?, ?, ?, 'pending', ?)
                """,
                (team_id, app_uid, proposed_role, msg, now_iso),
            )

    # Seed 2 direct invitations (cross-prodi)
    invitations_seed = [
        (
            team_ids["BlueMarine Nexus"],
            user_ids["aisyah.kelautan@utu.ac.id"],
            user_ids["farhan.ti@utu.ac.id"],
            "Halo Natasha! Profil Web Developer & UI/UX kamu cocok 94% dengan tim BlueMarine Nexus untuk Hackathon KKP. Yuk kolaborasi FPIK x FT!",
            "pending",
            mins_ago(40),
        ),
        (
            team_ids["AgriSense UTU"],
            user_ids["rahmat.agribisnis@utu.ac.id"],
            user_ids["putri.manajemen@utu.ac.id"],
            "Hai Putri, tim AgriSense UTU membutuhkan Business Analyst untuk menghitung kelayakan ekonomi alat irigasi cerdas PKM-KC kami. Tertarik gabung?",
            "pending",
            mins_ago(25),
        ),
    ]
    for inv in invitations_seed:
        cur.execute(
            """
            INSERT INTO team_invitations (team_id, inviter_id, invitee_id, message, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            inv,
        )

    # Seed Student Connections (LinkedIn-style Mutual & Pending Requests)
    connections_seed = [
        (
            user_ids["farhan.ti@utu.ac.id"],
            user_ids["rahmat.agribisnis@utu.ac.id"],
            "accepted",
            "Salam kenal Rahmat! Senang bisa terhubung untuk kolaborasi proyek teknologi pertanian UTU.",
            mins_ago(240),
            mins_ago(200),
        ),
        (
            user_ids["aisyah.kelautan@utu.ac.id"],
            user_ids["farhan.ti@utu.ac.id"],
            "accepted",
            "Halo Natasha, mari saling terhubung untuk peluang lomba Hackathon & GIS kelautan!",
            mins_ago(180),
            mins_ago(160),
        ),
        (
            user_ids["putri.manajemen@utu.ac.id"],
            user_ids["riska.ilkom@mhs.utu.ac.id"],
            "accepted",
            "Halo Riska, portofolio video kreatifmu keren sekali. Mari terhubung!",
            mins_ago(150),
            mins_ago(140),
        ),
        (
            user_ids["rahmat.agribisnis@utu.ac.id"],
            user_ids["aisyah.kelautan@utu.ac.id"],
            "accepted",
            "Mari saling terhubung lintas fakultas Pertanian & FPIK!",
            mins_ago(120),
            mins_ago(110),
        ),
        (
            user_ids["arif.industri@utu.ac.id"],
            user_ids["farhan.ti@utu.ac.id"],
            "pending",
            "Halo Natasha, saya Arif dari Teknik Industri. Tertarik mutualan & diskusi integrasi hardware IoT dengan aplikasi webmu!",
            mins_ago(30),
            None,
        ),
        (
            user_ids["naufal.fkm@mhs.utu.ac.id"],
            user_ids["farhan.ti@utu.ac.id"],
            "pending",
            "Assalamualaikum Natasha, boleh terhubung? Tim FKM kami sedang mencari partner web developer untuk lomba edukasi gizi.",
            mins_ago(15),
            None,
        ),
    ]
    for req_id, rec_id, st_val, note_val, cr_at, up_at in connections_seed:
        cur.execute(
            """
            INSERT INTO student_connections (requester_id, recipient_id, status, note, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (req_id, rec_id, st_val, note_val, cr_at, up_at),
        )

    # Seed Direct Messages (DM)
    dm_seed = [
        (
            user_ids["putri.manajemen@utu.ac.id"],
            user_ids["farhan.ti@utu.ac.id"],
            "Assalamualaikum Natasha, saya sudah lihat lowongan tim Meulaboh Tech Innovators untuk GEMASTIK. Boleh diskusi soal pembagian slide pitch deck bisnisnya?",
            1,
            mins_ago(55),
        ),
        (
            user_ids["farhan.ti@utu.ac.id"],
            user_ids["putri.manajemen@utu.ac.id"],
            "Waalaikumsalam Putri! Tentu boleh, kami butuh analisis dampak ekonomi untuk warga pesisir Meulaboh. Nanti sore saya review lamaran kamu ya.",
            1,
            mins_ago(48),
        ),
        (
            user_ids["aisyah.kelautan@utu.ac.id"],
            user_ids["farhan.ti@utu.ac.id"],
            "Halo Natasha, deadline Hackathon Blue Economy tinggal 1 hari lagi! Kalau sempat cek undangan tim BlueMarine Nexus ya, API peta pesisirnya sudah saya siapkan.",
            0,
            mins_ago(12),
        ),
        (
            user_ids["rahmat.agribisnis@utu.ac.id"],
            user_ids["arif.industri@utu.ac.id"],
            "Arif, skema rangkaian sensor kelembapan tanah untuk PKM-KC sudah siap diunggah ke proposal?",
            1,
            mins_ago(30),
        ),
        (
            user_ids["arif.industri@utu.ac.id"],
            user_ids["rahmat.agribisnis@utu.ac.id"],
            "Sudah beres Mat! Tinggal kita finalisasi anggaran komponen dan jadwal bimbingan sama Pak Zulfikar.",
            1,
            mins_ago(18),
        ),
    ]
    for sender_id, receiver_id, msg, is_read, created_at in dm_seed:
        cur.execute(
            """
            INSERT INTO direct_messages (sender_id, receiver_id, message, is_read, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (sender_id, receiver_id, msg, is_read, created_at),
        )

    # Seed Team Discussions (Group Chat per Team)
    team_msg_seed = [
        (
            team_ids["Meulaboh Tech Innovators"],
            user_ids["farhan.ti@utu.ac.id"],
            "Halo rekan-rekan kandidat Meulaboh Tech Innovators! Fokus utama kita minggu ini adalah menyelesaikan prototipe UI peringatan dini banjir rob sebelum penutupan GEMASTIK.",
            "Draft Wireframe GEMASTIK v2",
            mins_ago(60),
        ),
        (
            team_ids["AgriSense UTU"],
            user_ids["rahmat.agribisnis@utu.ac.id"],
            "Selamat datang di ruang koordinasi AgriSense UTU! Tolong cek kembali Bab 2 tinjauan pustaka dan RAB alat irigasi sebelum batas unggah PKM 2 hari lagi.",
            "Proposal_PKM_KC_AgriSense_v3.pdf",
            mins_ago(45),
        ),
        (
            team_ids["AgriSense UTU"],
            user_ids["arif.industri@utu.ac.id"],
            "Siap ketua! Diagram blok mikrokontroler ESP32 dan pompa otomatis sudah saya rapikan. Tinggal tunggu rekan TI masuk untuk dasbor webnya.",
            "Diagram_IoT_Irigasi.png",
            mins_ago(32),
        ),
        (
            team_ids["Pesisir BioPack Venture"],
            user_ids["putri.manajemen@utu.ac.id"],
            "Alhamdulillah sertifikat dan capaian P2MW sudah terbit! Mohon lengkapi dokumentasi uji ketahanan kemasan cangkang sawit untuk laporan SIMKATMAWA.",
            "Sertifikat_P2MW_BioPack.pdf",
            mins_ago(20),
        ),
        (
            team_ids["NutriCoast Digital UTU"],
            user_ids["naufal.fkm@mhs.utu.ac.id"],
            "Riska, naskah edukasi gizi pangan laut lokal untuk video LIDM sudah saya perbarui dengan data prevalensi Aceh Barat terbaru.",
            "Naskah_LIDM_NutriCoast.docx",
            mins_ago(15),
        ),
        (
            team_ids["NutriCoast Digital UTU"],
            user_ids["riska.ilkom@mhs.utu.ac.id"],
            "Sip Naufal! Sore ini saya mulai storyboard animasi 2D dan perekaman voice-over di lab Ilmu Komunikasi.",
            "",
            mins_ago(8),
        ),
    ]
    for tid, sid, msg, att, created_at in team_msg_seed:
        cur.execute(
            """
            INSERT INTO team_messages (team_id, sender_id, message, attachment_label, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (tid, sid, msg, att, created_at),
        )

    # Mark teams with achievements or complete rosters as finalized
    cur.execute(
        "UPDATE teams SET is_finalized = 1 WHERE id IN (?, ?)",
        (team_ids["Meulaboh Tech Innovators"], team_ids["AgriSense UTU"]),
    )
    # Mark teams that already won ("Meraih Prestasi") as closed & finalized
    cur.execute(
        "UPDATE teams SET is_finalized = 1, status = 'closed' WHERE id IN (?, ?)",
        (team_ids["Pesisir BioPack Venture"], team_ids["Mangrovise UTU"]),
    )

    # Seed Document Templates
    templates_seed = [
        (
            "Format Template Standar Proposal PKM UTU",
            "Template Proposal",
            "Format kerangka proposal resmi Program Kreativitas Mahasiswa (skema PKM-RE, PKM-KC, PKM-K, PKM-PM) lengkap dengan pedoman lembar pengesahan internal UTU.",
            "DOCX",
            "/templates/template_proposal_pkm_utu.docx",
            now_iso,
        ),
        (
            "Format Surat Pengantar Delegasi Lomba Tingkat Fakultas",
            "Surat Pengantar",
            "Draft surat permohonan pengantar dan rekomendasi Dekan / Wakil Dekan Kemahasiswaan untuk pendaftaran kompetisi tingkat regional dan nasional.",
            "DOCX",
            "/templates/surat_pengantar_dekan_lomba.docx",
            now_iso,
        ),
        (
            "Lembar Pengesahan Dosen Pembimbing Lomba Mahasiswa",
            "Lembar Pengesahan",
            "Format standar persetujuan dan pengesahan karya/proposal oleh Dosen Pembimbing untuk arsip administrasi kemahasiswaan UTU.",
            "DOCX",
            "/templates/lembar_pengesahan_pembimbing.docx",
            now_iso,
        ),
        (
            "Pedoman Pelaporan Prestasi & Rekognisi SIMKATMAWA UTU",
            "Panduan Lomba",
            "Buku panduan syarat klaim prestasi mandiri, bukti sertifikat juara, serta alur konversi SKS mata kuliah kegiatan kompetisi mahasiswa.",
            "PDF",
            "/templates/panduan_administrasi_simkatmawa_utu.pdf",
            now_iso,
        ),
    ]
    for title, cat, desc, fmt, durl, u_at in templates_seed:
        cur.execute(
            """
            INSERT INTO document_templates (title, category, description, file_format, download_url, updated_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (title, cat, desc, fmt, durl, u_at),
        )

    _ensure_extended_competitions(cur, user_ids["admin@utu.ac.id"], now_iso)
    _ensure_skpi_seed(cur, now_iso)
