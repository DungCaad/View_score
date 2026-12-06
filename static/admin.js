const loginPanel = document.querySelector("#login-panel");
const examPanel = document.querySelector("#exam-panel");
const adminMessage = document.querySelector("#admin-message");
let adminToken = "";
let recaptchaWidgetId = null;
let recaptchaToken = "";
const loginButton = document.querySelector("#login-form .primary-button");

function message(text, kind = "error") { adminMessage.hidden = !text; adminMessage.className = `message ${kind}`; adminMessage.textContent = text; }
async function request(action, payload = {}) { return window.viewScoreApi.request(action, payload); }
function resetRecaptcha() {
  recaptchaToken = "";
  if (recaptchaWidgetId !== null && window.grecaptcha) window.grecaptcha.reset(recaptchaWidgetId);
  loginButton.disabled = true;
}

window.onAdminRecaptchaLoad = () => {
  const siteKey = String(window.VIEW_SCORE_RECAPTCHA_SITE_KEY || "").trim();
  if (!siteKey) { message("Chưa cấu hình site key reCAPTCHA."); return; }
  try {
    recaptchaWidgetId = window.grecaptcha.render("recaptcha-container", {
      sitekey: siteKey,
      theme: "light",
      callback: (token) => { recaptchaToken = token; loginButton.disabled = false; message(""); },
      "expired-callback": resetRecaptcha,
      "error-callback": () => { resetRecaptcha(); message("Không xác minh được CAPTCHA. Hãy thử lại."); }
    });
  } catch (error) {
    message("Không hiển thị được reCAPTCHA. Hãy tải lại trang.");
  }
};

function loadRecaptcha() {
  if (!String(window.VIEW_SCORE_RECAPTCHA_SITE_KEY || "").trim()) {
    message("Chưa cấu hình site key reCAPTCHA.");
    return;
  }
  const script = document.createElement("script");
  script.src = "https://www.google.com/recaptcha/api.js?onload=onAdminRecaptchaLoad&render=explicit&hl=vi";
  script.async = true;
  script.defer = true;
  script.onerror = () => message("Không tải được CAPTCHA. Kiểm tra kết nối mạng rồi thử lại.");
  document.head.append(script);
}

document.querySelector("#login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!recaptchaToken) { message("Vui lòng xác minh reCAPTCHA."); return; }
  loginButton.disabled = true;
  try { const data = await request("login", { password: document.querySelector("#password").value, recaptchaToken }); adminToken = data.token; loginPanel.hidden = true; examPanel.hidden = false; message("Đăng nhập thành công.", "success"); }
  catch (error) { message(error.message); resetRecaptcha(); }
});

document.querySelector("#exam-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  try { const data = await request("createExam", { startDate: document.querySelector("#start-date").value, token: adminToken }); message(`Đã tạo sheet ${data.sheet} với các cột điểm chuẩn.`, "success"); }
  catch (error) { message(error.message); }
});
document.querySelector("#logout").addEventListener("click", () => { adminToken = ""; location.reload(); });
loadRecaptcha();
