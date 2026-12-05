const loginPanel = document.querySelector("#login-panel");
const examPanel = document.querySelector("#exam-panel");
const adminMessage = document.querySelector("#admin-message");
let adminToken = "";

function message(text, kind = "error") { adminMessage.hidden = !text; adminMessage.className = `message ${kind}`; adminMessage.textContent = text; }
async function request(action, payload = {}) { return window.viewScoreApi.request(action, payload); }
async function loadCaptcha() { const data = await request("captcha"); document.querySelector("#captcha-question").textContent = data.question; window.captchaId = data.challengeId; }

document.querySelector("#login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  try { const data = await request("login", { password: document.querySelector("#password").value, captcha: document.querySelector("#captcha").value, challengeId: window.captchaId }); adminToken = data.token; loginPanel.hidden = true; examPanel.hidden = false; message("Đăng nhập thành công.", "success"); }
  catch (error) { message(error.message); document.querySelector("#captcha").value = ""; try { await loadCaptcha(); } catch (captchaError) { message(captchaError.message); } }
});

document.querySelector("#exam-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  try { const data = await request("createExam", { startDate: document.querySelector("#start-date").value, token: adminToken }); message(`Đã tạo sheet ${data.sheet} với các cột điểm chuẩn.`, "success"); }
  catch (error) { message(error.message); }
});
document.querySelector("#logout").addEventListener("click", () => { adminToken = ""; location.reload(); });
loadCaptcha().catch((error) => message(error.message));
