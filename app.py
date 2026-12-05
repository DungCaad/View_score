import base64
import hmac
import json
import os
import re
import secrets
from datetime import date, datetime

import requests
from flask import Flask, jsonify, render_template, request, session
from google.auth.transport.requests import Request as GoogleRequest
from google.oauth2 import service_account


app = Flask(__name__)
app.secret_key = os.environ.get("FLASK_SECRET_KEY", "") or secrets.token_hex(32)
app.config.update(
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
    SESSION_COOKIE_SECURE=os.environ.get("COOKIE_SECURE", "false").lower() == "true",
    MAX_CONTENT_LENGTH=16 * 1024,
)

SPREADSHEET_ID = os.environ.get("GOOGLE_SPREADSHEET_ID", "1OoACRNG-sYOVBUNUHMaIMGNZKyV2HW7yI8t3AJNlkNo")
SHEET_SCOPE = ["https://www.googleapis.com/auth/spreadsheets"]
MODULES = ["CE (%)", "OE (%)", "W (%)", "PP (%)", "EX (%)"]
HEADERS = [
    "STT", "CCCD", "SBD", "Họ và đệm", "Tên", "Giới tính", "Ngày sinh",
    *MODULES, "Kết quả", "Số module trượt",
]
EXAM_PATTERN = re.compile(r"^KiThiICDL_(\d{1,2})_(\d{1,2})_(\d{4})$")


def _credentials():
    encoded = os.environ.get("GOOGLE_SERVICE_ACCOUNT_JSON_B64")
    path = os.environ.get("GOOGLE_SERVICE_ACCOUNT_FILE")
    if encoded:
        info = json.loads(base64.b64decode(encoded).decode("utf-8"))
        return service_account.Credentials.from_service_account_info(info, scopes=SHEET_SCOPE)
    if path:
        return service_account.Credentials.from_service_account_file(path, scopes=SHEET_SCOPE)
    raise RuntimeError("Chưa cấu hình thông tin Google Service Account.")


def _api(method, path, payload=None, params=None):
    credentials = _credentials()
    credentials.refresh(GoogleRequest())
    response = requests.request(
        method,
        f"https://sheets.googleapis.com/v4/spreadsheets/{SPREADSHEET_ID}{path}",
        headers={"Authorization": f"Bearer {credentials.token}"},
        json=payload,
        params=params,
        timeout=20,
    )
    if not response.ok:
        app.logger.error("Google Sheets API returned HTTP %s", response.status_code)
        raise RuntimeError("Không thể kết nối bảng điểm. Vui lòng thử lại sau.")
    return response.json() if response.content else {}


def _exam_sheets():
    data = _api("GET", "", params={"fields": "sheets(properties(sheetId,title,index))"})
    sheets = data.get("sheets", [])
    named = []
    other = []
    for sheet in sheets:
        props = sheet.get("properties", {})
        title = props.get("title", "")
        match = EXAM_PATTERN.fullmatch(title)
        if match:
            try:
                exam_date = date(int(match.group(3)), int(match.group(2)), int(match.group(1)))
            except ValueError:
                continue
            named.append((exam_date, title, props.get("sheetId")))
        elif title.lower() == "sheet1":
            other.append((date.min, title, props.get("sheetId")))
    named.sort(key=lambda item: item[0])
    # Sheet1 is the pre-existing round in the supplied workbook; keep it first.
    return other[:1] + named


def _values(title):
    escaped = title.replace("'", "''")
    data = _api("GET", f"/values/'{escaped}'!A1:N", params={"valueRenderOption": "FORMATTED_VALUE"})
    return data.get("values", [])


def _normal_id(value):
    return re.sub(r"\s+", "", str(value or "")).strip()


def _percent(value):
    raw = str(value or "").strip().replace(",", ".")
    try:
        number = float(raw.rstrip("%"))
        if raw.endswith("%"):
            return number
        return number * 100 if 0 <= number <= 1 else number
    except ValueError:
        return None


def _exam_label(title, index):
    match = EXAM_PATTERN.fullmatch(title)
    if match:
        return f"Đợt {index}: {int(match.group(1)):02d}/{int(match.group(2)):02d}/{match.group(3)}"
    return f"Đợt {index}"


def _find_results(cccd, sbd):
    exams = []
    passed_modules = set()
    for index, (_, title, _) in enumerate(_exam_sheets(), start=1):
        rows = _values(title)
        if not rows:
            continue
        headers = [str(value).strip() for value in rows[0]]
        positions = {name: headers.index(name) for name in HEADERS if name in headers}
        cccd_index, sbd_index = positions.get("CCCD"), positions.get("SBD")
        if cccd_index is None or sbd_index is None:
            continue
        for row in rows[1:]:
            if cccd_index >= len(row) or sbd_index >= len(row):
                continue
            if _normal_id(row[cccd_index]) != cccd or not hmac.compare_digest(_normal_id(row[sbd_index]), sbd):
                continue
            modules = []
            red_count = 0
            for module in MODULES:
                col = positions.get(module)
                raw = row[col] if col is not None and col < len(row) else ""
                score = _percent(raw)
                passed = module in passed_modules or (score is not None and score > 75)
                if passed:
                    passed_modules.add(module)
                elif raw:
                    red_count += 1
                modules.append({"name": module.split()[0], "score": raw, "passed": passed})
            exams.append({
                "label": _exam_label(title, index),
                "modules": modules,
                "failedModules": red_count,
                "result": "Pass" if len(passed_modules) == len(MODULES) else "Fail",
            })
            break
    return exams


@app.get("/")
def home():
    return render_template("index.html")


@app.get("/admin")
def admin():
    return render_template("admin.html")


@app.get("/api/captcha")
def captcha():
    left, right = secrets.randbelow(8) + 2, secrets.randbelow(8) + 2
    session["captcha_answer"] = str(left + right)
    session["csrf_token"] = secrets.token_urlsafe(24)
    return jsonify({"question": f"{left} + {right} = ?", "csrfToken": session["csrf_token"]})


def _valid_captcha(answer):
    expected = session.pop("captcha_answer", None)
    return bool(expected and hmac.compare_digest(expected, str(answer or "").strip()))


def _csrf_ok():
    return bool(session.get("csrf_token") and hmac.compare_digest(
        session["csrf_token"], request.headers.get("X-CSRF-Token", "")
    ))


@app.post("/api/lookup")
def lookup():
    data = request.get_json(silent=True) or {}
    cccd, sbd = _normal_id(data.get("cccd")), _normal_id(data.get("sbd"))
    if not cccd or not sbd or len(cccd) > 20 or len(sbd) > 32:
        return jsonify({"error": "Vui lòng nhập đúng số CCCD và SBD."}), 400
    try:
        exams = _find_results(cccd, sbd)
    except Exception as exc:
        app.logger.error("Score lookup failed: %s", exc)
        return jsonify({"error": "Chưa thể tra cứu lúc này. Vui lòng thử lại sau."}), 503
    if not exams:
        return jsonify({"error": "Không tìm thấy kết quả khớp với CCCD và SBD."}), 404
    latest = exams[-1]
    failed = sum(not module["passed"] for module in latest["modules"])
    fee_message = None
    if latest["result"] == "Fail" and len(exams) >= 2 and failed:
        fee_message = f"Bạn cần nộp {failed * 500_000:,.0f} đồng để thi lại {failed} module còn lại."
    return jsonify({"exams": exams, "feeMessage": fee_message})


@app.post("/api/admin/login")
def admin_login():
    if not _csrf_ok():
        return jsonify({"error": "Phiên đăng nhập hết hạn. Hãy tải lại trang."}), 400
    data = request.get_json(silent=True) or {}
    if not _valid_captcha(data.get("captcha")):
        return jsonify({"error": "Mã CAPTCHA chưa đúng."}), 401
    password = os.environ.get("ADMIN_PASSWORD", "")
    if not password:
        return jsonify({"error": "Chưa cấu hình ADMIN_PASSWORD trên máy chủ."}), 503
    if not hmac.compare_digest(str(data.get("password", "")), password):
        return jsonify({"error": "Mật khẩu chưa đúng."}), 401
    session.clear()
    session["admin"] = True
    session["csrf_token"] = secrets.token_urlsafe(24)
    return jsonify({"ok": True, "csrfToken": session["csrf_token"]})


@app.post("/api/admin/create-exam")
def create_exam():
    if not session.get("admin"):
        return jsonify({"error": "Vui lòng đăng nhập quản trị."}), 401
    if not _csrf_ok():
        return jsonify({"error": "Phiên đăng nhập hết hạn. Hãy tải lại trang."}), 400
    data = request.get_json(silent=True) or {}
    try:
        exam_date = datetime.strptime(str(data.get("startDate", "")), "%Y-%m-%d").date()
    except ValueError:
        return jsonify({"error": "Vui lòng chọn ngày bắt đầu hợp lệ."}), 400
    title = f"KiThiICDL_{exam_date.day:02d}_{exam_date.month:02d}_{exam_date.year}"
    try:
        existing = {name for _, name, _ in _exam_sheets()}
        if title in existing:
            return jsonify({"error": f"Sheet {title} đã tồn tại."}), 409
        _api("POST", ":batchUpdate", payload={"requests": [{"addSheet": {"properties": {"title": title}}}]})
        quoted = title.replace("'", "''")
        _api("PUT", f"/values/'{quoted}'!A1:N1", params={"valueInputOption": "RAW"}, payload={"values": [HEADERS]})
    except Exception as exc:
        app.logger.error("Could not create exam sheet: %s", exc)
        return jsonify({"error": "Không thể tạo sheet. Hãy kiểm tra quyền chỉnh sửa của Service Account."}), 503
    return jsonify({"ok": True, "sheet": title})


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", "8000")), debug=False)
