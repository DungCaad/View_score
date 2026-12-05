(() => {
  const header = document.querySelector(".site-header");
  if (!header) return;

  const updateShadow = () => {
    header.classList.toggle("is-scrolled", window.scrollY > 0);
  };

  updateShadow();
  window.addEventListener("scroll", updateShadow, { passive: true });
})();
