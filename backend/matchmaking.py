from datetime import datetime
from typing import Any, Dict, List


def _normalize(text: str) -> str:
    return (text or "").strip().lower()


def _skills_match(needed: str, candidate_skills: List[str]) -> bool:
    n = _normalize(needed)
    for skill in candidate_skills:
        s = _normalize(skill)
        if not s or not n:
            continue
        if n == s or n in s or s in n:
            return True
    return False


def compute_match_score(
    student: Dict[str, Any],
    team: Dict[str, Any],
    existing_member_programs: List[str],
    existing_member_faculties: List[str],
) -> Dict[str, Any]:
    """
    Hitung skor kecocokan (0-100%) antara kandidat mahasiswa dan lowongan tim lintas prodi.
    Komponen bobot:
      - 60%: Kecocokan keahlian (needed_skills vs student.skills)
      - 15%: Kecocokan minat kategori lomba dengan kategori lomba tim
      - 15%: Kesesuaian target fakultas / program studi
      - 10%: Bonus kolaborasi lintas program studi / lintas fakultas (SIMKATMAWA synergy)
    """
    needed_skills: List[str] = team.get("needed_skills") or []
    student_skills: List[str] = student.get("skills") or []
    matched_skills = [ns for ns in needed_skills if _skills_match(ns, student_skills)]

    if needed_skills:
        skill_score = (len(matched_skills) / len(needed_skills)) * 60.0
    else:
        skill_score = 35.0

    comp_category = _normalize(team.get("competition_category", ""))
    student_interests = [_normalize(x) for x in (student.get("competition_interests") or [])]
    interest_match = any(
        comp_category and (comp_category in i or i in comp_category)
        for i in student_interests
    )
    interest_score = 15.0 if interest_match else 4.0

    target_faculties = [_normalize(x) for x in (team.get("target_faculties") or [])]
    target_programs = [_normalize(x) for x in (team.get("target_programs") or [])]
    s_fac = _normalize(student.get("faculty", ""))
    s_prog = _normalize(student.get("study_program", ""))

    if s_prog and s_prog in target_programs:
        target_score = 15.0
        target_hit = "Prodi sesuai target rekrutmen"
    elif s_fac and s_fac in target_faculties:
        target_score = 12.0
        target_hit = "Fakultas sesuai target rekrutmen"
    elif not target_faculties and not target_programs:
        target_score = 12.0
        target_hit = "Terbuka untuk seluruh prodi UTU"
    else:
        target_score = 4.0
        target_hit = ""

    existing_progs_norm = {_normalize(p) for p in existing_member_programs if p}
    existing_facs_norm = {_normalize(f) for f in existing_member_faculties if f}
    is_cross_prodi = bool(s_prog and s_prog not in existing_progs_norm)
    is_cross_faculty = bool(s_fac and s_fac not in existing_facs_norm)

    if is_cross_faculty:
        synergy_score = 10.0
    elif is_cross_prodi:
        synergy_score = 8.0
    else:
        synergy_score = 2.0

    total = round(min(99.0, max(15.0, skill_score + interest_score + target_score + synergy_score)))

    reasons: List[str] = []
    if matched_skills:
        reasons.append(f"{len(matched_skills)}/{len(needed_skills)} keahlian cocok ({', '.join(matched_skills[:3])})")
    if interest_match:
        reasons.append(f"Minat sejalan ({team.get('competition_category')})")
    if target_hit:
        reasons.append(target_hit)
    if is_cross_faculty:
        reasons.append("Sinergi lintas fakultas UTU")
    elif is_cross_prodi:
        reasons.append("Sinergi lintas program studi")

    return {
        "match_score": int(total),
        "matched_skills": matched_skills,
        "is_cross_prodi": is_cross_prodi,
        "is_cross_faculty": is_cross_faculty,
        "reasons": reasons,
    }


def compute_deadline_meta(deadline_str: str) -> Dict[str, Any]:
    try:
        target = datetime.strptime(deadline_str[:10], "%Y-%m-%d").date()
    except ValueError:
        return {"days_left": 0, "urgency": "closed", "label": "Tanggal tidak valid"}

    today = datetime.now().date()
    days_left = (target - today).days

    if days_left < 0:
        return {"days_left": days_left, "urgency": "closed", "label": "Sudah Tutup"}
    if days_left == 0:
        return {"days_left": 0, "urgency": "critical", "label": "Tutup Hari Ini!"}
    if days_left < 3:
        return {"days_left": days_left, "urgency": "critical", "label": f"{days_left} Hari Lagi"}
    if days_left <= 7:
        return {"days_left": days_left, "urgency": "warning", "label": f"{days_left} Hari Lagi"}
    return {"days_left": days_left, "urgency": "safe", "label": f"{days_left} Hari Lagi"}
