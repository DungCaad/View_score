const form = document.querySelector("#lookup-form");
const message = document.querySelector("#message");
const results = document.querySelector("#results");

function showMessage(text, kind = "error") { message.hidden = !text; message.className = `message ${kind}`; message.textContent = text; }

function renderResults(payload) {
  results.replaceChildren();
  if (payload.student) {
    const summary = document.createElement("div");
    summary.className = "student-summary";
    const fullName = document.createElement("span");
    fullName.textContent = `Họ và tên: ${payload.student.fullName || ""}`;
    const birthDate = document.createElement("span");
    birthDate.textContent = `Ngày sinh: ${payload.student.birthDate || ""}`;
    summary.append(fullName, birthDate);
    results.append(summary);
  }
  payload.exams.forEach((exam) => {
    const card = document.createElement("article"); card.className = "exam-card";
    const heading = document.createElement("div"); heading.className = "exam-heading";
    const title = document.createElement("h2"); title.textContent = exam.label;
    const status = document.createElement("span"); status.className = `status-pill ${exam.result === "Pass" ? "passed" : "failed"}`; status.textContent = exam.result === "Pass" ? "Đạt" : "Trượt"; heading.append(title, status);
    const table = document.createElement("table"); const head = document.createElement("thead"); const headerRow = document.createElement("tr");
    [...exam.modules.map((module) => module.name), "Kết quả"].forEach((name) => { const th = document.createElement("th"); th.textContent = name; headerRow.append(th); }); head.append(headerRow);
    const body = document.createElement("tbody"); const row = document.createElement("tr");
    exam.modules.forEach((module) => { const td = document.createElement("td"); td.className = module.passed ? "score-passed" : "score-failed"; td.textContent = module.score || (module.passed ? "Đạt" : "—"); row.append(td); });
    const result = document.createElement("td"); result.className = `${exam.result === "Pass" ? "score-passed" : "score-failed"} result-cell`; result.textContent = exam.result === "Pass" ? "Đạt" : "Trượt"; row.append(result); body.append(row); table.append(head, body); card.append(heading, table); results.append(card);
  });
  if (payload.feeMessage) { const notice = document.createElement("div"); notice.className = "fee-notice"; notice.textContent = payload.feeMessage; results.append(notice); }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault(); const button = form.querySelector("button"); button.disabled = true; button.textContent = "Đang tra cứu…"; results.replaceChildren(); showMessage("");
  try { const data = await window.viewScoreApi.request("lookup", { cccd: form.cccd.value, sbd: form.sbd.value }); renderResults(data); showMessage("Đã tìm thấy kết quả của bạn.", "success"); }
  catch (error) { showMessage(error.message || "Kết nối không thành công. Vui lòng thử lại."); }
  finally { button.disabled = false; button.textContent = "Tra cứu"; }
});
