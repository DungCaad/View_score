(() => {
  const backendUrl = String(window.VIEW_SCORE_BACKEND_URL || "").trim();
  const frame = document.querySelector("#gas-transport");
  const pending = new Map();
  let nextId = 0;

  window.viewScoreApi = {
    configured: Boolean(backendUrl),
    request(action, payload = {}) {
      if (!backendUrl) return Promise.reject(new Error("Chưa kết nối máy chủ Google Sheets. Hãy hoàn tất phần triển khai trong README."));
      const id = `vs-${Date.now()}-${++nextId}`;
      return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => { pending.delete(id); reject(new Error("Máy chủ không phản hồi. Vui lòng thử lại.")); }, 30000);
        pending.set(id, { resolve, reject, timeout });
        const form = document.createElement("form");
        form.method = "POST"; form.action = backendUrl; form.target = frame.name; form.hidden = true;
        [["action", action], ["requestId", id], ["payload", JSON.stringify(payload)], ["parentOrigin", location.origin]].forEach(([name, value]) => {
          const input = document.createElement("input"); input.type = "hidden"; input.name = name; input.value = value; form.append(input);
        });
        document.body.append(form); form.submit(); form.remove();
      });
    },
  };

  window.addEventListener("message", (event) => {
    if (event.source !== frame.contentWindow || !event.data || event.data.channel !== "view-score") return;
    if (event.origin !== "https://script.google.com" && !event.origin.endsWith(".googleusercontent.com")) return;
    const item = pending.get(event.data.requestId);
    if (!item) return;
    clearTimeout(item.timeout); pending.delete(event.data.requestId);
    if (event.data.ok) item.resolve(event.data.data);
    else item.reject(new Error(event.data.error || "Yêu cầu chưa thành công."));
  });
})();
